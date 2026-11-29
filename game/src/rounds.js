// SALTWORK — round manager. Owns the match flow: intro, fighting clock,
// KO / timeout, slow-motion knockdown, round pips, and the deciding round.
class RoundManager {
  constructor(game) {
    this.game = game;
    this.round = 1;
    this.phase = 'intro';      // intro | fight | roundEnd
    this.phaseFrames = 0;
    this.framesLeft = COMBAT.roundSeconds * 60;
    this.roundWinner = null;
    this.roundEndReason = '';
    this.matchWinner = null;
    this.slowmoFrames = 0;
  }

  startMatch() {
    this.round = 1;
    this.matchWinner = null;
    this.game.p1.wins = 0;
    this.game.p2.wins = 0;
    this.startRound();
  }

  startRound() {
    this.phase = 'intro';
    this.phaseFrames = 0;
    this.framesLeft = COMBAT.roundSeconds * 60;
    this.roundWinner = null;
    this.roundEndReason = '';
    this.slowmoFrames = 0;
    this.game.p1.reset(380, 1);
    this.game.p2.reset(900, -1);
    this.game.projectiles = [];
    this.game.particles = [];
    this.game.resetDepthState(); // combos, clash records, spark, geyser mark
    this.game.flash = 0;
    this.game.shake = 0;
  }

  timeLeft() {
    return Math.max(0, Math.ceil(this.framesLeft / 60));
  }

  // Called once per fixed step while the match is running.
  update() {
    this.phaseFrames++;
    if (this.phase === 'intro') {
      if (this.phaseFrames >= 60) { this.phase = 'fight'; this.phaseFrames = 0; }
      return;
    }
    if (this.phase === 'roundEnd') {
      if (this.slowmoFrames > 0) this.slowmoFrames--;
      if (this.phaseFrames >= 150) this.afterRoundEnd();
      return;
    }
    // Fight phase: the clock runs.
    this.framesLeft--;
    if (this.framesLeft <= 0) {
      const p1 = this.game.p1, p2 = this.game.p2;
      if (p1.hp === p2.hp) {
        this.roundEndReason = 'TIME — DRAW, ROUND REPLAYED';
        this.endRound(null, 'TIME — DRAW');
      } else {
        const winner = p1.hp > p2.hp ? p1 : p2;
        this.endRound(winner, 'TIME — HIGHER HEALTH WINS');
      }
    }
  }

  // A fighter hit zero: slow-motion knockdown, then the banner.
  endRound(winner, reason) {
    if (this.phase === 'roundEnd') return;
    this.phase = 'roundEnd';
    this.phaseFrames = 0;
    this.roundWinner = winner;
    this.roundEndReason = reason;
    this.slowmoFrames = 90;
    if (winner) {
      winner.wins++;
      const loser = winner === this.game.p1 ? this.game.p2 : this.game.p1;
      loser.state = 'down';
      loser.attack = null;
      loser.flashFrames = 0;   // no frozen white hit-flash on the fallen loser
      // A live clash freeze or geyser mark must not bleed into next round.
      this.game.clash.clear();
      this.game.spark.clearGeyser();
      this.game.spawnDust(loser.x, GROUND_Y - 6); // salt plume where he fell
      this.game.sound.ko();
      this.game.flash = 0.7;
      this.game.shake = 14;
      if (winner.wins >= COMBAT.roundsToWin) this.matchWinner = winner;
    }
  }

  afterRoundEnd() {
    if (this.matchWinner) {
      this.game.state = 'win';
      return;
    }
    this.round++;
    this.startRound();
  }
}
