import type { GameLogic } from '../../types.ts';
import { randInt, shuffle } from '../utils.ts';

export const BJ_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const BJ_SUITS = ['♠', '♥', '♣', '♦'];
export const BJ_BETS = [10, 20, 50, 100, 200];
const DECKS = 4;

interface BjHand {
  cards: number[];
  bet: number;
  done: boolean;
  doubled: boolean;
  split: boolean;
  split_aces: boolean;
  surrendered?: boolean;
  result: string;
  payout: number;
}

export function bjRank(c: number): number {
  return Math.floor((c % 52) / 4) + 1;
}

export function bjSuit(c: number): number {
  return c % 4;
}

export function bjValue(c: number): number {
  const r = bjRank(c);
  return r === 1 ? 11 : Math.min(r, 10);
}

export function bjTotal(cards: number[]): [number, boolean] {
  let t = 0;
  let aces = 0;
  for (const c of cards) {
    const r = bjRank(c);
    if (r === 1) {
      aces += 1;
      t += 1;
    } else {
      t += Math.min(r, 10);
    }
  }
  let soft = false;
  if (aces > 0 && t + 10 <= 21) {
    t += 10;
    soft = true;
  }
  return [t, soft];
}

export function bjIsBj(cards: number[]): boolean {
  return cards.length === 2 && bjTotal(cards)[0] === 21;
}

