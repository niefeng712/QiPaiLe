export interface DdzPattern {
  type: string;
  rank: number;
  len: number;
  n: number;
  level: number;
}

export const TYPE_NAMES: Record<string, string> = {
  single: '单张',
  pair: '对子',
  triple: '三张',
  triple_1: '三带一',
  triple_2: '三带二',
  straight: '顺子',
  pair_straight: '连对',
  plane: '飞机',
  plane_1: '飞机带翅膀',
  plane_2: '飞机带对子',
  four_2: '四带二',
  four_22: '四带两对',
  bomb: '炸弹',
  rocket: '王炸',
};

export const BOMB_NAMES: Record<number, string> = {
  1: '软炸弹',
  2: '炸弹',
  3: '癞子炸弹',
};

export function cardRank(c: number): number {
  const f = c % 54;
  if (f === 52) return 16;
  if (f === 53) return 17;
  return Math.floor(f / 4) + 3;
}

export function cardSuit(c: number): number {
  const f = c % 54;
  if (f >= 52) return -1;
  return f % 4;
}

export function rankText(r: number): string {
  switch (r) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    case 15:
      return '2';
    case 16:
      return '小王';
    case 17:
      return '大王';
    default:
      return String(r);
  }
}

export function sortHand(cards: number[]): number[] {
  const keys = cards.map((ci) => ((ci % 54) * 2 + Math.floor(ci / 54)) * 1000 + ci);
  keys.sort((a, b) => b - a);
  return keys.map((k) => k % 1000);
}

export function describe(p: DdzPattern | Record<string, unknown>, twoDecks = false): string {
  const t = String(p.type ?? '');
  if (t === 'bomb') {
    const lv = Number(p.level ?? 2);
    let nm = BOMB_NAMES[lv] ?? '炸弹';
    const pn = Number(p.n ?? 4);
    if (pn > 4) nm = `${pn}张炸弹`;
    return `${nm} ${rankText(Number(p.rank ?? 0))}`;
  }
  if (t === 'rocket') {
    return twoDecks ? '天王炸' : '王炸';
  }
  return TYPE_NAMES[t] ?? t;
}

export function isBomb(p: DdzPattern | Record<string, unknown> | null | undefined): boolean {
  if (!p) return false;
  const t = String(p.type ?? '');
  return t === 'bomb' || t === 'rocket';
}

function pat(type: string, rank: number, len: number, n: number): DdzPattern {
  return { type, rank, len, n, level: 0 };
}

