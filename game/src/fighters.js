// SALTWORK — fighters and hitboxes. A fighter is a body on the salt flat:
// position, facing, health, and a small state machine (idle / walk / attack /
// hitstun / blockstun / launched / down). Hitbox resolution lives here too.
const GROUND_Y = 620;

class Fighter {
  constructor(id, name, x, facing, palette) {
    this.id = id;                 // 'cinder' | 'squall'
    this.name = name;             // 'CINDER' | 'SQUALL'
    this.x = x;
    this.y = GROUND_Y;            // feet
    this.facing = facing;         // 1 = right, -1 = left
    this.palette = palette;
    this.hp = COMBAT.maxHp;
    this.wins = 0;
    this.vx = 0;
    this.vy = 0;
    this.launchVx = 0;        // horizontal drift while launched (updraft)
    this.onGround = true;
    this.state = 'idle';          // idle | walk | attack | hitstun | blockstun | launched | down
    this.stateFrames = 0;
    this.attack = null;           // current move row from MOVE_TABLE
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.blocking = false;
    this.prevX = x;               // trailing shapes lag one frame behind
    this.prevY = GROUND_Y;
    this.ghosts = [];             // dash afterimages: {x, y, life}
    this.flashFrames = 0;         // white hit flash on the body
    this.leanFrames = 0;          // backward lean after a heavy hit (slam)
  }

  get width() { return this.id === 'cinder' ? 110 : 70; }
  get height() { return this.id === 'cinder' ? 155 : 165; }
  get halfWidth() { return this.width / 2; }
  get walkSpeed() { return this.id === 'cinder' ? COMBAT.walkSpeedCinder : COMBAT.walkSpeedSquall; }

  // Front edge in the facing direction; ranges are measured from here.
  frontX() { return this.x + this.facing * this.halfWidth; }

  reset(x, facing) {
    this.x = x; this.y = GROUND_Y; this.facing = facing;
    this.hp = COMBAT.maxHp;
    this.vx = 0; this.vy = 0; this.launchVx = 0; this.onGround = true;
    this.state = 'idle'; this.stateFrames = 0;
    this.attack = null; this.attackFrame = 0; this.attackHasHit = false;
    this.blocking = false; this.prevX = x; this.prevY = GROUND_Y;
    this.ghosts = []; this.flashFrames = 0; this.leanFrames = 0;
  }

  startAttack(move) {
    this.attack = move;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.state = 'attack';
    this.stateFrames = 0;
  }

  // Edge gap between this fighter's front and the opponent's body.
  edgeGapTo(other) {
    const gap = Math.abs(other.x - this.x) - (this.halfWidth + other.halfWidth);
    return gap;
  }

  update(input, keys, opponent, game) {
    this.prevX = this.x;
    this.prevY = this.y;
    if (this.flashFrames > 0) this.flashFrames--;
    if (this.leanFrames > 0) this.leanFrames--;
    for (const g of this.ghosts) g.life--;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);

    if (this.state === 'down') return;

    // Face the opponent while standing.
    if (this.onGround && this.state !== 'attack') {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    if (this.state === 'hitstun' || this.state === 'blockstun') {
      this.stateFrames++;
      const stun = this.state === 'hitstun' ? 14 : 9;
      if (this.stateFrames >= stun) { this.state = 'idle'; this.stateFrames = 0; }
    } else if (this.state === 'launched') {
      this.stateFrames++;
      // A launched fighter arcs away from the attacker, not straight up.
      this.x += this.launchVx;
      if (this.onGround && this.stateFrames > 10) { this.state = 'idle'; this.stateFrames = 0; }
    } else if (this.state === 'attack') {
      this.updateAttack(opponent, game);
    } else {
      // Idle / walk: read movement keys.
      const backKey = this.facing === 1 ? keys.left : keys.right;
      const fwdKey = this.facing === 1 ? keys.right : keys.left;
      this.blocking = input.isHeld(backKey) && this.onGround;
      let move = 0;
      if (input.isHeld(keys.left)) move -= 1;
      if (input.isHeld(keys.right)) move += 1;
      if (this.blocking) move = 0;
      if (move !== 0) {
        this.x += move * this.walkSpeed;
        this.state = 'walk';
      } else {
        this.state = 'idle';
      }
      if (input.wasPressed(keys.jump) && this.onGround) {
        this.vy = COMBAT.jumpVelocity;
        this.onGround = false;
      }
      // Attack keys, checked in move-table order; throw needs close range.
      // Keys come from the live bindings table, not the move table's
      // static key — a rebound key is what fires the move.
      const moves = MOVE_TABLE[this.id];
      for (const moveId of ['sweep', 'cut', 'lob', 'dash', 'slam', 'updraft']) {
        const m = moves[moveId];
        if (m && input.wasPressed(game.moveKey(this.id, moveId))) { this.startAttack(m); game.onAttackStart(this, m); break; }
      }
      const throwMove = moves.throw;
      if (this.state !== 'attack' && input.wasPressed(game.moveKey(this.id, 'throw'))) {
        if (this.edgeGapTo(opponent) <= COMBAT.throwRange) {
          this.startAttack(throwMove);
          game.onAttackStart(this, throwMove);
        }
      }
    }

    // Vertical physics.
    if (!this.onGround) {
      this.vy += COMBAT.gravity;
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        if (this.state === 'launched') { this.state = 'idle'; this.stateFrames = 0; }
      }
    }

