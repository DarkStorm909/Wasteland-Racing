class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, endFreq, dur, type = 'sawtooth', vol = 0.08) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  shoot(type) {
    if (type === 'plasma') this.playTone(900, 220, 0.12, 'sine', 0.06);
    else if (type === 'rail') this.playTone(1200, 90, 0.28, 'square', 0.09);
    else if (type === 'rocket') this.playTone(220, 60, 0.3, 'sawtooth', 0.09);
    else if (type === 'laser') this.playTone(1400, 980, 0.06, 'sine', 0.04);
    else if (type === 'flak') this.playTone(180, 45, 0.16, 'triangle', 0.11);
    else this.playTone(320, 80, 0.08, 'sawtooth', 0.05);
  }

  explosion() {
    this.playTone(110, 28, 0.45, 'sawtooth', 0.14);
  }

  nitro() {
    this.playTone(140, 320, 0.16, 'triangle', 0.05);
  }

  gadget() {
    this.playTone(440, 880, 0.22, 'sine', 0.08);
  }

  capture() {
    this.playTone(330, 440, 0.18, 'triangle', 0.1);
    setTimeout(() => this.playTone(440, 660, 0.25, 'triangle', 0.1), 160);
  }

  click() {
    this.playTone(600, 400, 0.05, 'sine', 0.04);
  }
}

export const sfx = new SoundFX();
