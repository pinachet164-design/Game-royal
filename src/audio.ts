export class Sfx {
  private ctx: AudioContext | null = null;
  enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  private audio(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    volume = 0.12,
    delay = 0,
  ) {
    const ctx = this.audio();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  swap() {
    this.blip(320, 0.08, 'sine', 0.05);
  }

  match(combo: number) {
    const freq = 420 + Math.min(combo, 6) * 70;
    this.blip(freq, 0.12, 'triangle', 0.09);
    this.blip(freq * 1.5, 0.08, 'sine', 0.04, 0.04);
  }

  bad() {
    this.blip(170, 0.13, 'sawtooth', 0.045);
  }

  crack() {
    this.blip(760, 0.07, 'square', 0.035);
  }

  star(index: number) {
    this.blip(660 + index * 200, 0.18, 'triangle', 0.09, index * 0.11);
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.blip(f, 0.28, 'triangle', 0.09, i * 0.12));
  }

  lose() {
    [392, 330, 262].forEach((f, i) => this.blip(f, 0.3, 'sine', 0.08, i * 0.14));
  }

  click() {
    this.blip(520, 0.06, 'sine', 0.05);
  }
}
