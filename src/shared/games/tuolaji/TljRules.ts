export const TRUMP = 4;
export const SUITS = ['♠', '♥', '♣', '♦'];
export const SUIT_NAMES = ['黑桃', '红桃', '梅花', '方块'];

export interface TljCtx {
  level: number;
  trump: number;
  _ol?: Record<number, number[]>;
}

export interface DecomposeResult {
  tractors: Array<[number, number, number[]]>;
  pairs: Array<[number, [number, number]]>;
  singles: Array<[number, number]>;
}

export function makeCtx(level: number, trump: number): TljCtx {
  return { level, trump };
}

export function cardId(r: number, s: number, deck = 0): number {
  return (r - 2) * 4 + s + 54 * deck;
}

export function rank(c: number): number {
  const f = c % 54;
  if (f === 52) return 15;
  if (f === 53) return 16;
  return Math.floor(f / 4) + 2;
}

export function suit(c: number): number {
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
      return '小王';
    case 16:
      return '大王';
    default:
      return String(r);
  }
}

export function levelText(r: number): string {
  return r > 14 ? '过A' : rankText(r);
}

export function suitLabel(e: number): string {
  if (e === TRUMP) return '主牌';
  if (e >= 0 && e < 4) return SUIT_NAMES[e];
  return '?';
}

export function trumpText(t: number): string {
  if (t === -1) return '无主';
  if (t >= 0 && t < 4) return SUITS[t] + SUIT_NAMES[t];
  return '未定';
}

export function pointsOf(c: number): number {
  const r = rank(c);
  if (r === 5) return 5;
  if (r === 10 || r === 13) return 10;
  return 0;
}

export function sumPoints(cards: number[]): number {
  let t = 0;
  for (const c of cards) t += pointsOf(c);
  return t;
}

export function eff(c: number, ctx: TljCtx): number {
  const f = c % 54;
  if (f >= 52) return TRUMP;
  if (Math.floor(f / 4) + 2 === ctx.level) return TRUMP;
  if (f % 4 === ctx.trump) return TRUMP;
  return f % 4;
}

export function strength(c: number, ctx: TljCtx): number {
  const f = c % 54;
  if (f === 53) return 100;
  if (f === 52) return 99;
  const r = Math.floor(f / 4) + 2;
  if (r === ctx.level) {
    return f % 4 === ctx.trump ? 98 : 97;
  }
  return r;
}

export function ordList(e: number, ctx: TljCtx): number[] {
  if (!ctx._ol) ctx._ol = {};
  if (ctx._ol[e]) return ctx._ol[e];
  const out: number[] = [];
  const lv = ctx.level;
  const tr = ctx.trump;
  if (e !== TRUMP || tr >= 0) {
    for (let r = 2; r <= 14; r++) {
      if (r !== lv) out.push(r);
    }
  }
  if (e === TRUMP) {
    out.push(97);
    if (tr >= 0) out.push(98);
    out.push(99);
    out.push(100);
  }
  ctx._ol[e] = out;
  return out;
}

export function idx(c: number, ctx: TljCtx): number {
  return ordList(eff(c, ctx), ctx).indexOf(strength(c, ctx));
}

export function suitCards(cards: number[], e: number, ctx: TljCtx): number[] {
  return cards.filter((c) => eff(c, ctx) === e);
}

export function sameSuit(cards: number[], ctx: TljCtx): boolean {
  if (cards.length === 0) return false;
  const e = eff(cards[0], ctx);
  return cards.every((c) => eff(c, ctx) === e);
}

export function decompose(cards: number[], ctx: TljCtx): DecomposeResult {
  const byFace = new Map<number, number[]>();
  for (const c of cards) {
    const f = c % 54;
    const arr = byFace.get(f) ?? [];
    arr.push(c);
    byFace.set(f, arr);
  }
  const pairs: Array<[number, [number, number]]> = [];
  const singles: Array<[number, number]> = [];
  for (const arr of byFace.values()) {
    const i = idx(arr[0], ctx);
    if (arr.length >= 2) {
      pairs.push([i, [arr[0], arr[1]]]);
    } else {
      singles.push([i, arr[0]]);
    }
  }
  const used = Array(pairs.length).fill(false);
  const tractors: Array<[number, number, number[]]> = [];

  while (true) {
    const present = new Map<number, number[]>();
    for (let k = 0; k < pairs.length; k++) {
      if (!used[k]) {
        const pv = pairs[k][0];
        const list = present.get(pv) ?? [];
        list.push(k);
        present.set(pv, list);
      }
    }
    let bestStart = -1;
    let bestLen = 1;
    for (const pv of present.keys()) {
      if (present.has(pv - 1)) continue;
      let l = 1;
      while (present.has(pv + l)) l++;
      if (l > bestLen || (l === bestLen && l >= 2 && pv > bestStart)) {
        bestLen = l;
        bestStart = pv;
      }
    }
    if (bestLen < 2) break;
    const tc: number[] = [];
    for (let j = 0; j < bestLen; j++) {
      const k2 = present.get(bestStart + j)![0];
      used[k2] = true;
      tc.push(...pairs[k2][1]);
    }
    tractors.push([bestLen, bestStart + bestLen - 1, tc]);
  }

  const rest: Array<[number, [number, number]]> = [];
  for (let k = 0; k < pairs.length; k++) {
    if (!used[k]) rest.push(pairs[k]);
  }
  tractors.sort((a, b) => (b[0] !== a[0] ? b[0] - a[0] : b[1] - a[1]));
  rest.sort((a, b) => b[0] - a[0]);
  singles.sort((a, b) => b[0] - a[0]);
  return { tractors, pairs: rest, singles };
}

