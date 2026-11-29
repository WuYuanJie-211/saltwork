// SALTWORK — main loop. Fixed 60 fps timestep, one Game object owning the
// two fighters, projectiles, particles, round manager and renderer.
class SaltworkGame {
  constructor() {
    const canvas = document.getElementById('game');
    this.canvas = canvas;
    this.input = new InputSystem();
    this.sound = new SoundSynth();
    this.renderer = new StageRenderer(canvas);
    this.p1 = new Fighter('cinder', 'CINDER', 380, 1, {
      main: '#4a4f55', dark: '#2b2e33', trim: '#d8a24a', light: '#ff7a1a',
    });
    this.p2 = new Fighter('squall', 'SQUALL', 900, -1, {
      main: '#2e7f7a', dark: '#1e4f4c', trim: '#2ec4b6', light: '#f4f1e6',
    });
    this.rounds = new RoundManager(this);
    this.projectiles = [];
    this.particles = [];
    this.clash = new ClashSystem(this);
    this.spark = new SaltSpark(this);
    this.stage = 0;            // 0 = Dusk Flat, 1 = Sluice Gates (KeyN toggles)
    this.combo = {
      cinder: { count: 0, lastHit: -9999 },
      squall: { count: 0, lastHit: -9999 },
    };
    this.comboWindow = 45;     // frames between hits to keep a combo alive
    this.state = 'title';        // title | fight | win
    this.flash = 0;
    this.shake = 0;
    this.blinkFrames = 0;
    this.blinkOn = true;
    this.frameCount = 0;
    this.input.onFirstGesture = () => this.sound.unlock();
    canvas.addEventListener('click', (e) => {
      this.sound.unlock();
      if (this.state === 'title') { this.startMatch(); return; }
      if (this.state === 'fight') {
        // A click on the drifting salt spark marks its spot for a geyser.
        // Canvas pixels map back to the 1280x720 design space.
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * 1280 / rect.width;
        const y = (e.clientY - rect.top) * 720 / rect.height;
        this.spark.tryClick(x, y);
      }
    });
  }

  // A round or match starting over clears the depth systems too: combos,
  // clash records, the spark and any live geyser mark.
  resetDepthState() {
    this.clash.clear();
    this.spark.reset();
    this.combo.cinder.count = 0; this.combo.cinder.lastHit = -9999;
    this.combo.squall.count = 0; this.combo.squall.lastHit = -9999;
  }

  get blink() { return this.blinkOn; }

  startMatch() {
    this.state = 'fight';
    this.rounds.startMatch();
  }

