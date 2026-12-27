/** Keyboard + touch input, merged into analog steer/throttle + nitro */
export class Input {
  private keys = new Set<string>();
  private queuedShot = false;
  touch = {
    left: false,
    right: false,
    nitro: false,
    brake: false,
    gas: false,
    fire: false,
  };
  /** -1..1 analogue from a touch drag zone */
  touchSteer = 0;
  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    this.keys.add(e.code);
    if (e.code === "KeyF" && !e.repeat) this.queueShot();
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
        e.code,
      )
    )
      e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  enabled = true;
  reset() {
    this.keys.clear();
    this.queuedShot = false;
    this.touch = {
      left: false,
      right: false,
      nitro: false,
      brake: false,
      gas: false,
      fire: false,
    };
    this.touchSteer = 0;
  }
  private onBlur = () => this.reset();
  constructor() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  isDown(code: string) {
    return this.keys.has(code);
  }

  queueShot() {
    this.queuedShot = true;
  }

  takeShot() {
    const requested =
      this.queuedShot || this.keys.has("KeyF") || this.touch.fire;
    this.queuedShot = false;
    return requested;
  }

  get steer(): number {
    let s = 0;
    if (this.isDown("ArrowLeft") || this.isDown("KeyA")) s -= 1;
    if (this.isDown("ArrowRight") || this.isDown("KeyD")) s += 1;
    if (this.touch.left) s -= 1;
    if (this.touch.right) s += 1;
    s += this.touchSteer;
    return Math.max(-1, Math.min(1, s));
  }

  get throttle(): number {
    if (this.isDown("ArrowDown") || this.isDown("KeyS") || this.touch.brake)
      return -1;
    return this.isDown("ArrowUp") || this.isDown("KeyW") || this.touch.gas
      ? 1
      : 0;
  }

  get nitro(): boolean {
    return (
      this.isDown("ShiftLeft") ||
      this.isDown("ShiftRight") ||
      this.isDown("Space") ||
      this.touch.nitro
    );
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
  }
}
