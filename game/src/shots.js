// SALTWORK — screenshot replay. `?shot=<name>` runs a seeded, fixed-timestep
// replay of a scripted exchange through the same InputSystem the keyboard
// uses, pauses on a chosen frame, and holds it so a plain browser screenshot
// captures that exact moment. Every shot is a real render of the real build.
class ShotReplay {
  // Each shot: the frame to pause on, starting positions / HP, and a function
  // mapping a frame number to the keys held on that frame.
  static SHOTS = {
    neutral: {
      frame: 90,
      setup(game) {
        game.p1.reset(430, 1);
        game.p2.reset(850, -1);
      },
      at(frame) {
        // Both walk toward each other, then stand spaced apart mid-stage.
        if (frame < 25) return ['KeyD', 'ArrowLeft'];
        return [];
      },
    },
    lob: {
      frame: 42,
      setup(game) {
        game.p1.reset(420, 1);
        game.p2.reset(660, -1);
      },
      at(frame) {
        // Cinder lobs at frame 5; the ember is mid-flight at the pause.
        if (frame === 5) return ['KeyG'];
        return [];
      },
    },
    slam: {
      frame: 33,
      setup(game) {
        game.p1.reset(520, 1);
        game.p2.reset(600, -1);
      },
      at(frame) {
        // Cinder slams at frame 5; startup ends frame 27, the shockwave
        // ring, white flash and screen shake are all live at the pause.
        if (frame === 5) return ['KeyH'];
        return [];
      },
    },
    ko: {
      frame: 130,
      setup(game) {
        game.p1.reset(520, 1);
        game.p2.reset(600, -1);
        game.p2.hp = 18;   // one slam (22 dmg) ends the round
      },
      at(frame) {
        if (frame === 5) return ['KeyH'];
        return [];
      },
    },
  };

  // Run the replay synchronously to the pause frame and render once.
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
    shot.setup(game);
    game.input.attachScript(shot);
    for (let f = 0; f < shot.frame; f++) game.step();
    game.renderer.render(game);
    document.title = `SALTWORK — shot ${name} frame ${shot.frame}`;
    return name;
  }
}
