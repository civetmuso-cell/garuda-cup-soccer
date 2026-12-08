// ai.js — how the nine players nobody controls think: hold shape, press the ball,
// support the carrier, shoot when it is on, and guard the goal.
// The controlled player is never driven here.

import { GOAL, PITCH, SHIFT } from './config.js';
import { pass, shoot, steerPlayer } from './physics.js';

function goalCenter(team, x) {
  return { x, y: PITCH.y + PITCH.height / 2 };
}

function ownGoalX(team) {
  return team.attacksRight ? PITCH.x : PITCH.x + PITCH.width;
}

function enemyGoalX(team) {
  return team.attacksRight ? PITCH.x + PITCH.width : PITCH.x;
}

// Where a player stands when the ball is elsewhere: home spot pulled toward the ball.
function shapeSpot(p, ball) {
  const shift = SHIFT[p.role] ?? 0.5;
  const hx = p.home.x + (ball.x - p.home.x) * shift * 0.55;
  const hy = p.home.y + (ball.y - p.home.y) * shift * 0.55;
  // Defenders never drift past the halfway line chasing the ball.
  if (p.role === 'DF') {
    const mid = PITCH.x + PITCH.width / 2;
    const own = p.team.attacksRight ? Math.min(hx, mid - 40) : Math.max(hx, mid + 40);
    return { x: own, y: hy };
  }
  return { x: hx, y: hy };
}

function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function bestPassTarget(carrier, mates) {
  // The mate furthest upfield who is not crowded by an opponent.
  let best = null;
  let bestScore = -Infinity;
  const dir = carrier.team.attacksRight ? 1 : -1;
  for (const m of mates) {
    if (m === carrier || m.role === 'GK') continue;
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

// Drive one AI player for a frame. `foes` are the other team's players.
// `events` reports kicks so the match can count shots and play sounds:
//   events.onShoot(player, power), events.onPass(player)
export function driveAI(p, ball, mates, foes, dt, now, events = {}) {
  const goal = goalCenter(p.team, enemyGoalX(p.team));
  const own = goalCenter(p.team, ownGoalX(p.team));

  // --- Goalkeeper: guard the line, dive when the ball comes close. ---
  if (p.role === 'GK') {
    // A keeper who claims the ball distributes it upfield, never holds it.
    if (ball.owner === p && now - p.kickAt > 0.8) {
      const target = bestPassTarget(p, mates);
      if (target) {
        pass(ball, p, target);
        p.kickAt = now;
        if (events.onPass) events.onPass(p);
      } else {
        shoot(ball, p.x, p.y, goal.x, goal.y, 0.4);
        p.kickAt = now;
        if (events.onShoot) events.onShoot(p, 0.4);
      }
      return;
    }
    const ballComing = ball.vx * (own.x < PITCH.x + PITCH.width / 2 ? -1 : 1) > 60;
    const distToBall = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (ball.owner && ball.owner.team !== p.team && distToBall < 200 && ballComing) {
      // The dive: track the ball's height, but stay within 55px of the line —
      // a keeper who charges out to catch every shot makes scoring impossible.
      const diveX = Math.max(own.x - 55, Math.min(own.x + 55, ball.x));
      steerPlayer(p, diveX, ball.y, dt, 1.5);
    } else {
      const gx = own.x + (p.team.attacksRight ? 26 : -26);
      const gy = PITCH.y + PITCH.height / 2 + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3;
      steerPlayer(p, gx, gy, dt, 0.9);
    }
    return;
  }

  // --- With the ball: dribble upfield, shoot in range, pass when crowded. ---
  if (ball.owner === p) {
    const distGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
    const nearestFoe = nearestToBall(foes, { x: p.x, y: p.y });
    const foeClose = nearestFoe && Math.hypot(nearestFoe.x - p.x, nearestFoe.y - p.y) < 70;
    if (distGoal < 250 && now - p.kickAt > 0.7) {
      const spread = (Math.random() - 0.5) * 40;
      const mouthTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
      const targetY = PITCH.y + PITCH.height / 2 + spread;
      const clamped = Math.max(mouthTop + 12, Math.min(mouthTop + GOAL.mouth - 12, targetY));
      const power = 0.55 + Math.random() * 0.3;
      shoot(ball, p.x, p.y, goal.x, clamped, power);
      p.kickAt = now;
      if (events.onShoot) events.onShoot(p, power);
      return;
    }
    if (foeClose && now - p.kickAt > 1.1) {
      const target = bestPassTarget(p, mates);
      if (target) {
        pass(ball, p, target);
        p.kickAt = now;
        if (events.onPass) events.onPass(p);
        return;
      }
    }
    // Dribble: push toward the enemy goal, veering away from the nearest foe.
    let tx = goal.x;
    let ty = goal.y + (p.y - goal.y) * 0.4;
    if (nearestFoe) {
      const away = Math.atan2(p.y - nearestFoe.y, p.x - nearestFoe.x);
      tx += Math.cos(away) * 60;
      ty += Math.sin(away) * 60;
    }
    steerPlayer(p, tx, ty, dt, 1.0);
    return;
  }

  // --- Our team has it: spread out to offer a pass. ---
  if (ball.owner && ball.owner.team === p.team) {
    const spot = shapeSpot(p, ball);
    // The forward pushes beyond the carrier; the midfielder drops to link play.
    const dir = p.team.attacksRight ? 1 : -1;
    if (p.role === 'FW') spot.x += dir * 70;
    if (p.role === 'MF') spot.x -= dir * 30;
    steerPlayer(p, spot.x, spot.y, dt, 0.9);
    return;
  }

  // --- They have it (or it is loose): the nearest man presses, the rest hold shape. ---
  const presser = nearestToBall(mates, ball);
  if (presser === p) {
    const target = ball.owner || ball;
    steerPlayer(p, target.x, target.y, dt, 1.08);
  } else {
    const spot = shapeSpot(p, ball);
    steerPlayer(p, spot.x, spot.y, dt, 0.85);
  }
}
