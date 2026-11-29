// SALTWORK — input. One system feeds both the keyboard and the screenshot
// replay: the game only ever reads `held` (keys down this frame) and
// `pressed` (keys that went down on this frame). The replay writes the same
// sets from a script, so a screenshot is the real game playing itself.
class InputSystem {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this._down = new Set();
    this.script = null;      // null = live keyboard; otherwise { frames, at(frame) }
    this.frame = 0;
    this.onFirstGesture = null;
    window.addEventListener('keydown', (e) => {
      if (this.script) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (!this._down.has(e.code)) this.pressed.add(e.code);
      this._down.add(e.code);
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('keyup', (e) => {
      if (this.script) return;
      this._down.delete(e.code);
    });
    window.addEventListener('blur', () => { this._down.clear(); });
  }

  // Attach a scripted input source. `at` maps a frame number to an array of
  // key codes held on that frame; pressed is derived from transitions.
  attachScript(script) {
    this.script = script;
    this.frame = 0;
    this._down = new Set();
    this.held = new Set();
    this.pressed = new Set();
  }

  // Advance one fixed step: refresh held/pressed for this frame.
  step() {
    if (this.script) {
      const want = new Set(this.script.at(this.frame));
      this.pressed = new Set([...want].filter((c) => !this._down.has(c)));
      this._down = want;
      this.held = want;
      this.frame++;
    } else {
      this.held = new Set(this._down);
    }
  }

  endFrame() {
    if (!this.script) this.pressed.clear();
  }

  isHeld(code) { return this.held.has(code); }
  wasPressed(code) { return this.pressed.has(code); }
}
