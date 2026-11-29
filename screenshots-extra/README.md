# screenshots-extra — the four renders the kit's 4-image cap leaves out

Two are real renders of the same shared replay (`?shot=` in
`game/src/shots.js`) as the four in `screenshots/` — one bout, six stills.
Two are real renders of the menu screens (`?screen=` in `game/src/main.js`).

- `neutral.png` — opening face-off, both idle, full bars (frame 3)
- `stage2.png` — Sluice Gates at night, the salt-spark geyser erupting,
  Squall caught in it at 29 HP (frame 462)
- `select.png` — character select: both portraits, three-move lists with
  keys, FIGHT! and CONTROLS buttons, Cinder picked for P1
- `victory.png` — victory screen: CINDER WINS THE DUEL 2–0, K.O. — FURNACE
  SLAM, with REMATCH (R) and SELECT (B) buttons

The competition allows 3 or 4 screenshots, so `screenshots/` ships
1-lob, 2-clash, 3-slam, 4-ko (bout order: lob 109, clash 203, slam 270,
ko 648). To swap one of these in, copy it over the
shot it replaces (keeping the 1-/2-/3-/4- name) and re-run the build.
Eight renders in all: four ship, four extra.
