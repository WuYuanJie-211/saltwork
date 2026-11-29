// SALTWORK — main loop. Fixed 60 fps timestep, one Game object owning the
// two fighters, projectiles, particles, round manager and renderer.
// The two fighters, as data: palette + tagline. Both are always in the
// game; character select picks which one Player 1 drives, Player 2 takes
// the other. setFighters rebuilds the Fighter objects from these defs.
const FIGHTER_DEFS = {
  cinder: {
    name: 'CINDER', tag: 'FURNACE-KEEPER',
    palette: { main: '#4a4f55', dark: '#2b2e33', trim: '#d8a24a', light: '#ff7a1a' },
  },
  squall: {
    name: 'SQUALL', tag: 'KITE-RUNNER',
    palette: { main: '#2e7f7a', dark: '#1e4f4c', trim: '#2ec4b6', light: '#f4f1e6' },
  },
};

// Default key bindings. The controls screen rewrites this table, and the
// fighters read their move keys through it — never from MOVE_TABLE's
// static `key` field — so a rebound key really drives the move.
const DEFAULT_BINDINGS = {
  cinder: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', sweep: 'KeyF', lob: 'KeyG', slam: 'KeyH', throw: 'KeyR' },
  squall: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', cut: 'Comma', dash: 'Period', updraft: 'Slash', throw: 'Semicolon' },
};

function keyLabel(code) {
  const labels = {
    KeyA: 'A', KeyD: 'D', KeyW: 'W', KeyF: 'F', KeyG: 'G', KeyH: 'H', KeyR: 'R',
    KeyC: 'C', KeyN: 'N', KeyB: 'B', KeyT: 'T', KeyX: 'X', KeyZ: 'Z',
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Space: 'SPACE', Enter: 'ENTER',
  };
  if (labels[code]) return labels[code];
  if (code && code.startsWith('Key')) return code.slice(3);
  if (code && code.startsWith('Digit')) return code.slice(5);
  return code || '—';
}

class SaltworkGame {
  constructor() {
    const canvas = document.getElementById('game');
    this.canvas = canvas;
    this.input = new InputSystem();
    this.sound = new SoundSynth();
    this.renderer = new StageRenderer(canvas);
    this.p1 = new Fighter('cinder', 'CINDER', 380, 1, FIGHTER_DEFS.cinder.palette);
    this.p2 = new Fighter('squall', 'SQUALL', 900, -1, FIGHTER_DEFS.squall.palette);
    this.rounds = new RoundManager(this);
    this.projectiles = [];
    this.particles = [];
    this.clash = new ClashSystem(this);
    this.spark = new SaltSpark(this);
    this.stage = 0;            // 0 = Dusk Flat, 1 = Sluice Gates (KeyN toggles)
    this.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    this.state = 'title';        // title | select | controls | fight | win
    // Character select: P1 picks a fighter, P2 takes the other one.
    this.select = { p1: 'cinder', p2: 'squall' };
    // Controls screen: which binding row is waiting for a key, and which
    // screen to return to (title or select) when it closes.
    this.controls = { listening: null, returnTo: 'title' };
    // Clickable rects the renderer records each frame for the live state
    // (portrait cards, buttons, binding rows); the click handler reads them.
    this.uiRects = {};
    this.combo = {
      cinder: { count: 0, lastHit: -9999 },
      squall: { count: 0, lastHit: -9999 },
    };
    this.comboWindow = 45;     // frames between hits to keep a combo alive
    this.flash = 0;
    this.shake = 0;
    this.blinkFrames = 0;
    this.blinkOn = true;
    this.frameCount = 0;
    this.input.onFirstGesture = () => this.sound.unlock();
    canvas.addEventListener('click', (e) => {
      this.sound.unlock();
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * 1280 / rect.width;
      const y = (e.clientY - rect.top) * 720 / rect.height;
      this.handleClick(x, y);
    });
  }

