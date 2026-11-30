export const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
export const SUIT_CH = ['万', '条', '筒'];
export const HONORS = ['东', '南', '西', '北', '中', '发', '白'];
export const TERMINALS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export type HonorSeqMode = 'off' | 'grouped' | 'all7';

const _memo = new Map<string, Array<[number, number, number]>>();
const _symSubMemo = new Map<string, Array<[number, number, number]>>();
const _symWildMemo = new Map<string, [number, number]>();

export function ttype(id: number): number {
  return Math.floor(id / 4);
}

export function tsuit(t: number): number {
  return t >= 27 ? 3 : Math.floor(t / 9);
}

export function tnum(t: number): number {
  return t >= 27 ? 0 : (t % 9) + 1;
}

export function tname(t: number): string {
  if (t < 0) return '?';
  if (t >= 27) return HONORS[t - 27] ?? '?';
  return `${NUMS[t % 9]}${SUIT_CH[Math.floor(t / 9)]}`;
}

export function countsOf(ids: number[]): number[] {
  const c = Array(34).fill(0);
  for (const i of ids) {
    c[Math.floor(i / 4)]++;
  }
  return c;
}

export function total(c: number[]): number {
  let n = 0;
  for (const v of c) n += v;
  return n;
}

function merge(
  acc: Map<number, [number, number, number]>,
  res: Array<[number, number, number]>,
  dm: number,
  dt: number,
  dp: number,
): void {
  for (const r of res) {
    const p = r[2] + dp;
    if (p > 1) continue;
    const m = r[0] + dm;
    const t = r[1] + dt;
    acc.set(m * 100 + t * 10 + p, [m, t, p]);
  }
}

function subSymCounts(counts: number[]): Array<[number, number, number]> {
  const nz = counts.filter((x) => x > 0).sort((a, b) => b - a);
  if (nz.length === 0) return [[0, 0, 0]];
  const key = nz.join(',');
  const cached = _symSubMemo.get(key);
  if (cached) return cached;

  const acc = new Map<number, [number, number, number]>();
  const n = nz.length;

  // 1. Triplet on slot 0
  if (nz[0] >= 3) {
    const next = [...nz];
    next[0] -= 3;
    merge(acc, subSymCounts(next), 1, 0, 0);
  }
  // 2. Honor straight using slot 0 and 2 distinct slots j < k
  if (n >= 3) {
    const seenPairs = new Set<string>();
    for (let j = 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const pk = `${nz[j]},${nz[k]}`;
        if (seenPairs.has(pk)) continue;
        seenPairs.add(pk);
        const next = [...nz];
        next[0]--;
        next[j]--;
        next[k]--;
        merge(acc, subSymCounts(next), 1, 0, 0);
      }
    }
  }
  // 3. Pair on slot 0 (as head pair OR taatsu)
  if (nz[0] >= 2) {
    const next = [...nz];
    next[0] -= 2;
    const r = subSymCounts(next);
    merge(acc, r, 0, 0, 1);
    merge(acc, r, 0, 1, 0);
  }
  // 4. Two-honor proto-straight (0, j)
  if (n >= 2) {
    const seenJ = new Set<number>();
    for (let j = 1; j < n; j++) {
      if (seenJ.has(nz[j])) continue;
      seenJ.add(nz[j]);
      const next = [...nz];
      next[0]--;
      next[j]--;
      merge(acc, subSymCounts(next), 0, 1, 0);
    }
  }
  // 5. Discard single from slot 0
  {
    const next = [...nz];
    next[0]--;
    merge(acc, subSymCounts(next), 0, 0, 0);
  }

  const out = [...acc.values()];
  _symSubMemo.set(key, out);
  return out;
}

function subHonors(h: number[], honorSeq: HonorSeqMode): Array<[number, number, number]> {
  if (honorSeq === 'off') return sub(h, 0, true);
  if (honorSeq === 'all7') return subSymCounts(h);
  // grouped: winds (0..3) and dragons (4..6) independently
  const wOpts = subSymCounts(h.slice(0, 4));
  const dOpts = subSymCounts(h.slice(4, 7));
  const acc = new Map<number, [number, number, number]>();
  for (const w of wOpts) {
    for (const d of dOpts) {
      const p = w[2] + d[2];
      if (p > 1) continue;
      const m = w[0] + d[0];
      const t = w[1] + d[1];
      acc.set(m * 100 + t * 10 + p, [m, t, p]);
    }
  }
  return [...acc.values()];
}

