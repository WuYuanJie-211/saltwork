// SALTWORK — screenshot replay. `?shot=<name>` runs ONE seeded,
// fixed-timestep replay of a scripted bout through the same InputSystem
// the keyboard uses, pauses on a chosen frame, and holds it so a plain
// browser screenshot captures that exact moment. Every shot is a real
// render of the real build — and every shot is a moment of the SAME bout,
// so the six stills read as one continuous exchange.
//
// The bout: Cinder lobs from the opening face-off and the ember catches
// Squall on the landing spot (88 HP). Squall answers before the first
// slam: he closes in once his hitstun clears, lands two Ribbon Cuts
// (Cinder 94, then 88 — the second crescent is live in the lob frame),
// then a Gust Dash and one more cut (78, then 72). Then the heavies meet:
// Cinder slams as Squall updrafts, and the two attacks clash — no damage,
// both fighters frozen in the flash. Only then do the Furnace Slams walk
// Squall down the flat — 66, 44, then the geyser takes him to 29, then
// 7, K.O. — with both fighters closing the distance between slams. Midway the bout switches to the second
// arena, the sluice gates at night, where a clicked salt spark erupts
// into a geyser, and switches back to the dusk flat for the finish.
// Pause frames:
//   neutral 3 — opening face-off, both idle, full bars
//   lob 109 — fire patch still burning, Squall's second ribbon crescent
//     connecting on Cinder (Cinder 88, Squall 88), x2 combo showing
//   clash 203 — two frames into the 12-frame clash freeze (white flash,
//     CLASH! banner, both fighters frozen mid-heavy, no damage)
//   slam 270 — two frames after the first slam connects (flash, lean,
//     60px knockback, sparks and shockwave all live; Cinder 72, Squall 66)
//   stage2 462 — sluice gates at night, the salt-spark geyser plume up
//   ko 648 — round-end banner up, loser down, dust plume settled
// The round clock is held at the opening 60 for stills: the six pauses
// sit at different bout times, and a still that shows 59 in one frame
// and 60 in another reads as six different matches. Live play is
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
      // Clash: Cinder slams at 178, Squall updrafts 6 frames later, so
      // both heavies' active frames start on frame 201 — they clash
      // instead of landing. The freeze runs 201-212, shot at 203.
      if (frame === 178) return ['KeyH'];
      if (frame === 184) return ['Slash'];
      // First connecting slam, after both fighters recover from the clash.
      if (frame === 245) return ['KeyH'];
      // Switch to the second arena for the geyser shot, then walk in.
      if (frame === 290) return ['KeyN'];
      if (frame >= 300 && frame <= 329) return ['KeyD', 'ArrowLeft'];
      if (frame === 350) return ['KeyH'];        // Furnace Slam 2: Squall 66 -> 44
      // Only Squall walks toward the spark as it drifts left: Cinder
      // holds his ground, so the geyser catches Squall alone — the
      // hazard is positional, not a perk, and the shot keeps one
      // fighter clear of the plume.
      if (frame >= 400 && frame <= 429) return ['ArrowLeft'];
      // Back to the dusk flat for the finish.
      if (frame === 480) return ['KeyN'];
      if (frame === 500) return ['KeyH'];        // Furnace Slam 3
      if (frame >= 540 && frame <= 569) return ['KeyD', 'ArrowLeft'];
      if (frame === 580) return ['KeyH'];        // Furnace Slam 4: K.O.
      return [];
    },
    // The scripted spark click, in the same frame numbers as at(): at
    // frame 430 the spark is at (552, 462), right where the fighters
    // closed to after the second slam. The mark burns 430-449, the
    // geyser erupts at 449, the stage-2 shot catches the plume at 462.
    clickAt(frame) {
      if (frame === 430) return [552, 462];
      return null;
    },
  };

  static SHOTS = {
    neutral: { frame: 3 },
    lob: { frame: 109 },
    slam: { frame: 270 },
    clash: { frame: 203 },
    stage2: { frame: 462 },
    ko: { frame: 648 },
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
    game.rounds.framesLeft = COMBAT.roundSeconds * 60; // held clock: 60 in all six stills
    game.renderer.render(game);
    document.title = `SALTWORK — shot ${name} frame ${shot.frame}`;
    return name;
  }
}
