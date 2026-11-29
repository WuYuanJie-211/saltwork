// SALTWORK — SaltSpark. A small glowing spark drifts around the arena on a
// fixed path (seeded by the frame counter, so a replay sees the same spark
// in the same place). Clicking it marks the spot: a telegraph ring burns on
// the salt for 20 frames, then a salt geyser erupts there, damaging whoever
// stands on the mark — clicker included. It is neutral: either fighter can
// click it, and either fighter can be caught by it. After an eruption the
// spark is gone for a while, then drifts back onto the flat.
class SaltSpark {
  constructor(game) {
    this.game = game;
    this.x = 640;
    this.y = 500;
    this.state = 'drift';      // drift | telegraph | erupt | gone
    this.geyser = null;        // { x, state, frames } once a spot is marked
    this.geysersFired = 0;     // eruptions so far this match
    this.cooldownFrames = 0;
  }

  reset() {
    this.x = 640;
    this.y = 500;
    this.state = 'drift';
    this.geyser = null;
    this.cooldownFrames = 0;
  }

  // One fixed step: drift along the flat, and run the geyser's telegraph
  // and eruption once a spot is marked. The drift is two slow sines of the
  // frame counter, so it is the same every run of the same replay.
  update() {
    if (this.state === 'gone') {
      this.cooldownFrames--;
      if (this.cooldownFrames <= 0) this.state = 'drift';
      return;
    }
    if (this.state === 'drift') {
      const f = this.game.frameCount;
      this.x = 640 + 300 * Math.sin(f * 0.008);
      this.y = 505 + 55 * Math.sin(f * 0.021 + 1.3);
    }
    if (this.geyser) {
      if (this.game.rounds.phase !== 'fight') {
        // The round ended mid-telegraph: the mark fizzles, it never erupts
        // into the next round onto a freshly reset fighter.
        this.geyser = null;
        this.state = 'drift';
        return;
      }
      const g = this.geyser;
      g.frames++;
      if (g.state === 'telegraph' && g.frames >= 20) {
        g.state = 'erupt';
        g.frames = 0;
        this.erupt(g);
      } else if (g.state === 'erupt' && g.frames >= 30) {
        this.geyser = null;
        this.state = 'gone';
        this.cooldownFrames = 240;
      }
    }
  }

  // A click on the spark (canvas coords). Returns true when it marks a
  // geyser spot. Only live while the round is being fought.
  tryClick(x, y) {
    if (this.state !== 'drift') return false;
    if (this.geyser) return false; // one live mark at a time, no stacking
    if (this.game.state !== 'fight' || this.game.rounds.phase !== 'fight') return false;
    const dx = x - this.x;
    const dy = y - this.y;
    if (dx * dx + dy * dy > 44 * 44) return false;
    this.geyser = { x: this.x, state: 'telegraph', frames: 0 };
    this.state = 'telegraph';
    this.game.sound.sparkMark();
    return true;
  }

  // The eruption: a tall plume of torn salt, then 15 damage to whoever
  // stands on the mark — clicker included. A fighter caught here is
  // shoved off the spot and left in hitstun; a fighter at zero health
  // loses the round to the geyser.
  erupt(g) {
    this.geysersFired++;
    this.game.shake = Math.max(this.game.shake, 12);
    this.game.sound.geyser();
    for (let i = 0; i < 26; i++) {
      this.game.particles.push({
        x: g.x + (Math.random() - 0.5) * 70,
        y: GROUND_Y - Math.random() * 30,
        vx: (Math.random() - 0.5) * 3,
        vy: -6 - Math.random() * 7,
        life: 30, maxLife: 30,
        size: 6 + Math.random() * 10,
        color: ['#f4f1e6', '#e8e0cc', '#fff3d6', '#d8c9a3'][i % 4],
        shape: 'ellipse',
      });
    }
    for (const f of [this.game.p1, this.game.p2]) {
      if (f.state === 'down') continue;
      if (Math.abs(f.x - g.x) < 80 && f.y > GROUND_Y - 180) {
        this.damageFighter(f, g);
      }
    }
  }

  damageFighter(f, g) {
    const other = f === this.game.p1 ? this.game.p2 : this.game.p1;
    f.hp = Math.max(0, f.hp - 15);
    f.flashFrames = 6;
    f.state = f.hp <= 0 ? 'down' : 'hitstun';
    f.stateFrames = 0;
    f.x += (f.x >= g.x ? 1 : -1) * 14;
    this.game.spawnSparks(f.x, f.y - f.height * 0.6, '#fff3d6', 8);
    this.game.sound.hit();
    if (f.hp <= 0) this.game.rounds.endRound(other, 'K.O. — SALT GEYSER');
  }

  // A round ending clears a live mark outright.
  clearGeyser() {
    this.geyser = null;
    if (this.state === 'telegraph' || this.state === 'erupt') this.state = 'drift';
  }
}