function sub(c: number[], i: number, honors: boolean): Array<[number, number, number]> {
  const n = c.length;
  while (i < n && c[i] === 0) i++;
  if (i >= n) return [[0, 0, 0]];
  const key = `${honors ? 'h' : 's'}${n - i}:${c.slice(i).join(',')}`;
  const cached = _memo.get(key);
  if (cached) return cached;

  const acc = new Map<number, [number, number, number]>();
  if (c[i] >= 3) {
    c[i] -= 3;
    merge(acc, sub(c, i, honors), 1, 0, 0);
    c[i] += 3;
  }
  if (!honors && i + 2 < n && c[i + 1] > 0 && c[i + 2] > 0) {
    c[i]--;
    c[i + 1]--;
    c[i + 2]--;
    merge(acc, sub(c, i, honors), 1, 0, 0);
    c[i]++;
    c[i + 1]++;
    c[i + 2]++;
  }
  if (c[i] >= 2) {
    c[i] -= 2;
    const r = sub(c, i, honors);
    merge(acc, r, 0, 0, 1);
    merge(acc, r, 0, 1, 0);
    c[i] += 2;
  }
  if (!honors && i + 1 < n && c[i + 1] > 0) {
    c[i]--;
    c[i + 1]--;
    merge(acc, sub(c, i, honors), 0, 1, 0);
    c[i]++;
    c[i + 1]++;
  }
  if (!honors && i + 2 < n && c[i + 2] > 0) {
    c[i]--;
    c[i + 2]--;
    merge(acc, sub(c, i, honors), 0, 1, 0);
    c[i]++;
    c[i + 2]++;
  }
  c[i]--;
  merge(acc, sub(c, i, honors), 0, 0, 0);
  c[i]++;

  const out = [...acc.values()];
  _memo.set(key, out);
  return out;
}

export function shanten(
  c: number[],
  ex: number,
  allow7: boolean,
  honorSeq: HonorSeqMode = 'off',
): number {
  if (_memo.size > 80000) _memo.clear();
  if (_symSubMemo.size > 20000) _symSubMemo.clear();
  let best = new Map<number, number>([[0, 0]]);
  for (let g = 0; g < 4; g++) {
    const part = g < 3 ? c.slice(g * 9, g * 9 + 9) : c.slice(27, 34);
    const opts = g === 3 ? subHonors(part, honorSeq) : sub(part, 0, false);
    const nb = new Map<number, number>();
    for (const [k, t0] of best.entries()) {
      const m0 = Math.floor(k / 10);
      const p0 = k % 10;
      for (const o of opts) {
        const p = p0 + o[2];
        if (p > 1) continue;
        const nk = (m0 + o[0]) * 10 + p;
        const t = t0 + o[1];
        const prev = nb.get(nk);
        if (prev === undefined || prev < t) nb.set(nk, t);
      }
    }
    best = nb;
  }
  let s = 99;
  for (const [k, tk] of best.entries()) {
    const m = Math.min(Math.floor(k / 10) + ex, 4);
    const p = k % 10;
    const t = Math.min(tk, 4 - m);
    s = Math.min(s, 8 - 2 * m - t - p);
  }
  if (allow7 && ex === 0) {
    let pairs = 0;
    let kinds = 0;
    for (const v of c) {
      if (v >= 2) pairs++;
      if (v >= 1) kinds++;
    }
    s = Math.min(s, 6 - pairs + Math.max(0, 7 - kinds));
  }
  return s;
}

export function isSevenPairs(c: number[]): boolean {
  if (total(c) !== 14) return false;
  return c.every((v) => v % 2 === 0);
}