  // Click routing for every menu state; the fight state keeps its old
  // behaviour (a click on the drifting salt spark marks its geyser spot).
  handleClick(x, y) {
    const r = this.uiRects;
    const inside = (box) => box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
    if (this.state === 'title') { this.goToSelect(); return; }
    if (this.state === 'select') {
      if (inside(r.cinderCard)) { this.select.p1 = 'cinder'; this.select.p2 = 'squall'; return; }
      if (inside(r.squallCard)) { this.select.p1 = 'squall'; this.select.p2 = 'cinder'; return; }
      if (inside(r.fightBtn)) { this.confirmSelect(); return; }
      if (inside(r.controlsBtn)) { this.goToControls('select'); return; }
      return;
    }
    if (this.state === 'controls') {
      if (inside(r.controlsBack)) { this.closeControls(); return; }
      for (const row of r.bindingRows || []) {
        if (inside(row)) { this.beginRebind(row.player, row.action); return; }
      }
      return;
    }
    if (this.state === 'win') {
      if (inside(r.rematchBtn)) { this.startMatch(); return; }
      if (inside(r.selectBtn)) { this.goToSelect(); return; }
      return;
    }
    if (this.state === 'fight') this.spark.tryClick(x, y);
  }

  goToSelect() {
    this.state = 'select';
    this.select.p1 = this.p1.id;
    this.select.p2 = this.p2.id;
  }

  goToControls(from) {
    this.controls.returnTo = from || 'title';
    this.controls.listening = null;
    this.state = 'controls';
  }

  closeControls() {
    this.controls.listening = null;
    this.state = this.controls.returnTo === 'select' ? 'select' : 'title';
  }

  // Rebuild both fighters from the select screen's pick: P1 drives the
  // chosen fighter, P2 takes the other one.
  setFighters(p1id, p2id) {
    this.p1 = new Fighter(p1id, FIGHTER_DEFS[p1id].name, 380, 1, FIGHTER_DEFS[p1id].palette);
    this.p2 = new Fighter(p2id, FIGHTER_DEFS[p2id].name, 900, -1, FIGHTER_DEFS[p2id].palette);
  }

  confirmSelect() {
    if (this.select.p1 === this.select.p2) {
      this.select.p2 = this.select.p1 === 'cinder' ? 'squall' : 'cinder';
    }
    this.setFighters(this.select.p1, this.select.p2);
    this.startMatch();
  }

  // The binding a fighter's move reads this frame. Every attack key in
  // Fighter.update goes through here, so a rebind takes effect at once.
  moveKey(fighterId, moveId) {
    const b = this.bindings[fighterId];
    return (b && b[moveId]) || MOVE_TABLE[fighterId][moveId].key;
  }

  // Start listening for the next keydown on one binding row; the step()
  // controls branch captures it. Rebinding to a key another action holds
  // swaps the two, so no key ever drives two actions at once.
  beginRebind(player, action) {
    this.controls.listening = { player, action };
  }

