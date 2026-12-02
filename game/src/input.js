// Keyboard and mouse input for Ember Circuit. The game reads plain state
// each frame; menu clicks are delivered through registered hit regions.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last frame was read
    this.mouse = { x: 0, y: 0, clicked: false };
    this.regions = []; // { x, y, w, h, id } in canvas coordinates
    this.canvas = canvas;
    this.onFirstGesture = null;
    this._gestureSeen = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this._gesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouse.clicked = true;
      this._gesture();
    });
  }

  _gesture() {
    if (!this._gestureSeen) {
      this._gestureSeen = true;
      if (this.onFirstGesture) this.onFirstGesture();
    }
  }

  down(code) {
    return this.keys.has(code);
  }

  // True once for the frame the key went down.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Driving state: throttle, brake, steer -1..1, handbrake.
  driveState() {
    const up = this.down('ArrowUp') || this.down('KeyW');
    const downKey = this.down('ArrowDown') || this.down('KeyS');
    const left = this.down('ArrowLeft') || this.down('KeyA');
    const right = this.down('ArrowRight') || this.down('KeyD');
    return {
      throttle: up ? 1 : 0,
      brake: downKey ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: this.down('Space'),
    };
  }

  setRegions(regions) {
    this.regions = regions;
  }

  // Returns the id of a region clicked this frame, or null.
  clickedRegion() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    for (const r of this.regions) {
      if (this.mouse.x >= r.x && this.mouse.x <= r.x + r.w && this.mouse.y >= r.y && this.mouse.y <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  hoverRegion() {
    for (const r of this.regions) {
      if (this.mouse.x >= r.x && this.mouse.x <= r.x + r.w && this.mouse.y >= r.y && this.mouse.y <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  // Call at the end of each frame so wasPressed() is fresh next frame.
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
