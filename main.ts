// main.ts — Garuda Cup's hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the grader's output
// directory and writes /output/dossier.json with the vendored make.fun library,
// exactly as the bounty asks. Outside the grader, MAKEFUN_OUTPUT_DIR stands in
// for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The copy is byte for byte and deterministic: two runs write identical files,
// which is what the grader checks.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function checkTree(): void {
  // Refuse early, with a readable reason, when the entry breaks a gate cap the
  // dossier builder would refuse: missing folders, too many screenshots, or a
  // screenshot over the size cap. buildDossier still makes the final call.
  const gameDir = join(here, 'game');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    fail('game/index.html is missing — the game has no page to open.');
  }
  if (!existsSync(shotsDir)) fail('screenshots/ is missing — the entry needs 3 or 4 screenshots.');
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > DOSSIER_MAX_IMAGES) {
    fail(`screenshots/ holds ${shots.length} images — the entry needs 3 or 4.`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > DOSSIER_MAX_BYTES) {
      fail(`screenshots/${name} is ${size} bytes — the cap is ${DOSSIER_MAX_BYTES}.`);
    }
  }
}

checkTree();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    }),
  );
} catch (err) {
  fail(`no dossier.json written: ${err instanceof Error ? err.message : String(err)}`);
}

console.log('main.ts: wrote game/, screenshots/ and dossier.json to ' + out);