export function nextWildTile(t: number): number {
  if (t < 0 || t >= 34) return -1;
  if (t < 27) {
    const s = Math.floor(t / 9);
    return s * 9 + ((t % 9 + 1) % 9);
  }
  if (t < 31) {
    return 27 + ((t - 27 + 1) % 4);
  }
  return 31 + ((t - 31 + 1) % 3);
}

const _wildMemo = new Map<string, [number, number]>();

function minWildSymCounts(counts: number[]): [number, number] {
  const nz = counts.filter((x) => x > 0).sort((a, b) => b - a);
  if (nz.length === 0) return [0, 99];
  const key = nz.join(',');
  const cached = _symWildMemo.get(key);
  if (cached) return cached;

  let best0 = 99;
  let best1 = 99;
  const mergeRes = (r: [number, number], cost: number, addPair: boolean) => {
    if (!addPair) {
      if (r[0] + cost < best0) best0 = r[0] + cost;
      if (r[1] + cost < best1) best1 = r[1] + cost;
    } else {
      if (r[0] + cost < best1) best1 = r[0] + cost;
    }
  };

  // Pair on slot 0
  {
    const next = [...nz];
    const u = Math.min(2, next[0]);
    next[0] -= u;
    mergeRes(minWildSymCounts(next), 2 - u, true);
  }
  // Triplet on slot 0
  {
    const next = [...nz];
    const u = Math.min(3, next[0]);
    next[0] -= u;
    mergeRes(minWildSymCounts(next), 3 - u, false);
  }
  // Honor straight [0, j, k]
  if (nz.length >= 3) {
    const seenPairs = new Set<string>();
    for (let j = 1; j < nz.length; j++) {
      for (let k = j + 1; k < nz.length; k++) {
        const pk = `${nz[j]},${nz[k]}`;
        if (seenPairs.has(pk)) continue;
        seenPairs.add(pk);
        const next = [...nz];
        next[0]--;
        next[j]--;
        next[k]--;
        mergeRes(minWildSymCounts(next), 0, false);
      }
    }
  }
  // Honor straight with 1 wild: [0, j] + wild
  if (nz.length >= 2) {
    const seenJ = new Set<number>();
    for (let j = 1; j < nz.length; j++) {
      if (seenJ.has(nz[j])) continue;
      seenJ.add(nz[j]);
      const next = [...nz];
      next[0]--;
      next[j]--;
      mergeRes(minWildSymCounts(next), 1, false);
    }
  }

  const res: [number, number] = [best0, best1];
  _symWildMemo.set(key, res);
  return res;
}

function minWildHonors(h: number[], honorSeq: HonorSeqMode): [number, number] {
  if (honorSeq === 'off') return minWildGroup(h, 0, true);
  if (honorSeq === 'all7') return minWildSymCounts(h);
  const [w0, w1] = minWildSymCounts(h.slice(0, 4));
  const [d0, d1] = minWildSymCounts(h.slice(4, 7));
  return [w0 + d0, Math.min(w1 + d0, w0 + d1)];
}

function minWildGroup(arr: number[], i: number, honors: boolean): [number, number] {
  const n = arr.length;
  while (i < n && arr[i] === 0) i++;
  if (i >= n) return [0, 99];
  const key = `${honors ? 'h' : 's'}${n - i}:${arr.slice(i).join(',')}`;
  const cached = _wildMemo.get(key);
  if (cached) return cached;

  let best0 = 99;
  let best1 = 99;
  const mergeRes = (r: [number, number], cost: number, addPair: boolean) => {
    if (!addPair) {
      if (r[0] + cost < best0) best0 = r[0] + cost;
      if (r[1] + cost < best1) best1 = r[1] + cost;
    } else {
      if (r[0] + cost < best1) best1 = r[0] + cost;
    }
  };

  // Pair
  {
    const u = Math.min(2, arr[i]);
    arr[i] -= u;
    mergeRes(minWildGroup(arr, i, honors), 2 - u, true);
    arr[i] += u;
  }
  // Triplet
  {
    const u = Math.min(3, arr[i]);
    arr[i] -= u;
    mergeRes(minWildGroup(arr, i, honors), 3 - u, false);
    arr[i] += u;
  }
  // Sequence [i, i+1, i+2]
  if (!honors && i + 2 < n) {
    const u1 = arr[i + 1] > 0 ? 1 : 0;
    const u2 = arr[i + 2] > 0 ? 1 : 0;
    arr[i]--;
    arr[i + 1] -= u1;
    arr[i + 2] -= u2;
    mergeRes(minWildGroup(arr, i, honors), 2 - u1 - u2, false);
    arr[i]++;
    arr[i + 1] += u1;
    arr[i + 2] += u2;
  }
  // Sequence [i-1, i, i+1] where arr[i-1] == 0 and arr[i+1] > 0
  if (!honors && i >= 1 && i + 1 < n && arr[i + 1] > 0) {
    arr[i]--;
    arr[i + 1]--;
    mergeRes(minWildGroup(arr, i, honors), 1, false);
    arr[i]++;
    arr[i + 1]++;
  }

  const res: [number, number] = [best0, best1];
  _wildMemo.set(key, res);
  return res;
}

