// The entry program for make.fun bounty best-flight-game-20261126-0057 (Node 22+, standard library
// only, no build step). The game is this directory's game/ folder: plain static files a desktop
// browser opens offline — index.html plus its ES modules, no library to vendor, no network request.
// This program hands it in: it copies game/ and screenshots/ from beside this file into /output and
// writes /output/dossier.json, the summary the judge reads, using the vendored make.fun library.
//
// KESTREL: Runway Nine — a daylight coastal flight game with three flown missions (canyon gates,
// storm approach, landing on runway nine), keyboard and mouse, a glass cockpit and a debrief.
//
// Serve it locally with `node --experimental-strip-types serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json). Only text_max_bytes shapes the bytes; the others
// refuse here what the scorer would refuse there: more than 4 screenshots or one over 256 KiB,
// more than 993 entries under game/ or 48 MiB of game files, a path under game/ over 1000 bytes.
// game/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json.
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

console.log(`KESTREL: Runway Nine handed in at ${out}`);