  rebindKey(player, action, code) {
    for (const pid of ['cinder', 'squall']) {
      for (const aid of Object.keys(this.bindings[pid])) {
        if (this.bindings[pid][aid] === code && !(pid === player && aid === action)) {
          this.bindings[pid][aid] = this.bindings[player][action];
        }
      }
    }
    this.bindings[player][action] = code;
    this.controls.listening = null;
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

  // Key maps per fighter, read by Fighter.update — straight from the
  // live bindings table, so a rebound move or walk key drives the game.
  keysFor(fighter) {
    const b = this.bindings[fighter.id];
    return { left: b.left, right: b.right, jump: b.jump };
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
      // N on the title card picks the arena without leaving the title;
      // C opens the controls screen; any other key goes to select.
      if (this.input.wasPressed('KeyN')) {
        this.stage = 1 - this.stage;
      } else if (this.input.wasPressed('KeyC')) {
        this.goToControls('title');
      } else if (this.input.pressed.size > 0) {
        this.goToSelect();
      }
    } else if (this.state === 'select') {
      // A/D or the arrow keys move P1's pick between the two fighters;
      // Enter or Space locks it in and starts the match. C opens
      // controls, Escape goes back to the title.
      if (this.input.wasPressed('KeyA') || this.input.wasPressed('ArrowLeft')) {
        this.select.p1 = 'cinder'; this.select.p2 = 'squall';
      } else if (this.input.wasPressed('KeyD') || this.input.wasPressed('ArrowRight')) {
        this.select.p1 = 'squall'; this.select.p2 = 'cinder';
      }
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        this.confirmSelect();
      } else if (this.input.wasPressed('KeyC')) {
        this.goToControls('select');
      } else if (this.input.wasPressed('Escape')) {
        this.state = 'title';
      }
    } else if (this.state === 'controls') {
      // A listening row takes the next keydown as its new binding
      // (Escape cancels the listen instead of binding); otherwise
      // Escape or C closes the screen back to where it came from.
      const listen = this.controls.listening;
      if (listen && this.input.pressed.size > 0) {
        const code = [...this.input.pressed][0];
        if (code === 'Escape') this.controls.listening = null;
        else this.rebindKey(listen.player, listen.action, code);
      } else if (this.input.wasPressed('Escape') || this.input.wasPressed('KeyC')) {
        this.closeControls();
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
      // R fights again with the same fighters; B goes back to select.
      if (this.input.wasPressed('KeyR')) this.startMatch();
      else if (this.input.wasPressed('KeyB') || this.input.wasPressed('Escape')) this.goToSelect();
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
  // ?screen= stills for the menu screens: a frozen render of the real
  // build, same as ?shot= but for select / victory / controls.
  if (params.has('screen')) {
    const screen = params.get('screen');
    if (screen === 'select') {
      game.goToSelect();
    } else if (screen === 'victory') {
      game.setFighters('cinder', 'squall');
      game.p1.wins = 2; game.p2.wins = 0;
      game.p2.hp = 0; game.p2.state = 'down';
      game.rounds.matchWinner = game.p1;
      game.rounds.phase = 'roundEnd';
      game.rounds.roundEndReason = 'K.O. — FURNACE SLAM';
      game.state = 'win';
    } else if (screen === 'controls') {
      game.goToControls('select');
    } else {
      game.goToSelect();
    }
    game.renderer.render(game);
    document.title = `SALTWORK — screen ${screen}`;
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

  // Victory screen: it shows, and Back-to-select returns to select.
  out.victoryShows = game.state === 'win' && game.rounds.matchWinner === game.p1;
  game.goToSelect();
  game.renderer.render(game); // select renders without error
  out.selectRenders = game.state === 'select';
  out.victoryBackToSelect = game.state === 'select';
  // Rematch from the win screen restarts with the same fighters.
  game.startMatch();
  stepN(70);
  out.rematchRestarts = game.state === 'fight' && game.rounds.round === 1
    && game.p1.wins === 0 && game.p2.wins === 0
    && game.p1.id === 'cinder' && game.p2.id === 'squall';

  // Character select: P1 picks Squall, P2 takes Cinder, confirm starts
  // the match with that pairing.
  game.goToSelect();
  game.select.p1 = 'squall'; game.select.p2 = 'cinder';
  game.confirmSelect();
  out.selectSwapStartsMatch = game.state === 'fight' && game.p1.id === 'squall'
    && game.p2.id === 'cinder' && game.rounds.round === 1;
  game.setFighters('cinder', 'squall');

  // Controls: a listening row captures the next key as its new binding.
  game.goToControls('select');
  game.renderer.render(game); // controls renders without error
  out.controlsRenders = game.state === 'controls';
  game.beginRebind('squall', 'cut');
  press('KeyX', 3);
  out.rebindCapturesKey = game.bindings.squall.cut === 'KeyX'
    && game.controls.listening === null;
  // The rebound key drives the move in a live match: Squall cuts with X.
  game.startMatch();
  stepN(70);
  game.p2.x = game.p1.x + 60;
  game.p1.facing = 1; game.p2.facing = -1;
  game.p1.hp = 100; game.p2.hp = 100;
  game.p1.state = 'idle'; game.p2.state = 'idle';
  press('KeyX', 25);
  out.reboundKeyDrivesMove = game.p1.hp < 100;
  game.rebindKey('squall', 'cut', 'Comma');
  // A rebound slam fires on its new key, and the old key goes dead.
  game.rebindKey('cinder', 'slam', 'KeyT');
  out.rebindSlamStored = game.bindings.cinder.slam === 'KeyT';
  game.p2.x = game.p1.x + 55;
  game.p2.hp = 100;
  game.p1.state = 'idle'; game.p1.attack = null;
  game.p2.state = 'idle';
  press('KeyT', 35);
  out.reboundSlamHits = game.p2.hp <= 78;
  game.p1.state = 'idle'; game.p1.attack = null;
  press('KeyH', 10);
  out.oldSlamKeyDead = game.p1.state === 'idle' && game.p1.attack === null;
  game.rebindKey('cinder', 'slam', 'KeyH');

  out.pass = Object.values(out).every((v) => v === true);
  return out;
}
