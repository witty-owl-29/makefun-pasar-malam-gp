[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/witty-owl-29/makefun-pasar-malam-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/witty-owl-29/makefun-pasar-malam-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

# PASAR MALAM GP — 8 Racers · 3 Laps · 4 Items · 1 Shortcut

A dusk kart racer through an Indonesian night market, built for make.fun's
[best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600) bounty.
You start last on an 8-kart grid under the FINISH gantry, race 3 laps past
warung stalls, string lights and a ferris wheel, grab item boxes, and decide
whether the narrow **JALAN PINTAS** alley between the stalls is worth the crates.

## How to play

Open `game/index.html` in a desktop browser (fully offline, Three.js vendored).

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Accelerate, brake/reverse, steer |
| Shift | Drift — release after charging for a drift boost |
| Space | Use held item |
| R | Respawn at the last checkpoint |
| P | Pause |
| M | Mute |
| Enter | Start / restart |

## What's in the race

- **8 racers** — you (red kart) against 7 AI drivers with distinct colours,
  racing lines, corner braking and mild rubber-banding. Live position 1–8.
- **3 laps** — checkpoint sectors around the circuit, lap counter, race clock,
  best-lap tracking, wrong-way warning, respawn, finish classification.
- **4 items** from floating item boxes (they respawn):
  - 🌶 **Cabai Turbo** — chilli boost with exhaust flames
  - ☂ **Payung Shield** — umbrella bubble that blocks spins
  - 🛢 **Minyak** — oil slick dropped behind you; rivals spin out
  - 🧨 **Petasan Roket** — firework rocket that homes to the kart ahead
- **1 shortcut** — the JALAN PINTAS alley cuts the west bend between warung
  stalls; it is narrow and stacked with crates, so it rewards a clean line.
- Dusk pasar malam scene: striped warung canopies with painted signs
  (SATE, ES TEH, JAGUNG, MARTABAK, KOPI…), lanterns, string lights, a turning
  ferris wheel, lamp posts, tire stacks, houses and rounded green mountains.
- Synthesized WebAudio: engine, countdown, pickup, boost, rocket, fanfare.

## Project layout

- `game/index.html` + `game/style.css` — page, HUD and menu
- `game/src/main.js` — race director: physics, AI, laps, cameras, scenes
- `game/src/track.js` — circuit, warung stalls, ferris wheel, shortcut alley
- `game/src/karts.js` — the 8 detailed karts and helmeted drivers
- `game/src/items.js` — item boxes, oil slicks, petasan rockets
- `game/src/hud.js` — lap/position/item HUD and minimap
- `game/src/audio.js` — synthesized sound effects
- `game/vendor/` — vendored Three.js
- `screenshots/` — 4 renders of the game (`?scene=cover|shortcut|items|finish`)
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via `vendor/makefun-game.ts`

## License

MIT — see `LICENSE`.
