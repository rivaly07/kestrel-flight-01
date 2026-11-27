# rivaly07/kestrel-flight-01

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/rivaly07/kestrel-flight-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/rivaly07/kestrel-flight-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**KESTREL: Runway Nine** — a daylight coastal flight game that runs in a browser tab
with nothing but static files. No libraries, no build step, no network calls: a 2D
canvas, plain ES modules, and a seeded PRNG that draws the same coastline every time.

You fly a light aircraft down a green coast: layered ridge silhouettes, a sea with
surf that scrolls up the beach, a lighthouse on the point, a grass airstrip with
runway markings and hangars on the far side of the bay. The camera sits behind and
above the aircraft — propeller disc, wings, tail and navigation lights all in frame —
and a glass cockpit HUD along the bottom reads airspeed, altitude, a heading tape,
throttle, fuel, bank, turn and slip, gear lamps, and the distance to the next gate.

## The three flights

| # | Mission | What you do |
|---|---------|-------------|
| 01 | **Canyon gates** | Fly the sequence of rings above the ridge. Clean passes score; a missed ring costs you the run. |
| 02 | **Storm approach** | Rain, a low cloud band and an 18 kt crosswind on the way to the runway. Hold the centreline with rudder, not roll. |
| 03 | **Runway nine** | Gear down before the threshold, cut the power, flare, and put it on the numbers. Graded on sink rate, centreline, speed, flare and gear. |

The debrief prints each row with its own letter grade and the run's overall score.

## Running it

The game is static. Any file server pointed at `game/` works:

```sh
node --experimental-strip-types serve.ts          # http://localhost:8080
python3 -m http.server 8080 --directory game      # same files, no Node needed
```

`serve.ts` is a ~60 line Node 22 stdlib server: it resolves the request inside
`game/`, refuses anything that climbs out of it, and serves the right MIME type for
`.html`, `.js`, `.mjs`, `.css` and `.json`.

Open the page and click a mission to fly. Add `?seed=7` to change the coastline, and
`?shot=cover|gates|storm|debrief&seed=1` to land on a fixed, reproducible frame —
that is how the screenshots in `screenshots/` are captured (`tools/shoot.py`).

## Controls

| Input | Action |
|-------|--------|
| `W` / `S` | throttle up / down |
| `A` / `D` | roll left / right |
| `↑` / `↓` | pitch down / up |
| `Q` / `E` | rudder left / right |
| `G` | gear down / up |
| mouse move | small camera look |
| click / `Enter` | start the selected mission |
| `Esc` | back to mission select |

## Handing it in

```sh
MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
```

`main.ts` copies `game/` and `screenshots/` next to itself and writes `dossier.json`
through the vendored `buildDossier` from `vendor/makefun-game.ts`, so the scorer and
the repo agree on the caps: 163840 bytes of text, at most 4 screenshots of 262144
bytes each, 993 game files, 50331648 bytes of game, and 1000 bytes per game path.

## Screenshots

`screenshots/` holds four real renders, each 1280×480 and under 256 KiB, all captured
from the running game at `?seed=1` — no mockups, no composites:

| File | Frame | Query |
|------|-------|-------|
| `1-cover.jpg` | title screen over the coast, aircraft in frame, HUD lit (cover) | `?shot=cover` |
| `2-gates.jpg` | mid-run with the next ring ahead and the instruments lit | `?shot=gates` |
| `3-storm.jpg` | rain and low cloud, runway ahead, instruments lit | `?shot=storm` |
| `4-debrief.jpg` | the results card with a grade per row | `?shot=debrief` |

Capture them again with `python3 tools/shoot.py` — it serves the repo root on
127.0.0.1:8099, drives playwright (or the system Chromium), waits for
`window.__shotReady`, and checks every file is a real JPEG at 1280×480 under the cap.

## Layout

```
game/index.html      the canvas, nothing else
game/src/config.js   tuning constants, palette, runway geometry
game/src/random.js   mulberry32 PRNG and the noise helpers
game/src/terrain.js  seeded ridges, shoreline, clouds, surf, lighthouse
game/src/flight.js   the flight model: speed, roll, pitch, altitude, gear
game/src/missions.js the three flights, gate passes, touchdown grading
game/src/aircraft.js the chase-view sprite and its lights
game/src/hud.js      the glass cockpit strip
game/src/render.js   sky, sun, clouds, ridges, sea, runway, gates, rain, overlays
game/src/input.js    keys, mouse look, mission picking
game/src/shots.js    the deterministic autopilot behind ?shot=
game/src/main.js     boot, fixed-step loop, screen changes
tools/shoot.py       captures screenshots/ from a running server
```

MIT licensed.
