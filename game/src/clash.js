// SALTWORK — ClashSystem. Two heavy attacks (Cinder's Furnace Slam and
// Squall's Updraft) whose active frames start within 6 frames of each other
// collide instead of landing: both fighters freeze for 12 frames in a white
// flash and neither takes damage from that exchange. The clash is checked
// where a heavy hit would resolve, so it works with real keyboard input —
// both players just have to throw their heavy at nearly the same moment —
// and it is visible in the replay, where the scripted bout clashes on cue.
class ClashSystem {
  constructor(game) {
    this.game = game;
    this.freezeFrames = 0;   // frames left of the current clash freeze
    this.clashes = 0;        // clashes so far this match
    this.heavyStart = new Map(); // fighter id -> { move, pressFrame, activeStart }
  }

  // Heavy means the two big attacks: slam and updraft. Sweeps, cuts, dashes
  // and throws never clash — they are too fast to meet head-on.
  static isHeavy(move) {
    return !!move && (move.id === 'slam' || move.id === 'updraft');
  }

  get active() { return this.freezeFrames > 0; }

  // A heavy attack was started: record when its active frames begin, so a
  // clash can be judged on the two active starts, not on who resolves first.
  noteHeavyStart(fighter, move) {
    const f = this.game.frameCount;
    this.heavyStart.set(fighter.id, { move, pressFrame: f, activeStart: f + move.startup + 1 });
  }

  // Drop the record when a round ends or the match resets.
  clear() {
    this.heavyStart.clear();
    this.freezeFrames = 0;
  }

  // Would this fighter's heavy attack clash with the opponent's? Both must
  // be mid-heavy-attack, neither having landed yet, and their active frames
  // must start within 6 frames of each other.
  wouldClash(attacker, defender) {
    if (this.freezeFrames > 0) return false; // one clash per freeze
    if (!ClashSystem.isHeavy(attacker.attack) || attacker.attackHasHit) return false;
    if (!defender.attack || !ClashSystem.isHeavy(defender.attack) || defender.attackHasHit) return false;
    if (defender.state !== 'attack') return false;
    const a = this.heavyStart.get(attacker.id);
    const d = this.heavyStart.get(defender.id);
    if (!a || !d) return false;
    return Math.abs(a.activeStart - d.activeStart) <= 6;
  }

  // Freeze both fighters for 12 frames in a white flash. Neither attack
  // lands: both are marked as having hit, so no damage follows the freeze
  // and both fighters simply recover from the impact.
  trigger(a, b) {
    a.attackHasHit = true;
    b.attackHasHit = true;
    this.freezeFrames = 12;
    this.clashes++;
    // A strong white flash, but not a white-out: at the freeze-frame
    // screenshot two frames in, both fighters must still show through it
    // in their own colours, or the clash reads as one grey blob.
    this.game.flash = 0.4;
    this.game.shake = 10;
    const midX = (a.x + b.x) / 2;
    const midY = Math.min(a.y - a.height, b.y - b.height) + 60;
    this.game.spawnSparks(midX, midY, '#ffffff', 16);
    this.game.spawnSparks(midX, midY, '#ffd23f', 10);
    this.game.sound.clash();
  }
}
