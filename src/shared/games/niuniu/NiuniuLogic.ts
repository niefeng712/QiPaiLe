import type { GameLogic } from '../../types.ts';
import { randInt, shuffle } from '../utils.ts';

export const NN_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const NN_SUITS = ['♠', '♥', '♣', '♦'];
const NN_BULL_NAMES = ['', '牛一', '牛二', '牛三', '牛四', '牛五', '牛六', '牛七', '牛八', '牛九', '牛牛'];

export type NiuniuMode = 'rob' | 'turn' | 'tongbi';
export type NiuniuMultRule = 'classic' | 'normal' | 'crazy';
export type NiuniuCardCount = 3 | 5;

export function nnRank(c: number): number {
  return Math.floor(c / 4) + 1; // 1=A .. 13=K
}

export function nnSuit(c: number): number {
  return c % 4; // 0=♠, 1=♥, 2=♣, 3=♦
}

export function nnPoint(c: number): number {
  return Math.min(nnRank(c), 10);
}

export function nnCardStrength(c: number): number {
  // K(13) > Q(12) > ... > 2 > A(1); suit tiebreak ♠(3) > ♥(2) > ♣(1) > ♦(0)
  return nnRank(c) * 4 + (3 - nnSuit(c));
}

export interface NiuniuEval {
  category: number; // 0=没牛, 1..9=牛一..牛九, 10=牛牛, 11=四花牛, 12=五花牛/三花牛, 13=炸弹牛/豹子牛, 14=五小牛/三小牛
  name: string;
  mult: number;
  hasBull: boolean;
  bullSplitAt: number; // 0 if unsplit, 2 for 3-card (2+1), 3 for 5-card (3+2)
  orderedCards: number[];
  tieKey: number;
}

function getMult(category: number, multRule: NiuniuMultRule): number {
  if (multRule === 'normal') {
    if (category >= 11) return 3;
    if (category === 10) return 2;
    return 1;
  }
  if (multRule === 'crazy') {
    if (category === 14) return 10;
    if (category === 13) return 8;
    if (category === 12) return 6;
    if (category === 11 || category === 10) return 5;
    if (category === 9) return 4;
    if (category === 8) return 3;
    if (category === 7) return 2;
    return 1;
  }
  // classic
  if (category === 14) return 8;
  if (category === 13) return 6;
  if (category === 12) return 5;
  if (category === 11) return 4;
  if (category === 10) return 3;
  if (category >= 7) return 2;
  return 1;
}

