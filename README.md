# Turbo Kart GP — Make the best kart racer game

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zxl17608942038-debug/kart-racer-makefun/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zxl17608942038-debug/kart-racer-makefun/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete top-down kart racer in plain HTML5 canvas — no build step, no
libraries, no network. You plus **7 named AI rivals** race **3 laps** of the
Sunnyvale Circuit: a spline-built track with red/white curbs, a grandstand
full of fans, pit tents, tire walls and glowing boost pads.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` statically).

- **↑ / W** accelerate · **↓ / S** brake & reverse · **← → / A D** steer
- **SPACE** (hold while steering) — **drift**: slide sideways trailing smoke
  to charge the meter, release to fire a **drift boost**
- Drive over the **cyan chevron pads** for an instant boost with flames
- **Grass is slow** — keep it on the asphalt, cut the apex, not the infield
- **P / Esc** pause · **R** restart · **M** mute · **Enter** rematch
- On-screen **touch buttons** (steer / gas / brake / DRIFT) work on mobile

The HUD shows your position, lap, race clock, best/last lap, live standings,
a minimap with every kart, and a speedometer. Finish on the podium to see the
trophy, confetti and the full final classification.

## What's inside

- `game/track.js` — Catmull-Rom circuit, curbs, scenery, boost pads
- `game/kart-physics.js` — arcade handling, grip/drift model, particles
- `game/ai-racers.js` — the 7 rivals, lap counting, live standings
- `game/render.js` — kart & driver drawing, smoke/flame/confetti layers
- `game/hud.js` — HUD panels, minimap, countdown lights, podium screen
- `game/audio.js` — synthesized WebAudio engine, beeps, whoosh, fanfare
- `game/shots.js` — deterministic `?shot=start|race|drift|finish` poses
- `game/main.js` — game loop, input, camera, race state machine

All sound is synthesized with WebAudio; every visual is drawn in code.

<sub>Entered on [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)</sub>