  // Key maps per fighter, read by Fighter.update.
  keysFor(fighter) {
    if (fighter.id === 'cinder') {
      return { left: 'KeyA', right: 'KeyD', jump: 'KeyW' };
    }
    return { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp' };
  }

  onAttackStart(fighter, move) {
    if (ClashSystem.isHeavy(move)) this.clash.noteHeavyStart(fighter, move);
    if (move.id === 'lob') this.sound.lob();
    if (move.id === 'updraft') this.sound.updraft();
    if (move.id === 'sweep') {
      this.spawnSparks(fighter.frontX() + fighter.facing * 30, GROUND_Y - 6, '#ddd3ba', 8);
    }
  }

  // Combo bookkeeping, shared by melee hits and the lob: an unblocked hit
  // extends the attacker's combo when it lands within the window, and
  // being hit breaks the victim's combo. Blocked chip never builds one.
  noteHit(attacker, defender, result) {
    if (result.blocked) return;
    const c = this.combo[attacker.id];
    c.count = (this.frameCount - c.lastHit <= this.comboWindow) ? c.count + 1 : 1;
    c.lastHit = this.frameCount;
    this.combo[defender.id].count = 0;
    this.combo[defender.id].lastHit = -9999;
  }

  // Resolve a melee / dash / throw hit against the defender.
  resolveHit(attacker, defender, move) {
    const result = defender.takeHit(move, attacker, this);
    this.noteHit(attacker, defender, result);
    if (move.id === 'slam') {
      this.flash = 0.35;
      this.shake = 16;
      // Twelve gold sparks burst off the defender's chest on a slam.
      this.spawnSparks(defender.x, defender.y - defender.height * 0.6, '#ffd23f', 12);
    } else if (move.id === 'updraft') {
      this.shake = 6;
    } else {
      this.shake = Math.max(this.shake, 4);
    }
    if (defender.hp <= 0) {
      this.rounds.endRound(attacker, move.id === 'slam' ? 'K.O. — FURNACE SLAM' : 'K.O.');
    }
    return result;
  }

  spawnLob(fighter) {
    const startX = fighter.frontX();
    const landX = fighter.x + fighter.facing * MOVE_TABLE.cinder.lob.range;
    this.projectiles.push({
      kind: 'lob', from: fighter,
      x: startX, y: fighter.y - 110,
      startX, startY: fighter.y - 110,
      landX, landY: GROUND_Y,
      t: 0, duration: 36, landed: false, life: 0,
      trail: [],
    });
  }

  spawnSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 7,
        vy: -Math.random() * 5 - 1,
        life: 22, maxLife: 22,
        size: 3 + Math.random() * 4,
        color,
      });
    }
  }

  // Dust plume for a KO: salt kicked up around the fallen fighter. The
  // puffs are pre-spread across the ground because the round-end freeze
  // holds particles still, so the burst must already read as a plume.
  // Soft dark ellipses at low opacity: pale dust vanishes against the
  // pale salt, and the old grey squares read as debris.
  spawnDust(x, y) {
    const colors = ['#6b6252', '#57503f', '#7a7261', '#4e483a'];
    for (let i = 0; i < 20; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 150,
        y: y - Math.random() * 40,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -Math.random() * 1.2,
        life: 45, maxLife: 45,
        size: 10 + Math.random() * 9,
        color: colors[i % colors.length],
        shape: 'ellipse',
        alpha: 0.15,
      });
    }
  }

  updateProjectiles() {
    for (const pr of this.projectiles) {
      pr.life++;
      if (!pr.landed) {
        pr.t++;
        const k = Math.min(1, pr.t / pr.duration);
        pr.x = pr.startX + (pr.landX - pr.startX) * k;
        pr.y = pr.startY + (pr.landY - pr.startY) * k - Math.sin(k * Math.PI) * 130;
        pr.trail.push([pr.x, pr.y]);
        if (pr.trail.length > 14) pr.trail.shift();
        if (k >= 1) {
          pr.landed = true;
          pr.life = 0;
          const opp = pr.from === this.p1 ? this.p2 : this.p1;
          if (Math.abs(opp.x - pr.landX) < 48 && opp.y > GROUND_Y - 180) {
            const move = MOVE_TABLE.cinder.lob;
            const result = opp.takeHit(move, pr.from, this);
            this.noteHit(pr.from, opp, result);
            if (opp.hp <= 0) this.rounds.endRound(pr.from, 'K.O. — CINDER LOB');
            void result;
          }
          this.spawnSparks(pr.landX, GROUND_Y - 4, '#ffb347', 10);
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => !(pr.landed && pr.life > 50));
  }

  updateParticles() {
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.25;
      pt.life--;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  // One fixed step: input, fighters, projectiles, round clock, decay.
  step() {
    this.frameCount++;
    this.blinkFrames++;
    if (this.blinkFrames % 30 === 0) this.blinkOn = !this.blinkOn;
    this.input.step();
    // A scripted replay can click the salt spark, just like a mouse: the
    // script's clickAt(frame) answers in the same frame numbers as at().
    if (this.input.script && this.input.script.clickAt) {
      const c = this.input.script.clickAt(this.input.frame - 1);
      if (c) this.spark.tryClick(c[0], c[1]);
    }
    if (this.state === 'title') {
      // N on the title card picks the arena without starting the match;
      // any other key starts it.
      if (this.input.wasPressed('KeyN')) {
        this.stage = 1 - this.stage;
      } else if (this.input.pressed.size > 0) {
        this.startMatch();
      }
    } else if (this.state === 'fight') {
      // N switches arenas mid-match too: Dusk Flat or Sluice Gates.
      if (this.input.wasPressed('KeyN')) this.stage = 1 - this.stage;
      // A clash freezes both fighters for 12 frames: the clock, the
      // fighters and the projectiles all hold still, only particles move.
      if (this.clash.active) {
        this.clash.freezeFrames--;
        this.updateParticles();
      } else {
        if (this.rounds.phase === 'fight') {
          // Slow-motion during the KO knockdown: fighters move at 1/3 speed.
          const slow = this.rounds.slowmoFrames > 0;
          if (!slow || this.frameCount % 3 === 0) {
            this.p1.update(this.input, this.keysFor(this.p1), this.p2, this);
            this.p2.update(this.input, this.keysFor(this.p2), this.p1, this);
            this.updateProjectiles();
          }
          this.updateParticles();
        }
        this.rounds.update();
      }
      this.spark.update();
      // Combos expire when the window passes without another hit.
      for (const id of ['cinder', 'squall']) {
        const c = this.combo[id];
        if (c.count > 0 && this.frameCount - c.lastHit > this.comboWindow) c.count = 0;
      }
    } else if (this.state === 'win') {
      if (this.input.wasPressed('KeyR')) this.startMatch();
      this.updateParticles();
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.06);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.8);
    this.input.endFrame();
  }

  render() {
    this.renderer.render(this);
  }

  // requestAnimationFrame driver with a fixed-step accumulator.
  run() {
    let last = performance.now();
    let acc = 0;
    const loop = (now) => {
      const dt = Math.min(100, now - last);
      last = now;
      acc += dt;
      while (acc >= 1000 / 60) {
        this.step();
        acc -= 1000 / 60;
      }
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

// Boot: a ?shot= replay renders one frozen frame and holds it; a
// ?selftest=1 run exercises the real game headlessly and reports into the DOM.
window.addEventListener('DOMContentLoaded', () => {
  const game = new SaltworkGame();
  window.__saltwork = game;
  const params = new URLSearchParams(window.location.search);
  if (params.has('selftest')) {
    const result = runSelfTest(game);
    const div = document.getElementById('selftest');
    div.textContent = JSON.stringify(result);
    document.title = result.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
    game.render();
    return;
  }
  if (ShotReplay.run(game)) return;   // frozen replay frame, no loop
  game.run();
});

// Headless play-test: drives the real game with scripted inputs and checks
// movement, all six moves, blocking, a round ending and the win screen.
function runSelfTest(game) {
  const out = {};
  const stepN = (n) => { for (let i = 0; i < n; i++) game.step(); };
  const press = (code, frames) => {
    game.input.attachScript({ at: (f) => (f === 0 ? [code] : []) });
    stepN(frames);
    game.input.attachScript(null);
  };
  const hold = (codes, frames) => {
    game.input.attachScript({ at: () => codes });
    stepN(frames);
    game.input.attachScript(null);
  };

  game.startMatch();
  stepN(70); // intro passes, fight phase
  out.introPassed = game.rounds.phase === 'fight';

  // Both fighters move.
  const x1 = game.p1.x, x2 = game.p2.x;
  hold(['KeyD'], 20);
  out.p1Moves = game.p1.x > x1 + 20;
  hold(['ArrowLeft'], 20);
  out.p2Moves = game.p2.x < x2 - 20;

  // All six moves fire and deal damage (fighters walked close together).
  hold(['KeyD'], 30);
  hold(['ArrowLeft'], 30);
  const hpBefore = game.p2.hp;
  press('KeyF', 35); // Cinder sweep
  out.sweepHits = game.p2.hp < hpBefore;
  // Cut: Squall cuts at close range.
  game.p2.x = game.p1.x + 60;
  game.p1.hp = 100;
  press('Comma', 30); // Squall cut
  out.cutHits = game.p1.hp < 100;
  // Lob: Cinder lobs, Squall stands at the landing point.
  game.p2.x = game.p1.x + 220;
  game.p2.hp = 100;
  press('KeyG', 70);
  out.lobHits = game.p2.hp < 100;
  // Slam.
  game.p2.x = game.p1.x + 55;
  game.p2.hp = 100;
  press('KeyH', 55);
  out.slamHits = game.p2.hp <= 78;
  // Dash: Squall dashes into Cinder.
  game.p2.x = game.p1.x + 170;
  game.p1.hp = 100;
  press('Period', 40);
  out.dashHits = game.p1.hp < 100;
  // Updraft launches the opponent upward.
  game.p2.x = game.p1.x + 55;
  game.p1.hp = 100;
  press('Slash', 25);
  out.updraftHits = game.p1.hp <= 82 && game.p1.y < GROUND_Y;
  out.launchedPose = game.p1.state === 'launched';

  // Block reduces damage: Squall holds back while Cinder sweeps.
  stepN(40); // let the launched fighter land first
  game.p1.x = 500; game.p2.x = 560;
  game.p1.facing = 1; game.p2.facing = -1;
  game.p2.hp = 100;
  game.p1.hp = 100;
  game.p2.state = 'idle';
  hold(['ArrowRight', 'KeyF'], 30); // Squall holds back (right, away from Cinder)
  out.blockChip = game.p2.hp >= 97 && game.p2.hp < 100; // 20% of 8 = 2 chip, not 8
  // Blockstun pose: a fresh blocked sweep leaves Squall guarding, not idle.
  game.p2.hp = 100;
  game.p2.state = 'idle';
  hold(['ArrowRight', 'KeyF'], 12);
  out.blockstunPose = game.p2.state === 'blockstun';

  // Throw at close range.
  game.p2.hp = 100;
  game.p2.state = 'idle';
  game.p1.state = 'idle'; game.p1.attack = null; // the blockstun probe above leaves Cinder mid-sweep
  game.p1.x = 500; game.p2.x = 535;
  press('KeyR', 30);
  out.throwHits = game.p2.hp === 92;

  // Clash: Cinder slams and Squall updrafts 6 frames apart, so both
  // heavies' active frames start on the same frame — they clash, and
  // neither fighter takes damage from the exchange.
  game.p1.x = 500; game.p2.x = 560;
  game.p1.facing = 1; game.p2.facing = -1;
  game.p1.state = 'idle'; game.p2.state = 'idle';
  game.p1.hp = 100; game.p2.hp = 100;
  game.clash.clashes = 0;
  press('KeyH', 6);    // slam pressed, 6 frames pass
  press('Slash', 30);  // updraft pressed 6 frames after the slam
  out.clashTriggers = game.clash.clashes === 1;
  out.clashNoDamage = game.p1.hp === 100 && game.p2.hp === 100;
  stepN(30); // freeze and both recoveries pass

  // Salt spark: Squall stands on the spark's spot, the spark is clicked,
  // the geyser erupts 20 frames later and damages whoever stands there.
  game.p1.x = 500; game.p2.x = game.spark.x;
  game.p1.state = 'idle'; game.p2.state = 'idle';
  game.p1.hp = 100; game.p2.hp = 100;
  out.geyserMarks = game.spark.tryClick(game.spark.x, game.spark.y);
  stepN(25);
  out.geyserDamages = game.spark.geysersFired === 1 && game.p2.hp === 85;

  // Second stage: N switches arenas, N again switches back.
  const stageBefore = game.stage;
  press('KeyN', 5);
  out.stageSwitches = game.stage === 1 - stageBefore;
  press('KeyN', 5);
  out.stageSwitchesBack = game.stage === stageBefore;

  // Combo counter: two Ribbon Cuts inside the window build a x2 combo.
  game.p1.x = 500; game.p2.x = 560;
  game.p1.facing = 1; game.p2.facing = -1;
  game.p1.state = 'idle'; game.p2.state = 'idle';
  game.p1.hp = 100; game.p2.hp = 100;
  game.combo.squall.count = 0; game.combo.squall.lastHit = -9999;
  press('Comma', 20); // cut 1 lands, Cinder left in hitstun
  out.hitstunPose = game.p1.state === 'hitstun';
  press('Comma', 25); // cut 2 lands inside the window
  out.comboIncrements = game.combo.squall.count === 2;

  // A round ends with a winner banner, then the win screen after round 2.
  game.p2.hp = 20;
  game.p2.x = game.p1.x + 55;
  game.p2.state = 'idle';
  press('KeyH', 50);
  stepN(10);
  out.roundEnds = game.rounds.phase === 'roundEnd' && game.rounds.roundWinner === game.p1;
  stepN(230); // banner passes, intro passes, round 2 starts
  out.round2Starts = game.rounds.round === 2 && game.rounds.phase === 'fight';
  game.p2.hp = 20;
  game.p2.x = game.p1.x + 55;
  game.p2.state = 'idle';
  stepN(5);
  press('KeyH', 50);
  stepN(160);
  out.winScreen = game.state === 'win' && game.rounds.matchWinner === game.p1;

  out.pass = Object.values(out).every((v) => v === true);
  return out;
}