export function isSevenPairsWild(c: number[], wild = -1): boolean {
  if (total(c) !== 14) return false;
  if (wild < 0 || c[wild] === 0) return isSevenPairs(c);
  const w = c[wild];
  let odd = 0;
  for (let t = 0; t < 34; t++) {
    if (t === wild) continue;
    if (c[t] % 2 === 1) odd++;
  }
  return w >= odd && (w - odd) % 2 === 0;
}

function maxSuitLanExtra(existing: number[]): number {
  let best = 0;
  const dfs = (pos: number, last: number, count: number) => {
    if (pos >= 9) {
      if (count > best) best = count;
      return;
    }
    if (existing.includes(pos)) {
      if (last >= 0 && pos - last < 3) return;
      dfs(pos + 1, pos, count);
      return;
    }
    dfs(pos + 1, last, count);
    if (last < 0 || pos - last >= 3) {
      dfs(pos + 1, pos, count + 1);
    }
  };
  dfs(0, -10, 0);
  return best;
}

export function isShisanlan(c: number[], wild = -1): { ok: boolean; qixing: boolean } {
  if (total(c) !== 14) return { ok: false, qixing: false };
  const w = wild >= 0 ? c[wild] : 0;
  for (let t = 0; t < 34; t++) {
    if (t === wild) continue;
    if (c[t] > 1) return { ok: false, qixing: false };
  }
  let suitAvail = 0;
  for (let s = 0; s < 3; s++) {
    const idx: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t = s * 9 + i;
      if (t !== wild && c[t] === 1) idx.push(i);
    }
    for (let k = 1; k < idx.length; k++) {
      if (idx[k] - idx[k - 1] < 3) return { ok: false, qixing: false };
    }
    suitAvail += maxSuitLanExtra(idx);
  }
  let honorsPresent = 0;
  for (let t = 27; t < 34; t++) {
    if (t !== wild && c[t] === 1) honorsPresent++;
  }
  const honorAvail = 7 - honorsPresent;
  if (w > suitAvail + honorAvail) return { ok: false, qixing: false };
  const qixing = w >= honorAvail && w - honorAvail <= suitAvail;
  return { ok: true, qixing };
}

export function isKokushi(c: number[]): boolean {
  if (total(c) !== 14) return false;
  for (let t = 0; t < 34; t++) {
    const v = c[t];
    if (TERMINALS.includes(t)) {
      if (v < 1) return false;
    } else if (v !== 0) {
      return false;
    }
  }
  return true;
}

export function isAllTriplets(c: number[]): boolean {
  let pairs = 0;
  for (const x of c) {
    if (x === 2) pairs++;
    else if (x !== 0 && x !== 3) return false;
  }
  return pairs === 1;
}

