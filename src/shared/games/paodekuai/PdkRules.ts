export const SUITS = ['♠', '♥', '♣', '♦'] as const;

export const TYPE_NAMES: Record<string, string> = {
  single: '单张',
  pair: '对子',
  pairs: '连对',
  triple: '三带二',
  straight: '顺子',
  plane: '飞机',
  bomb: '炸弹',
};

export interface PdkPattern {
  type: string;
  rank: number;
  len: number;
  n: number;
  short?: boolean;
}

export function rank(c: number): number {
  return Math.floor(c / 4) + 3;
}

export function suit(c: number): number {
  return c % 4;
}

export function rankText(r: number): string {
  if (r === 11) return 'J';
  if (r === 12) return 'Q';
  if (r === 13) return 'K';
  if (r === 14) return 'A';
  if (r === 15) return '2';
  return String(r);
}

export function cardId(r: number, s: number): number {
  return (r - 3) * 4 + s;
}

export function sortHand(cards: number[]): number[] {
  return [...cards].sort((a, b) => b - a);
}

function counts(cards: number[]): Map<number, number> {
  const c = new Map<number, number>();
  for (const x of cards) {
    const r = rank(x);
    c.set(r, (c.get(r) ?? 0) + 1);
  }
  return c;
}

function isRun(ranks: number[]): boolean {
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

export function classify(cards: number[], isFinal: boolean): PdkPattern | null {
  const n = cards.length;
  if (n === 0) return null;
  const cnt = counts(cards);
  const ranks = Array.from(cnt.keys()).sort((a, b) => a - b);
  const top = ranks[ranks.length - 1];
  if (n === 1) return { type: 'single', rank: top, len: 1, n: 1 };
  if (n === 2 && ranks.length === 1) return { type: 'pair', rank: top, len: 1, n: 2 };
  if (n === 4 && ranks.length === 1) return { type: 'bomb', rank: top, len: 1, n: 4 };
  if (n >= 5 && ranks.length === n && top <= 14 && isRun(ranks)) {
    return { type: 'straight', rank: top, len: n, n };
  }
  if (n >= 4 && n % 2 === 0 && ranks.length === n / 2 && top <= 14 && isRun(ranks)) {
    if (ranks.every((r) => cnt.get(r) === 2)) {
      return { type: 'pairs', rank: top, len: n / 2, n };
    }
  }
  const trip: number[] = [];
  for (const r of ranks) {
    if ((cnt.get(r) ?? 0) >= 3) trip.push(r);
  }
  let best: PdkPattern | null = null;
  for (let i = 0; i < trip.length; i++) {
    for (let j = i; j < trip.length; j++) {
      const seq = trip.slice(i, j + 1);
      const k = seq.length;
      if (k > 1 && (!isRun(seq) || seq[k - 1] > 14)) continue;
      const need = 5 * k;
      if (n === need || (isFinal && n >= 3 * k && n < need)) {
        if (!best || k > best.len) {
          best = {
            type: k === 1 ? 'triple' : 'plane',
            rank: seq[k - 1],
            len: k,
            n,
            short: n !== need,
          };
        }
      }
    }
  }
  return best;
}

export function describe(p: PdkPattern): string {
  const t = p.type;
  let nm = TYPE_NAMES[t] ?? t;
  if (t === 'triple' && p.short) {
    nm = p.n === 4 ? '三带一' : '三张';
  }
  return nm;
}

export function canBeat(p: PdkPattern | null, prev: PdkPattern | null): boolean {
  if (!p) return false;
  if (!prev) return true;
  if (p.type === 'bomb') {
    return prev.type !== 'bomb' || p.rank > prev.rank;
  }
  if (prev.type === 'bomb' || p.type !== prev.type) return false;
  if (p.len !== prev.len) return false;
  if (p.type !== 'triple' && p.type !== 'plane' && p.n !== prev.n) return false;
  if ((p.type === 'triple' || p.type === 'plane') && p.n > prev.n) return false;
  return p.rank > prev.rank;
}

function groups(hand: number[]): Map<number, number[]> {
  const g = new Map<number, number[]>();
  const asc = [...hand].sort((a, b) => a - b);
  for (const c of asc) {
    const r = rank(c);
    const list = g.get(r);
    if (list) list.push(c);
    else g.set(r, [c]);
  }
  return g;
}

function kick(g: Map<number, number[]>, excl: number[], count: number): number[] {
  const out: number[] = [];
  for (const want of [1, 2, 3]) {
    for (let r = 3; r <= 15; r++) {
      if (out.length >= count) return out;
      const arr = g.get(r);
      if (excl.includes(r) || !arr || arr.length !== want) continue;
      for (const c of arr) {
        if (out.length < count) out.push(c);
      }
    }
  }
  return out;
}

export function options(hand: number[]): number[][] {
  const g = groups(hand);
  const out: number[][] = [];
  const seen = new Set<string>();
  const add = (cards: number[]) => {
    if (cards.length === 0) return;
    const key = sortHand(cards).join(',');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cards);
    }
  };
  add([...hand]);
  for (let r = 3; r <= 15; r++) {
    const arr = g.get(r);
    if (!arr) continue;
    add([arr[0]]);
    if (arr.length >= 2) add(arr.slice(0, 2));
    if (arr.length >= 3) {
      const k = kick(g, [r], 2);
      add([...arr.slice(0, 3), ...k]);
    }
    if (arr.length === 4) add([...arr]);
  }
  for (let start = 3; start <= 10; start++) {
    for (let l = 5; l <= 12; l++) {
      const top = start + l - 1;
      if (top > 14) break;
      const cards: number[] = [];
      let ok = true;
      for (let r = start; r <= top; r++) {
        const arr = g.get(r);
        if (!arr) {
          ok = false;
          break;
        }
        cards.push(arr[0]);
      }
      if (!ok) break;
      add(cards);
    }
  }
  for (let start = 3; start <= 13; start++) {
    for (let l = 2; l <= 8; l++) {
      const top = start + l - 1;
      if (top > 14) break;
      const cards: number[] = [];
      let ok = true;
      for (let r = start; r <= top; r++) {
        const arr = g.get(r);
        if (!arr || arr.length < 2) {
          ok = false;
          break;
        }
        cards.push(...arr.slice(0, 2));
      }
      if (!ok) break;
      add(cards);
    }
  }
  for (let start = 3; start <= 13; start++) {
    for (let l = 2; l <= 4; l++) {
      const top = start + l - 1;
      if (top > 14) break;
      const cards: number[] = [];
      const used: number[] = [];
      let ok = true;
      for (let r = start; r <= top; r++) {
        const arr = g.get(r);
        if (!arr || arr.length < 3) {
          ok = false;
          break;
        }
        cards.push(...arr.slice(0, 3));
        used.push(r);
      }
      if (!ok) break;
      add([...cards, ...kick(g, used, 2 * l)]);
    }
  }
  return out;
}

export function candidates(hand: number[], prev: PdkPattern | null): [number[], PdkPattern][] {
  const out: [number[], PdkPattern][] = [];
  for (const o of options(hand)) {
    const p = classify(o, o.length === hand.length);
    if (!p) continue;
    if (canBeat(p, prev)) out.push([o, p]);
  }
  return out;
}

export function minRank(cards: number[]): number {
  let m = 99;
  for (const c of cards) m = Math.min(m, rank(c));
  return m;
}

export function maxCard(hand: number[]): number {
  let best = -1;
  for (const c of hand) {
    if (best < 0 || rank(c) > rank(best) || (rank(c) === rank(best) && c > best)) {
      best = c;
    }
  }
  return best;
}