function consecutive(ranks: number[]): boolean {
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

export function classify(cnt: Map<number, number>, n: number, twoDecks = false): DdzPattern[] {
  const out: DdzPattern[] = [];
  const ranks: number[] = [];
  for (const [r, c] of cnt.entries()) {
    if (c > 0) ranks.push(r);
  }
  ranks.sort((a, b) => a - b);
  if (ranks.length === 0) return out;
  const top = ranks[ranks.length - 1];
  const c16 = cnt.get(16) ?? 0;
  const c17 = cnt.get(17) ?? 0;

  if (n === 1) {
    out.push(pat('single', ranks[0], 1, 1));
  } else if (n === 2) {
    if (!twoDecks && c16 === 1 && c17 === 1) {
      const rk = pat('rocket', 17, 1, 2);
      rk.level = 9;
      out.push(rk);
    } else if (ranks.length === 1 && (top < 16 || twoDecks)) {
      out.push(pat('pair', top, 1, 2));
    }
  } else if (n === 3) {
    if (ranks.length === 1 && top < 16) {
      out.push(pat('triple', top, 1, 3));
    }
  }

  if (n >= 4 && ranks.length === 1 && top < 16 && (n === 4 || (twoDecks && n <= 8))) {
    out.push(pat('bomb', top, 1, n));
  }
  if (twoDecks && n === 4 && c16 === 2 && c17 === 2) {
    const rk2 = pat('rocket', 17, 1, 4);
    rk2.level = 9;
    out.push(rk2);
  }
  if (!twoDecks && n === 4 && ranks.length === 2) {
    for (const r of ranks) {
      if ((cnt.get(r) ?? 0) === 3 && r < 16) {
        out.push(pat('triple_1', r, 1, 4));
      }
    }
  }
  if (n === 5 && ranks.length === 2) {
    for (const r of ranks) {
      const other = r === ranks[1] ? ranks[0] : ranks[1];
      if ((cnt.get(r) ?? 0) === 3 && (cnt.get(other) ?? 0) === 2 && r < 16 && other < 16) {
        out.push(pat('triple_2', r, 1, 5));
      }
    }
  }
  if (!twoDecks && n === 6) {
    for (const r of ranks) {
      if ((cnt.get(r) ?? 0) === 4 && r < 16) {
        out.push(pat('four_2', r, 1, 6));
      }
    }
  }
  if (!twoDecks && n === 8 && ranks.length === 3) {
    for (const r of ranks) {
      if ((cnt.get(r) ?? 0) === 4 && r < 16) {
        let ok = true;
        for (const o of ranks) {
          if (o !== r && ((cnt.get(o) ?? 0) !== 2 || o >= 16)) {
            ok = false;
          }
        }
        if (ok) out.push(pat('four_22', r, 1, 8));
      }
    }
  }
  if (n >= 5 && ranks.length === n && top <= 14 && consecutive(ranks)) {
    out.push(pat('straight', top, n, n));
  }
  if (n >= 6 && n % 2 === 0 && ranks.length === n / 2 && top <= 14 && consecutive(ranks)) {
    if (ranks.every((r) => (cnt.get(r) ?? 0) === 2)) {
      out.push(pat('pair_straight', top, n / 2, n));
    }
  }
  for (let k = 2; k <= 6; k++) {
    if (n === 3 * k && ranks.length === k && top <= 14 && consecutive(ranks)) {
      if (ranks.every((r) => (cnt.get(r) ?? 0) === 3)) {
        out.push(pat('plane', top, k, n));
      }
    }
    if (n === 4 * k || n === 5 * k) {
      for (let start = 3; start <= 15 - k; start++) {
        let ok2 = true;
        for (let r = start; r < start + k; r++) {
          if ((cnt.get(r) ?? 0) < 3) {
            ok2 = false;
            break;
          }
        }
        if (!ok2) continue;
        const tTop = start + k - 1;
        if (n === 4 * k) {
          if (!twoDecks) out.push(pat('plane_1', tTop, k, n));
        } else {
          let restOk = true;
          for (const r of ranks) {
            let left = cnt.get(r) ?? 0;
            if (r >= start && r <= tTop) left -= 3;
            if (left % 2 !== 0 || (left > 0 && r >= 16)) {
              restOk = false;
            }
          }
          if (restOk) out.push(pat('plane_2', tTop, k, n));
        }
      }
    }
  }
  return out;
}

function subsRec(l: number, start: number, cur: number[], out: number[][]): void {
  if (cur.length === l) {
    out.push([...cur]);
    return;
  }
  for (let r = start; r < 16; r++) {
    cur.push(r);
    subsRec(l, r, cur, out);
    cur.pop();
  }
}

export function bombLevel(cards: number[], r: number, laizi: number): number {
  if (laizi <= 0) return 2;
  let natural = 0;
  for (const c of cards) {
    if (cardRank(c) === r) natural++;
  }
  if (natural === 4 && r === laizi) return 3;
  if (natural === 4) return 2;
  return 1;
}

export function evaluate(cards: number[], laizi: number, twoDecks = false): DdzPattern[] {
  const n = cards.length;
  const out: DdzPattern[] = [];
  if (n === 0) return out;
  const base = new Map<number, number>();
  let lz = 0;
  for (const c of cards) {
    const r = cardRank(c);
    if (laizi > 0 && r === laizi) {
      lz++;
    } else {
      base.set(r, (base.get(r) ?? 0) + 1);
    }
  }
  const subs: number[][] = [];
  subsRec(lz, 3, [], subs);
  const seen = new Set<string>();
  for (const s of subs) {
    const cnt = new Map(base);
    for (const r of s) {
      cnt.set(r, (cnt.get(r) ?? 0) + 1);
    }
    for (const p of classify(cnt, n, twoDecks)) {
      if (p.type === 'bomb') {
        p.level = bombLevel(cards, p.rank, laizi);
      }
      const key = `${p.type}|${p.rank}|${p.len}|${p.level}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(p);
      }
    }
  }
  return out;
}

export function canBeat(p: DdzPattern, prev: DdzPattern | null): boolean {
  if (!prev || !prev.type) return true;
  const t = p.type;
  const pt = prev.type;
  if (t === 'rocket') return pt !== 'rocket';
  if (pt === 'rocket') return false;
  if (t === 'bomb') {
    if (pt !== 'bomb') return true;
    if (p.level !== prev.level) return p.level > prev.level;
    if (p.n !== prev.n) return p.n > prev.n;
    return p.rank > prev.rank;
  }
  if (pt === 'bomb') return false;
  return t === pt && p.len === prev.len && p.n === prev.n && p.rank > prev.rank;
}

export function choosePattern(
  cards: number[],
  laizi: number,
  prev: DdzPattern | null,
  twoDecks = false,
): DdzPattern | null {
  const pats = evaluate(cards, laizi, twoDecks);
  if (pats.length === 0) return null;
  let best: DdzPattern | null = null;
  if (prev && prev.type) {
    for (const p of pats) {
      if (!canBeat(p, prev)) continue;
      if (!best) {
        best = p;
        continue;
      }
      const pb = isBomb(p);
      const bb = isBomb(best);
      if (pb !== bb) {
        if (!pb) best = p;
      } else if (p.level < best.level || (p.level === best.level && p.rank < best.rank)) {
        best = p;
      }
    }
    return best;
  }
  for (const p of pats) {
    if (!best) {
      best = p;
      continue;
    }
    if (p.level !== best.level) {
      if (p.level > best.level) best = p;
    } else if (p.rank > best.rank) {
      best = p;
    }
  }
  return best;
}

export function groupsOf(hand: number[]): Map<number, number[]> {
  const g = new Map<number, number[]>();
  for (const c of sortHand(hand)) {
    const r = cardRank(c);
    const arr = g.get(r) ?? [];
    arr.push(c);
    g.set(r, arr);
  }
  return g;
}

function cntOf(g: Map<number, number[]>, r: number): number {
  return g.get(r)?.length ?? 0;
}

function kickers(g: Map<number, number[]>, excl: number[], count: number, per: number): number[] {
  const out: number[] = [];
  let used = 0;
  for (let passI = 0; passI < 2; passI++) {
    for (let r = 3; r < 16; r++) {
      if (used >= count) break;
      if (excl.includes(r)) continue;
      const c = cntOf(g, r);
      if (c < per || c >= 4) continue;
      if (passI === 0 && c !== per) continue;
      if (passI === 1 && c === per) continue;
      out.push(...g.get(r)!.slice(0, per));
      used++;
    }
  }
  return used < count ? [] : out;
}

function dedupeValid(
  lists: number[][],
  laizi: number,
  prev: DdzPattern | null,
  twoDecks: boolean,
): number[][] {
  const out: number[][] = [];
  const seen = new Set<string>();
  for (const c of lists) {
    if (c.length === 0) continue;
    const key = sortHand(c).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    if (!choosePattern(c, laizi, prev, twoDecks)) continue;
    out.push(c);
  }
  return out;
}

function rockets(g: Map<number, number[]>, twoDecks: boolean): number[][] {
  const out: number[][] = [];
  if (!twoDecks && cntOf(g, 16) === 1 && cntOf(g, 17) === 1) {
    out.push([g.get(16)![0], g.get(17)![0]]);
  }
  if (twoDecks && cntOf(g, 16) === 2 && cntOf(g, 17) === 2) {
    out.push([...g.get(16)!, ...g.get(17)!]);
  }
  return out;
}

export function followCandidates(
  hand: number[],
  laizi: number,
  prev: DdzPattern,
  twoDecks = false,
): number[][] {
  const g = groupsOf(hand);
  const cands: number[][] = [];
  const t = prev.type;
  const pr = prev.rank;
  const k = prev.len;

  if (t === 'single') {
    for (const want of [1, 2, 3]) {
      for (let r = pr + 1; r < 18; r++) {
        if (cntOf(g, r) === want) cands.push([g.get(r)![0]]);
      }
    }
  } else if (t === 'pair') {
    for (const want of [2, 3]) {
      for (let r = pr + 1; r < (twoDecks ? 18 : 16); r++) {
        if (cntOf(g, r) === want) cands.push(g.get(r)!.slice(0, 2));
      }
    }
  } else if (t === 'triple' || t === 'triple_1' || t === 'triple_2') {
    for (let r = pr + 1; r < 16; r++) {
      if (cntOf(g, r) === 3) {
        const base = g.get(r)!.slice(0, 3);
        if (t === 'triple') {
          cands.push(base);
        } else {
          const kick = kickers(g, [r], 1, t === 'triple_1' ? 1 : 2);
          if (kick.length > 0) cands.push([...base, ...kick]);
        }
      }
    }
  } else if (['straight', 'pair_straight', 'plane', 'plane_1', 'plane_2'].includes(t)) {
    const per = t === 'pair_straight' ? 2 : t.startsWith('plane') ? 3 : 1;
    for (let top = pr + 1; top < 15; top++) {
      const start = top - k + 1;
      if (start < 3) continue;
      let ok = true;
      const cards: number[] = [];
      const used: number[] = [];
      for (let r = start; r <= top; r++) {
        if (cntOf(g, r) < per) {
          ok = false;
          break;
        }
        cards.push(...g.get(r)!.slice(0, per));
        used.push(r);
      }
      if (!ok) continue;
      if (t === 'plane_1' || t === 'plane_2') {
        const kick2 = kickers(g, used, k, t === 'plane_1' ? 1 : 2);
        if (kick2.length === 0) continue;
        cards.push(...kick2);
      }
      cands.push(cards);
    }
  } else if (t === 'four_2' || t === 'four_22') {
    for (let r = pr + 1; r < 16; r++) {
      if (cntOf(g, r) === 4) {
        const kick3 = kickers(g, [r], 2, t === 'four_2' ? 1 : 2);
        if (kick3.length > 0) cands.push([...g.get(r)!, ...kick3]);
      }
    }
  }

  const lz = laizi > 0 ? (g.get(laizi) ?? []) : [];
  if (lz.length > 0 && (t === 'single' || t === 'pair' || t === 'triple')) {
    const needN = t === 'single' ? 1 : t === 'pair' ? 2 : 3;
    for (let r = pr + 1; r < 16; r++) {
      if (r === laizi) continue;
      const nat = cntOf(g, r);
      const need = needN - nat;
      if (nat >= 1 && need >= 1 && need <= lz.length) {
        cands.push([...g.get(r)!, ...lz.slice(0, need)]);
      }
    }
  }

  const bombs: number[][] = [];
  if (t !== 'rocket') {
    for (let r = 3; r < 16; r++) {
      const c = cntOf(g, r);
      for (let sz = 4; sz <= c; sz++) {
        bombs.push(g.get(r)!.slice(0, sz));
      }
    }
    if (lz.length > 0) {
      for (let r = 3; r < 16; r++) {
        if (r === laizi) continue;
        const nat2 = cntOf(g, r);
        if (nat2 >= 1 && nat2 < 4 && nat2 + lz.length >= 4) {
          bombs.push([...g.get(r)!, ...lz.slice(0, 4 - nat2)]);
        }
      }
    }
    bombs.push(...rockets(g, twoDecks));
  }

  return dedupeValid([...cands, ...bombs], laizi, prev, twoDecks);
}

export function leadOptions(hand: number[], laizi: number, twoDecks = false): number[][] {
  const g = groupsOf(hand);
  const opts: number[][] = [];
  opts.push([...hand]);

  for (let start = 3; start < 11; start++) {
    if (cntOf(g, start - 1) >= 1 && cntOf(g, start - 1) < 4 && start > 3) continue;
    const run: number[] = [];
    let r = start;
    while (r <= 14 && cntOf(g, r) >= 1 && cntOf(g, r) < 4) {
      run.push(g.get(r)![0]);
      r++;
    }
    if (run.length >= 5) opts.push(run);
  }

  for (let start = 3; start < 13; start++) {
    const run2: number[] = [];
    let r2 = start;
    while (r2 <= 14 && cntOf(g, r2) >= 2 && cntOf(g, r2) < 4) {
      run2.push(...g.get(r2)!.slice(0, 2));
      r2++;
    }
    if (run2.length >= 6) opts.push(run2);
  }

  for (let start = 3; start < 14; start++) {
    const used: number[] = [];
    let r3 = start;
    const cards: number[] = [];
    while (r3 <= 14 && cntOf(g, r3) === 3) {
      used.push(r3);
      cards.push(...g.get(r3)!);
      r3++;
    }
    if (used.length >= 2) {
      const k1 = kickers(g, used, used.length, 1);
      if (k1.length > 0) opts.push([...cards, ...k1]);
      const k2 = kickers(g, used, used.length, 2);
      if (k2.length > 0) opts.push([...cards, ...k2]);
      opts.push(cards);
    }
  }

  for (let r = 3; r < 16; r++) {
    if (cntOf(g, r) === 3) {
      const base = [...g.get(r)!];
      const s1 = kickers(g, [r], 1, 1);
      if (s1.length > 0) opts.push([...base, ...s1]);
      const s2 = kickers(g, [r], 1, 2);
      if (s2.length > 0) opts.push([...base, ...s2]);
      opts.push(base);
    }
  }

  for (let r = 3; r < 18; r++) {
    const c = cntOf(g, r);
    if (c >= 1 && c <= 2) opts.push([...g.get(r)!]);
    if (c >= 2) opts.push([g.get(r)![0]]);
  }

  for (let r = 3; r < 16; r++) {
    if (cntOf(g, r) >= 4) opts.push([...g.get(r)!]);
  }
  opts.push(...rockets(g, twoDecks));

  const out = dedupeValid(opts, laizi, null, twoDecks);
  if (out.length === 0 && hand.length > 0) {
    const sh = sortHand(hand);
    out.push([sh[sh.length - 1]]);
  }
  return out;
}

function minRank(cards: number[]): number {
  let m = 99;
  for (const c of cards) {
    m = Math.min(m, cardRank(c));
  }
  return m;
}

export function botLead(
  hand: number[],
  laizi: number,
  danger: boolean,
  twoDecks = false,
): number[] {
  const opts = leadOptions(hand, laizi, twoDecks);
  if (opts[0].length === hand.length) return opts[0];
  const g = groupsOf(hand);
  let low = -1;
  for (let r = 3; r < 18; r++) {
    const c = cntOf(g, r);
    if (c >= 1 && c <= 3) {
      low = r;
      break;
    }
  }
  if (low === -1) return opts[0];
  let best: number[] = [];
  for (const o of opts) {
    const p = choosePattern(o, laizi, null, twoDecks);
    if (isBomb(p)) continue;
    if (minRank(o) !== low) continue;
    if (o.length > best.length) best = o;
  }
  if (best.length === 0) return opts[0];
  if (danger && best.length === 1) {
    for (const o of opts) {
      if (o.length >= 2 && !isBomb(choosePattern(o, laizi, null, twoDecks))) {
        return o;
      }
    }
    const sh = sortHand(hand);
    return [sh[0]];
  }
  return best;
}
