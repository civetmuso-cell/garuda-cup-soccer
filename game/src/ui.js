// ui.js — the screens around the match: title, goal celebration, pause and full time.
// Drawn on the same canvas, over the pitch. Buttons are plain rectangles the game
// loop tests mouse clicks against.

import { VIEW } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(4,24,12,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function button(ctx, rect, label, hover) {
  ctx.fillStyle = hover ? '#ffd60a' : '#f2c230';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.fillStyle = '#1a2b1a';
  ctx.font = 'bold 20px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

export const BUTTONS = {
  start: { x: 380, y: 428, w: 200, h: 52 },
  again: { x: 380, y: 440, w: 200, h: 52 },
};

export function hitButton(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function drawTitle(ctx, mouse) {
  ctx.fillStyle = 'rgba(3,18,9,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 180, 110, 600, 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 54px Arial';
  ctx.fillText('GARUDA CUP', 480, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial';
  ctx.fillText('5-a-side soccer  ·  Garuda FC vs Komodo United', 480, 208);
  ctx.fillStyle = '#cfe8d4';
  ctx.font = '17px Arial';
  const lines = [
    'Move with WASD or the arrow keys — hold SHIFT to sprint (watch stamina).',
    'SPACE shoots at goal, X passes to a teammate,',
    'or click anywhere on the pitch to shoot at the cursor.',
    'First to the final whistle wins. Two minutes, no extra time.',
    'P pauses, M mutes the crowd.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 480, 248 + i * 26));
  button(ctx, BUTTONS.start, 'KICK OFF', hitButton(BUTTONS.start, mouse.x, mouse.y));
  ctx.fillStyle = '#9ec7a8';
  ctx.font = '13px Arial';
  ctx.fillText('or press ENTER', 480, 500 - 8);
}

export function drawGoalBanner(ctx, scorerName, score) {
  ctx.fillStyle = 'rgba(3,18,9,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 84px Arial';
  ctx.fillText('GOOOL!', 480, 280);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial';
  ctx.fillText(`${scorerName} scores!`, 480, 330);
  ctx.font = 'bold 34px Arial';
  ctx.fillText(`GARUDA ${score.garuda} — ${score.komodo} KOMODO`, 480, 378);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(3,18,9,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Arial';
  ctx.fillText('PAUSED', 480, 280);
  ctx.fillStyle = '#cfe8d4';
  ctx.font = '18px Arial';
  ctx.fillText('Press P to resume', 480, 324);
}

export function drawFullTime(ctx, state, mouse) {
  ctx.fillStyle = 'rgba(3,18,9,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 210, 120, 540, 360);
  const { score } = state;
  const result =
    score.garuda > score.komodo ? 'GARUDA WIN!' : score.garuda < score.komodo ? 'KOMODO WIN!' : 'IT’S A DRAW';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 40px Arial';
  ctx.fillText('FULL TIME', 480, 178);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial';
  ctx.fillText(result, 480, 226);
  ctx.font = 'bold 34px Arial';
  ctx.fillText(`GARUDA ${score.garuda} — ${score.komodo} KOMODO`, 480, 278);
  ctx.fillStyle = '#cfe8d4';
  ctx.font = '17px Arial';
  ctx.fillText(`Shots   GARUDA ${state.stats.shots.garuda}  ·  KOMODO ${state.stats.shots.komodo}`, 480, 326);
  ctx.fillText(`Goals from open play: ${score.garuda + score.komodo}  ·  Match length 2:00`, 480, 354);
  button(ctx, BUTTONS.again, 'PLAY AGAIN', hitButton(BUTTONS.again, mouse.x, mouse.y));
  ctx.fillStyle = '#9ec7a8';
  ctx.font = '13px Arial';
  ctx.fillText('or press R', 480, 512 - 8);
}
