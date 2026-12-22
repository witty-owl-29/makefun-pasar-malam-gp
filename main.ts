// main.ts — PASAR MALAM GP entry builder for make.fun.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier. Runs under plain Node 22
// (erasable TypeScript, standard library only, no network, deterministic).
// The output directory itself is never deleted — the grader mounts it —
// only its known children are cleared.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
for (const child of ['game', 'screenshots', 'dossier.json']) {
  const target = join(outDir, child);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('PASAR MALAM GP: game/ + screenshots/ + dossier.json written to', outDir);
