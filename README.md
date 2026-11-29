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
updraft, semicolon throw. Hold back to block (20% chip). N switches stage
(Dusk Flat / Sluice Gates, on the title card or mid-match); clicking the
drifting salt spark marks its spot for a geyser. Best of three rounds,
100 HP, 60-second clock. When both players throw a heavy at nearly the same
moment the attacks clash: 12 frozen frames, a white flash, no damage either way.
Consecutive hits within 45 frames build a combo counter in the HUD.

Play it: open `game/index.html` in desktop Chrome (no network, no build step).
Verified in the headless Chromium shell (Playwright `chromium_headless_shell`)
over local HTTP: real CDP keyboard input drives both players through a full
bout to the win screen, and `?selftest=1` exercises movement, all six moves,
blocking, round end and the win screen. The same live run also triggers a
clash with real key presses, fires the salt-spark geyser with a real mouse
click, visits the second stage with N, and watches the combo counter reach x2. The desktop Chrome binary on this
machine refuses to launch from the shell (Hatch WebGL domain policy), so no
desktop-Chrome run was possible here; the headless-shell run above is the
verification that stands.
Screenshots in `screenshots/` are real renders of this build. `main.ts` hands
the game in: it copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library. The kit allows 3 or
4 screenshots, so four ship: lob (cover), clash, slam, ko — pause frames of
one shared replay (`?shot=` in `game/src/shots.js`), one bout, so Cinder's
health falls 100 → 88 → 72 across the set while Squall's ribbon cut connects
in the lob frame and the geyser takes Squall 44 → 29 before the finish. The
same replay also shoots the two frames the cap leaves out, kept in
`screenshots-extra/`: neutral (opening face-off) and stage2 (the Sluice Gates
arena with the salt-spark geyser erupting). Six renders, one bout.
The stills hold the clock at 60 — staging for the screenshots; the live
game clock ticks down normally during play.

## Source outline

- `game/index.html` — page shell, fixed 1280x720 canvas, classic scripts in load order
- `game/src/move-table.js` — MoveTable: the six moves as data (key, range, damage, startup/active/recovery frames) + universal combat numbers
- `game/src/input.js` — InputSystem: one held/pressed key set fed by the keyboard or by the screenshot replay
- `game/src/audio.js` — SoundSynth: WebAudio synth patches (hit thud, block clink, KO boom, lob whoosh, updraft whistle), no audio files
- `game/src/fighters.js` — Fighter: body, state machine (idle/walk/attack/hitstun/blockstun/launched/down), throw, blocking with chip damage; Hitbox: front-edge + range reach test
- `game/src/clash.js` — ClashSystem: two heavy attacks (Furnace Slam, Updraft) whose active frames start within 6 frames of each other clash instead of landing — both fighters freeze for 12 frames in a white flash, neither takes damage
- `game/src/spark.js` — SaltSpark: a glowing spark drifts the arena on a fixed path; clicking it marks the spot, a telegraph ring burns for 20 frames, then a salt geyser erupts for 15 damage to whoever stands on the mark, clicker included
- `game/src/render.js` — StageRenderer: dusk salt-flat stage plus a second arena (Sluice Gates at night), canvas-path fighters (wide low Cinder, tall narrow Squall), hit-reaction poses (flinch, launched arc, blockstun guard), water-film reflections, attack VFX arcs drawn to exactly each move's hitbox length, segmented iron pressure-gauge health bars, timer + 2 round pips per side, combo counters, title / round / KO / win overlays
- `game/src/rounds.js` — RoundManager: intro, 60-second clock, KO/timeout, slow-motion knockdown, round pips, best-of-three match end (2 pips per side)
- `game/src/shots.js` — ShotReplay: `?shot=` runs a seeded fixed-timestep replay of a scripted exchange and holds one frame (neutral, lob, slam, clash, stage2, ko — one bout, six stills)
- `game/src/main.js` — SaltworkGame: fixed 60 fps loop, projectiles (lobbed ember), particles, screen shake + white flash, title/fight/win states, stage toggle (N), combo tracking, `?selftest=` headless play-test (24 checks: movement, all six moves, blocking, throw, clash, geyser, stage switch, combo, hit reactions, round end, win screen)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir, verifies the caps, writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — kit library, copied unchanged