export function isAllTripletsWild(c: number[], wild = -1): boolean {
  if (wild < 0 || c[wild] === 0) return isAllTriplets(c);
  const w = c[wild];
  let best0 = 0;
  let best1 = 99;
  for (let t = 0; t < 34; t++) {
    if (t === wild || c[t] === 0) continue;
    const n = c[t];
    const c0 = (3 - (n % 3)) % 3;
    const c1 = n === 1 ? 1 : n === 2 ? 0 : n === 3 ? 2 : 1; // cost to leave 1 pair + triplets
    const next0 = best0 + c0;
    const next1 = Math.min(best1 + c0, best0 + c1);
    best0 = next0;
    best1 = next1;
  }
  return best1 <= w || best0 + 2 <= w;
}

export function isWin(
  c: number[],
  ex: number,
  allow7: boolean,
  allow13: boolean,
  honorSeq: HonorSeqMode = 'off',
): boolean {
  if (total(c) % 3 !== 2) return false;
  if (shanten(c, ex, false, honorSeq) === -1) return true;
  if (ex === 0 && allow7 && isSevenPairs(c)) return true;
  if (ex === 0 && allow13 && isKokushi(c)) return true;
  return false;
}

export function isWinWild(
  c: number[],
  ex: number,
  wild: number,
  allow7: boolean,
  allow13: boolean,
  allowLan13 = false,
  honorSeq: HonorSeqMode = 'off',
): boolean {
  if (total(c) % 3 !== 2) return false;
  if (ex === 0 && allowLan13 && isShisanlan(c, wild).ok) return true;
  if (wild < 0 || c[wild] === 0) {
    return isWin(c, ex, allow7, allow13, honorSeq);
  }
  if (ex === 0 && allow7 && isSevenPairsWild(c, wild)) return true;
  if (_wildMemo.size > 80000) _wildMemo.clear();
  if (_symWildMemo.size > 20000) _symWildMemo.clear();
  const base = [...c];
  const w = base[wild];
  base[wild] = 0;
  let dp0 = 0;
  let dp1 = 99;
  for (let g = 0; g < 4; g++) {
    const part = g < 3 ? base.slice(g * 9, g * 9 + 9) : base.slice(27, 34);
    const [g0, g1] = g === 3 ? minWildHonors(part, honorSeq) : minWildGroup(part, 0, false);
    const next0 = dp0 + g0;
    const next1 = Math.min(dp1 + g0, dp0 + g1);
    dp0 = next0;
    dp1 = next1;
  }
  if (dp1 <= w) return true;
  if (dp0 + 2 <= w) return true;
  return false;
}

export function isPureOneSuit(
  c: number[],
  melds: Array<{ tiles: number[] }> = [],
  wild = -1,
): boolean {
  if (total(c) % 3 !== 2) return false;
  let suit = -1;
  for (let t = 0; t < 34; t++) {
    if (c[t] <= 0 || t === wild) continue;
    if (t >= 27) return false;
    const s = Math.floor(t / 9);
    if (suit === -1) suit = s;
    else if (suit !== s) return false;
  }
  for (const m of melds) {
    for (const id of m.tiles) {
      const t = Math.floor(id / 4);
      if (t >= 27) return false;
      const s = Math.floor(t / 9);
      if (suit === -1) suit = s;
      else if (suit !== s) return false;
    }
  }
  return suit >= 0;
}

export function pureSuitChaseInfo(
  ids: number[],
  melds: Array<{ tiles: number[] }> = [],
  wild = -1,
): { targetSuit: number; offTiles: number[] } | null {
  let meldSuit = -1;
  for (const m of melds) {
    for (const id of m.tiles) {
      const t = Math.floor(id / 4);
      if (t >= 27) return null;
      const s = Math.floor(t / 9);
      if (meldSuit === -1) meldSuit = s;
      else if (meldSuit !== s) return null;
    }
  }
  const suitsToTry = meldSuit >= 0 ? [meldSuit] : [0, 1, 2];
  let bestSuit = -1;
  let bestOff: number[] = [];
  for (const s of suitsToTry) {
    const off: number[] = [];
    for (const id of ids) {
      const t = Math.floor(id / 4);
      if (t === wild) continue;
      if (t >= 27 || Math.floor(t / 9) !== s) off.push(t);
    }
    if (bestSuit === -1 || off.length < bestOff.length) {
      bestSuit = s;
      bestOff = off;
    }
  }
  return bestSuit >= 0 ? { targetSuit: bestSuit, offTiles: bestOff } : null;
}

