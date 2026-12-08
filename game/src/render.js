// render.js — everything the eye sees, drawn on one canvas: the stands, the striped
// pitch with its markings, both goals, the players, the ball and the scoreboard.
// It reads the game state and draws it; it never changes the state.

import { BALL, GOAL, PITCH, PLAYER, VIEW } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, dots, time, excitement) {
  for (const d of dots) {
    const bounce = excitement > 0 ? Math.abs(Math.sin(time * 9 + d.phase)) * 7 * excitement : 0;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  const { x, y, width: w, height: h } = PITCH;
  // Mowing stripes.
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2a9e4b' : '#248a41';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 118), y + 78, 118, h - 156);
    ctx.strokeRect(Math.min(bx, bx + dir * 52), y + 158, 52, h - 316);
    ctx.beginPath();
    ctx.arc(bx + dir * 82, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const { x, y, width: w, height: h } = PITCH;
  const mouthTop = y + (h - GOAL.mouth) / 2;
  const gx = side === 'left' ? x - GOAL.depth : x + w;
  const gw = GOAL.depth;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(gx, mouthTop, gw, GOAL.mouth);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, mouthTop + (GOAL.mouth / 4) * i);
    ctx.lineTo(gx + gw, mouthTop + (GOAL.mouth / 4) * i);
    ctx.stroke();
  }
  for (let i = 0; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + (gw / 3) * i, mouthTop);
    ctx.lineTo(gx + (gw / 3) * i, mouthTop + GOAL.mouth);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = GOAL.post;
  ctx.beginPath();
  ctx.moveTo(gx + (side === 'left' ? gw : 0), mouthTop);
  ctx.lineTo(gx + (side === 'left' ? gw : 0), mouthTop + GOAL.mouth);
  ctx.stroke();
}

function drawPlayer(ctx, p, isControlled, time) {
  const team = p.team;
  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 4, PLAYER.radius, PLAYER.radius * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled ring + stamina bar.
  if (isControlled) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bw = 34;
    const bx = p.x - bw / 2;
    const by = p.y + PLAYER.radius + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = p.stamina > 30 ? '#7ee081' : '#ff5d5d';
    ctx.fillRect(bx, by, bw * (p.stamina / 100), 5);
  }
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.face * (PLAYER.radius - 2), p.y);
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
}

function drawBall(ctx, ball) {
  const lift = ball.z;
  const scale = 1 + lift / 260;
  // Ground shadow shrinks as the ball rises.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, 10 * (1 - lift / 500), 4.5 * (1 - lift / 500), 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 5 * scale, by - 3 * scale, 1.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 5 * scale, by + 3 * scale, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

const BALL_RADIUS = 9; // (kept for reference; drawBall uses BALL.radius from config)

function drawScoreboard(ctx, state) {
  const { score, clock } = state;
  ctx.fillStyle = 'rgba(6,32,16,0.92)';
  roundRect(ctx, 190, 8, 580, 44, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px Arial';
  ctx.fillStyle = '#ff6b7a';
  ctx.fillText('GARUDA', 285, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial';
  ctx.fillText(`${score.garuda}  —  ${score.komodo}`, 420, 30);
  ctx.fillStyle = '#7ee081';
  ctx.font = 'bold 19px Arial';
  ctx.fillText('KOMODO', 555, 30);
  // Clock on the right end of the bar.
  const t = Math.max(0, Math.ceil(clock));
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 20px Arial';
  ctx.fillText(`${mm}:${ss}`, 705, 30);
}

export function render(ctx, game) {
  const { state, ball, players, controlled, dots, time, excitement, stats } = game;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  // Stands.
  ctx.fillStyle = '#0b3d1e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawCrowd(ctx, dots, time, excitement);
  drawPitch(ctx);
  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');
  // Players, sorted so the lower ones draw on top.
  const ordered = [...players].sort((a, b) => a.y - b.y);
  for (const p of ordered) drawPlayer(ctx, p, p === controlled, time);
  drawBall(ctx, ball);
  drawScoreboard(ctx, { score: state.score, clock: state.clock, phase: state.phase });
  // Shot counters under the board.
  ctx.textAlign = 'center';
  ctx.font = '11px Arial';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`Shots  GARUDA ${stats.shots.garuda}  ·  KOMODO ${stats.shots.komodo}`, 480, 60);
}
