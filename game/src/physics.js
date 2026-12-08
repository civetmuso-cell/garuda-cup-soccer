// physics.js — the ball and the players move here: dribbling, shooting, passing,
// tackles, bounces and goals. No drawing, no AI decisions, no input — just motion.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';

export function makeBall() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    owner: null,
    lastTouch: null,
    // Pass target: the intended receiver may trap even a fast ball; everyone
    // else can only deflect one.
    intended: null,
    // After a tackle, the player who lost the ball may not claim it back until
    // this time, so a tackle actually changes possession instead of bouncing
    // straight back to the same feet.
    noClaim: null,
    noClaimUntil: 0,
  };
}

export function makePlayer(team, slot, index) {
  return {
    team,
    role: slot.role,
    num: slot.num,
    index,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    home: { x: 0, y: 0 },
    speed: PLAYER.maxSpeed * (slot.role === 'FW' ? 1.05 : slot.role === 'GK' ? 0.92 : 1),
    stamina: PLAYER.staminaMax,
    tackleAt: -10,
    kickAt: -10,
    face: team.attacksRight ? 1 : -1,
  };
}

// Place every player on its formation spot. `attackRight` flips the formation
// for the team defending the left goal.
export function placeFormation(players, team, kickoffTeam) {
  for (const p of players) {
    const slot = p.homeSlot;
    const fx = team.attacksRight ? slot.x : 1 - slot.x;
    p.x = PITCH.x + fx * PITCH.width;
    p.y = PITCH.y + slot.y * PITCH.height;
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
  }
  // The kickoff taker stands next to the ball.
  const taker = players.find((p) => p.role === 'FW' && p.team.key === kickoffTeam);
  if (taker) {
    taker.x = PITCH.x + PITCH.width / 2 + (taker.team.attacksRight ? -26 : 26);
    taker.y = PITCH.y + PITCH.height / 2;
  }
}

function clampToPitch(p, radius) {
  p.x = Math.max(PITCH.x + radius, Math.min(PITCH.x + PITCH.width - radius, p.x));
  p.y = Math.max(PITCH.y + radius, Math.min(PITCH.y + PITCH.height - radius, p.y));
}

// Move one player toward a target at up to `speed`, with acceleration and friction.
export function steerPlayer(p, tx, ty, dt, speedScale = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const want = Math.min(p.speed * speedScale, d * 6);
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    const cap = want;
    if (sp > cap) {
      p.vx = (p.vx / sp) * cap;
      p.vy = (p.vy / sp) * cap;
    }
    if (Math.abs(p.vx) > 12) p.face = p.vx > 0 ? 1 : -1;
  } else {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, PLAYER.radius);
}

// The controlled player runs straight at the input direction.
export function drivePlayer(p, dir, sprinting, dt) {
  const sprint = sprinting && p.stamina > 1 && (dir.x !== 0 || dir.y !== 0);
  if (sprinting && (dir.x !== 0 || dir.y !== 0)) {
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
  const cap = p.speed * (sprint ? PLAYER.sprintMultiplier : 1);
  p.vx += dir.x * PLAYER.accel * dt;
  p.vy += dir.y * PLAYER.accel * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > cap) {
    p.vx = (p.vx / sp) * cap;
    p.vy = (p.vy / sp) * cap;
  }
  if (sp < 8 && dir.x === 0 && dir.y === 0) {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
  }
  if (Math.abs(p.vx) > 12) p.face = p.vx > 0 ? 1 : -1;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, PLAYER.radius);
}

// The ball rolls, bounces off the lines and the goal frames, and rises and falls
// on shots. Returns 'garuda' | 'komodo' when it crosses a goal line inside the mouth.
export function stepBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball rides at the owner's feet, just ahead of their run.
    const o = ball.owner;
    const sp = Math.hypot(o.vx, o.vy);
    const fx = sp > 20 ? o.vx / sp : o.face;
    const fy = sp > 20 ? o.vy / sp : 0;
    ball.x = o.x + fx * (PLAYER.radius + BALL.radius - 2);
    ball.y = o.y + fy * (PLAYER.radius + BALL.radius - 2);
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.z = 0;
    ball.vz = 0;
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Height: a shot rises, gravity brings it back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const top = PITCH.y + BALL.radius;
  const bottom = PITCH.y + PITCH.height - BALL.radius;
  const left = PITCH.x + BALL.radius;
  const right = PITCH.x + PITCH.width - BALL.radius;
  const mouthTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const mouthBottom = mouthTop + GOAL.mouth;

  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  }
  if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }

  const inMouth = ball.y > mouthTop && ball.y < mouthBottom;
  // Left goal line: Garuda's goal; a ball crossing it inside the mouth scores for Komodo.
  if (ball.x < PITCH.x) {
    if (inMouth) return 'komodo';
    ball.x = left;
    ball.vx = Math.abs(ball.vx) * BALL.bounce;
  }
  // Right goal line: Komodo's goal; a ball crossing it inside the mouth scores for Garuda.
  if (ball.x > PITCH.x + PITCH.width) {
    if (inMouth) return 'garuda';
    ball.x = right;
    ball.vx = -Math.abs(ball.vx) * BALL.bounce;
  }
  return null;
}

// Whoever is closest to a loose ball claims it when they touch it. A fast ball
// (a shot, or a hard pass) cannot be caught: anyone but the intended receiver
// parries it instead, so a keeper can block a shot but not vacuum every one.
export function claimLooseBall(ball, players, now) {
  if (ball.owner || ball.z > 26) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p === ball.noClaim && now < ball.noClaimUntil) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d >= PLAYER.radius + BALL.radius + 2) continue;
    if (speed > 380 && p !== ball.intended) {
      // Parry: bounce the ball off the player instead of claiming it.
      if (now - (p.deflectAt || -10) > 0.4) {
        p.deflectAt = now;
        const nx = (ball.x - p.x) / (d || 1);
        const ny = (ball.y - p.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.45;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.45;
        ball.vz = Math.max(ball.vz, 120);
        ball.intended = null;
      }
      continue;
    }
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best;
    ball.intended = null;
    best.kickAt = now;
  }
  return best;
}

// A defender's tackle: knocks a loose ball free from the carrier's feet.
export function tryTackle(ball, defender, now) {
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (now - defender.tackleAt < PLAYER.tackleCooldown) return false;
  const d = Math.hypot(defender.x - ball.x, defender.y - ball.y);
  if (d > PLAYER.radius + BALL.radius + 6) return false;
  defender.tackleAt = now;
  const carrier = ball.owner;
  ball.owner = null;
  ball.noClaim = carrier;
  ball.noClaimUntil = now + 0.7;
  const a = Math.atan2(ball.y - defender.y, ball.x - defender.x) + (Math.random() - 0.5) * 1.2;
  const power = 170 + Math.random() * 90;
  ball.vx = Math.cos(a) * power;
  ball.vy = Math.sin(a) * power;
  carrier.vx *= 0.4;
  carrier.vy *= 0.4;
  return true;
}

// Shoot at a point. Power 0..1 sets speed and lift; the ball leaves the foot.
export function shoot(ball, fromX, fromY, targetX, targetY, power) {
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  const speed = 300 + power * 340;
  ball.owner = null;
  ball.intended = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 60 + power * 190; // a hard shot rises off the turf
  ball.z = 2;
}

// Pass to a teammate: firm, low, and on target.
export function pass(ball, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(430, 210 + d * 0.9);
  ball.owner = null;
  ball.intended = to;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 0;
  ball.z = 0;
}