export function isJingDiao(
  c: number[],
  wild: number,
  winTile: number,
  honorSeq: HonorSeqMode = 'off',
): boolean {
  if (wild < 0 || c[wild] <= 0 || winTile < 0 || c[winTile] <= 0) return false;
  if (winTile === wild && c[wild] < 2) return false;
  const base = [...c];
  base[wild]--;
  base[winTile]--;
  const w = base[wild];
  base[wild] = 0;
  let dp0 = 0;
  for (let g = 0; g < 4; g++) {
    const part = g < 3 ? base.slice(g * 9, g * 9 + 9) : base.slice(27, 34);
    const [g0] = g === 3 ? minWildHonors(part, honorSeq) : minWildGroup(part, 0, false);
    dp0 += g0;
  }
  return dp0 <= w;
}

export function hasPureStraight(
  c: number[],
  ex: number,
  wild: number,
  honorSeq: HonorSeqMode = 'off',
): boolean {
  if (ex > 1) return false;
  for (let s = 0; s < 3; s++) {
    const rem = [...c];
    let needWild = 0;
    for (let i = 0; i < 9; i++) {
      const t = s * 9 + i;
      if (t !== wild && rem[t] > 0) rem[t]--;
      else needWild++;
    }
    const availWild = wild >= 0 ? rem[wild] : 0;
    if (needWild > availWild) continue;
    if (wild >= 0) rem[wild] -= needWild;
    if (total(rem) % 3 !== 2) continue;
    if (isWinWild(rem, ex + 3, wild, false, false, false, honorSeq)) return true;
  }
  return false;
}

export function hasHonorStraightMeld(
  c: number[],
  melds: Array<{ k: string; tiles: number[] }>,
  wild: number,
  honorSeq: HonorSeqMode,
): boolean {
  if (honorSeq === 'off') return false;
  for (const m of melds) {
    if (m.k === 'chi' && Math.floor(m.tiles[0] / 4) >= 27) return true;
  }
  const h = c.slice(27, 34);
  if (wild >= 0 && c[wild] > 0) {
    // check if removing any valid 3-honor straight (using at least 1 real honor) leaves a valid winning hand
    for (let a = 27; a < 34; a++) {
      for (let b = a + 1; b < 34; b++) {
        for (let d = b + 1; d < 34; d++) {
          if (honorSeq === 'grouped' && !((d <= 30) || (a >= 31))) continue;
          const copy = [...c];
          let wUsed = 0;
          for (const t of [a, b, d]) {
            if (t !== wild && copy[t] > 0) copy[t]--;
            else wUsed++;
          }
          if (wUsed > 2 || copy[wild] < wUsed) continue;
          copy[wild] -= wUsed;
          if (isWinWild(copy, melds.length + 1, wild, false, false, false, honorSeq)) return true;
        }
      }
    }
    return false;
  }
  for (let a = 0; a < 7; a++) {
    if (h[a] <= 0) continue;
    for (let b = a + 1; b < 7; b++) {
      if (h[b] <= 0) continue;
      for (let d = b + 1; d < 7; d++) {
        if (h[d] <= 0) continue;
        if (honorSeq === 'grouped' && !((d <= 3) || (a >= 4))) continue;
        const copy = [...c];
        copy[27 + a]--;
        copy[27 + b]--;
        copy[27 + d]--;
        if (isWinWild(copy, melds.length + 1, wild, false, false, false, honorSeq)) return true;
      }
    }
  }
  return false;
}

export function canHonorChi(
  t: number,
  c: number[],
  wildTile: number,
  honorSeq: HonorSeqMode,
): Array<[number, number]> {
  if (t < 27 || honorSeq === 'off') return [];
  const lo = honorSeq === 'grouped' ? (t <= 30 ? 27 : 31) : 27;
  const hi = honorSeq === 'grouped' ? (t <= 30 ? 30 : 33) : 33;
  const combos: Array<[number, number]> = [];
  for (let a = lo; a <= hi; a++) {
    if (a === t || a === wildTile || c[a] <= 0) continue;
    for (let b = a + 1; b <= hi; b++) {
      if (b === t || b === wildTile || c[b] <= 0) continue;
      combos.push([a, b]);
    }
  }
  return combos;
}

