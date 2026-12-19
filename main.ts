// Mistral Post — hand-in program for the make.fun flight-game bounty.
//
// The game itself is the static site under game/ (plain HTML/CSS/ES modules,
// no build step, no network). This program copies game/ and screenshots/
// into the output directory and writes dossier.json with the kit's vendored
// buildDossier, which is exactly what the grader rebuilds and compares.
//
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: dossier text, screenshot count/size, and
// the game tree's file count, total bytes and path length.
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`buildDossier refused this entry: ${err.message}`);
    console.error('Check screenshots/ holds 3-4 PNG/JPEG images of at most 256 KiB each,');
    console.error('and that game/index.html exists with every reference inside game/.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
