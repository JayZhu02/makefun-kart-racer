# Coral Coast Grand Prix — Kart Racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/JayZhu02/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/JayZhu02/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Entry for the make.fun bounty **Make the best kart racer game**:
https://make.fun/bounty/best-kart-racer-game-20261222-1600

Eight karts, three laps, one sunset. You start 8th on the grid at Coral Coast
and race past the lighthouse, through the dune esses, up the cliff and around
the village hairpin — grab a **? box**, drift for boost, and cross the line first.

- 🏎 **Pseudo-3D chase view** — hills, banked-feel curves, parallax sunset coast,
  palms, grandstands, banners and a chequered start gantry, all vector-drawn
- 🎁 **Items** — drive through a ? box for a 🌶 Turbo Chili boost, a 🫧 Bubble
  Shield, or a 🍈 Melon Peel trap that spins rivals (position-weighted roulette)
- 💨 **Drift boost** — hold Shift through a corner, release on blue sparks for a bigger boost
- 🏁 **Full race** — countdown lights, grid start, 3 laps, live position board,
  minimap with all 8 racers, lap/best-lap timing, finish confetti and results table
- 🤖 **7 AI rivals** with racing lines, item use, peel dodging and mild rubber-banding
- 🔊 **Synthesized sound** — engine hum, countdown, item jingles and a sunny music loop (WebAudio, no audio files)
- ⌨️🖱 **Keyboard + mouse/touch** — arrows/WASD, Shift drift, Space item, P pause,
  plus hold-to-press on-screen steering and pedals

Fully offline, no network requests, no image or audio assets.

## Play

Open `game/index.html` in a desktop browser and press **START RACE**.
Steer with ◀ ▶ (or A/D), gas ▲/W, brake ▼/S, drift with Shift while steering,
use items with Space/E, pause with P/Esc, restart with R, mute with M.
Deterministic screenshot scenes: `game/index.html?shot=grid|race|drift|finish`.

## Build dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts  # Node 22+; writes out/dossier.json, copies game/ + screenshots/
node test.mjs                                        # local logic tests (16 checks, full simulated race)
```

## Screenshots

![Grid start](screenshots/1-grid-start.jpg)
![Racing for the item boxes](screenshots/2-item-boxes.jpg)
![Drift boost](screenshots/3-drift-boost.jpg)
![Finish first](screenshots/4-finish.jpg)

MIT licensed. Original game, art, sounds and names.

## Code layout

- `game/index.html` — page, title/how/pause/results overlays, touch pedals
- `game/css/kart.css` — page, overlays, buttons, touch controls
- `game/js/config.js` — constants, racer roster, item table, helpers
- `game/js/world.js` — track building, race simulation, AI, items, laps, positions (no DOM)
- `game/js/audio.js` — synthesized engine, effects and music (WebAudio)
- `game/js/input.js` — keyboard + mouse/touch input
- `game/js/render.js` — pseudo-3D canvas renderer, vector karts/scenery, HUD, minimap
- `game/js/main.js` — boot, state machine, fixed-step loop, `?shot=` staging
- `main.ts` — dossier builder (vendored make.fun library in `vendor/`)
- `test.mjs` — Node logic tests driving `world.js` through a full race
