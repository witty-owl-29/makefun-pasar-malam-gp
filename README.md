[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/witty-owl-29/makefun-pasar-malam-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/witty-owl-29/makefun-pasar-malam-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

# PASAR MALAM GP — 2 Tracks · 3 Modes · 4 Karts · 8 Racers · 6 Items · 1 Shortcut

A dusk kart racer through an Indonesian night market, built for make.fun's
[best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600) bounty.
Pick a track, a mode and a garage kart in the menu, then race past glowing
warung stalls, lantern spans and fireworks — and decide whether the narrow
**JALAN PINTAS** alley between the stalls is worth the crates.

## How to play

Open `game/index.html` in a desktop browser (fully offline, Three.js vendored).
Choose track / mode / kart in the menu, then press Enter.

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

- **2 tracks** — **Pasar Malam** (warung stalls, LED ferris wheel, crowd
  behind bamboo fences) and **Dermaga Senja** (a tighter harbour loop with
  a striped lighthouse and rotating beam, lantern fishing boats, piers and
  dusk water). Both share the JALAN PINTAS shortcut alley.
- **3 modes** — **Grand Prix** (3 laps, 8 racers, live position),
  **Time Trial** (solo against a translucent ghost of your best lap),
  **Battle Balon** (every kart carries 3 balloons; pop 6 rival balloons
  with items before the 2:30 clock runs out).
- **4 garage karts** with stat bars that really change the physics —
  Merah Petir (balanced), Biru Samudra (top speed), Kuning Sate
  (acceleration), Hijau Bambu (handling). Speed sets top speed, accel sets
  launch, handling sets steering rate and grip.
- **8 racers** in Grand Prix and Battle — you against 7 AI drivers with
  distinct colours, racing lines, corner braking and mild rubber-banding.
- **6 items** from floating lantern item boxes (they respawn):
  - 🌶 **Cabai Turbo** — chilli boost with exhaust flames
  - ☂ **Payung Shield** — thin umbrella dome that blocks spins and pops
  - 🛢 **Minyak** — oil slick dropped behind you; rivals spin out
  - 🧨 **Petasan Roket** — firework rocket that homes to the kart ahead
  - 🧲 **Ketupat Magnet** — orbiting ketupat that pulls the next item box
    to you from far away
  - 💨 **Sambal Asap** — chilli-smoke cloud that slows and wobbles rivals
    who drive through it
- **1 shortcut** — the JALAN PINTAS alley cuts the west bend between warung
  stalls, with a painted wooden sign, glowing chevrons on the asphalt and
  a dashed line on the minimap. It is narrow and stacked with crates.
- Dusk scene: striped warung canopies with painted signs (SATE, NASI
  GORENG, MARTABAK, IKAN BAKAR…), cooking smoke, bunting, paper lanterns
  and bulbs on sagging black cables, fireworks, palms and banyans,
  gerobak carts, wet-asphalt light streaks, rounded green mountains.
- Instrument HUD: lap/position, race clock, item slot, minimap with the
  shortcut dashed in gold, and a real analog speedometer — chrome bezel,
  0–180 km/h dial with red zone, spring-damped needle and a digital km/h
  window, all driven by the kart's actual speed. A live rival tower shows
  the nearest kart ahead, the player and the nearest kart behind by name
  and position, each with its real time gap — centreline distance between
  the karts divided by the trailing kart's current pace.
- Synthesized WebAudio: engine, countdown, pickup, boost, rocket, fanfare.

## Project layout

- `game/index.html` + `game/style.css` — page, HUD, menu and garage
- `game/src/main.js` — race director: selection, physics, AI, modes, ghost,
  battle balloons, cameras, screenshot scenes
- `game/src/track.js` — both circuits, warung stalls, ferris wheel,
  lighthouse, boats, crowd, shortcut alley
- `game/src/karts.js` — garage kart types, the 8 detailed karts, balloons
- `game/src/items.js` — lantern item boxes, oil, rockets, smoke, magnet
- `game/src/hud.js` — mode-aware HUD and minimap with dashed shortcut
- `game/src/audio.js` — synthesized sound effects
- `game/vendor/` — vendored Three.js
- `screenshots/` — 4 renders of the game (`?scene=cover|shortcut|dermaga|finish`)
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via `vendor/makefun-game.ts`

## License

MIT — see `LICENSE`.
