const RATE = 22050;

type WaveKind = 'sin' | 'sq' | 'tri' | 'noise';
type Part = [number, number, number, WaveKind];

const SOUND_RECIPES: Record<string, Part[]> = {
  click: [[900, 0.035, 0.3, 'sq']],
  card: [
    [0, 0.045, 0.45, 'noise'],
    [300, 0.07, 0.45, 'sin'],
  ],
  turn: [
    [660, 0.1, 0.5, 'sin'],
    [990, 0.18, 0.5, 'sin'],
  ],
  win: [
    [523, 0.11, 0.45, 'tri'],
    [659, 0.11, 0.45, 'tri'],
    [784, 0.11, 0.45, 'tri'],
    [1047, 0.35, 0.5, 'tri'],
  ],
  lose: [
    [440, 0.16, 0.42, 'tri'],
    [370, 0.16, 0.42, 'tri'],
    [294, 0.36, 0.42, 'tri'],
  ],
  chat: [
    [1180, 0.05, 0.32, 'sin'],
    [1560, 0.09, 0.32, 'sin'],
  ],
  tick: [[1500, 0.03, 0.25, 'sq']],
  start: [
    [392, 0.09, 0.42, 'tri'],
    [523, 0.09, 0.42, 'tri'],
    [784, 0.2, 0.42, 'tri'],
  ],
  end: [
    [600, 0.12, 0.38, 'tri'],
    [600, 0.22, 0.38, 'tri'],
  ],
  alert: [
    [880, 0.08, 0.52, 'tri'],
    [0, 0.03, 0, 'sin'],
    [1175, 0.15, 0.55, 'tri'],
  ],
  bomb: [
    [180, 0.08, 0.55, 'sq'],
    [0, 0.1, 0.55, 'noise'],
    [110, 0.16, 0.48, 'tri'],
  ],
  hu: [
    [659, 0.08, 0.48, 'tri'],
    [784, 0.08, 0.48, 'tri'],
    [1047, 0.24, 0.55, 'tri'],
  ],
};

class SfxEngine {
  enabled = true;
  private ctx: AudioContext | null = null;
  private buffers: Record<string, AudioBuffer> = {};
  private lastMs: Record<string, number> = {};

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureCtx();
  }

  hasSound(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(SOUND_RECIPES, name);
  }

  play(name: string): void {
    if (!this.enabled || !this.hasSound(name)) return;
    const now = performance.now();
    if (now - (this.lastMs[name] ?? -1000) < 60) return;
    this.lastMs[name] = now;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    let buf = this.buffers[name];
    if (!buf) {
      const recipe = SOUND_RECIPES[name];
      if (!recipe) return;
      buf = this.make(recipe);
      this.buffers[name] = buf;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = 0.65;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private make(parts: Part[]): AudioBuffer {
    const ctx = this.ctx!;
    let total = 0;
    for (const p of parts) {
      total += Math.floor(p[1] * RATE);
    }
    const buf = ctx.createBuffer(1, Math.max(1, total), RATE);
    const data = buf.getChannelData(0);
    let off = 0;
    let seed = 7;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };
    for (const [f, dur, vol, kind] of parts) {
      const n = Math.floor(dur * RATE);
      const att = Math.max(1, Math.floor(0.004 * RATE));
      for (let i = 0; i < n; i++) {
        const t = i / RATE;
        const env = Math.min(1, i / att) * Math.pow(1 - i / n, 1.6);
        const ph = (f * t) % 1;
        let v = 0;
        if (kind === 'sin') v = Math.sin(Math.PI * 2 * ph);
        else if (kind === 'sq') v = ph < 0.5 ? 1 : -1;
        else if (kind === 'tri') v = 4 * Math.abs(ph - 0.5) - 1;
        else v = rand();
        data[off++] = Math.max(-1, Math.min(1, v * env * vol));
      }
    }
    return buf;
  }
}

export const Sfx = new SfxEngine();
