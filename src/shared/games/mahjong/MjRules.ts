export const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
export const SUIT_CH = ['万', '条', '筒'];
export const HONORS = ['东', '南', '西', '北', '中', '发', '白'];
export const TERMINALS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

const _memo = new Map<string, Array<[number, number, number]>>();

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

export function shanten(c: number[], ex: number, allow7: boolean): number {
  if (_memo.size > 80000) _memo.clear();
  let best = new Map<number, number>([[0, 0]]);
  for (let g = 0; g < 4; g++) {
    const part = g < 3 ? c.slice(g * 9, g * 9 + 9) : c.slice(27, 34);
    const opts = sub(part, 0, g === 3);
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

export function isWin(c: number[], ex: number, allow7: boolean, allow13: boolean): boolean {
  if (total(c) % 3 !== 2) return false;
  if (shanten(c, ex, false) === -1) return true;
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
): boolean {
  if (total(c) % 3 !== 2) return false;
  if (ex === 0 && allowLan13 && isShisanlan(c, wild).ok) return true;
  if (wild < 0 || c[wild] === 0) {
    return isWin(c, ex, allow7, allow13);
  }
  if (ex === 0 && allow7 && isSevenPairsWild(c, wild)) return true;
  if (_wildMemo.size > 80000) _wildMemo.clear();
  const base = [...c];
  const w = base[wild];
  base[wild] = 0;
  let dp0 = 0;
  let dp1 = 99;
  for (let g = 0; g < 4; g++) {
    const part = g < 3 ? base.slice(g * 9, g * 9 + 9) : base.slice(27, 34);
    const [g0, g1] = minWildGroup(part, 0, g === 3);
    const next0 = dp0 + g0;
    const next1 = Math.min(dp1 + g0, dp0 + g1);
    dp0 = next0;
    dp1 = next1;
  }
  if (dp1 <= w) return true;
  if (dp0 + 2 <= w) return true;
  return false;
}

export function isJingDiao(c: number[], wild: number, winTile: number): boolean {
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
    const [g0] = minWildGroup(part, 0, g === 3);
    dp0 += g0;
  }
  return dp0 <= w;
}

export function iso(c: number[], t: number): number {
  let v = c[t] * 4;
  if (t >= 27) return v;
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

function near(c: number[], u: number): boolean {
  if (c[u] > 0) return true;
  if (u >= 27) return false;
  for (const d of [-2, -1, 1, 2]) {
    const v = u + d;
    if (v >= 0 && v < 27 && Math.floor(v / 9) === Math.floor(u / 9) && c[v] > 0) {
      return true;
    }
  }
  return false;
}

export function ukeire(c: number[], ex: number, base: number, queS: number, nTypes: number): number {
  let tot = 0;
  for (let u = 0; u < nTypes; u++) {
    if (queS >= 0 && tsuit(u) === queS) continue;
    if (c[u] >= 4 || !near(c, u)) continue;
    c[u]++;
    if (shanten(c, ex, ex === 0) < base) tot += 5 - c[u];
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
        if (isWinWild(c, ex, wild, ex === 0, true, allowLan13)) waits += 4 - c[u] + 1;
        c[u]--;
      }
      if (waits > bestWaits) {
        bestWaits = waits;
        bestTenpaiTile = t;
      }
      const s = shanten(base, ex, ex === 0) - wCount;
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
    let pick = cands[0] ?? Math.floor(ids[0] / 4);
    if (cands.length > 1) {
      let bk = -999999;
      for (const t of cands) {
        const k = -iso(base, t);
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
    const s = shanten(c, ex, ex === 0);
    c[t]++;
    if (s < best) {
      best = s;
      cands = [t];
    } else if (s === best) {
      cands.push(t);
    }
  }
  let pick = cands[0];
  if (cands.length > 1) {
    let bk = -999999;
    for (const t of cands) {
      let k = -iso(c, t);
      if (best <= 2) {
        c[t]--;
        k += ukeire(c, ex, best, queS, nTypes) * 100;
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
