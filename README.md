# SALTWORK — a two-player fighting game

[![best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200/)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/WuYuanJie-211/saltwork/rank.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200/)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/WuYuanJie-211/saltwork/reward.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200/)

A two-player fighting game on a cracked salt flat at dusk — a make.fun entry for
[best-two-player-fighting-game-20261129-1200](https://make.fun/c/best-two-player-fighting-game-20261129-1200/).
Bounty page: https://make.fun/bounty/best-two-player-fighting-game-20261129-1200

Two rival weather-workers meet at the drain: Cinder, the squat furnace-keeper
with a coal shovel, against Squall, the tall kite-runner with a ribbon-blade of
torn sailcloth. Ember orange + brass vs sea teal + chalk white, on a desaturated
ivory and graphite stage. Best of three rounds, 100 HP, 60-second clock.

Controls — Cinder: WASD to move, F shovel sweep, G cinder lob, H furnace slam,
R throw. Squall: arrow keys to move, comma ribbon cut, period gust dash, slash
updraft, semicolon throw. Hold back to block (20% chip). Best of three rounds,
100 HP, 60-second clock.

Play it: open `game/index.html` in desktop Chrome (no network, no build step).
Verified in the headless Chromium shell (Playwright `chromium_headless_shell`)
over local HTTP: real CDP keyboard input drives both players through a full
bout to the win screen, and `?selftest=1` exercises movement, all six moves,
blocking, round end and the win screen. The desktop Chrome binary on this
machine refuses to launch from the shell (Hatch WebGL domain policy), so no
desktop-Chrome run was possible here; the headless-shell run above is the
verification that stands.
Screenshots in `screenshots/` are real renders of this build. `main.ts` hands
the game in: it copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library. The four screenshots
are pause frames of one shared replay (`?shot=` in `game/src/shots.js`):
neutral, lob, slam, ko — one bout, so Cinder's health falls 100 → 88 → 72
across the set while Squall's ribbon cut connects in the lob frame.
The stills hold the clock at 60 — staging for the screenshots; the live
game clock ticks down normally during play.

## Source outline

- `game/index.html` — page shell, fixed 1280x720 canvas, classic scripts in load order
- `game/src/move-table.js` — MoveTable: the six moves as data (key, range, damage, startup/active/recovery frames) + universal combat numbers
- `game/src/input.js` — InputSystem: one held/pressed key set fed by the keyboard or by the screenshot replay
- `game/src/audio.js` — SoundSynth: WebAudio synth patches (hit thud, block clink, KO boom, lob whoosh, updraft whistle), no audio files
- `game/src/fighters.js` — Fighter: body, state machine (idle/walk/attack/hitstun/blockstun/launched/down), throw, blocking with chip damage; Hitbox: front-edge + range reach test
- `game/src/render.js` — StageRenderer: dusk salt-flat stage, canvas-path fighters (wide low Cinder, tall narrow Squall), water-film reflections, attack VFX arcs drawn to exactly each move's hitbox length, segmented iron pressure-gauge health bars, timer + round pips, title / round / KO / win overlays
- `game/src/rounds.js` — RoundManager: intro, 60-second clock, KO/timeout, slow-motion knockdown, round pips, best-of-three match end
- `game/src/shots.js` — ShotReplay: `?shot=` runs a seeded fixed-timestep replay of a scripted exchange and holds one frame (neutral, lob, slam, ko)
- `game/src/main.js` — SaltworkGame: fixed 60 fps loop, projectiles (lobbed ember), particles, screen shake + white flash, title/fight/win states, `?selftest=` headless play-test
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir, verifies the caps, writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — kit library, copied unchanged
