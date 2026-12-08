// config.js — every number that defines Garuda Cup: pitch, teams, match rules.
// One clear job: constants only, no logic, so tuning the game means editing this file.

export const VIEW = { width: 960, height: 600 };

// The pitch sits inside the crowd surround; the scoreboard strip is the top 56 px.
export const PITCH = { x: 64, y: 76, width: 832, height: 448 };
export const GOAL = { mouth: 132, depth: 26, post: 5 };

export const MATCH_SECONDS = 120;

export const BALL = { radius: 9, friction: 0.4, bounce: 0.55, maxSpeed: 620 };

export const PLAYER = {
  radius: 14,
  accel: 1500,
  maxSpeed: 215,
  sprintMultiplier: 1.45,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  tackleCooldown: 0.9,
};

// Two original teams, invented for this game — no real club names, kits or badges.
export const TEAMS = {
  garuda: {
    key: 'garuda',
    name: 'GARUDA',
    short: 'GRD',
    shirt: '#d7263d',
    shirtDark: '#8f1626',
    shorts: '#ffffff',
    socks: '#d7263d',
    attacksRight: true,
  },
  komodo: {
    key: 'komodo',
    name: 'KOMODO',
    short: 'KMD',
    shirt: '#1b7a43',
    shirtDark: '#0f4d29',
    shorts: '#f2c230',
    socks: '#1b7a43',
    attacksRight: false,
  },
};

// 5-a-side formation, given as fractions of the pitch (x: 0 = own goal, 1 = enemy goal).
// Goalkeeper, two defenders, one midfielder, one forward.
export const FORMATION = [
  { role: 'GK', num: 1, x: 0.04, y: 0.5 },
  { role: 'DF', num: 2, x: 0.26, y: 0.28 },
  { role: 'DF', num: 3, x: 0.26, y: 0.72 },
  { role: 'MF', num: 4, x: 0.5, y: 0.5 },
  { role: 'FW', num: 9, x: 0.72, y: 0.5 },
];

// How far a formation spot drifts toward the ball, per role (0 = stays home, 1 = follows it).
export const SHIFT = { GK: 0.12, DF: 0.45, MF: 0.65, FW: 0.75 };

// Crowd: precomputed dots around the pitch so the stands look the same every frame.
export function crowdDots(seed = 20261208) {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const palette = ['#f2c230', '#e8e8e8', '#d7263d', '#3fa7ff', '#ff8c42', '#7ee081', '#c77dff'];
  const dots = [];
  const rows = [
    { y: 14, x0: 30, x1: 930, n: 46 },
    { y: 34, x0: 30, x1: 930, n: 46 },
    { y: 566, x0: 30, x1: 930, n: 46 },
    { y: 586, x0: 30, x1: 930, n: 46 },
  ];
  for (const row of rows) {
    for (let i = 0; i < row.n; i++) {
      dots.push({
        x: row.x0 + ((row.x1 - row.x0) * i) / (row.n - 1) + (rnd() - 0.5) * 8,
        y: row.y + (rnd() - 0.5) * 8,
        r: 3.5 + rnd() * 2.5,
        color: palette[Math.floor(rnd() * palette.length)],
        phase: rnd() * Math.PI * 2,
      });
    }
  }
  return dots;
}