export function iso(c: number[], t: number, honorSeq: HonorSeqMode = 'off'): number {
  let v = c[t] * 4;
  if (t >= 27) {
    if (honorSeq === 'off') return v;
    const lo = honorSeq === 'grouped' ? (t <= 30 ? 27 : 31) : 27;
    const hi = honorSeq === 'grouped' ? (t <= 30 ? 30 : 33) : 33;
    let partners = 0;
    for (let u = lo; u <= hi; u++) {
      if (u !== t && c[u] > 0) partners++;
    }
    return v + partners * 2.5;
  }
  const s = Math.floor(t / 9);
  for (const d of [-2, -1, 1, 2]) {
    const u = t + d;
    if (u >= 0 && u < 27 && Math.floor(u / 9) === s) {
      v += c[u] * (Math.abs(d) === 1 ? 3 : 1);
    }
  }
  const nm = t % 9;
  if (nm === 0 || nm === 8) v -= 1;
  return v;
}

function near(c: number[], u: number, honorSeq: HonorSeqMode = 'off'): boolean {
  if (c[u] > 0) return true;
  if (u >= 27) {
    if (honorSeq === 'off') return false;
    const lo = honorSeq === 'grouped' ? (u <= 30 ? 27 : 31) : 27;
    const hi = honorSeq === 'grouped' ? (u <= 30 ? 30 : 33) : 33;
    for (let v = lo; v <= hi; v++) {
      if (v !== u && c[v] > 0) return true;
    }
    return false;
  }
  for (const d of [-2, -1, 1, 2]) {
    const v = u + d;
    if (v >= 0 && v < 27 && Math.floor(v / 9) === Math.floor(u / 9) && c[v] > 0) {
      return true;
    }
  }
  return false;
}

export function ukeire(
  c: number[],
  ex: number,
  base: number,
  queS: number,
  nTypes: number,
  honorSeq: HonorSeqMode = 'off',
): number {
  let tot = 0;
  for (let u = 0; u < nTypes; u++) {
    if (queS >= 0 && tsuit(u) === queS) continue;
    if (c[u] >= 4 || !near(c, u, honorSeq)) continue;
    c[u]++;
    if (shanten(c, ex, ex === 0, honorSeq) < base) tot += 5 - c[u];
    c[u]--;
  }
  return tot;
}

export function idOf(ids: number[], t: number): number {
  for (let i = ids.length - 1; i >= 0; i--) {
    if (Math.floor(ids[i] / 4) === t) return ids[i];
  }
  return -1;
}