export function evaluateNiuniu3Hand(
  sorted: number[],
  specialOn = true,
  multRule: NiuniuMultRule = 'classic',
): NiuniuEval {
  const ranks = sorted.map(nnRank);
  const pts = sorted.map(nnPoint);
  const totalRankSum = ranks.reduce((a, b) => a + b, 0);

  // 1. 三小牛: all 3 cards <= 4 and rank sum <= 7
  if (specialOn && ranks.every((r) => r <= 4) && totalRankSum <= 7) {
    return {
      category: 14,
      name: '三小牛',
      mult: getMult(14, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  // 2. 豹子牛: all 3 cards have the exact same rank
  if (specialOn && ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
    return {
      category: 13,
      name: '豹子牛',
      mult: getMult(13, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: ranks[0] * 100 + nnCardStrength(sorted[0]),
    };
  }

  // 3. 三花牛: all 3 cards are J/Q/K
  if (specialOn && ranks.every((r) => r >= 11)) {
    return {
      category: 12,
      name: '三花牛',
      mult: getMult(12, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  // 4. Find best 2-card sum divisible by 10, remaining 1 card gives bull value
  let foundBull: { base: number[]; rem: number; bullVal: number } | null = null;
  for (let i = 0; i < 2; i++) {
    for (let j = i + 1; j < 3; j++) {
      if ((pts[i] + pts[j]) % 10 === 0) {
        const k = 3 - i - j;
        const remPt = pts[k] % 10;
        const bullVal = remPt === 0 ? 10 : remPt;
        if (!foundBull || bullVal > foundBull.bullVal) {
          foundBull = { base: [sorted[i], sorted[j]], rem: sorted[k], bullVal };
        }
      }
    }
  }

  if (foundBull) {
    const cat = foundBull.bullVal;
    return {
      category: cat,
      name: NN_BULL_NAMES[cat],
      mult: getMult(cat, multRule),
      hasBull: true,
      bullSplitAt: 2,
      orderedCards: [...foundBull.base, foundBull.rem],
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  return {
    category: 0,
    name: '没牛',
    mult: 1,
    hasBull: false,
    bullSplitAt: 0,
    orderedCards: sorted,
    tieKey: nnCardStrength(sorted[0]),
  };
}

export function evaluateNiuniuHand(
  cards: number[],
  specialOn = true,
  multRule: NiuniuMultRule = 'classic',
  targetCount: NiuniuCardCount = 5,
): NiuniuEval {
  const sorted = [...cards].sort((a, b) => nnCardStrength(b) - nnCardStrength(a));
  if (sorted.length < targetCount) {
    return {
      category: 0,
      name: '',
      mult: 1,
      hasBull: false,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: sorted.length > 0 ? nnCardStrength(sorted[0]) : 0,
    };
  }

  if (targetCount === 3) {
    return evaluateNiuniu3Hand(sorted.slice(0, 3), specialOn, multRule);
  }

  const ranks = sorted.map(nnRank);
  const pts = sorted.map(nnPoint);
  const totalRankSum = ranks.reduce((a, b) => a + b, 0);
  const rankCounts: Record<number, number> = {};
  for (const r of ranks) {
    rankCounts[r] = (rankCounts[r] ?? 0) + 1;
  }

  // 1. 五小牛: all 5 cards <= 4 (A,2,3,4) and sum of ranks <= 10
  if (specialOn && ranks.every((r) => r <= 4) && totalRankSum <= 10) {
    return {
      category: 14,
      name: '五小牛',
      mult: getMult(14, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  // 2. 炸弹牛: four cards of same rank
  if (specialOn) {
    let quadRank = 0;
    for (const [rStr, cnt] of Object.entries(rankCounts)) {
      if (cnt === 4) {
        quadRank = Number(rStr);
        break;
      }
    }
    if (quadRank > 0) {
      const quads = sorted.filter((c) => nnRank(c) === quadRank);
      const kicker = sorted.filter((c) => nnRank(c) !== quadRank);
      return {
        category: 13,
        name: '炸弹牛',
        mult: getMult(13, multRule),
        hasBull: true,
        bullSplitAt: 0,
        orderedCards: [...quads, ...kicker],
        tieKey: quadRank * 100 + nnCardStrength(kicker[0] ?? quads[0]),
      };
    }
  }

  // 3. 五花牛: all 5 cards are J/Q/K
  if (specialOn && ranks.every((r) => r >= 11)) {
    return {
      category: 12,
      name: '五花牛',
      mult: getMult(12, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: sorted,
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  // 4. 四花牛: 4 cards are J/Q/K and 1 card is 10
  if (
    specialOn &&
    ranks.filter((r) => r >= 11).length === 4 &&
    ranks.filter((r) => r === 10).length === 1
  ) {
    const faces = sorted.filter((c) => nnRank(c) >= 11);
    const tens = sorted.filter((c) => nnRank(c) === 10);
    return {
      category: 11,
      name: '四花牛',
      mult: getMult(11, multRule),
      hasBull: true,
      bullSplitAt: 0,
      orderedCards: [...faces.slice(0, 3), faces[3], tens[0]],
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  // 5. Find best 3-card sum divisible by 10
  let foundBull: { base: number[]; rem: number[]; bullVal: number } | null = null;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 4; j++) {
      for (let k = j + 1; k < 5; k++) {
        if ((pts[i] + pts[j] + pts[k]) % 10 === 0) {
          const baseIdx = new Set([i, j, k]);
          const base = [sorted[i], sorted[j], sorted[k]];
          const rem: number[] = [];
          for (let m = 0; m < 5; m++) {
            if (!baseIdx.has(m)) rem.push(sorted[m]);
          }
          const remPts = (nnPoint(rem[0]) + nnPoint(rem[1])) % 10;
          const bullVal = remPts === 0 ? 10 : remPts;
          if (!foundBull || bullVal > foundBull.bullVal) {
            foundBull = { base, rem, bullVal };
          }
        }
      }
    }
  }

  if (foundBull) {
    const cat = foundBull.bullVal;
    return {
      category: cat,
      name: NN_BULL_NAMES[cat],
      mult: getMult(cat, multRule),
      hasBull: true,
      bullSplitAt: 3,
      orderedCards: [...foundBull.base, ...foundBull.rem],
      tieKey: nnCardStrength(sorted[0]),
    };
  }

  return {
    category: 0,
    name: '没牛',
    mult: 1,
    hasBull: false,
    bullSplitAt: 0,
    orderedCards: sorted,
    tieKey: nnCardStrength(sorted[0]),
  };
}

export function compareNiuniu(a: NiuniuEval, b: NiuniuEval): number {
  if (a.category !== b.category) return a.category > b.category ? 1 : -1;
  if (a.tieKey !== b.tieKey) return a.tieKey > b.tieKey ? 1 : -1;
  return 0;
}

const ROB_OPTS = [0, 1, 2, 3];
const BET_OPTS = [1, 2, 3, 5];
const MAX_COUNTER_ROBS = 3;

export class NiuniuLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  order: number[] = [];
  chips: Record<number, number> = {};
  startChips: Record<number, number> = {};
  matchStartChips: Record<number, number> = {};
  rebuys: Record<number, number> = {};

  cardCount: NiuniuCardCount = 5;
  mode: NiuniuMode = 'rob';
  multRule: NiuniuMultRule = 'classic';
  specialOn = true;
  counterRobOn = true;
  stack = 1000;
  base = 10;
  matchHands = 12;
  matchHand = 1;

  phase: 'rob' | 'counter_rob' | 'bet' | 'show' | 'round_end' | 'done' = 'rob';
  dealerI = 0;
  dealerSeat = -1;
  provisionalDealer = -1;
  robMult = 1;
  robOrder: number[] = [];
  counterQueue: number[] = [];
  counterRobs = 0;
  counterDeltas: Record<number, number> = {};
  deck: number[] = [];
  hands: Record<number, number[]> = {};
  robChoices: Record<number, number> = {};
  betMults: Record<number, number> = {};
  bets: Record<number, number> = {};
  shown: Record<number, boolean> = {};
  evals: Record<number, NiuniuEval> = {};
  deltas: Record<number, number> = {};
  lastAct: Record<number, string> = {};

  over = false;
  winnersList: number[] = [];
  event = '';
  calloutSeq = 0;
  callout: { seq: number; kind: 'alert' | 'bomb' | 'trump' | 'hu' | 'info'; seat: number; text: string } | null = null;

  private _emitCallout(
    kind: 'alert' | 'bomb' | 'trump' | 'hu' | 'info',
    seat: number,
    text: string,
  ): void {
    this.calloutSeq += 1;
    this.callout = { seq: this.calloutSeq, kind, seat, text };
  }

  private lbl(s: number): string {
    return `座位${s + 1}`;
  }

  setup(seatList: number[], gameRules: Record<string, unknown>, rn = 1): void {
    this.rules = { ...gameRules };
    this.cardCount = String(this.rules.card_count ?? '5') === '3' ? 3 : 5;
    const mStr = String(this.rules.mode ?? 'rob');
    this.mode = mStr === 'turn' || mStr === 'tongbi' ? mStr : 'rob';
    const mrStr = String(this.rules.mult_rule ?? 'classic');
    this.multRule = mrStr === 'normal' || mrStr === 'crazy' ? mrStr : 'classic';
    this.specialOn = String(this.rules.special ?? 'on') !== 'off';
    this.counterRobOn = String(this.rules.counter_rob ?? 'on') !== 'off';

    const mh = Number(this.rules.match_hands ?? '12');
    this.matchHands = Number.isFinite(mh) && mh >= 1 ? Math.min(99, Math.trunc(mh)) : 12;
    this.matchHand = 1;

    const sv = Number(this.rules.stack ?? 1000);
    this.stack = Number.isFinite(sv) && sv > 0 ? sv : 1000;
    const bv = Number(this.rules.base ?? 10);
    this.base = Number.isFinite(bv) && bv > 0 ? bv : 10;

    this.order = seatList.map((s) => Number(s)).sort((a, b) => a - b);
    const carry = (this.rules._carry as Record<string, unknown>) || {};
    const cc = (carry.chips as Record<string, number>) || {};
    const rb = (carry.rebuys as Record<string, number>) || {};
    this.chips = {};
    this.rebuys = {};
    for (const s of this.order) {
      let v = Number(cc[String(s)] ?? this.stack);
      this.rebuys[s] = Number(rb[String(s)] ?? 0);
      if (v < this.base) {
        v = this.stack;
        this.rebuys[s] += 1;
      }
      this.chips[s] = v;
    }
    this.startChips = { ...this.chips };
    this.matchStartChips = { ...this.chips };

    const prevD = Number(carry.dealer ?? -1);
    this.dealerI = (rn - 1) % this.order.length;
    if (prevD >= 0) {
      this.dealerI = 0;
      for (let k = 0; k < this.order.length; k++) {
        if (this.order[k] > prevD) {
          this.dealerI = k;
          break;
        }
      }
    }
    this.over = false;
    this._dealHand();
  }

  private _dealHand(): void {
    for (const s of this.order) {
      if (this.chips[s] < this.base) {
        this.chips[s] = this.stack;
        this.rebuys[s] = (this.rebuys[s] ?? 0) + 1;
        this.matchStartChips[s] = (this.matchStartChips[s] ?? this.stack) + this.stack;
      }
    }
    this.startChips = { ...this.chips };
    this.deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
    this.hands = {};
    this.robChoices = {};
    this.betMults = {};
    this.bets = {};
    this.shown = {};
    this.evals = {};
    this.deltas = {};
    this.counterDeltas = {};
    this.lastAct = {};
    this.winnersList = [];
    this.callout = null;
    this.over = false;
    this.robMult = 1;
    this.provisionalDealer = -1;
    this.counterQueue = [];
    this.counterRobs = 0;

    const robStartIdx = (this.matchHand - 1) % this.order.length;
    this.robOrder = [...this.order.slice(robStartIdx), ...this.order.slice(0, robStartIdx)];

    for (const s of this.order) {
      this.hands[s] = [];
      for (let i = 0; i < this.cardCount; i++) {
        this.hands[s].push(this.deck.pop()!);
      }
      this.evals[s] = evaluateNiuniuHand(this.hands[s], this.specialOn, this.multRule, this.cardCount);
      this.shown[s] = false;
      this.deltas[s] = 0;
      this.counterDeltas[s] = 0;
      this.lastAct[s] = '';
    }

    const prefix = this.matchHands > 1 ? `第${this.matchHand}/${this.matchHands}手 · ` : '';
    if (this.mode === 'rob') {
      this.dealerSeat = -1;
      for (const s of this.order) {
        this.lastAct[s] = `看${this.cardCount}张待抢庄`;
      }
      this.phase = 'rob';
      this.event = `${prefix}已发全 ${this.cardCount} 张牌，${this.lbl(this.robOrder[0])}起依次看牌抢庄`;
    } else if (this.mode === 'turn') {
      this.dealerSeat = this.order[this.dealerI];
      for (const s of this.order) {
        this.lastAct[s] = s === this.dealerSeat ? '本手轮庄' : `看${this.cardCount}张待下注`;
      }
      this.phase = 'bet';
      this.event = `${prefix}${this.lbl(this.dealerSeat)} 坐庄，已发全 ${this.cardCount} 张牌，闲家请先看牌再下注`;
    } else {
      // tongbi: deal full cards upfront, everyone sees their cards first then bets
      this.dealerSeat = -1;
      for (const s of this.order) {
        this.lastAct[s] = `看${this.cardCount}张待下注`;
      }
      this.phase = 'bet';
      this.event = `${prefix}通比牛牛已发全 ${this.cardCount} 张牌，请先看牌再各自下注`;
    }
  }

  isOver(): boolean {
    return this.over;
  }

  noTimer(): boolean {
    return this.phase === 'round_end' || this.phase === 'done';
  }

  currentSeat(): number {
    if (this.over || this.phase === 'done') return -1;
    if (this.phase === 'round_end') return 0;
    if (this.phase === 'rob') {
      for (const s of this.robOrder) {
        if (!(s in this.robChoices)) return s;
      }
      return -1;
    }
    if (this.phase === 'counter_rob') {
      return this.counterQueue[0] ?? -1;
    }
    if (this.phase === 'bet') {
      for (const s of this.order) {
        if (s !== this.dealerSeat && !(s in this.bets)) return s;
      }
      return -1;
    }
    if (this.phase === 'show') {
      for (const s of this.order) {
        if (!this.shown[s]) return s;
      }
      return -1;
    }
    return -1;
  }

  botDelay(): number {
    if (this.phase === 'round_end') return 1.1;
    if (this.phase === 'show') return 0.55;
    if (this.phase === 'counter_rob') return 0.7;
    return 0.65;
  }

  private _nextCounterRobCost(): { nextMult: number; fee: number } {
    const nextMult = this.counterRobs === 0 ? Math.max(4, this.robMult + 3) : this.robMult + 2;
    const fee = this.base * this.robMult * 2;
    return { nextMult, fee };
  }

  private _canAffordCounterRob(seat: number, fee: number): boolean {
    return (this.chips[seat] ?? 0) >= fee + this.base;
  }

  private _buildCounterQueue(holder: number): number[] {
    const { fee } = this._nextCounterRobCost();
    const idx = Math.max(0, this.order.indexOf(holder));
    const q: number[] = [];
    for (let k = 1; k < this.order.length; k++) {
      const s = this.order[(idx + k) % this.order.length];
      if (this._canAffordCounterRob(s, fee)) {
        q.push(s);
      } else {
        this.lastAct[s] = '筹码不足';
      }
    }
    return q;
  }

  private _lockBanker(suffixNote = ''): void {
    const chosen = this.provisionalDealer >= 0 ? this.provisionalDealer : this.order[0];
    this.dealerSeat = chosen;
    this.provisionalDealer = -1;
    this.dealerI = Math.max(0, this.order.indexOf(chosen));
    for (const s of this.order) {
      if (s === this.dealerSeat) {
        this.lastAct[s] =
          this.counterRobs > 0 ? `反抢坐庄 ×${this.robMult}` : `抢庄成功 ×${this.robMult}`;
      } else {
        this.lastAct[s] = '闲家待下注';
      }
    }
    this.phase = 'bet';
    if (this.counterRobs > 0) {
      this.event = `${this.lbl(this.dealerSeat)} 历 ${this.counterRobs} 次反抢最终坐庄（×${this.robMult}），闲家请下注`;
      this._emitCallout('trump', this.dealerSeat, `👑 ${this.lbl(this.dealerSeat)} 锁定高倍庄家（×${this.robMult}）`);
    } else {
      this.event = `${this.lbl(this.dealerSeat)} 坐庄（×${this.robMult}）${suffixNote}，闲家请下注`;
      this._emitCallout('trump', this.dealerSeat, `👑 ${this.lbl(this.dealerSeat)} 成为庄家（×${this.robMult}）`);
    }
  }

  private _finishRob(): void {
    let bestMult = 0;
    for (const s of this.order) {
      const r = this.robChoices[s] ?? 0;
      if (r > bestMult) bestMult = r;
    }
    const candidates = this.order.filter((s) => (this.robChoices[s] ?? 0) === bestMult);
    const chosen = candidates[randInt(candidates.length)];
    if (bestMult === 0) {
      this.dealerSeat = chosen;
      this.provisionalDealer = -1;
      this.dealerI = Math.max(0, this.order.indexOf(chosen));
      this.robMult = 1;
      for (const s of this.order) {
        this.lastAct[s] = s === this.dealerSeat ? '随机坐庄 ×1' : '闲家待下注';
      }
      this.phase = 'bet';
      this.event = `无人抢庄，${this.lbl(this.dealerSeat)} 随机坐庄（×1），闲家请下注`;
      this._emitCallout('trump', this.dealerSeat, `👑 ${this.lbl(this.dealerSeat)} 随机坐庄（×1）`);
      return;
    }

    this.provisionalDealer = chosen;
    this.robMult = bestMult;
    const tied = candidates.length > 1 ? `（${candidates.length}人同倍暂定）` : '';
    if (!this.counterRobOn || this.order.length < 2) {
      this._lockBanker(tied);
      return;
    }

    const q = this._buildCounterQueue(chosen);
    if (q.length === 0) {
      this._lockBanker(tied);
      return;
    }

    this.counterQueue = q;
    this.phase = 'counter_rob';
    for (const s of this.order) {
      if (s === chosen) {
        this.lastAct[s] = `暂庄 ×${this.robMult}`;
      } else if (q.includes(s)) {
        this.lastAct[s] = '可反抢庄';
      }
    }
    const { nextMult, fee } = this._nextCounterRobCost();
    this.event = `${this.lbl(chosen)} 暂抢庄位（×${this.robMult}）${tied}；其余玩家可高代价反抢（×${nextMult}·赔${fee}）`;
    this._emitCallout('alert', chosen, `⚔️ ${this.lbl(chosen)} 暂居庄位（×${this.robMult}），反抢庄开启！`);
  }

  private _dealToShow(): void {
    for (const s of this.order) {
      if (s === this.dealerSeat) {
        this.lastAct[s] = this.mode === 'rob' ? `庄家 ×${this.robMult}` : '庄家';
      }
    }
    this.phase = 'show';
    this.event = '下注完成，请点击「亮牌」揭晓对比胜负';
  }

  private _settleHand(): void {
    for (const s of this.order) {
      this.shown[s] = true;
    }

    const deltas: Record<number, number> = {};
    for (const s of this.order) deltas[s] = this.counterDeltas[s] ?? 0;

    if (this.mode === 'tongbi') {
      let bestSeat = this.order[0];
      for (let i = 1; i < this.order.length; i++) {
        const s = this.order[i];
        if (compareNiuniu(this.evals[s], this.evals[bestSeat]) > 0) {
          bestSeat = s;
        }
      }
      const winEval = this.evals[bestSeat];
      let totalWon = 0;
      for (const s of this.order) {
        if (s === bestSeat) continue;
        const betFactor = this.base * (this.betMults[s] ?? 1);
        const owed = betFactor * winEval.mult;
        const pay = Math.min(this.chips[s], owed);
        this.chips[s] -= pay;
        deltas[s] -= pay;
        totalWon += pay;
      }
      this.chips[bestSeat] += totalWon;
      deltas[bestSeat] += totalWon;
      this.deltas = deltas;
      this.winnersList = [bestSeat];
      for (const s of this.order) {
        const d = deltas[s];
        this.lastAct[s] = d > 0 ? `+${d}` : d < 0 ? `${d}` : '0';
      }
      this.event = `通比结算：${this.lbl(bestSeat)}（${winEval.name}×${winEval.mult}）通吃赢 ${totalWon}！`;
      if (winEval.category >= 10) {
        this._emitCallout('hu', bestSeat, `🐮 ${this.lbl(bestSeat)} ${winEval.name}（×${winEval.mult}）通吃赢 ${totalWon}！`);
      } else {
        this._emitCallout('info', bestSeat, `🏆 ${this.lbl(bestSeat)} ${winEval.name} 赢得 ${totalWon}`);
      }
    } else {
      const banker = this.dealerSeat;
      const bankerEval = this.evals[banker];
      const idleWinOwed: Array<{ seat: number; owed: number }> = [];
      let bankerWins = 0;
      let idleWins = 0;

      for (const s of this.order) {
        if (s === banker) continue;
        const idleEval = this.evals[s];
        const cmp = compareNiuniu(idleEval, bankerEval);
        const factor = this.base * this.robMult * (this.betMults[s] ?? 1);
        if (cmp < 0) {
          bankerWins += 1;
          const owed = factor * bankerEval.mult;
          const take = Math.min(this.chips[s], owed);
          this.chips[s] -= take;
          this.chips[banker] += take;
          deltas[s] -= take;
          deltas[banker] += take;
        } else if (cmp > 0) {
          idleWins += 1;
          idleWinOwed.push({ seat: s, owed: factor * idleEval.mult });
        }
      }

      const totalOwed = idleWinOwed.reduce((acc, x) => acc + x.owed, 0);
      if (totalOwed > 0 && this.chips[banker] > 0) {
        if (this.chips[banker] >= totalOwed) {
          for (const { seat: s, owed } of idleWinOwed) {
            this.chips[banker] -= owed;
            this.chips[s] += owed;
            deltas[banker] -= owed;
            deltas[s] += owed;
          }
        } else {
          const pool = this.chips[banker];
          const paidList: number[] = [];
          let assigned = 0;
          for (const { owed } of idleWinOwed) {
            const part = Math.floor((pool * owed) / totalOwed);
            paidList.push(part);
            assigned += part;
          }
          let rem = pool - assigned;
          for (let i = 0; i < idleWinOwed.length && rem > 0; i++) {
            if (paidList[i] < idleWinOwed[i].owed) {
              paidList[i] += 1;
              rem -= 1;
            }
          }
          idleWinOwed.forEach(({ seat: s }, idx) => {
            const p = paidList[idx];
            this.chips[banker] -= p;
            this.chips[s] += p;
            deltas[banker] -= p;
            deltas[s] += p;
          });
        }
      }

      this.deltas = deltas;
      const maxDelta = Math.max(...this.order.map((s) => deltas[s]));
      this.winnersList = maxDelta > 0 ? this.order.filter((s) => deltas[s] === maxDelta) : [banker];
      for (const s of this.order) {
        const d = deltas[s];
        this.lastAct[s] = d > 0 ? `+${d}` : d < 0 ? `${d}` : '平';
      }

      const bNet = deltas[banker];
      const bStr = bNet >= 0 ? `赢 ${bNet}` : `赔 ${-bNet}`;
      const idleCnt = this.order.length - 1;
      if (bankerWins === idleCnt && idleCnt >= 2) {
        this.event = `庄家通杀！${this.lbl(banker)}（${bankerEval.name}）${bStr}`;
        this._emitCallout('bomb', banker, `🔥 庄家通杀！${this.lbl(banker)}（${bankerEval.name}）全收 ${bStr}`);
      } else if (idleWins === idleCnt && idleCnt >= 2) {
        this.event = `庄家通赔！${this.lbl(banker)}（${bankerEval.name}）${bStr}`;
        this._emitCallout('alert', banker, `💥 庄家通赔！${this.lbl(banker)}（${bankerEval.name}）赔出 ${-bNet}`);
      } else {
        this.event = `本手结算：庄家 ${this.lbl(banker)}（${bankerEval.name}）${bStr}`;
        const bestSpecial = this.order.find((s) => this.evals[s].category >= 11);
        if (bestSpecial !== undefined) {
          const ev = this.evals[bestSpecial];
          this._emitCallout('hu', bestSpecial, `🐮 ${this.lbl(bestSpecial)} 亮出【${ev.name}】（×${ev.mult}）！`);
        }
      }
    }

    const anyBusted = this.order.some((s) => this.chips[s] < this.base);
    if (this.matchHand >= this.matchHands || anyBusted) {
      this.over = true;
      this.phase = 'done';
      if (this.matchHands > 1 || anyBusted) {
        this.event += anyBusted ? ' ｜ 有玩家筹码输光，整局即刻结束！' : ` ｜ 打满${this.matchHands}手，整局结束！`;
      }
      if (anyBusted) {
        this._emitCallout('alert', -1, '💥 有玩家筹码输光，整局即刻结束！');
      }
    } else {
      this.over = false;
      this.phase = 'round_end';
    }
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');

    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一手';
      this.matchHand += 1;
      if (this.mode === 'turn') {
        this.dealerI = (this.dealerI + 1) % this.order.length;
      }
      this._dealHand();
      return '';
    }

    if (!(seat in this.chips)) return '你不在这局里';

    if (this.phase === 'rob') {
      if (t !== 'rob') return '当前是抢庄阶段';
      if (seat !== this.currentSeat()) return '还没轮到你抢庄';
      if (seat in this.robChoices) return '你已经抢过庄了';
      const mult = Math.trunc(Number(a.mult ?? 0));
      if (!ROB_OPTS.includes(mult)) return '抢庄倍数不对';
      this.robChoices[seat] = mult;
      this.lastAct[seat] = mult === 0 ? '不抢' : `抢 ×${mult}`;
      this.event = `${this.lbl(seat)} ${mult === 0 ? '选择不抢' : `抢庄 ×${mult}`}`;
      if (Object.keys(this.robChoices).length >= this.order.length) {
        this._finishRob();
      }
      return '';
    }

    if (this.phase === 'counter_rob') {
      if (t !== 'counter_rob') return '当前是反抢庄阶段';
      if (seat !== this.counterQueue[0]) return '还没轮到你表态反抢庄';
      const yes = Boolean(a.yes);
      this.counterQueue.shift();
      if (!yes) {
        this.lastAct[seat] = '不反抢';
        this.event = `${this.lbl(seat)} 放弃反抢庄`;
        if (this.counterQueue.length === 0) {
          this._lockBanker();
        }
        return '';
      }

      const { nextMult, fee } = this._nextCounterRobCost();
      if (!this._canAffordCounterRob(seat, fee)) {
        return `筹码不足以支付反抢庄代价（需留足 ${fee + this.base}）`;
      }
      const prevDealer = this.provisionalDealer;
      this.chips[seat] -= fee;
      this.chips[prevDealer] += fee;
      this.counterDeltas[seat] = (this.counterDeltas[seat] ?? 0) - fee;
      this.counterDeltas[prevDealer] = (this.counterDeltas[prevDealer] ?? 0) + fee;

      this.provisionalDealer = seat;
      this.robMult = nextMult;
      this.counterRobs += 1;
      this.lastAct[seat] = `⚡反抢 ×${nextMult}(-${fee})`;
      this.lastAct[prevDealer] = `让庄获赔 +${fee}`;
      this.event = `${this.lbl(seat)} 赔付 ${fee} 筹码反抢庄成功！庄倍飙升至 ×${nextMult}`;
      this._emitCallout(
        'bomb',
        seat,
        `⚡ ${this.lbl(seat)} 高价反抢庄！庄倍×${nextMult}（赔${this.lbl(prevDealer)} ${fee}）`,
      );

      if (this.counterRobs >= MAX_COUNTER_ROBS) {
        this._lockBanker();
      } else {
        this.counterQueue = this._buildCounterQueue(seat);
        for (const s of this.counterQueue) {
          this.lastAct[s] = '可再反抢';
        }
        if (this.counterQueue.length === 0) {
          this._lockBanker();
        }
      }
      return '';
    }

    if (this.phase === 'bet') {
      if (t !== 'bet') return '当前是下注阶段';
      if (seat === this.dealerSeat) return '庄家不需要下注';
      if (seat in this.bets) return '你已经下过注了';
      const mult = Math.trunc(Number(a.mult ?? 1));
      if (!BET_OPTS.includes(mult)) return '下注倍数不对';
      const betVal = this.base * mult;
      if (mult > 1 && betVal > this.chips[seat]) return '筹码不够这个倍数';
      this.betMults[seat] = mult;
      this.bets[seat] = Math.min(betVal, this.chips[seat]);
      this.lastAct[seat] = `押 ${mult}倍`;
      this.event = `${this.lbl(seat)} 下注 ${mult}倍（${this.bets[seat]}）`;
      const needed = this.order.filter((s) => s !== this.dealerSeat).length;
      if (Object.keys(this.bets).length >= needed) {
        this._dealToShow();
      }
      return '';
    }

    if (this.phase === 'show') {
      if (t !== 'show') return '当前是亮牌阶段';
      if (this.shown[seat]) return '你已经亮过牌了';
      this.shown[seat] = true;
      const ev = this.evals[seat];
      this.lastAct[seat] = `${ev.name}${ev.mult > 1 ? `×${ev.mult}` : ''}`;
      this.event = `${this.lbl(seat)} 亮牌：${ev.name}`;
      if (ev.category >= 11) {
        this._emitCallout('hu', seat, `✨ ${this.lbl(seat)} 亮出【${ev.name}】（×${ev.mult}）！`);
      }
      if (this.order.every((s) => this.shown[s])) {
        this._settleHand();
      }
      return '';
    }

    return '无效操作';
  }

  roundScores(): number[] {
    const mx = Math.max(0, ...this.order);
    const out = new Array(mx + 1).fill(0);
    for (const s of this.order) {
      out[s] = this.chips[s] - this.matchStartChips[s];
    }
    return out;
  }

  carryOut(): Record<string, unknown> {
    const cc: Record<string, number> = {};
    const rb: Record<string, number> = {};
    for (const s of this.order) {
      cc[String(s)] = this.chips[s];
      rb[String(s)] = this.rebuys[s];
    }
    return {
      chips: cc,
      dealer: this.dealerSeat >= 0 ? this.dealerSeat : this.order[this.dealerI],
      rebuys: rb,
    };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.over || this.phase === 'round_end';
    const ps = this.order.map((s) => {
      const cardsCount = (this.hands[s] ?? []).length;
      const isSelf = s === v;
      const canSeeCards = handDone || this.shown[s] || (isSelf && cardsCount > 0);
      const ev = this.evals[s];
      const rawCards = this.hands[s] ?? [];
      const cardsOut = canSeeCards ? (ev?.orderedCards ?? [...rawCards]) : [];
      const showHandName = Boolean(ev) && (handDone || this.shown[s] || isSelf);
      return {
        seat: s,
        chips: this.chips[s],
        bet: this.bets[s] ?? 0,
        bet_mult: this.betMults[s] ?? 0,
        rob: s in this.robChoices ? this.robChoices[s] : -1,
        shown: Boolean(this.shown[s]),
        act: this.lastAct[s] ?? '',
        cards_count: cardsCount,
        cards: cardsOut,
        hand: showHandName ? ev.name : '',
        hand_mult: showHandName ? ev.mult : 1,
        bull_split_at: showHandName ? ev.bullSplitAt : 0,
        category: showHandName ? ev.category : 0,
        delta: handDone ? (this.deltas[s] ?? 0) : (this.counterDeltas[s] ?? 0),
        counter_delta: this.counterDeltas[s] ?? 0,
        rebuys: this.rebuys[s],
      };
    });

    const curSeat = this.currentSeat();
    const nextCounter = this.phase === 'counter_rob' ? this._nextCounterRobCost() : { nextMult: 0, fee: 0 };
    let me: Record<string, unknown> = {};
    let myHand = '';
    if (v in this.chips && !handDone) {
      const ev = this.evals[v];
      if (ev) {
        myHand = ev.mult > 1 ? `${ev.name}（×${ev.mult}）` : ev.name;
      }
      const betChoices = BET_OPTS.filter((m) => m === 1 || this.chips[v] >= this.base * m);
      const canCounterRob =
        this.phase === 'counter_rob' &&
        v === curSeat &&
        this._canAffordCounterRob(v, nextCounter.fee);
      me = {
        chips: this.chips[v],
        is_dealer: v === this.dealerSeat,
        can_rob: this.phase === 'rob' && v === curSeat && !(v in this.robChoices),
        rob_opts: ROB_OPTS,
        can_counter_rob: canCounterRob,
        counter_next_mult: nextCounter.nextMult,
        counter_fee: nextCounter.fee,
        can_bet: this.phase === 'bet' && v !== this.dealerSeat && !(v in this.bets),
        bet_opts: betChoices,
        can_show: this.phase === 'show' && !this.shown[v],
      };
    }

    let matchWinners = [...this.winnersList];
    if (this.over && this.matchHands > 1) {
      const nets = this.order.map((s) => this.chips[s] - this.matchStartChips[s]);
      const mx = Math.max(...nets);
      const mn = Math.min(...nets);
      matchWinners = mx === mn ? [] : this.order.filter((s, idx) => nets[idx] === mx);
    }
    const netMap: Record<string, number> = {};
    for (const s of this.order) netMap[String(s)] = this.chips[s] - this.matchStartChips[s];

    let ruleHint = '';
    if (!handDone && v in this.chips) {
      if (this.phase === 'rob') {
        ruleHint =
          v === curSeat
            ? `已亮出全部 ${this.cardCount} 张手牌，请看清牌型后选择抢庄倍数`
            : !(v in this.robChoices)
              ? `等待 ${this.lbl(curSeat)} 抢庄后轮到你表态…`
              : '已表态抢庄，等待其余玩家选完进入反抢庄判定…';
      } else if (this.phase === 'counter_rob') {
        if (v === curSeat) {
          ruleHint = `当前 ${this.lbl(this.provisionalDealer)} 暂庄（×${this.robMult}）；反抢庄需立即赔付暂庄 ${nextCounter.fee} 筹码，且庄倍升至 ×${nextCounter.nextMult}！`;
        } else if (v === this.provisionalDealer) {
          ruleHint = `你当前暂居庄位（×${this.robMult}），若他人反抢庄将赔付你 ${nextCounter.fee} 筹码`;
        } else {
          ruleHint = `反抢庄进行中：暂庄 ${this.lbl(this.provisionalDealer)}（×${this.robMult}），等待 ${this.lbl(curSeat)} 表态…`;
        }
      } else if (this.phase === 'bet') {
        ruleHint =
          v === this.dealerSeat
            ? '你是本手庄家，等待闲家看牌下注后开牌比大小'
            : !(v in this.bets)
              ? this.mode === 'tongbi'
                ? `已看清全部 ${this.cardCount} 张手牌，请选择下注倍数（底注 ${this.base}）`
                : `已看清全部 ${this.cardCount} 张手牌，请选择下注倍数（底注 ${this.base}，当前庄倍 ×${this.robMult}）`
              : '已下注，等待其他玩家下注后进入亮牌…';
      } else if (this.phase === 'show') {
        const bullRule =
          this.cardCount === 3
            ? '任意 2 张点数之和为 10 的倍数即有牛，第 3 张点数即为牛几（10/J/Q/K算牛牛）'
            : '任意 3 张点数之和为 10 的倍数即有牛，剩下 2 张之和取个位（10算牛牛）';
        ruleHint = !this.shown[v] ? `${bullRule}，点击「亮牌」结算` : '已亮牌，等待其余玩家摊牌比大小…';
      }
    }

    const totalBet = this.order.reduce((acc, s) => acc + (this.bets[s] ?? 0), 0);

    return {
      phase: this.phase,
      card_count: this.cardCount,
      mode: this.mode,
      mult_rule: this.multRule,
      counter_rob: this.counterRobOn,
      sub_over: this.phase === 'round_end',
      match_hand: this.matchHand,
      match_hands: this.matchHands,
      net_scores: netMap,
      players: ps,
      dealer: this.dealerSeat,
      provisional_dealer: this.provisionalDealer,
      rob_mult: this.robMult,
      counter_robs: this.counterRobs,
      base: this.base,
      pot: totalBet,
      me,
      my_hand: myHand,
      current_seat: curSeat,
      callout: this.callout,
      rule_hint: ruleHint,
      over: this.over,
      winners: matchWinners,
      hand_winners: [...this.winnersList],
      event: this.event,
    };
  }

  timeoutAction(): Record<string, unknown> {
    if (this.phase === 'rob') return { type: 'rob', mult: 0 };
    if (this.phase === 'counter_rob') return { type: 'counter_rob', yes: false };
    if (this.phase === 'bet') return { type: 'bet', mult: 1 };
    if (this.phase === 'show') return { type: 'show' };
    if (this.phase === 'round_end') return { type: 'next_hand' };
    return {};
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };

    const cat = this.evals[s]?.category ?? 0;

    if (this.phase === 'rob') {
      let mult = 0;
      if (cat >= 11) mult = Math.random() < 0.85 ? 3 : 2;
      else if (cat === 10) mult = Math.random() < 0.7 ? 3 : 2;
      else if (cat >= 7) mult = Math.random() < 0.5 ? 2 : 1;
      else if (cat >= 1) mult = Math.random() < 0.35 ? 1 : 0;
      else mult = Math.random() < 0.08 ? 1 : 0;
      return { type: 'rob', mult };
    }
    if (this.phase === 'counter_rob') {
      const { nextMult, fee } = this._nextCounterRobCost();
      if (!this._canAffordCounterRob(s, fee)) return { type: 'counter_rob', yes: false };
      const stackSafe = this.chips[s] >= fee + this.base * nextMult * 2;
      let yes = false;
      if (cat >= 12) yes = Math.random() < (this.counterRobs === 0 ? 0.78 : 0.45);
      else if (cat === 11 && stackSafe) yes = Math.random() < (this.counterRobs === 0 ? 0.52 : 0.2);
      else if (cat === 10 && stackSafe && this.counterRobs === 0) yes = Math.random() < 0.34;
      return { type: 'counter_rob', yes };
    }
    if (this.phase === 'bet') {
      const choices = BET_OPTS.filter((m) => m === 1 || this.chips[s] >= this.base * m);
      let idx = 0;
      if (cat >= 10) idx = choices.length - 1;
      else if (cat >= 7) idx = Math.min(choices.length - 1, Math.random() < 0.55 ? 2 : 1);
      else if (cat >= 1) idx = Math.min(choices.length - 1, Math.random() < 0.3 ? 1 : 0);
      else idx = Math.random() < 0.1 && choices.length > 1 ? 1 : 0;
      return { type: 'bet', mult: choices[idx] ?? 1 };
    }
    if (this.phase === 'show') {
      return { type: 'show' };
    }
    return {};
  }
}