    // Keep fighters on the flat and never overlapping.
    this.x = Math.max(60, Math.min(1220, this.x));
    const minD = COMBAT.minSeparation;
    if (Math.abs(this.x - opponent.x) < minD) {
      const push = (minD - Math.abs(this.x - opponent.x)) / 2;
      const dir = this.x < opponent.x ? -1 : 1;
      this.x += dir * push;
      opponent.x -= dir * push;
    }
  }

  updateAttack(opponent, game) {
    const m = this.attack;
    this.attackFrame++;
    this.stateFrames++;
    const total = m.startup + m.active + m.recover;

    // Dash carries the fighter forward and leaves ghost silhouettes.
    if (m.kind === 'dash' && this.attackFrame > m.startup && this.attackFrame <= m.startup + m.active) {
      this.x += this.facing * 12;
      if (this.attackFrame % 3 === 0) this.ghosts.push({ x: this.x, y: this.y, life: 14 });
    }

    // Lob spawns its ember at the end of startup.
    if (m.kind === 'lob' && this.attackFrame === m.startup + 1) {
      game.spawnLob(this);
    }

    // Active frames: resolve the hit once.
    if (!this.attackHasHit && this.attackFrame > m.startup && this.attackFrame <= m.startup + m.active) {
      // Heavy meets heavy: when both heavies' active frames start within
      // 6 frames of each other and the fighters are close enough to meet,
      // the attacks clash instead of landing — no damage either way.
      if (ClashSystem.isHeavy(m) && this.edgeGapTo(opponent) <= 110
        && game.clash.wouldClash(this, opponent)) {
        this.attackHasHit = true;
        game.clash.trigger(this, opponent);
      } else if (m.kind === 'melee' || m.kind === 'throw') {
        if (this.edgeGapTo(opponent) <= m.range) {
          this.attackHasHit = true;
          game.resolveHit(this, opponent, m);
        }
      } else if (m.kind === 'dash') {
        if (Math.abs(opponent.x - this.x) < 90 && Math.abs(opponent.y - this.y) < 170) {
          this.attackHasHit = true;
          game.resolveHit(this, opponent, m);
        }
      }
    }

    if (this.attackFrame >= total) {
      this.attack = null;
      this.state = 'idle';
      this.stateFrames = 0;
    }
  }

  // Apply a hit: blocking turns it into 20% chip, a throw ignores block.
  takeHit(move, attacker, game) {
    const blocked = this.blocking && move.kind !== 'throw' && this.onGround
      && ((this.facing === 1 && attacker.x > this.x) || (this.facing === -1 && attacker.x < this.x));
    if (blocked) {
      const chip = Math.max(1, Math.round(move.damage * COMBAT.blockChip));
      this.hp = Math.max(0, this.hp - chip);
      this.state = 'blockstun';
      this.stateFrames = 0;
      game.sound.block();
      game.spawnSparks(this.frontX(), this.y - this.height * 0.6, '#cfe8ff', 6);
      return { blocked: true, damage: chip };
    }
    this.hp = Math.max(0, this.hp - move.damage);
    this.flashFrames = 6;
    game.sound.hit();
    // Heavy hits throw the defender back: a slam shoves 60px and leans the
    // body 15 degrees away from the attacker for about a third of a second.
    // The extra 20px over the old shove keeps the two silhouettes distinct
    // at thumbnail size in the slam still.
    if (move.id === 'slam') {
      this.x += attacker.facing * 60;
      this.leanFrames = 20;
    } else {
      this.x += attacker.facing * 10;
    }
    if (move.id === 'updraft') {
      this.vy = -15;
      this.launchVx = attacker.facing * 2;
      this.onGround = false;
      this.state = 'launched';
      this.stateFrames = 0;
    } else if (this.hp <= 0) {
      this.state = 'down';
    } else {
      this.state = 'hitstun';
      this.stateFrames = 0;
    }
    game.spawnSparks(this.frontX(), this.y - this.height * 0.6, '#ffd23f', 10);
    return { blocked: false, damage: move.damage };
  }
}

// A hitbox is just a fighter's front edge plus a move's range, measured along
// the salt. render.js draws each attack's arc to exactly this length.
class Hitbox {
  static reaches(attacker, move, defender) {
    return attacker.edgeGapTo(defender) <= move.range;
  }
}
