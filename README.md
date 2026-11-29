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

Controls — Cinder: WASD to move, F shovel sweep, G cinder lob, H furnace slam.
Squall: arrow keys to move, comma ribbon cut, period gust dash, slash updraft.
Hold back to block (20% chip). Throw at close range. Click the drifting salt
spark to call a geyser on the marked spot — it hurts whoever stands there,
clicker included.

Play it: open `game/index.html` in desktop Chrome (no network, no build step).
Screenshots in `screenshots/` are real renders of this build. `main.ts` hands
the game in: it copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.

## Source outline

- `game/index.html` — page shell, fixed 1280x720 canvas, single classic script
- `game/game.js` — fixed-timestep loop, input, fighters, moves, hitboxes, rounds
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir,
  writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — kit library, copied unchanged
