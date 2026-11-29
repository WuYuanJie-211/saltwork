// SALTWORK — sound. All SFX are tiny WebAudio synth patches; no audio files.
// The context is created on the first user gesture so autoplay rules stay happy.
class SoundSynth {
  constructor() {
    this.ctx = null;
  }

  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _noiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  _tone(freqStart, freqEnd, seconds, type, gain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  _noise(seconds, gain, filterFreq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(seconds);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
  }

  // Low thud when a hit lands.
  hit() { this._tone(130, 42, 0.16, 'sine', 0.5); this._noise(0.08, 0.25, 900); }
  // Bright metallic clink when a hit is blocked.
  block() { this._tone(1250, 900, 0.09, 'square', 0.12); this._tone(2450, 2100, 0.06, 'sine', 0.08); }
  // Heavy iron clang when two heavies clash: two detuned square tones
  // plus a burst of high noise, no low thud — nothing landed.
  clash() {
    this._tone(620, 580, 0.22, 'square', 0.16);
    this._tone(930, 880, 0.18, 'square', 0.10);
    this._noise(0.12, 0.2, 3200);
  }
  // Deep boom for a KO.
  ko() { this._tone(70, 24, 0.7, 'sine', 0.7); this._noise(0.5, 0.4, 420); }
  // Soft whoosh for the lob leaving the shovel.
  lob() { this._noise(0.25, 0.15, 1600); }
  // Rising whistle for the updraft.
  updraft() { this._tone(300, 900, 0.3, 'sine', 0.12); }
  // Short bright ping when the salt spark is clicked and the spot is marked.
  sparkMark() { this._tone(1800, 2400, 0.12, 'sine', 0.12); }
  // Rushing hiss for the salt geyser erupting: low noise that swells, then
  // a falling tone as the plume spends itself.
  geyser() {
    this._noise(0.5, 0.35, 2400);
    this._tone(220, 60, 0.45, 'sine', 0.25);
  }
}
