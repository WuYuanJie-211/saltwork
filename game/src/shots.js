// SALTWORK — screenshot replay. `?shot=<name>` runs ONE seeded,
// fixed-timestep replay of a scripted bout through the same InputSystem
// the keyboard uses, pauses on a chosen frame, and holds it so a plain
// browser screenshot captures that exact moment. Every shot is a real
// render of the real build — and every shot is a moment of the SAME bout,
// so the four stills read as one continuous exchange.
//
// The bout: Cinder lobs from the opening face-off (Squall stands on the
// landing spot, 88 HP), both fighters walk in, then four Furnace Slams
// walk Squall down the flat — 66, 44, 22, K.O. — with both fighters
// closing the distance between slams. Pause frames:
//   neutral 3 — opening face-off, both idle, full bars
//   lob 59 — the frame the ember lands and the fire patch ignites
//   slam 122 — two frames after the first slam connects (flash, lean,
//     knockback, sparks and shockwave all live)
//   ko 405 — round-end banner up, loser down, dust plume settled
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
      if (frame === 5) return ['KeyG'];          // Cinder lobs
      if (frame === 97 || frame === 177 || frame === 257 || frame === 337) return ['KeyH'];
      // Walk in after the lob recovers: the opening gap is 180px and a
      // slam only reaches 60, so the pair must close before slam 1.
      if (frame >= 73 && frame <= 95) return ['KeyD', 'ArrowLeft'];
      if ((frame >= 146 && frame <= 175) || (frame >= 226 && frame <= 255) || (frame >= 306 && frame <= 335)) {
        // 30 frames of both fighters walking in: each slam knocks Squall
        // 40px back, so the pair must close ~70px before the next slam
        // is in range again.
        return ['KeyD', 'ArrowLeft'];             // close the distance
      }
      return [];
    },
  };

  static SHOTS = {
    neutral: { frame: 3 },
    lob: { frame: 59 },
    slam: { frame: 122 },
    ko: { frame: 405 },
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