export class BjLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  order: number[] = [];
  chips: Record<number, number> = {};
  startChips: Record<number, number> = {};
  matchStartChips: Record<number, number> = {};
  rebuys: Record<number, number> = {};
  stack = 1000;
  matchHands = 5;
  matchHand = 1;
  h17 = false;
  splitByRank = false;
  allowSurrender = true;
  shoe: number[] = [];
  phase = 'bet';
  bets: Record<number, number> = {};
  hands: Record<number, BjHand[]> = {};
  dealer: number[] = [];
  seatI = 0;
  handI = 0;
  over = false;
  dealerBj = false;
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

  setup(seatList: number[], gameRules: Record<string, unknown>): void {
    this.rules = { ...gameRules };
    const mh = Number(this.rules.match_hands ?? '12');
    this.matchHands = Number.isFinite(mh) && mh >= 1 ? Math.min(99, Math.trunc(mh)) : 12;
    this.matchHand = 1;
    const sv = Number(this.rules.stack ?? 1000);
    this.stack = Number.isFinite(sv) && sv > 0 ? sv : 1000;
    this.h17 = String(this.rules.dealer ?? 's17') === 'h17';
    this.splitByRank = String(this.rules.split_rule ?? 'value') === 'rank';
    this.allowSurrender = String(this.rules.surrender ?? 'on') !== 'off';
    this.order = seatList.map((s) => Number(s)).sort((a, b) => a - b);
    const carry = (this.rules._carry as Record<string, unknown>) || {};
    const cc = (carry.chips as Record<string, number>) || {};
    const rb = (carry.rebuys as Record<string, number>) || {};
    this.chips = {};
    this.rebuys = {};
    for (const s of this.order) {
      let v = Number(cc[String(s)] ?? this.stack);
      this.rebuys[s] = Number(rb[String(s)] ?? 0);
      if (v < BJ_BETS[0]) {
        v = this.stack;
        this.rebuys[s] += 1;
      }
      this.chips[s] = v;
    }
    this.startChips = { ...this.chips };
    this.matchStartChips = { ...this.chips };
    this._dealHand();
  }

  private _dealHand(): void {
    if (this.shoe.length < 52) {
      this.shoe = [];
      for (let d = 0; d < DECKS; d++) {
        for (let i = 0; i < 52; i++) {
          this.shoe.push(d * 52 + i);
        }
      }
      shuffle(this.shoe);
    }
    for (const s of this.order) {
      if (this.chips[s] < BJ_BETS[0]) {
        this.chips[s] = this.stack;
        this.rebuys[s] = (this.rebuys[s] ?? 0) + 1;
        this.matchStartChips[s] = (this.matchStartChips[s] ?? this.stack) + this.stack;
      }
    }
    this.startChips = { ...this.chips };
    this.phase = 'bet';
    this.bets = {};
    this.hands = {};
    this.dealer = [];
    this.seatI = 0;
    this.handI = 0;
    this.over = false;
    this.dealerBj = false;
    this.winnersList = [];
    this.callout = null;
    const prefix = this.matchHands > 1 ? `第${this.matchHand}/${this.matchHands}手 · ` : '';
    this.event = `${prefix}请下注`;
  }

  isOver(): boolean {
    return this.over;
  }

  noTimer(): boolean {
    return this.phase === 'round_end';
  }

  currentSeat(): number {
    if (this.over) return -1;
    if (this.phase === 'round_end') return 0;
    if (this.phase === 'bet') {
      for (const s of this.order) {
        if (!(s in this.bets)) return s;
      }
      return -1;
    }
    if (this.phase === 'play') return this.order[this.seatI];
    return -1;
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 0.8;
  }

  private drawCard(): number {
    return this.shoe.pop()!;
  }

  private newHand(cards: number[], bet: number, fromSplit: boolean): BjHand {
    return {
      cards,
      bet,
      done: false,
      doubled: false,
      split: fromSplit,
      split_aces: false,
      result: '',
      payout: 0,
    };
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一手';
      this.matchHand += 1;
      this._dealHand();
      return '';
    }
    if (!(seat in this.chips)) return '你不在这局里';
    if (this.phase === 'bet') {
      if (t !== 'bet') return '请先下注';
      if (seat in this.bets) return '你已经下过注了';
      const amt = Number(a.amount ?? 0);
      if (!BJ_BETS.includes(amt)) return '下注金额不对';
      if (amt > this.chips[seat]) return '筹码不够';
      this.bets[seat] = amt;
      this.chips[seat] -= amt;
      this.event = `${this.lbl(seat)} 下注 ${amt}`;
      if (Object.keys(this.bets).length >= this.order.length) {
        this.deal();
      }
      return '';
    }
    if (this.phase !== 'play') return '无效操作';
    if (seat !== this.currentSeat()) return '还没轮到你';
    const h = this.hands[seat][this.handI];
    let [tt] = bjTotal(h.cards);
    if (t === 'hit') {
      if (h.split_aces) return '分开的A只能拿一张牌';
      h.cards.push(this.drawCard());
      [tt] = bjTotal(h.cards);
      this.event = `${this.lbl(seat)} 要牌，现在 ${tt} 点`;
      if (tt > 21) {
        h.done = true;
        h.result = '爆牌';
        this.event = `${this.lbl(seat)} 要牌，${tt} 点爆了`;
        this._emitCallout('alert', seat, `💥 ${this.lbl(seat)} ${tt} 点爆牌！`);
      } else if (tt === 21) {
        h.done = true;
      }
    } else if (t === 'stand') {
      h.done = true;
      this.event = `${this.lbl(seat)} 停牌（${tt} 点）`;
    } else if (t === 'double') {
      if (h.cards.length !== 2 || h.split_aces) return '只有头两张牌时才能加倍';
      if (this.chips[seat] < h.bet) return '筹码不够加倍';
      this.chips[seat] -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      h.cards.push(this.drawCard());
      h.done = true;
      [tt] = bjTotal(h.cards);
      if (tt > 21) {
        h.result = '爆牌';
        this._emitCallout('alert', seat, `💥 ${this.lbl(seat)} 加倍后 ${tt} 点爆牌！`);
      } else {
        this._emitCallout('info', seat, `⚡ ${this.lbl(seat)} 双倍下注（${tt} 点）`);
      }
      this.event = `${this.lbl(seat)} 加倍，拿到第三张牌，${tt} 点`;
    } else if (t === 'split') {
      if (!this.canSplit(seat)) return '这手牌不能分';
      const b = h.bet;
      this.chips[seat] -= b;
      const c1 = h.cards[0];
      const c2 = h.cards[1];
      const aces = bjRank(c1) === 1;
      const h1 = this.newHand([c1, this.drawCard()], b, true);
      const h2 = this.newHand([c2, this.drawCard()], b, true);
      if (aces) {
        h1.split_aces = true;
        h2.split_aces = true;
        h1.done = true;
        h2.done = true;
      }
      this.hands[seat].splice(this.handI, 1, h1, h2);
      this.event = `${this.lbl(seat)} 分牌（共 ${this.hands[seat].length} 手）`;
      this._emitCallout('info', seat, `✂️ ${this.lbl(seat)} 分牌为 ${this.hands[seat].length} 手`);
    } else if (t === 'surrender') {
      if (!this.canSurrender(seat)) return '只有未分牌的头两张时才能投降';
      const refund = Math.floor(h.bet / 2);
      h.surrendered = true;
      h.done = true;
      h.result = '投降';
      h.payout = refund;
      this.chips[seat] += refund;
      this.event = `${this.lbl(seat)} 投降，退还筹码 ${refund}`;
    } else {
      return '无效操作';
    }
    this.seek();
    return '';
  }

  canSplit(seat: number): boolean {
    if (this.phase !== 'play' || seat !== this.currentSeat()) return false;
    const hs = this.hands[seat];
    if (!hs || hs.length >= 4) return false;
    const h = hs[this.handI];
    if (!h || h.cards.length !== 2 || h.done || h.split_aces) return false;
    const match = this.splitByRank
      ? bjRank(h.cards[0]) === bjRank(h.cards[1])
      : bjValue(h.cards[0]) === bjValue(h.cards[1]);
    return match && this.chips[seat] >= h.bet;
  }

  canSurrender(seat: number): boolean {
    if (!this.allowSurrender || this.phase !== 'play' || seat !== this.currentSeat()) return false;
    const hs = this.hands[seat];
    if (!hs || hs.length !== 1) return false;
    const h = hs[0];
    return !!h && h.cards.length === 2 && !h.done && !h.split;
  }

  private deal(): void {
    this.hands = {};
    for (const s of this.order) {
      this.hands[s] = [this.newHand([this.drawCard(), this.drawCard()], this.bets[s], false)];
    }
    this.dealer = [this.drawCard(), this.drawCard()];
    this.phase = 'play';
    const up = bjValue(this.dealer[0]);
    if ((up === 11 || up === 10) && bjIsBj(this.dealer)) {
      this.dealerBj = true;
      this.event = '庄家是黑杰克！';
      this._emitCallout('bomb', -1, '🃏 庄家是黑杰克！');
      this.settle();
      return;
    }
    const bjs: string[] = [];
    for (const s of this.order) {
      const h = this.hands[s][0];
      if (bjIsBj(h.cards)) {
        h.done = true;
        bjs.push(this.lbl(s));
      }
    }
    this.event = '发牌完成' + (bjs.length > 0 ? `，${bjs.join('、')} 拿到黑杰克！` : '');
    if (bjs.length > 0) {
      this._emitCallout('hu', -1, `🎉 ${bjs.join('、')} 拿到黑杰克（3:2赔付）！`);
    }
    this.seatI = 0;
    this.handI = 0;
    this.seek();
  }

  private seek(): void {
    while (this.seatI < this.order.length) {
      const hs = this.hands[this.order[this.seatI]];
      while (this.handI < hs.length) {
        if (!hs[this.handI].done) return;
        this.handI += 1;
      }
      this.seatI += 1;
      this.handI = 0;
    }
    this.dealerPlay();
  }

  private dealerPlay(): void {
    let need = false;
    for (const s of this.order) {
      for (const h of this.hands[s]) {
        if (!h.surrendered && h.result !== '爆牌' && !(bjIsBj(h.cards) && !h.split)) {
          need = true;
        }
      }
    }
    while (need) {
      const [t, soft] = bjTotal(this.dealer);
      if (t < 17 || (this.h17 && t === 17 && soft)) {
        this.dealer.push(this.drawCard());
      } else {
        break;
      }
    }
    this.settle();
  }

  private settle(): void {
    const [dt] = bjTotal(this.dealer);
    const dbust = dt > 21;
    const parts: string[] = [];
    for (const s of this.order) {
      let net = 0;
      for (const h of this.hands[s]) {
        const b = h.bet;
        if (h.surrendered) {
          h.result = '投降';
          h.done = true;
          net += h.payout - b;
          continue;
        }
        const [pt] = bjTotal(h.cards);
        const nat = bjIsBj(h.cards) && !h.split;
        let pay = 0;
        let res = '';
        if (pt > 21) {
          res = '爆牌';
        } else if (this.dealerBj) {
          if (nat) {
            pay = b;
            res = '平局';
          } else {
            res = '输';
          }
        } else if (nat) {
          pay = b + Math.floor((b * 3) / 2);
          res = '黑杰克';
        } else if (dbust || pt > dt) {
          pay = b * 2;
          res = '赢';
        } else if (pt === dt) {
          pay = b;
          res = '平局';
        } else {
          res = '输';
        }
        h.result = res;
        h.payout = pay;
        h.done = true;
        this.chips[s] += pay;
        net += pay - b;
      }
      if (net > 0) this.winnersList.push(s);
      parts.push(`${this.lbl(s)} ${net >= 0 ? `+${net}` : net}`);
    }
    const anyBusted = this.order.some((s) => this.chips[s] < BJ_BETS[0]);
    if (this.matchHand >= this.matchHands || anyBusted) {
      this.over = true;
      this.phase = 'done';
    } else {
      this.over = false;
      this.phase = 'round_end';
    }
    const dtxt = this.dealerBj ? '黑杰克' : dbust ? '爆牌' : `${dt}点`;
    this.event = `庄家${dtxt}。结算：${parts.join('，')}`;
    if (this.over && (this.matchHands > 1 || anyBusted)) {
      this.event += anyBusted ? '｜ 有玩家筹码输光，整局即刻结束！' : `｜ 打满${this.matchHands}手，整局结束！`;
    }
    if (anyBusted) {
      this._emitCallout('alert', -1, '💥 有玩家筹码输光，整局即刻结束！');
    }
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
    return { chips: cc, rebuys: rb };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.over || this.phase === 'round_end';
    const ps = this.order.map((s) => {
      const hs = (this.hands[s] ?? []).map((h, k) => {
        const [tt, soft] = bjTotal(h.cards);
        return {
          cards: [...h.cards],
          bet: h.bet,
          total: tt,
          soft,
          done: h.done,
          doubled: h.doubled,
          result: h.result,
          payout: h.payout,
          active: this.phase === 'play' && this.order[this.seatI] === s && k === this.handI,
        };
      });
      return {
        seat: s,
        chips: this.chips[s],
        bet: this.bets[s] ?? 0,
        has_bet: s in this.bets,
        hands: hs,
        rebuys: this.rebuys[s],
      };
    });
    let dcards = [...this.dealer];
    const hidden = this.phase === 'play';
    if (hidden && dcards.length === 2) dcards = [dcards[0], -1];
    let me: Record<string, unknown> = {};
    if (v in this.chips && !handDone) {
      if (this.phase === 'bet' && !(v in this.bets)) {
        me = { bet_opts: BJ_BETS.filter((b) => b <= this.chips[v]) };
      } else if (this.phase === 'play' && v === this.currentSeat()) {
        const h = this.hands[v][this.handI];
        me = {
          can_hit: !h.split_aces,
          can_double: h.cards.length === 2 && !h.split_aces && this.chips[v] >= h.bet,
          can_split: this.canSplit(v),
          can_surrender: this.canSurrender(v),
          split_by_rank: this.splitByRank,
        };
      }
    }
    let matchWinners = [...this.winnersList];
    if (this.over && this.matchHands > 1) {
      matchWinners = this.order.filter((s) => this.chips[s] - this.matchStartChips[s] > 0);
    }
    const netMap: Record<string, number> = {};
    for (const s of this.order) netMap[String(s)] = this.chips[s] - this.matchStartChips[s];
    let ruleHint = '';
    if (!handDone && this.phase === 'bet' && v in this.chips && !(v in this.bets)) {
      ruleHint = `请选择筹码下注（庄家${this.h17 ? '软17拿牌' : '17点停牌'}，黑杰克赔率 3:2）`;
    } else if (!handDone && this.phase === 'play' && v === this.currentSeat() && v in this.hands) {
      const h = this.hands[v][this.handI];
      const [tt, soft] = bjTotal(h.cards);
      if (h.split_aces) {
        ruleHint = '分牌 A 每手仅补 1 张牌';
      } else if (this.canSplit(v)) {
        ruleHint = `当前 ${soft ? '软 ' : ''}${tt} 点：两张${this.splitByRank ? '同牌面' : '同点数'}可「分牌」，头两张可「加倍」${this.canSurrender(v) ? '或「投降」' : ''}`;
      } else if (h.cards.length === 2 && this.chips[v] >= h.bet) {
        ruleHint = `当前 ${soft ? '软 ' : ''}${tt} 点：可「要牌」「停牌」${this.canSurrender(v) ? '「加倍」「投降」' : '或「加倍」'}（头两张同点可分牌）`;
      } else {
        ruleHint = `当前 ${soft ? '软 ' : ''}${tt} 点：可「要牌」或「停牌」（超21点爆牌）`;
      }
    }
    return {
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_hand: this.matchHand,
      match_hands: this.matchHands,
      net_scores: netMap,
      players: ps,
      dealer: dcards,
      dealer_total: !hidden ? bjTotal(this.dealer)[0] : this.dealer.length > 0 ? bjValue(this.dealer[0]) : 0,
      current_seat: this.currentSeat(),
      hand_i: this.handI,
      me,
      callout: this.callout,
      rule_hint: ruleHint,
      over: this.over,
      winners: matchWinners,
      hand_winners: [...this.winnersList],
      event: this.event,
    };
  }

  timeoutAction(): Record<string, unknown> {
    if (this.phase === 'bet') return { type: 'bet', amount: BJ_BETS[0] };
    return { type: 'stand' };
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.phase === 'bet') {
      const opts = BJ_BETS.slice(0, 3).filter((b) => b <= this.chips[s]);
      return { type: 'bet', amount: opts.length > 0 ? opts[randInt(opts.length)] : BJ_BETS[0] };
    }
    if (s !== this.currentSeat()) return {};
    const h = this.hands[s][this.handI];
    const [t, soft] = bjTotal(h.cards);
    const up = bjValue(this.dealer[0]);
    if (this.canSplit(s)) {
      const pv = bjValue(h.cards[0]);
      if (
        pv === 11 ||
        pv === 8 ||
        (pv === 9 && up !== 7 && up < 10) ||
        ((pv === 2 || pv === 3 || pv === 7) && up <= 7) ||
        (pv === 6 && up <= 6)
      ) {
        return { type: 'split' };
      }
    }
    if (h.split_aces) return { type: 'stand' };
    const canD = h.cards.length === 2 && this.chips[s] >= h.bet;
    if (soft) {
      if (canD && t >= 17 && t <= 18 && up >= 3 && up <= 6) return { type: 'double' };
      if (t <= 17 || (t === 18 && up >= 9)) return { type: 'hit' };
      return { type: 'stand' };
    }
    if (canD && (t === 11 || (t === 10 && up <= 9) || (t === 9 && up >= 3 && up <= 6))) {
      return { type: 'double' };
    }
    if (t <= 11) return { type: 'hit' };
    if (t === 12) return up >= 4 && up <= 6 ? { type: 'stand' } : { type: 'hit' };
    if (t <= 16) return up <= 6 ? { type: 'stand' } : { type: 'hit' };
    return { type: 'stand' };
  }
}