export function suggestDiscard(
  ids: number[],
  ex: number,
  queS: number,
  nTypes: number,
  wild = -1,
  allowLan13 = false,
  honorSeq: HonorSeqMode = 'off',
  allowQingFake = false,
  melds: Array<{ tiles: number[] }> = [],
): number {
  if (ids.length === 0) return -1;
  const c = countsOf(ids);
  if (queS >= 0) {
    let bt = -1;
    let bv = 999;
    for (const i of ids) {
      const t = Math.floor(i / 4);
      if (t !== wild && tsuit(t) === queS && iso(c, t) < bv) {
        bv = iso(c, t);
        bt = t;
      }
    }
    if (bt >= 0) return idOf(ids, bt);
  }
  const chase = allowQingFake ? pureSuitChaseInfo(ids, melds, wild) : null;
  if (chase && chase.offTiles.length === 1) {
    return idOf(ids, chase.offTiles[0]);
  }
  const hasNonWild = ids.some((i) => Math.floor(i / 4) !== wild);
  if (wild >= 0 && hasNonWild) {
    // Prefer discarding a tile that puts us in tenpai with max waits while keeping wild tiles
    let bestWaits = 0;
    let bestTenpaiTile = -1;
    const base = [...c];
    const wCount = base[wild];
    base[wild] = 0;

    let best = 99;
    let cands: number[] = [];
    for (let t = 0; t < 34; t++) {
      if (t === wild || c[t] === 0) continue;
      c[t]--;
      base[t]--;
      let waits = 0;
      for (let u = 0; u < nTypes; u++) {
        if (c[u] >= 4) continue;
        c[u]++;
        if (
          isWinWild(c, ex, wild, ex === 0, true, allowLan13, honorSeq) ||
          (allowQingFake && isPureOneSuit(c, melds, wild))
        ) {
          waits += 4 - c[u] + 1;
        }
        c[u]--;
      }
      if (waits > bestWaits) {
        bestWaits = waits;
        bestTenpaiTile = t;
      }
      const s = shanten(base, ex, ex === 0, honorSeq) - wCount;
      c[t]++;
      base[t]++;
      if (s < best) {
        best = s;
        cands = [t];
      } else if (s === best) {
        cands.push(t);
      }
    }
    if (bestTenpaiTile >= 0) return idOf(ids, bestTenpaiTile);
    if (chase && chase.offTiles.length <= 2 && best >= 2) {
      let pickOff = chase.offTiles[0];
      let worstIso = 999999;
      for (const ot of chase.offTiles) {
        const sc = iso(base, ot, honorSeq);
        if (sc < worstIso) {
          worstIso = sc;
          pickOff = ot;
        }
      }
      return idOf(ids, pickOff);
    }
    let pick = cands[0] ?? Math.floor(ids[0] / 4);
    if (cands.length > 1) {
      let bk = -999999;
      for (const t of cands) {
        const k = -iso(base, t, honorSeq);
        if (k > bk) {
          bk = k;
          pick = t;
        }
      }
    }
    return idOf(ids, pick);
  }

  let best = 99;
  let cands: number[] = [];
  for (let t = 0; t < 34; t++) {
    if (c[t] === 0) continue;
    c[t]--;
    const s = shanten(c, ex, ex === 0, honorSeq);
    c[t]++;
    if (s < best) {
      best = s;
      cands = [t];
    } else if (s === best) {
      cands.push(t);
    }
  }
  if (chase && chase.offTiles.length <= 2 && best >= 2) {
    let pickOff = chase.offTiles[0];
    let worstIso = 999999;
    for (const ot of chase.offTiles) {
      const sc = iso(c, ot, honorSeq);
      if (sc < worstIso) {
        worstIso = sc;
        pickOff = ot;
      }
    }
    return idOf(ids, pickOff);
  }
  let pick = cands[0];
  if (cands.length > 1) {
    let bk = -999999;
    for (const t of cands) {
      let k = -iso(c, t, honorSeq);
      if (best <= 2) {
        c[t]--;
        k += ukeire(c, ex, best, queS, nTypes, honorSeq) * 100;
        c[t]++;
      }
      if (k > bk) {
        bk = k;
        pick = t;
      }
    }
  }
  return idOf(ids, pick);
}

export function suggestQue(ids: number[]): number {
  const c = countsOf(ids);
  let best = 0;
  let bk = 999999;
  for (let s = 0; s < 3; s++) {
    let n = 0;
    let v = 0;
    for (let t = s * 9; t < s * 9 + 9; t++) {
      n += c[t];
      if (c[t] > 0) v += iso(c, t);
    }
    const k = n * 1000 + v;
    if (k < bk) {
      bk = k;
      best = s;
    }
  }
  return best;
}

export function suggestExchange(ids: number[]): number[] {
  const c = countsOf(ids);
  let best = -1;
  let bn = 99;
  for (let s = 0; s < 3; s++) {
    let n = 0;
    for (let t = s * 9; t < s * 9 + 9; t++) n += c[t];
    if (n >= 3 && n < bn) {
      bn = n;
      best = s;
    }
  }
  const keyed: Array<[number, number]> = [];
  for (const i of ids) {
    const t = Math.floor(i / 4);
    if (tsuit(t) === best) keyed.push([iso(c, t) * 1000 + t, i]);
  }
  keyed.sort((a, b) => a[0] - b[0]);
  return keyed.slice(0, 3).map((x) => x[1]);
}
