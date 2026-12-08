// main.js — Garuda Cup: the match itself. Owns the state machine (title, play, goal,
// pause, full time), the clock, the score, player switching, and the frame loop.
// It wires input, physics, AI, audio and rendering together and nothing else.
//
// Demo states for screenshots (real renders of this same code, no fake frames):
//   ?demo=play      skip the title screen to the kickoff
//   ?demo=goal      open on the goal celebration, Garuda 1–0 up
//   ?demo=fulltime  open on the full-time screen, Garuda 2–1 up

import { FORMATION, GOAL, MATCH_SECONDS, PITCH, TEAMS, crowdDots } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { driveAI } from './ai.js';
import {
  claimLooseBall,
  drivePlayer,
  makeBall,
  makePlayer,
  pass,
  placeFormation,
  shoot,
  stepBall,
  tryTackle,
} from './physics.js';
import { render } from './render.js';
import { BUTTONS, drawFullTime, drawGoalBanner, drawPause, drawTitle, hitButton } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const dots = crowdDots();

const state = {
  phase: 'title', // title | play | goal | paused | fulltime
  prevPhase: 'play',
  score: { garuda: 0, komodo: 0 },
  clock: MATCH_SECONDS,
  goalTimer: 0,
  goalScorer: 'GARUDA',
  stats: { shots: { garuda: 0, komodo: 0 } },
  switchTimer: 0,
};

const ball = makeBall();
const players = [];

function buildTeams() {
  players.length = 0;
  for (const teamKey of ['garuda', 'komodo']) {
    const team = TEAMS[teamKey];
    FORMATION.forEach((slot, i) => {
      const p = makePlayer(team, slot, i);
      p.homeSlot = slot;
      const fx = team.attacksRight ? slot.x : 1 - slot.x;
      p.home = { x: PITCH.x + fx * PITCH.width, y: PITCH.y + slot.y * PITCH.height };
      players.push(p);
    });
  }
}

function garudaPlayers() {
  return players.filter((p) => p.team.key === 'garuda' && p.role !== 'GK');
}

function nearestGarudaToBall() {
  let best = null;
  let bestD = Infinity;
  for (const p of garudaPlayers()) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

let controlled = null;

function kickoff(teamKey) {
  placeFormation(
    players.filter((p) => p.team.key === 'garuda'),
    TEAMS.garuda,
    teamKey,
  );
  placeFormation(
    players.filter((p) => p.team.key === 'komodo'),
    TEAMS.komodo,
    teamKey,
  );
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  const taker = players.find((p) => p.role === 'FW' && p.team.key === teamKey);
  ball.owner = taker || null;
  ball.lastTouch = taker || null;
  ball.intended = null;
  controlled = taker && teamKey === 'garuda' ? taker : nearestGarudaToBall();
}

function resetMatch() {
  state.score = { garuda: 0, komodo: 0 };
  state.clock = MATCH_SECONDS;
  state.stats = { shots: { garuda: 0, komodo: 0 } };
  state.goalTimer = 0;
  kickoff('garuda');
}

function startMatch() {
  audio.unlock();
  audio.click();
  resetMatch();
  state.phase = 'play';
  audio.whistle(1);
}

function endMatch() {
  state.phase = 'fulltime';
  audio.whistle(3);
}

function onGoal(scoringTeam) {
  state.score[scoringTeam] += 1;
  state.goalScorer = TEAMS[scoringTeam].name;
  state.phase = 'goal';
  state.goalTimer = 2.4;
  game.excitement = 1;
  audio.cheer();
  audio.whistle(1);
}

function bestPassTarget(carrier) {
  const mates = players.filter((p) => p.team === carrier.team && p !== carrier && p.role !== 'GK');
  const dir = carrier.team.attacksRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const forward = (m.x - carrier.x) * dir;
    const dist = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    const score = forward * 1.4 - dist * 0.4 + (m.role === 'FW' ? 60 : 0);
    if (score > bestScore) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}

function shootAtGoal(shooter, power) {
  const goalX = shooter.team.attacksRight ? PITCH.x + PITCH.width : PITCH.x;
  const mouthTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const spread = (Math.random() - 0.5) * 44;
  const targetY = Math.max(
    mouthTop + 12,
    Math.min(mouthTop + GOAL.mouth - 12, PITCH.y + PITCH.height / 2 + spread),
  );
  shoot(ball, shooter.x, shooter.y, goalX, targetY, power);
  state.stats.shots[shooter.team.key] += 1;
  audio.kick(power);
  shooter.kickAt = game.now;
}

function updatePlay(dt) {
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    endMatch();
    return;
  }

  // --- The human player. ---
  if (controlled) {
    const dir = input.moveVector();
    drivePlayer(controlled, dir, input.sprint(), dt);
    if (ball.owner === controlled) {
      if (input.wasPressed(' ')) {
        shootAtGoal(controlled, 0.7 + Math.random() * 0.25);
      } else if (input.wasPressed('x')) {
        const target = bestPassTarget(controlled);
        if (target) {
          pass(ball, controlled, target);
          audio.kick(0.3);
          controlled.kickAt = game.now;
        }
      }
    }
    const click = input.takeClick();
    if (click && ball.owner === controlled) {
      shoot(ball, controlled.x, controlled.y, click.x, click.y, 0.8);
      state.stats.shots.garuda += 1;
      audio.kick(0.8);
      controlled.kickAt = game.now;
    }
  } else {
    input.takeClick(); // drain clicks made without the ball so they never fire late
  }

  // --- Everyone else thinks. ---
  const events = {
    onShoot(p, power) {
      state.stats.shots[p.team.key] += 1;
      audio.kick(power);
    },
    onPass(p) {
      audio.kick(0.3);
    },
  };
  for (const p of players) {
    if (p === controlled) continue;
    const mates = players.filter((q) => q.team === p.team);
    const foes = players.filter((q) => q.team !== p.team);
    driveAI(p, ball, mates, foes, dt, game.now, events);
  }

  // Tackles: any defender close to the carrier can win it back.
  for (const p of players) {
    if (ball.owner && p.team !== ball.owner.team) {
      if (tryTackle(ball, p, game.now)) audio.kick(0.25);
    }
  }

  claimLooseBall(ball, players, game.now);
  const goal = stepBall(ball, dt);
  if (goal) {
    onGoal(goal);
    return;
  }

  // --- Who do you control? The carrier, or the nearest man when defending. ---
  if (ball.owner && ball.owner.team.key === 'garuda' && ball.owner.role !== 'GK') {
    controlled = ball.owner;
  } else {
    state.switchTimer -= dt;
    if (state.switchTimer <= 0) {
      state.switchTimer = 0.35;
      const near = nearestGarudaToBall();
      if (near && near !== controlled) {
        const dNear = Math.hypot(near.x - ball.x, near.y - ball.y);
        const dCur = controlled ? Math.hypot(controlled.x - ball.x, controlled.y - ball.y) : Infinity;
        if (dNear < dCur - 30) controlled = near;
      }
    }
  }
}

