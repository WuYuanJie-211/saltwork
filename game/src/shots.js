// SALTWORK — screenshot replay. `?shot=<name>` runs ONE seeded,
// fixed-timestep replay of a scripted bout through the same InputSystem
// the keyboard uses, pauses on a chosen frame, and holds it so a plain
// browser screenshot captures that exact moment. Every shot is a real
// render of the real build — and every shot is a moment of the SAME bout,
// so the four stills read as one continuous exchange.
//
// The bout: Cinder lobs from the opening face-off and the ember catches
// Squall on the landing spot (88 HP). Squall answers before the first
// slam: he closes in once his hitstun clears, lands two Ribbon Cuts
// (Cinder 94, then 88 — the second crescent is live in the lob frame),
// then a Gust Dash and one more cut (78, then 72). Only then do the
// Furnace Slams walk Squall down the flat — 66, 44, 22, K.O. — with both
// fighters closing the distance between slams. Pause frames:
//   neutral 3 — opening face-off, both idle, full bars
//   lob 109 — fire patch still burning, Squall's second ribbon crescent
//     connecting on Cinder (Cinder 88, Squall 88)
//   slam 203 — two frames after the first slam connects (flash, lean,
//     knockback, sparks and shockwave all live; Cinder 72, Squall 66)
//   ko 486 — round-end banner up, loser down, dust plume settled
// The round clock is held at the opening 60 for stills: the four pauses
// sit at different bout times, and a still that shows 59 in one frame
// and 60 in another reads as four different matches. Live play is
// untouched — only the ?shot= path holds the clock.
class ShotReplay {
  static MATCH = {
    setup(game) {
      game.p1.reset(460, 1);
      game.p2.reset(640, -1);
    },
    at(frame) {
      if (frame === 5) return ['KeyG'];          // Cinder lobs; lands on Squall at ~58
      // Both fighters close in after the lob: Squall's hitstun clears
      // around frame 75, Cinder's lob recovers around 72, so the pair
      // only really travel from the low 70s. Cinder stepping right as
      // well as Squall stepping left is what puts the second cut in
      // range — Squall's walk alone leaves him a few pixels short.
      if (frame >= 60 && frame <= 72) return ['ArrowLeft'];
      if (frame >= 73 && frame <= 81) return ['KeyD', 'ArrowLeft'];
      if (frame === 82) return ['Comma'];        // Ribbon Cut 1: Cinder 94
      if (frame === 100) return ['Comma'];       // Ribbon Cut 2: Cinder 88, crescent live at frame 109
      if (frame === 120) return ['Period'];      // Gust Dash: Cinder 78
      if (frame === 152) return ['Comma'];       // Ribbon Cut 3: Cinder 72
      if (frame === 178 || frame === 258 || frame === 338 || frame === 418) return ['KeyH'];
      // Walk in after each slam: a slam shoves Squall 40px back, so the
      // pair must close again before the next slam is in range.
      if ((frame >= 227 && frame <= 256) || (frame >= 307 && frame <= 336) || (frame >= 387 && frame <= 416)) {
        return ['KeyD', 'ArrowLeft'];             // close the distance
      }
      return [];
    },
  };

  static SHOTS = {
    neutral: { frame: 3 },
    lob: { frame: 109 },
    slam: { frame: 203 },
    ko: { frame: 486 },
  };

  // Run the shared replay synchronously to the pause frame and render once.
  // Returns the shot name, or null when no ?shot= was given.
  static run(game) {
    const params = new URLSearchParams(window.location.search);
    const name = params.get('shot');
    if (!name || !ShotReplay.SHOTS[name]) return null;
    const shot = ShotReplay.SHOTS[name];
    game.state = 'fight';
    game.rounds.startMatch();
    game.rounds.phase = 'fight';   // skip the intro card for gameplay shots
    game.rounds.phaseFrames = 0;
    ShotReplay.MATCH.setup(game);
    game.input.attachScript(ShotReplay.MATCH);
    for (let f = 0; f < shot.frame; f++) game.step();
    game.rounds.framesLeft = COMBAT.roundSeconds * 60; // held clock: 60 in all four stills
    game.renderer.render(game);
    document.title = `SALTWORK — shot ${name} frame ${shot.frame}`;
    return name;
  }
}
