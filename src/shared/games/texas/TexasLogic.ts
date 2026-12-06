import type { GameLogic } from '../../types.ts';
import { randRange, shuffle } from '../utils.ts';

export const TX_RANK_TXT = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const TX_SUITS = ['♠', '♥', '♣', '♦'];
export const TX_CAT_NAMES = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];

export function txRank(c: number): number {
  return Math.floor(c / 4) + 2;
}

export function txSuit(c: number): number {
  return c % 4;
}

export function txCardText(c: number): string {
  return TX_SUITS[txSuit(c)] + TX_RANK_TXT[txRank(c)];
}

export function txEval5(cs: number[]): number {
  const rs: number[] = [];
  const cnt = new Map<number, number>();
  let flush = true;
  const s0 = txSuit(cs[0]);
  for (const c of cs) {
    const r = txRank(c);
    rs.push(r);
    cnt.set(r, (cnt.get(r) ?? 0) + 1);
    if (txSuit(c) !== s0) flush = false;
  }
  rs.sort((a, b) => a - b);
  let straightHi = 0;
  if (cnt.size === 5) {
    if (rs[4] - rs[0] === 4) straightHi = rs[4];
    else if (rs[0] === 2 && rs[1] === 3 && rs[2] === 4 && rs[3] === 5 && rs[4] === 14) straightHi = 5;
  }
  const groups = Array.from(cnt.entries()).map(([r, n]) => [n, r] as [number, number]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let cat = 0;
  let ranks: number[] = [];
  if (straightHi > 0 && flush) {
    cat = 8;
    ranks = [straightHi];
  } else if (groups[0][0] === 4) {
    cat = 7;
  } else if (groups[0][0] === 3 && groups.length === 2) {
    cat = 6;
  } else if (flush) {
    cat = 5;
  } else if (straightHi > 0) {
    cat = 4;
    ranks = [straightHi];
  } else if (groups[0][0] === 3) {
    cat = 3;
  } else if (groups[0][0] === 2 && groups[1][0] === 2) {
    cat = 2;
  } else if (groups[0][0] === 2) {
    cat = 1;
  }
  if (ranks.length === 0) ranks = groups.map((g) => g[1]);
  let key = cat;
  for (let i = 0; i < 5; i++) {
    key = key * 16 + (i < ranks.length ? ranks[i] : 0);
  }
  return key;
}

export function txBest7(cs: number[]): [number, number[]] {
  const n = cs.length;
  if (n <= 5) return [txEval5(cs), [...cs]];
  let best = -1;
  let bc: number[] = [];
  for (let a = 0; a < n; a++) {
    for (let b = n === 7 ? a + 1 : a; b < n; b++) {
      if (n === 6 && b !== a) continue;
      const five: number[] = [];
      for (let i = 0; i < n; i++) {
        if (i !== a && i !== b) five.push(cs[i]);
      }
      const k = txEval5(five);
      if (k > best) {
        best = k;
        bc = five;
      }
    }
  }
  return [best, bc];
}

export function txHandName(key: number): string {
  const cat = key >> 20;
  if (cat === 8 && ((key >> 16) & 15) === 14) return '皇家同花顺';
  return TX_CAT_NAMES[Math.max(0, Math.min(8, cat))];
}

interface TexasResult {
  seat: number;
  won: number;
  hand: string;
  best?: number[];
}

export class TexasLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  order: number[] = [];
  chips: Record<number, number> = {};
  startChips: Record<number, number> = {};
  matchStartChips: Record<number, number> = {};
  stack = 1000;
  sbAmt = 10;
  bbAmt = 20;
  matchHands = 5;
  matchHand = 1;
  phase: 'rob' | 'counter_rob' | 'play' | 'round_end' | 'done' = 'play';
  dealer = 0;
  provisionalDealer = -1;
  robDealerOn = true;
  counterRobOn = true;
  robMult = 1;
  effSbAmt = 10;
  effBbAmt = 20;
  robOrder: number[] = [];
  robChoices: Record<number, number> = {};
  counterQueue: number[] = [];
  counterRobs = 0;
  counterDeltas: Record<number, number> = {};
  deck: number[] = [];
  hole: Record<number, number[]> = {};
  board: number[] = [];
  street = 0;
  bet: Record<number, number> = {};
  total: Record<number, number> = {};
  folded: Record<number, boolean> = {};
  allin: Record<number, boolean> = {};
  acted: Record<number, boolean> = {};
  lastAct: Record<number, string> = {};
  curBet = 0;
  minRaise = 20;
  turnI = 0;
  over = false;
  results: TexasResult[] = [];
  shown: Record<number, boolean> = {};
  blindMode = true;
  peeked: Record<number, boolean> = {};
  winnersList: number[] = [];
  event = '';
  rebuys: Record<number, number> = {};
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
    const mh = Number(this.rules.match_hands ?? '12');
    this.matchHands = Number.isFinite(mh) && mh >= 1 ? Math.min(99, Math.trunc(mh)) : 12;
    this.matchHand = 1;
    const st = Number(this.rules.stack ?? 1000);
    this.stack = Number.isFinite(st) && st > 0 ? st : 1000;
    const bl = String(this.rules.blinds ?? '10').split('/');
    const sb = Number(bl[0]);
    this.sbAmt = Number.isFinite(sb) && sb > 0 ? sb : 10;
    this.bbAmt = this.sbAmt * 2;
    this.blindMode = String(this.rules.blind ?? 'on') !== 'off';
    this.robDealerOn = String(this.rules.rob_dealer ?? 'on') !== 'off';
    this.counterRobOn = String(this.rules.counter_rob ?? 'on') !== 'off';
    this.order = seatList.map((s) => Number(s)).sort((a, b) => a - b);
    const carry = (this.rules._carry as Record<string, unknown>) || {};
    const cc = (carry.chips as Record<string, number>) || {};
    const rb = (carry.rebuys as Record<string, number>) || {};
    this.chips = {};
    this.rebuys = {};
    for (const s of this.order) {
      let v = Number(cc[String(s)] ?? this.stack);
      this.rebuys[s] = Number(rb[String(s)] ?? 0);
      if (v <= 0) {
        v = this.stack;
        this.rebuys[s] += 1;
      }
      this.chips[s] = v;
    }
    this.startChips = { ...this.chips };
    this.matchStartChips = { ...this.chips };
    const prevD = Number(carry.dealer ?? -1);
    this.dealer = 0;
    if (prevD >= 0) {
      for (let k = 0; k < this.order.length; k++) {
        if (this.order[k] > prevD) {
          this.dealer = k;
          break;
        }
      }
    } else {
      this.dealer = (rn - 1) % this.order.length;
    }
    this.over = false;
    this._dealHand();
  }

  private _dealHand(): void {
    for (const s of this.order) {
      if (this.chips[s] <= 0) {
        this.chips[s] = this.stack;
        this.rebuys[s] = (this.rebuys[s] ?? 0) + 1;
        this.matchStartChips[s] = (this.matchStartChips[s] ?? this.stack) + this.stack;
      }
    }
    this.startChips = { ...this.chips };
    this.deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
    this.hole = {};
    this.bet = {};
    this.total = {};
    this.folded = {};
    this.allin = {};
    this.acted = {};
    this.lastAct = {};
    this.shown = {};
    this.peeked = {};
    for (const s of this.order) {
      this.hole[s] = [this.deck.pop()!, this.deck.pop()!];
      this.bet[s] = 0;
      this.total[s] = 0;
      this.folded[s] = false;
      this.allin[s] = false;
      this.lastAct[s] = '';
      this.peeked[s] = !this.blindMode;
    }
    this.board = [];
    this.street = 0;
    this.over = false;
    this.results = [];
    this.winnersList = [];
    this.callout = null;
    this.robChoices = {};
    this.provisionalDealer = -1;
    this.counterQueue = [];
    this.counterRobs = 0;
    this.counterDeltas = {};
    this.robMult = 1;
    this.effSbAmt = this.sbAmt;
    this.effBbAmt = this.bbAmt;

    const robStartIdx = (this.matchHand - 1) % this.order.length;
    this.robOrder = [...this.order.slice(robStartIdx), ...this.order.slice(0, robStartIdx)];

    if (this.robDealerOn) {
      this.phase = 'rob';
      for (const s of this.order) {
        this.lastAct[s] = '待抢庄';
      }
      const prefix = this.matchHands > 1 ? `第${this.matchHand}/${this.matchHands}手 · ` : '';
      this.event = `${prefix}已发底牌，${this.lbl(this.robOrder[0])}起依次抢庄（可先看牌再抢庄位）`;
    } else {
      this._postBlindsAndStart('');
    }
  }

  private _postBlindsAndStart(note = ''): void {
    this.provisionalDealer = -1;
    this.counterQueue = [];
    this.effSbAmt = this.sbAmt * this.robMult;
    this.effBbAmt = this.bbAmt * this.robMult;
    this.phase = 'play';
    const n = this.order.length;
    const sbI = n === 2 ? this.dealer : (this.dealer + 1) % n;
    const bbI = (sbI + 1) % n;
    for (const s of this.order) {
      if (s !== this.order[sbI] && s !== this.order[bbI]) {
        this.lastAct[s] = s === this.order[this.dealer] ? `庄家 ×${this.robMult}` : '';
      }
    }
    this.post(this.order[sbI], this.effSbAmt, '小盲');
    this.post(this.order[bbI], this.effBbAmt, '大盲');
    this.curBet = this.effBbAmt;
    this.minRaise = this.effBbAmt;
    this.turnI = (bbI + 1) % n;
    const prefix = this.matchHands > 1 ? `第${this.matchHand}/${this.matchHands}手 · ` : '';
    const multTag = this.robMult > 1 ? `（×${this.robMult}倍盲注）` : '';
    this.event = `${prefix}${note}${this.lbl(this.order[this.dealer])} 坐庄${multTag}，${this.lbl(this.order[sbI])} 小盲 ${this.bet[this.order[sbI]]}，${this.lbl(this.order[bbI])} 大盲 ${this.bet[this.order[bbI]]}`;
    if (this.robDealerOn && this.robMult > 1) {
      this._emitCallout('trump', this.order[this.dealer], `👑 ${this.lbl(this.order[this.dealer])} 坐庄（盲注×${this.robMult}）`);
    }
    this.seek(true);
  }

  private _nextCounterRobCost(): { nextMult: number; fee: number } {
    const nextMult = this.counterRobs === 0 ? this.robMult + 2 : this.robMult + 1;
    const fee = this.bbAmt * this.robMult * 2;
    return { nextMult, fee };
  }

  private _canAffordCounterRob(seat: number, fee: number, nextMult: number): boolean {
    return (this.chips[seat] ?? 0) >= fee + this.bbAmt * nextMult;
  }

  private _buildCounterQueue(holder: number): number[] {
    const { nextMult, fee } = this._nextCounterRobCost();
    const idx = Math.max(0, this.order.indexOf(holder));
    const q: number[] = [];
    for (let k = 1; k < this.order.length; k++) {
      const s = this.order[(idx + k) % this.order.length];
      if (this._canAffordCounterRob(s, fee, nextMult)) {
        q.push(s);
      } else {
        this.lastAct[s] = '筹码不足';
      }
    }
    return q;
  }

  private _finishRob(): void {
    let bestMult = 0;
    for (const s of this.order) {
      const r = this.robChoices[s] ?? 0;
      if (r > bestMult) bestMult = r;
    }
    if (bestMult === 0) {
      this.robMult = 1;
      this.dealer = (this.matchHand - 1) % this.order.length;
      this._postBlindsAndStart('无人抢庄，');
      return;
    }
    const candidates = this.order.filter((s) => (this.robChoices[s] ?? 0) === bestMult);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.provisionalDealer = chosen;
    this.robMult = bestMult;
    this.effSbAmt = this.sbAmt * this.robMult;
    this.effBbAmt = this.bbAmt * this.robMult;

    if (!this.counterRobOn || this.order.length < 2) {
      this.dealer = Math.max(0, this.order.indexOf(chosen));
      this._postBlindsAndStart('');
      return;
    }

    const q = this._buildCounterQueue(chosen);
    if (q.length === 0) {
      this.dealer = Math.max(0, this.order.indexOf(chosen));
      this._postBlindsAndStart('');
      return;
    }

    this.counterQueue = q;
    this.phase = 'counter_rob';
    for (const s of this.order) {
      if (s === chosen) this.lastAct[s] = `暂庄 ×${this.robMult}`;
      else if (q.includes(s)) this.lastAct[s] = '可反抢庄';
    }
    const { nextMult, fee } = this._nextCounterRobCost();
    this.event = `${this.lbl(chosen)} 暂抢庄位（×${this.robMult}）；其余玩家可高代价反抢（×${nextMult}·赔${fee}）`;
    this._emitCallout('alert', chosen, `⚔️ ${this.lbl(chosen)} 暂夺德州庄位（×${this.robMult}），反抢庄开启！`);
  }

  private post(s: number, amt: number, txt: string): void {
    const a = Math.min(amt, this.chips[s]);
    this.chips[s] -= a;
    this.bet[s] += a;
    this.total[s] += a;
    this.lastAct[s] = `${txt} ${a}`;
    if (this.chips[s] === 0) this.allin[s] = true;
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
    return this.order[this.turnI];
  }

  botDelay(): number {
    if (this.phase === 'round_end') return 1.1;
    if (this.phase === 'rob' || this.phase === 'counter_rob') return 0.7;
    return 0.9;
  }

  private canAct(s: number): boolean {
    return !this.folded[s] && !this.allin[s];
  }

  private live(): number[] {
    return this.order.filter((s) => !this.folded[s]);
  }

  pot(): number {
    return this.order.reduce((acc, s) => acc + this.total[s], 0);
  }

  toCall(s: number): number {
    return Math.max(0, this.curBet - this.bet[s]);
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一手';
      this.matchHand += 1;
      this.dealer = (this.dealer + 1) % this.order.length;
      this._dealHand();
      return '';
    }
    if (!(seat in this.hole)) return '你不在这局里';
    if (t === 'peek' || t === 'look') {
      if (!this.blindMode) return '当前为明牌直看模式';
      if (this.folded[seat]) return '你已经弃牌了';
      if (this.peeked[seat]) return '已经看过底牌了';
      this.peeked[seat] = true;
      if (!this.lastAct[seat] || this.lastAct[seat] === '待抢庄') this.lastAct[seat] = '已看牌';
      this.event = `${this.lbl(seat)} 查看了底牌`;
      return '';
    }
    if (this.phase === 'rob') {
      if (t !== 'rob') return '当前是抢庄阶段';
      if (seat !== this.currentSeat()) return '还没轮到你抢庄';
      if (seat in this.robChoices) return '你已经抢过庄了';
      const mult = Math.trunc(Number(a.mult ?? 0));
      if (![0, 1, 2].includes(mult)) return '抢庄倍数不对';
      if (mult > 0 && this.chips[seat] < this.bbAmt * mult) return '筹码不足以承担该倍盲注';
      this.robChoices[seat] = mult;
      this.lastAct[seat] = mult === 0 ? '不抢' : `抢庄 ×${mult}`;
      this.event = `${this.lbl(seat)} ${mult === 0 ? '不抢庄' : `抢庄 ×${mult}`}`;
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
          this.dealer = Math.max(0, this.order.indexOf(this.provisionalDealer));
          this._postBlindsAndStart('');
        }
        return '';
      }
      const { nextMult, fee } = this._nextCounterRobCost();
      if (!this._canAffordCounterRob(seat, fee, nextMult)) {
        return `筹码不足以支付反抢庄代价（需留足 ${fee + this.bbAmt * nextMult}）`;
      }
      const prevDealer = this.provisionalDealer;
      this.chips[seat] -= fee;
      this.chips[prevDealer] += fee;
      this.counterDeltas[seat] = (this.counterDeltas[seat] ?? 0) - fee;
      this.counterDeltas[prevDealer] = (this.counterDeltas[prevDealer] ?? 0) + fee;
      this.provisionalDealer = seat;
      this.robMult = nextMult;
      this.effSbAmt = this.sbAmt * nextMult;
      this.effBbAmt = this.bbAmt * nextMult;
      this.counterRobs += 1;
      this.lastAct[seat] = `⚡反抢 ×${nextMult}(-${fee})`;
      this.lastAct[prevDealer] = `让庄获赔 +${fee}`;
      this.event = `${this.lbl(seat)} 赔付 ${fee} 筹码反抢庄成功！盲注升至 ×${nextMult}`;
      this._emitCallout(
        'bomb',
        seat,
        `⚡ ${this.lbl(seat)} 高价反抢庄！盲注×${nextMult}（赔${this.lbl(prevDealer)} ${fee}）`,
      );
      if (this.counterRobs >= 2) {
        this.dealer = Math.max(0, this.order.indexOf(seat));
        this._postBlindsAndStart('');
      } else {
        this.counterQueue = this._buildCounterQueue(seat);
        for (const s of this.counterQueue) this.lastAct[s] = '可再反抢';
        if (this.counterQueue.length === 0) {
          this.dealer = Math.max(0, this.order.indexOf(seat));
          this._postBlindsAndStart('');
        }
      }
      return '';
    }
    if (seat !== this.currentSeat()) return '还没轮到你';
    const tc = this.toCall(seat);
    if (t === 'fold') {
      this.folded[seat] = true;
      this.lastAct[seat] = '弃牌';
      this.event = `${this.lbl(seat)} 弃牌`;
    } else if (t === 'check') {
      if (tc > 0) return `要跟 ${tc} 才能继续，不能过牌`;
      this.lastAct[seat] = '过牌';
      this.event = `${this.lbl(seat)} 过牌`;
    } else if (t === 'call') {
      if (tc <= 0) return '不用跟注，可以直接过牌';
      const amt = Math.min(tc, this.chips[seat]);
      this.put(seat, amt);
      this.lastAct[seat] = !this.allin[seat] ? `跟注 ${amt}` : `全下 ${this.bet[seat]}`;
      this.event = `${this.lbl(seat)} ${this.lastAct[seat]}`;
      if (this.allin[seat]) {
        this._emitCallout('bomb', seat, `🔥 ${this.lbl(seat)} ALL-IN（全下 ${this.bet[seat]}）！`);
      }
    } else if (t === 'raise' || t === 'allin') {
      const maxto = this.bet[seat] + this.chips[seat];
      if (t === 'allin' && maxto <= this.curBet) {
        this.put(seat, this.chips[seat]);
        this.lastAct[seat] = `全下 ${this.bet[seat]}`;
        this.event = `${this.lbl(seat)} ${this.lastAct[seat]}`;
        this._emitCallout('bomb', seat, `🔥 ${this.lbl(seat)} ALL-IN（全下 ${this.bet[seat]}）！`);
        this.acted[seat] = true;
        this.advance();
        return '';
      }
      const to = t === 'allin' ? maxto : Number(a.to ?? 0);
      if (to > maxto) return '筹码不够';
      if (to <= this.curBet) return `加注必须比现在的下注 ${this.curBet} 多`;
      if (to < this.curBet + this.minRaise && to !== maxto) {
        return `最少要加到 ${this.curBet + this.minRaise}`;
      }
      const raiseBy = to - this.curBet;
      this.put(seat, to - this.bet[seat]);
      if (raiseBy >= this.minRaise) {
        this.minRaise = raiseBy;
        for (const s of this.order) this.acted[s] = false;
      }
      this.curBet = Math.max(this.curBet, to);
      this.lastAct[seat] = this.allin[seat] ? `全下 ${to}` : `加注到 ${to}`;
      this.event = `${this.lbl(seat)} ${this.lastAct[seat]}`;
      if (this.allin[seat]) {
        this._emitCallout('bomb', seat, `🔥 ${this.lbl(seat)} ALL-IN（全下 ${to}）！`);
      }
    } else {
      return '无效操作';
    }
    this.acted[seat] = true;
    this.advance();
    return '';
  }

  private put(s: number, amt: number): void {
    const a = Math.min(amt, this.chips[s]);
    this.chips[s] -= a;
    this.bet[s] += a;
    this.total[s] += a;
    if (this.chips[s] === 0) this.allin[s] = true;
  }

  private roundDone(): boolean {
    for (const s of this.order) {
      if (this.canAct(s)) {
        if (!this.acted[s] || this.bet[s] < this.curBet) return false;
      }
    }
    return true;
  }

  private advance(): void {
    const lv = this.live();
    if (lv.length === 1) {
      this.awardSingle(lv[0]);
      return;
    }
    if (this.roundDone()) {
      this.nextStreet();
      return;
    }
    this.seek(false);
  }

  private seek(includeCurrent: boolean): void {
    const n = this.order.length;
    const start = includeCurrent ? 0 : 1;
    for (let k = start; k <= n; k++) {
      const i = (this.turnI + k) % n;
      const s = this.order[i];
      if (this.canAct(s) && (!this.acted[s] || this.bet[s] < this.curBet)) {
        this.turnI = i;
        return;
      }
    }
    this.nextStreet();
  }

  private nextStreet(): void {
    for (const s of this.order) {
      this.bet[s] = 0;
      this.acted[s] = false;
      if (!this.folded[s] && !this.allin[s]) this.lastAct[s] = '';
    }
    this.curBet = 0;
    this.minRaise = this.effBbAmt;
    this.street += 1;
    if (this.street === 1) {
      this.deck.pop();
      this.board.push(this.deck.pop()!, this.deck.pop()!, this.deck.pop()!);
      this.event = `翻牌：${this.board.map(txCardText).join(' ')}`;
    } else if (this.street === 2 || this.street === 3) {
      this.deck.pop();
      this.board.push(this.deck.pop()!);
      this.event = `${this.street === 2 ? '转牌' : '河牌'}：${txCardText(this.board[this.board.length - 1])}`;
    } else {
      this.showdown();
      return;
    }
    const can = this.order.filter((s) => this.canAct(s)).length;
    if (can <= 1) {
      this.nextStreet();
      return;
    }
    this.turnI = (this.dealer + 1) % this.order.length;
    this.seek(true);
  }

  private _finishHand(): void {
    const anyBusted = this.order.some((s) => this.chips[s] <= 0);
    if (this.matchHand >= this.matchHands || anyBusted) {
      this.over = true;
      this.phase = 'done';
      if (this.matchHands > 1 || anyBusted) {
        this.event += anyBusted ? '｜ 有玩家筹码清零，整局即刻结束！' : `｜ 打满${this.matchHands}手，整局结束！`;
      }
      if (anyBusted && this.winnersList.length > 0) {
        this._emitCallout('hu', this.winnersList[0], '🏆 有玩家筹码清零，整局即刻结束！');
      }
    } else {
      this.over = false;
      this.phase = 'round_end';
    }
  }

  private awardSingle(w: number): void {
    const p = this.pot();
    this.chips[w] += p;
    this.results = [{ seat: w, won: p, hand: '' }];
    this.winnersList = [w];
    this.event = `其他人都弃牌了，${this.lbl(w)} 赢得底池 ${p}`;
    this._finishHand();
  }

  private showdown(): void {
    this.street = 4;
    const lv = this.live();
    const keys: Record<number, [number, number[]]> = {};
    for (const s of lv) {
      keys[s] = txBest7([...this.hole[s], ...this.board]);
      this.shown[s] = true;
    }
    const levels = Array.from(new Set(this.order.map((s) => this.total[s]).filter((t) => t > 0))).sort((a, b) => a - b);
    const won: Record<number, number> = {};
    let prev = 0;
    const n = this.order.length;
    for (const lvAmt of levels) {
      let amt = 0;
      for (const s of this.order) {
        amt += Math.min(this.total[s], lvAmt) - Math.min(this.total[s], prev);
      }
      const elig = lv.filter((s) => this.total[s] >= lvAmt);
      prev = lvAmt;
      if (elig.length === 0 || amt <= 0) continue;
      let best = -1;
      let ws: number[] = [];
      for (const s of elig) {
        const k = keys[s][0];
        if (k > best) {
          best = k;
          ws = [s];
        } else if (k === best) {
          ws.push(s);
        }
      }
      const share = Math.floor(amt / ws.length);
      let rem = amt - share * ws.length;
      for (let k2 = 0; k2 < n; k2++) {
        const s2 = this.order[(this.dealer + 1 + k2) % n];
        if (ws.includes(s2)) {
          won[s2] = (won[s2] ?? 0) + share + (rem > 0 ? rem : 0);
          rem = 0;
        }
      }
    }
    this.results = [];
    this.winnersList = [];
    const parts: string[] = [];
    for (const sStr of Object.keys(won)) {
      const s = Number(sStr);
      this.chips[s] += won[s];
      this.winnersList.push(s);
      parts.push(`${this.lbl(s)} 赢 ${won[s]}（${txHandName(keys[s][0])}）`);
    }
    for (const s of lv) {
      this.results.push({
        seat: s,
        won: won[s] ?? 0,
        hand: txHandName(keys[s][0]),
        best: keys[s][1],
      });
    }
    this.event = '比牌：' + parts.join('，');
    if (this.winnersList.length > 0) {
      const w0 = this.winnersList[0];
      if ((keys[w0][0] >> 20) >= 4) {
        this._emitCallout('hu', w0, `👑 ${this.lbl(w0)} 牌型「${txHandName(keys[w0][0])}」赢下底池！`);
      }
    }
    this._finishHand();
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
    return { chips: cc, dealer: this.order[this.dealer], rebuys: rb };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.over || this.phase === 'round_end';
    const ps = this.order.map((s) => {
      const show = handDone || !!this.shown[s] || (s === v && (!this.blindMode || !!this.peeked[s]));
      return {
        seat: s,
        chips: this.chips[s],
        bet: this.bet[s],
        total: this.total[s],
        folded: this.folded[s],
        allin: this.allin[s],
        peeked: !!this.peeked[s],
        act: this.lastAct[s],
        cards: show ? [...this.hole[s]] : [],
        counter_delta: this.counterDeltas[s] ?? 0,
        delta: handDone ? this.chips[s] - this.startChips[s] : (this.counterDeltas[s] ?? 0),
        rebuys: this.rebuys[s],
      };
    });
    const curSeat = this.currentSeat();
    const nextCounter = this.phase === 'counter_rob' ? this._nextCounterRobCost() : { nextMult: 0, fee: 0 };
    let me: Record<string, unknown> = {};
    if (v in this.hole && !handDone) {
      if (this.phase === 'rob' && curSeat === v) {
        const robOpts = [0, 1, 2].filter((m) => m === 0 || this.chips[v] >= this.bbAmt * m);
        me = {
          can_rob: true,
          rob_opts: robOpts,
        };
      } else if (
        this.phase === 'counter_rob' &&
        curSeat === v &&
        this._canAffordCounterRob(v, nextCounter.fee, nextCounter.nextMult)
      ) {
        me = {
          can_counter_rob: true,
          counter_next_mult: nextCounter.nextMult,
          counter_fee: nextCounter.fee,
        };
      } else if (this.phase === 'play' && curSeat === v) {
        me = {
          to_call: this.toCall(v),
          min_to: this.curBet + this.minRaise,
          max_to: this.bet[v] + this.chips[v],
          bet: this.bet[v],
        };
      }
    }
    const selfVisible = v in this.hole && (handDone || !!this.shown[v] || !this.blindMode || !!this.peeked[v]);
    let myHand = '';
    if (selfVisible && this.hole[v]?.length === 2) {
      if (this.board.length >= 3) {
        myHand = txHandName(txBest7([...this.hole[v], ...this.board])[0]);
      } else {
        const r1 = txRank(this.hole[v][0]);
        const r2 = txRank(this.hole[v][1]);
        if (r1 === r2) {
          myHand = `口袋对子 ${TX_RANK_TXT[r1]}`;
        } else {
          const hi = Math.max(r1, r2);
          const suited = txSuit(this.hole[v][0]) === txSuit(this.hole[v][1]);
          myHand = `高牌 ${TX_RANK_TXT[hi]}${suited ? '·同花' : ''}`;
        }
      }
    }
    let ruleHint = '';
    if (!handDone && v in this.hole && !this.folded[v]) {
      const blindPrefix = this.blindMode && !this.peeked[v] ? '闷牌中（可点「看牌」翻开底牌） · ' : '';
      if (this.phase === 'rob') {
        ruleHint =
          curSeat === v
            ? `${blindPrefix}请选择是否抢庄位（抢×2本手盲注翻倍）`
            : `等待 ${this.lbl(curSeat)} 抢庄…`;
      } else if (this.phase === 'counter_rob') {
        ruleHint =
          curSeat === v
            ? `当前 ${this.lbl(this.provisionalDealer)} 暂庄（×${this.robMult}）；反抢庄需立即赔付暂庄 ${nextCounter.fee} 筹码，且盲注升至 ×${nextCounter.nextMult}！`
            : `反抢庄进行中：暂庄 ${this.lbl(this.provisionalDealer)}（×${this.robMult}），等待 ${this.lbl(curSeat)} 表态…`;
      } else if (this.phase === 'play') {
        if (curSeat === v) {
          const tc = this.toCall(v);
          ruleHint =
            blindPrefix +
            (tc === 0
              ? `当前无人加注：可「过牌」或加注（最低加到 ${this.curBet + this.minRaise}）`
              : `需跟注 ${tc} 才能继续，也可加注、全下或弃牌`);
        } else if (this.blindMode && !this.peeked[v]) {
          ruleHint = '当前处于闷牌状态，可随时点击「看牌」查看两张底牌';
        }
      }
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
    const dealerLocked = this.phase !== 'rob' && this.phase !== 'counter_rob';
    return {
      phase: this.phase,
      rob_dealer: this.robDealerOn,
      rob_mult: this.robMult,
      sub_over: this.phase === 'round_end',
      match_hand: this.matchHand,
      match_hands: this.matchHands,
      net_scores: netMap,
      players: ps,
      dealer: dealerLocked ? this.order[this.dealer] : -1,
      provisional_dealer: this.provisionalDealer,
      board: [...this.board],
      street: this.street,
      pot: this.pot(),
      cur_bet: this.curBet,
      blind_mode: this.blindMode,
      my_peeked: v in this.hole ? !!this.peeked[v] : false,
      can_peek: !handDone && this.blindMode && v in this.hole && !this.folded[v] && !this.peeked[v],
      me,
      my_hand: myHand,
      callout: this.callout,
      rule_hint: ruleHint,
      blinds: [this.effSbAmt, this.effBbAmt],
      current_seat: curSeat,
      results: this.results.map((r) => ({ ...r, best: r.best ? [...r.best] : undefined })),
      over: this.over,
      winners: matchWinners,
      hand_winners: [...this.winnersList],
      event: this.event,
    };
  }

  private strength(s: number): number {
    const h = this.hole[s];
    const r1 = txRank(h[0]);
    const r2 = txRank(h[1]);
    if (this.board.length === 0) {
      const hi = Math.max(r1, r2);
      const lo = Math.min(r1, r2);
      let v = ((hi + lo) / 28) * 0.6;
      if (r1 === r2) v = 0.5 + r1 / 28;
      if (txSuit(h[0]) === txSuit(h[1])) v += 0.05;
      if (hi - lo === 1) v += 0.04;
      return Math.max(0, Math.min(1, v));
    }
    const key = txBest7([...h, ...this.board])[0];
    const cat = key >> 20;
    let base = [0.12, 0.42, 0.66, 0.76, 0.83, 0.87, 0.93, 0.98, 0.99][cat];
    if (cat === 1) {
      const pr = (key >> 16) & 15;
      base += (pr - 8) * 0.015;
      const onBoard = this.board.filter((c) => txRank(c) === pr).length;
      if (onBoard >= 2) base -= 0.25;
    }
    if (this.street < 3) {
      const sc = new Map<number, number>();
      for (const c of [...h, ...this.board]) {
        sc.set(txSuit(c), (sc.get(txSuit(c)) ?? 0) + 1);
      }
      for (const cnt of sc.values()) {
        if (cnt === 4) base += 0.12;
      }
    }
    return Math.max(0, Math.min(1, base));
  }

  timeoutAction(): Record<string, unknown> {
    if (this.phase === 'rob') return { type: 'rob', mult: 0 };
    if (this.phase === 'counter_rob') return { type: 'counter_rob', yes: false };
    return { type: 'fold' };
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.blindMode && !this.peeked[s] && (this.street >= 1 || this.phase === 'rob' || this.toCall(s) >= this.effBbAmt * 2 || Math.random() < 0.5)) {
      if (this.phase === 'play' || Math.random() < 0.55) {
        return { type: 'peek' };
      }
    }
    if (this.phase === 'rob') {
      const strV = this.peeked[s] ? this.strength(s) : 0.48;
      let mult = 0;
      if (strV >= 0.72 && this.chips[s] >= this.bbAmt * 2) mult = Math.random() < 0.7 ? 2 : 1;
      else if (strV >= 0.54 && this.chips[s] >= this.bbAmt) mult = Math.random() < 0.5 ? 1 : 0;
      return { type: 'rob', mult };
    }
    if (this.phase === 'counter_rob') {
      const { nextMult, fee } = this._nextCounterRobCost();
      if (!this._canAffordCounterRob(s, fee, nextMult)) return { type: 'counter_rob', yes: false };
      const strV = this.peeked[s] ? this.strength(s) : 0.45;
      const safe = this.chips[s] >= fee + this.bbAmt * nextMult * 4;
      const yes = safe && strV >= (this.counterRobs === 0 ? 0.76 : 0.85) && Math.random() < 0.55;
      return { type: 'counter_rob', yes };
    }
    const tc = this.toCall(s);
    const p = this.pot();
    const rawStr = this.peeked[s] ? this.strength(s) : 0.52;
    const strV = rawStr + randRange(-0.06, 0.06);
    const need = tc / Math.max(p + tc, 1);
    const maxto = this.bet[s] + this.chips[s];
    if ((strV > 0.8 && Math.random() < 0.6) || (Math.random() < 0.05 && tc === 0)) {
      const to = this.curBet + Math.max(this.minRaise, Math.floor(p / 2));
      if (to >= maxto) return { type: 'allin' };
      return { type: 'raise', to };
    }
    if (tc === 0) return { type: 'check' };
    if (strV > need + 0.12 || (tc <= this.effBbAmt && strV > 0.3)) return { type: 'call' };
    return { type: 'fold' };
  }
}