function update(dt) {
  game.time += dt;
  game.excitement = Math.max(0, game.excitement - dt * 0.35);
  const mouse = input.mousePos();

  if (input.wasPressed('m')) {
    const muted = audio.toggleMute();
    void muted;
  }

  if (state.phase === 'title') {
    audio.unlock();
    if (input.wasPressed('Enter')) {
      startMatch();
    } else {
      const click = input.takeClick();
      if (click && hitButton(BUTTONS.start, click.x, click.y)) startMatch();
    }
  } else if (state.phase === 'play') {
    if (input.wasPressed('p')) {
      state.prevPhase = 'play';
      state.phase = 'paused';
      input.consumePresses();
      return;
    }
    updatePlay(dt);
  } else if (state.phase === 'goal') {
    state.goalTimer -= dt;
    // Players jog back; the ball sits in the net until the kickoff.
    if (state.goalTimer <= 0) {
      const conceding = state.goalScorer === 'GARUDA' ? 'komodo' : 'garuda';
      kickoff(conceding);
      state.phase = 'play';
    }
  } else if (state.phase === 'paused') {
    if (input.wasPressed('p')) state.phase = state.prevPhase;
  } else if (state.phase === 'fulltime') {
    if (input.wasPressed('r')) {
      startMatch();
    } else {
      const click = input.takeClick();
      if (click && hitButton(BUTTONS.again, click.x, click.y)) startMatch();
    }
  }
  input.consumePresses();
}

function draw() {
  render(ctx, {
    state,
    ball,
    players,
    controlled,
    dots,
    time: game.time,
    excitement: game.excitement,
    stats: state.stats,
  });
  const mouse = input.mousePos();
  if (state.phase === 'title') drawTitle(ctx, mouse);
  else if (state.phase === 'goal') drawGoalBanner(ctx, state.goalScorer, state.score);
  else if (state.phase === 'paused') drawPause(ctx);
  else if (state.phase === 'fulltime') drawFullTime(ctx, state, mouse);
}

const game = { time: 0, excitement: 0, now: 0 };

// --- Boot. ---
buildTeams();
resetMatch();
state.phase = 'title';

const params = new URLSearchParams(window.location.search);
const demo = params.get('demo');
if (demo === 'play') {
  state.phase = 'play';
} else if (demo === 'goal') {
  state.score = { garuda: 1, komodo: 0 };
  state.clock = 87;
  state.goalScorer = 'GARUDA';
  state.phase = 'goal';
  state.goalTimer = 999; // hold the celebration for the screenshot
  game.excitement = 1;
  ball.x = PITCH.x + PITCH.width - 30;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.owner = null;
} else if (demo === 'fulltime') {
  state.score = { garuda: 2, komodo: 1 };
  state.stats = { shots: { garuda: 9, komodo: 6 } };
  state.clock = 0;
  state.phase = 'fulltime';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  game.now = now / 1000;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
// Debug hook for play-testing: read-only state for the test harness.
window.__garuda = { state, ball, players, get controlled() { return controlled; } };
requestAnimationFrame(frame);