export function totalPairs(d: DecomposeResult): number {
  let n = d.pairs.length;
  for (const t of d.tractors) n += t[0];
  return n;
}

export function maxTractor(d: DecomposeResult): number {
  return d.tractors.length === 0 ? 0 : d.tractors[0][0];
}

export function nComponents(d: DecomposeResult): number {
  return d.tractors.length + d.pairs.length + d.singles.length;
}

export function maxComponentSize(d: DecomposeResult): number {
  if (d.tractors.length > 0) return 2 * d.tractors[0][0];
  if (d.pairs.length > 0) return 2;
  return 1;
}

export function pairIdxs(d: DecomposeResult): number[] {
  const out: number[] = [];
  for (const t of d.tractors) {
    for (let j = 0; j < t[0]; j++) out.push(t[1] - j);
  }
  for (const p of d.pairs) out.push(p[0]);
  return out;
}

export function describe(cards: number[], ctx: TljCtx): string {
  if (cards.length === 0 || !sameSuit(cards, ctx)) return '';
  const d = decompose(cards, ctx);
  if (nComponents(d) > 1) return '甩牌';
  if (d.tractors.length > 0) return '拖拉机';
  if (d.pairs.length > 0) return '对子';
  return '单张';
}

export function covers(d: DecomposeResult, ld: DecomposeResult): boolean {
  return totalPairs(d) >= totalPairs(ld) && maxTractor(d) >= maxTractor(ld);
}

export function valueFor(d: DecomposeResult, typ: string, l: number): number {
  let best = -1;
  if (typ === 'tractor') {
    for (const t of d.tractors) {
      if (t[0] >= l) best = Math.max(best, t[1]);
    }
    return best;
  }
  for (const t of d.tractors) best = Math.max(best, t[1]);
  for (const p of d.pairs) best = Math.max(best, p[0]);
  if (typ === 'pair') return best;
  for (const s of d.singles) best = Math.max(best, s[0]);
  return best;
}

export function playValue(play: number[], lead: number[], ctx: TljCtx): [number, number] {
  if (play.length === 0 || lead.length === 0) return [-1, -1];
  const s = eff(lead[0], ctx);
  const e = eff(play[0], ctx);
  for (const c of play) {
    if (eff(c, ctx) !== e) return [-1, -1];
  }
  if (e !== s && e !== TRUMP) return [-1, -1];
  const ld = decompose(lead, ctx);
  const d = decompose(play, ctx);
  if (!covers(d, ld)) return [-1, -1];
  const l = maxTractor(ld);
  let typ = 'single';
  if (l >= 2) typ = 'tractor';
  else if (totalPairs(ld) > 0) typ = 'pair';
  return [e, valueFor(d, typ, l)];
}

export function better(a: [number, number], b: [number, number]): boolean {
  if (a[0] < 0) return false;
  if (b[0] < 0) return true;
  if (a[0] === TRUMP && b[0] !== TRUMP) return true;
  return a[0] === b[0] && a[1] > b[1];
}

export function checkFollow(hand: number[], play: number[], lead: number[], ctx: TljCtx): string {
  const n = lead.length;
  if (play.length !== n) return `这一轮要出 ${n} 张牌`;
  const s = eff(lead[0], ctx);
  const hs = suitCards(hand, s, ctx);
  const ps = suitCards(play, s, ctx);
  if (ps.length < Math.min(n, hs.length)) {
    return `你还有${suitLabel(s)}，必须先出${suitLabel(s)}`;
  }
  if (hs.length <= n) return '';
  const ld = decompose(lead, ctx);
  const hd = decompose(hs, ctx);
  const pd = decompose(ps, ctx);
  const lt = maxTractor(ld);
  if (lt >= 2 && maxTractor(hd) >= lt && maxTractor(pd) < lt) {
    return '你有拖拉机，必须跟拖拉机';
  }
  if (totalPairs(pd) < Math.min(totalPairs(ld), totalPairs(hd))) {
    return '你有对子，必须跟对子';
  }
  return '';
}

