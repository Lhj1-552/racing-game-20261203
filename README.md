# Ember Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Lhj1-552/racing-game-20261203/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Lhj1-552/racing-game-20261203/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down arcade racer built for make.fun's [best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000): two original tracks, three cars that drive differently, five rivals, three laps, and a field that stays close to the flag.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and visit http://localhost:8080). No network, no build step, no files outside `game/`.

- **Pick a track:** Ember Loop (club circuit, chicane + hairpin) or Harbor Sprint (waterfront straights + S-curve).
- **Pick a car:** Foxfire GT (balanced), Tide Runner (fastest on the straights), Ash Falcon (grips hardest in the corners).
- **Drive:** Arrows / WASD to steer and accelerate, Space to drift, R to reset to the track, P to pause, M to mute.
- **Race:** 3-2-1-GO lights, 6-car grid, 3 laps. Lap counter, live position, lap times, speedometer, minimap and standings are all on screen. Drift smoke, brake marks, wall sparks and off-road slowdown are in the world; the engine note is synthesised live with WebAudio.

The AI follows the racing line, brakes for corners, and rubber-bands to the player so the field stays close for the whole race.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `game/index.html` + `game/styles.css` — the page.
- `game/src/` — one job per file: `config.js` (cars, tracks, tuning), `tracks.js` (spline geometry), `cars.js` (physics), `ai.js` (rival drivers + rubber band), `race.js` (grid, laps, timing, finish), `render.js` (track art, cars, HUD, minimap), `audio.js` (synthesised engine/skid/beeps), `input.js` (keyboard + mouse), `shots.js` (deterministic staged scenes for screenshots), `main.js` (loop + screens).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — real renders of the game's own code.

## License

MIT — see `LICENSE`.
