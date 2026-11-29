const RATE = 16000;
const GAIN_DB = Math.pow(10, -13 / 20);

interface SongDef {
  bpm: number;
  chords: number[];
  minor: boolean[];
  melody: [number, number][];
  hat: boolean;
}

const HALL: SongDef = {
  bpm: 84,
  chords: [48, 45, 41, 43, 48, 45, 41, 43],
  minor: [false, true, false, false, false, true, false, false],
  melody: [
    [76, 2], [79, 2], [81, 2], [79, 2],
    [76, 4], [74, 2], [72, 2],
    [74, 2], [76, 2], [79, 2], [76, 2],
    [74, 6], [-1, 2],
    [76, 2], [79, 2], [81, 2], [84, 2],
    [81, 4], [79, 2], [76, 2],
    [74, 2], [76, 2], [74, 2], [72, 2],
    [72, 6], [-1, 2],
  ],
  hat: false,
};

const GAME: SongDef = {
  bpm: 108,
  chords: [45, 41, 43, 40, 45, 41, 43, 45],
  minor: [true, false, false, true, true, false, false, true],
  melody: [
    [69, 1], [72, 1], [76, 2], [74, 1], [72, 1], [69, 2],
    [67, 2], [69, 2], [72, 2], [74, 2],
    [76, 1], [79, 1], [76, 2], [74, 2], [72, 2],
    [74, 6], [-1, 2],
    [69, 1], [72, 1], [76, 2], [79, 2], [81, 2],
    [79, 2], [76, 2], [74, 2], [76, 2],
    [72, 2], [74, 2], [72, 1], [69, 1], [67, 2],
    [69, 6], [-1, 2],
  ],
  hat: true,
};

function hz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function pluck(buf: Float32Array, start: number, f: number, dur: number, vol: number, decay: number): void {
  const n = Math.floor(dur * RATE);
  const total = buf.length;
  const att = Math.max(1, Math.floor(0.006 * RATE));
  const w = (Math.PI * 2 * f) / RATE;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, i / att) * Math.exp(-t * decay);
    const v = Math.sin(w * i) + 0.35 * Math.sin(2 * w * i) + 0.12 * Math.sin(3 * w * i);
    const j = (start + i) % total;
    buf[j] += v * env * vol;
  }
}

function bass(buf: Float32Array, start: number, f: number, dur: number, vol: number): void {
  const n = Math.floor(dur * RATE);
  const total = buf.length;
  const att = Math.max(1, Math.floor(0.01 * RATE));
  for (let i = 0; i < n; i++) {
    const ph = ((f * i) / RATE) % 1;
    const v = 4 * Math.abs(ph - 0.5) - 1;
    const env = Math.min(1, i / att) * Math.exp((-i / RATE) * 2.2);
    buf[(start + i) % total] += v * env * vol;
  }
}

function pad(buf: Float32Array, start: number, f: number, dur: number, vol: number): void {
  const n = Math.floor(dur * RATE);
  const total = buf.length;
  const w = (Math.PI * 2 * f) / RATE;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const env = Math.sin(Math.PI * x);
    buf[(start + i) % total] += Math.sin(w * i) * env * vol;
  }
}

function hat(buf: Float32Array, start: number, vol: number): void {
  const n = Math.floor(0.03 * RATE);
  const total = buf.length;
  let seed = (start + 13) >>> 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const r = (seed / 0xffffffff) * 2 - 1;
    const env = 1 - i / n;
    buf[(start + i) % total] += r * env * env * vol;
  }
}

function renderSong(song: SongDef): Float32Array {
  const step = 60 / song.bpm / 2;
  const sps = Math.floor(step * RATE);
  const total = sps * 64;
  const buf = new Float32Array(total);
  let pos = 0;
  for (const [m, ln] of song.melody) {
    if (m >= 0) {
      pluck(buf, pos * sps, hz(m), Math.min(ln * step + 0.6, 2.2), 0.42, 2.6);
    }
    pos += ln;
  }
  for (let b = 0; b < 8; b++) {
    const root = song.chords[b];
    for (const beat of [0, 4]) {
      bass(buf, (b * 8 + beat) * sps, hz(root), step * 3.5, 0.3);
    }
    const third = song.minor[b] ? 3 : 4;
    for (const iv of [12, 12 + third, 19]) {
      pad(buf, b * 8 * sps, hz(root + iv), step * 8, 0.045);
    }
    if (song.hat) {
      for (let k = 0; k < 4; k++) {
        hat(buf, (b * 8 + k * 2 + 1) * sps, 0.05);
      }
    }
  }
  let peak = 0.001;
  for (let i = 0; i < total; i++) {
    const av = Math.abs(buf[i]);
    if (av > peak) peak = av;
  }
  const g = 0.85 / peak;
  for (let i = 0; i < total; i++) {
    buf[i] = Math.max(-1, Math.min(1, buf[i] * g));
  }
  return buf;
}

class MusicEngine {
  enabled = true;
  private ctx: AudioContext | null = null;
  private buffers: Record<'hall' | 'game', AudioBuffer | null> = { hall: null, game: null };
  private raw: Record<'hall' | 'game', Float32Array | null> = { hall: null, game: null };
  private want: 'hall' | 'game' = 'hall';
  private playingTrack: 'hall' | 'game' | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private unlocked = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.apply();
  }

  playTrack(name: 'hall' | 'game'): void {
    if (this.want === name && this.source) return;
    this.want = name;
    this.apply();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.apply();
  }

  private getBuffer(name: 'hall' | 'game'): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.buffers[name]) {
      if (!this.raw[name]) {
        this.raw[name] = renderSong(name === 'hall' ? HALL : GAME);
      }
      const samples = this.raw[name]!;
      const ab = this.ctx.createBuffer(1, samples.length, RATE);
      ab.getChannelData(0).set(samples);
      this.buffers[name] = ab;
    }
    return this.buffers[name];
  }

  private apply(): void {
    if (!this.unlocked || !this.ctx) return;
    if (!this.enabled) {
      this.stopCurrent();
      return;
    }
    if (this.playingTrack === this.want && this.source) return;
    this.stopCurrent();
    const buf = this.getBuffer(this.want);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(GAIN_DB, now + 1.5);
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start();
    this.source = src;
    this.gain = g;
    this.playingTrack = this.want;
  }

  private stopCurrent(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // ignore
      }
      this.source.disconnect();
      this.source = null;
    }
    if (this.gain) {
      this.gain.disconnect();
      this.gain = null;
    }
    this.playingTrack = null;
  }
}

export const Music = new MusicEngine();