function hasChain(idxs: number[], l: number, above: number): boolean {
  const seen = new Set(idxs);
  for (const x of seen) {
    if (x <= above) continue;
    let ok = true;
    for (let j = 1; j < l; j++) {
      if (!seen.has(x - j)) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

export function throwFail(lead: number[], others: number[][], ctx: TljCtx): number[] {
  const d = decompose(lead, ctx);
  if (nComponents(d) <= 1) return [];
  const s = eff(lead[0], ctx);
  const fails: Array<[number, number, number[]]> = [];
  for (const o of others) {
    const oc = suitCards(o, s, ctx);
    if (oc.length === 0) continue;
    const od = decompose(oc, ctx);
    const opairs = pairIdxs(od);
    let maxSingle = -1;
    for (const c of oc) maxSingle = Math.max(maxSingle, idx(c, ctx));
    for (const sg of d.singles) {
      if (maxSingle > sg[0]) fails.push([0, sg[0], [sg[1]]]);
    }
    for (const p of d.pairs) {
      for (const x of opairs) {
        if (x > p[0]) {
          fails.push([1, p[0], [...p[1]]]);
          break;
        }
      }
    }
    for (const t of d.tractors) {
      if (hasChain(opairs, t[0], t[1])) {
        fails.push([2, t[1], [...t[2]]]);
      }
    }
  }
  if (fails.length === 0) return [];
  fails.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  return fails[0][2];
}

function faceCounts(cards: number[]): Map<number, number> {
  const cnt = new Map<number, number>();
  for (const c of cards) {
    const f = c % 54;
    cnt.set(f, (cnt.get(f) ?? 0) + 1);
  }
  return cnt;
}

function pairsIn(cards: number[], ctx: TljCtx): Array<[number, [number, number]]> {
  const byFace = new Map<number, number[]>();
  for (const c of cards) {
    const f = c % 54;
    const arr = byFace.get(f) ?? [];
    arr.push(c);
    byFace.set(f, arr);
  }
  const out: Array<[number, [number, number]]> = [];
  for (const arr of byFace.values()) {
    if (arr.length >= 2) {
      out.push([idx(arr[0], ctx), [arr[0], arr[1]]]);
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

function sortedBy(keyed: Array<[number, number]>): number[] {
  keyed.sort((a, b) => a[0] - b[0]);
  return keyed.map((it) => it[1]);
}

function singleOrder(cards: number[], ctx: TljCtx, mode: string): number[] {
  const cnt = faceCounts(cards);
  const keyed: Array<[number, number]> = cards.map((ci) => {
    const i = idx(ci, ctx);
    const p = pointsOf(ci);
    const pf = (cnt.get(ci % 54) ?? 0) >= 2 ? 1 : 0;
    let k = 0;
    if (mode === 'high') {
      k = -i * 10 + pf;
    } else if (mode === 'feed') {
      k = (20 - p) * 10000 + pf * 1000 + i;
    } else {
      k = (p > 0 ? 1 : 0) * 10000 + pf * 1000 + i;
    }
    return [k, ci];
  });
  return sortedBy(keyed);
}

function fillOrder(cards: number[], ctx: TljCtx, mode: string): number[] {
  const cnt = faceCounts(cards);
  const keyed: Array<[number, number]> = cards.map((ci) => {
    const i = idx(ci, ctx);
    const p = pointsOf(ci);
    const pf = (cnt.get(ci % 54) ?? 0) >= 2 ? 1 : 0;
    const tf = eff(ci, ctx) === TRUMP ? 1 : 0;
    let k = 0;
    if (mode === 'feed') {
      k = tf * 1000000 + (20 - p) * 1000 + pf * 200 + i;
    } else {
      k = tf * 1000000 + (p > 0 ? 1 : 0) * 1000 + pf * 200 + i;
    }
    return [k, ci];
  });
  return sortedBy(keyed);
}

export function buildFollow(pool: number[], lead: number[], ctx: TljCtx, mode: string): number[] {
  const n = lead.length;
  if (pool.length <= n) return [...pool];
  const ld = decompose(lead, ctx);
  const l = maxTractor(ld);
  let needPairs = totalPairs(ld);
  const rem = [...pool];
  const chosen: number[] = [];
  const hi = mode === 'high';

  const removeOne = (val: number) => {
    const pos = rem.indexOf(val);
    if (pos >= 0) rem.splice(pos, 1);
  };

  if (l >= 2) {
    const pd = decompose(rem, ctx);
    const cand = pd.tractors.filter((t) => t[0] >= l);
    if (cand.length > 0) {
      cand.sort((a, b) => a[1] - b[1]);
      const t = hi ? cand[cand.length - 1] : cand[0];
      const tc = t[2];
      const m = t[0];
      const pick = hi ? tc.slice(2 * (m - l), 2 * m) : tc.slice(0, 2 * l);
      for (const c of pick) {
        chosen.push(c);
        removeOne(c);
      }
      needPairs -= l;
    }
  }
  if (needPairs > 0) {
    const plist = pairsIn(rem, ctx);
    if (hi) {
      plist.reverse();
    } else if (mode === 'feed') {
      plist.sort((a, b) => {
        const diff = sumPoints(b[1]) - sumPoints(a[1]);
        return diff !== 0 ? diff : a[0] - b[0];
      });
    }
    for (const p of plist) {
      if (needPairs <= 0 || chosen.length + 2 > n) break;
      chosen.push(p[1][0], p[1][1]);
      removeOne(p[1][0]);
      removeOne(p[1][1]);
      needPairs--;
    }
  }
  const left = n - chosen.length;
  if (left > 0) {
    chosen.push(...singleOrder(rem, ctx, mode).slice(0, left));
  }
  return chosen;
}

export function followPlay(hand: number[], lead: number[], ctx: TljCtx, mode: string): number[] {
  const n = lead.length;
  const s = eff(lead[0], ctx);
  const hs = suitCards(hand, s, ctx);
  if (hs.length >= n) return buildFollow(hs, lead, ctx, mode);
  const hsSet = new Set(hs);
  const others = hand.filter((c) => !hsSet.has(c));
  return [...hs, ...fillOrder(others, ctx, mode).slice(0, n - hs.length)];
}

function plainSuits(ctx: TljCtx): number[] {
  const out: number[] = [];
  for (let s = 0; s < 4; s++) {
    if (s !== ctx.trump) out.push(s);
  }
  return out;
}

export function leadSuggest(hand: number[], ctx: TljCtx): number[] {
  if (hand.length === 0) return [];
  const plain = plainSuits(ctx);
  for (const e of plain) {
    const d = decompose(suitCards(hand, e, ctx), ctx);
    if (d.tractors.length > 0) return [...d.tractors[0][2]];
  }
  for (const e of plain) {
    const sc = suitCards(hand, e, ctx);
    if (sc.length === 0) continue;
    const top = ordList(e, ctx).length - 1;
    const d2 = decompose(sc, ctx);
    for (const p of d2.pairs) {
      if (p[0] === top) return [...p[1]];
    }
    for (const sg of d2.singles) {
      if (sg[0] === top) return [sg[1]];
    }
  }
  const tr = suitCards(hand, TRUMP, ctx);
  if (tr.length >= 12 || tr.length === hand.length) {
    const td = decompose(tr, ctx);
    if (td.tractors.length > 0) return [...td.tractors[0][2]];
    if (td.pairs.length > 0) return [...td.pairs[td.pairs.length - 1][1]];
    return [singleOrder(tr, ctx, 'low')[0]];
  }
  let bestE = -1;
  let bestN = 99;
  for (const e of plain) {
    const k = suitCards(hand, e, ctx).length;
    if (k > 0 && k < bestN) {
      bestN = k;
      bestE = e;
    }
  }
  if (bestE === -1) return [singleOrder(tr, ctx, 'low')[0]];
  return [singleOrder(suitCards(hand, bestE, ctx), ctx, 'low')[0]];
}

export function burySuggest(hand: number[], ctx: TljCtx): number[] {
  const cnt = faceCounts(hand);
  const scount = new Map<number, number>();
  for (const c of hand) {
    const e = eff(c, ctx);
    scount.set(e, (scount.get(e) ?? 0) + 1);
  }
  const keyed: Array<[number, number]> = hand.map((ci) => {
    const e = eff(ci, ctx);
    const i = idx(ci, ctx);
    let k = 0;
    if (e === TRUMP) {
      k = 10000000 + i;
    } else {
      const top = ordList(e, ctx).length - 1;
      k =
        (pointsOf(ci) > 0 ? 1 : 0) * 1000000 +
        (i >= top - 1 ? 1 : 0) * 500000 +
        ((cnt.get(ci % 54) ?? 0) >= 2 ? 1 : 0) * 100000 +
        (scount.get(e) ?? 0) * 1000 +
        i;
    }
    return [k, ci];
  });
  return sortedBy(keyed).slice(0, 8);
}

export function sortDisplay(cards: number[], ctx: TljCtx): number[] {
  const tr = ctx.trump;
  const order = [TRUMP];
  for (let s = 0; s < 4; s++) {
    if (s !== tr) order.push(s);
  }
  const keyed: Array<[number, number]> = cards.map((ci) => {
    const g = order.indexOf(eff(ci, ctx));
    const k =
      g * 1000000 +
      (500 - strength(ci, ctx)) * 100 +
      Math.max(suit(ci), 0) * 10 +
      Math.floor(ci / 54);
    return [k, ci];
  });
  return sortedBy(keyed);
}
