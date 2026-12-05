import type { GameLogic } from '../../types.ts';
import { randInt, shuffle } from '../utils.ts';

export const ZJH_RANK_TXT = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const ZJH_SUITS = ['♠', '♥', '♣', '♦'];
export const ZJH_CAT_NAMES = ['单张', '对子', '顺子', '金花', '顺金', '豹子'];

export function zjhRank(c: number): number {
  return Math.floor(c / 4) + 2;
}

export function zjhSuit(c: number): number {
  return c % 4;
}

export function zjhCardText(c: number): string {
  return ZJH_SUITS[zjhSuit(c)] + ZJH_RANK_TXT[zjhRank(c)];
}

export function zjhKey(h: number[]): number {
  const rs = [zjhRank(h[0]), zjhRank(h[1]), zjhRank(h[2])].sort((a, b) => b - a);
  const flush = zjhSuit(h[0]) === zjhSuit(h[1]) && zjhSuit(h[1]) === zjhSuit(h[2]);
  const [a, b, c] = rs;
  let straightHi = 0;
  if (a === b + 1 && b === c + 1) straightHi = a;
  else if (a === 14 && b === 3 && c === 2) straightHi = 3;
  let cat = 0;
  let k = [a, b, c];
  if (a === b && b === c) {
    cat = 5;
    k = [a, 0, 0];
  } else if (straightHi > 0 && flush) {
    cat = 4;
    k = [straightHi, 0, 0];
  } else if (flush) {
    cat = 3;
  } else if (straightHi > 0) {
    cat = 2;
    k = [straightHi, 0, 0];
  } else if (a === b || b === c) {
    cat = 1;
    const pr = b;
    const kick = a === b ? c : a;
    k = [pr, kick, 0];
  }
  return cat * 4096 + k[0] * 256 + k[1] * 16 + k[2];
}

export function zjhCategory(k: number): number {
  return Math.floor(k / 4096);
}

export function zjhHandName(h: number[]): string {
  if (h.length !== 3) return '';
  return ZJH_CAT_NAMES[zjhCategory(zjhKey(h))];
}

function is235(h: number[]): boolean {
  const rs = [zjhRank(h[0]), zjhRank(h[1]), zjhRank(h[2])].sort((a, b) => a - b);
  return rs[0] === 2 && rs[1] === 3 && rs[2] === 5 && zjhCategory(zjhKey(h)) === 0;
}

export function zjhCompare(a: number[], b: number[], sp: boolean): number {
  const ka = zjhKey(a);
  const kb = zjhKey(b);
  if (sp) {
    if (is235(a) && zjhCategory(kb) === 5) return 1;
    if (is235(b) && zjhCategory(ka) === 5) return -1;
  }
  if (ka > kb) return 1;
  if (ka < kb) return -1;
  return 0;
}

export class ZjhLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  order: number[] = [];
  chips: Record<number, number> = {};
  startChips: Record<number, number> = {};
  matchStartChips: Record<number, number> = {};
  rebuys: Record<number, number> = {};
  stack = 1000;
  base = 10;
  maxRounds = 10;
  matchHands = 5;
  matchHand = 1;
  phase = 'play';
  special235 = true;
  firstNoCompare = true;
  dealerI = 0;
  hands: Record<number, number[]> = {};
  seen: Record<number, boolean> = {};
  folded: Record<number, boolean> = {};
  paid: Record<number, number> = {};
  turns: Record<number, number> = {};
  lastAct: Record<number, string> = {};
  stake = 10;
  turnI = 0;
  compares: number[][] = [];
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
    const mh = Number(this.rules.match_hands ?? '12');
    this.matchHands = Number.isFinite(mh) && mh >= 1 ? Math.min(99, Math.trunc(mh)) : 12;
    this.matchHand = 1;
    const sv = Number(this.rules.stack ?? 1000);
    this.stack = Number.isFinite(sv) && sv > 0 ? sv : 1000;
    const bv = Number(this.rules.base ?? 10);
    this.base = Number.isFinite(bv) && bv > 0 ? bv : 10;
    const mr = Number(this.rules.rounds ?? 10);
    this.maxRounds = Number.isFinite(mr) && mr > 0 ? mr : 10;
    this.special235 = String(this.rules.s235 ?? 'on') === 'on';
    this.firstNoCompare = String(this.rules.first ?? 'on') === 'on';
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
    const deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
    this.hands = {};
    this.seen = {};
    this.folded = {};
    this.paid = {};
    this.turns = {};
    this.lastAct = {};
    for (const s of this.order) {
      this.hands[s] = [deck.pop()!, deck.pop()!, deck.pop()!];
      this.seen[s] = false;
      this.folded[s] = false;
      this.paid[s] = 0;
      this.turns[s] = 0;
      this.pay(s, this.base);
      this.lastAct[s] = `底注 ${this.base}`;
    }
    this.stake = this.base;
    this.compares = [];
    this.phase = 'play';
    this.over = false;
    this.winnersList = [];
    this.callout = null;
    this.turnI = (this.dealerI + 1) % this.order.length;
    const prefix = this.matchHands > 1 ? `第${this.matchHand}/${this.matchHands}手 · ` : '';
    this.event = `${prefix}每人下底注 ${this.base}，${this.lbl(this.order[this.turnI])} 先说话`;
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
    return this.order[this.turnI];
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 1.0;
  }

  pot(): number {
    return this.order.reduce((acc, s) => acc + (this.paid[s] ?? 0), 0);
  }

  private pay(s: number, amt: number): void {
    const a = Math.min(amt, this.chips[s]);
    this.chips[s] -= a;
    this.paid[s] += a;
  }

  cost(s: number): number {
    return this.stake * (this.seen[s] ? 2 : 1);
  }

  private active(): number[] {
    return this.order.filter((s) => !this.folded[s]);
  }

  canCompare(s: number): boolean {
    return !this.firstNoCompare || (this.turns[s] ?? 0) >= 1;
  }

  maxStake(): number {
    return this.base * 10;
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一手';
      this.matchHand += 1;
      this.dealerI = (this.dealerI + 1) % this.order.length;
      this._dealHand();
      return '';
    }
    if (!(seat in this.hands)) return '你不在这局里';
    if (t === 'look') {
      if (this.seen[seat]) return '已经看过牌了';
      if (this.folded[seat]) return '你已经出局了';
      this.seen[seat] = true;
      this.lastAct[seat] = '看牌';
      this.event = `${this.lbl(seat)} 看了牌`;
      return '';
    }
    if (t === 'fold') {
      if (this.folded[seat]) return '你已经出局了';
      const wasTurn = seat === this.currentSeat();
      this.folded[seat] = true;
      this.lastAct[seat] = '弃牌';
      this.event = `${this.lbl(seat)} 弃牌`;
      if (wasTurn) this.advance();
      else this.checkSingle();
      return '';
    }
    if (seat !== this.currentSeat()) return '还没轮到你';
    const c = this.cost(seat);
    if (t === 'call') {
      if (this.chips[seat] < c) return '筹码不够跟注，只能弃牌或孤注一掷';
      this.pay(seat, c);
      this.lastAct[seat] = `跟注 ${c}`;
      this.event = `${this.lbl(seat)} 跟注 ${c}`;
    } else if (t === 'raise') {
      if (this.stake >= this.maxStake()) return '已经是最高注了';
      const ns = Math.min(this.stake * 2, this.maxStake());
      const c2 = ns * (this.seen[seat] ? 2 : 1);
      if (this.chips[seat] < c2) return '筹码不够加注';
      this.stake = ns;
      this.pay(seat, c2);
      this.lastAct[seat] = `加注 ${c2}`;
      this.event = `${this.lbl(seat)} 加注到 ${c2}`;
    } else if (t === 'compare') {
      if (!this.canCompare(seat)) return '第一轮不能比牌';
      const tg = Number(a.target ?? -1);
      if (tg === seat || !(tg in this.hands) || this.folded[tg]) {
        return '请选一个还在牌局里的玩家比牌';
      }
      if (this.chips[seat] < c) return '筹码不够比牌，只能孤注一掷';
      this.pay(seat, c);
      const r = zjhCompare(this.hands[seat], this.hands[tg], this.special235);
      const loser = r <= 0 ? seat : tg;
      const wSeat = loser === seat ? tg : seat;
      const s235 =
        this.special235 &&
        ((is235(this.hands[seat]) && zjhCategory(zjhKey(this.hands[tg])) === 5) ||
          (is235(this.hands[tg]) && zjhCategory(zjhKey(this.hands[seat])) === 5));
      this.folded[loser] = true;
      this.lastAct[seat] = '比牌';
      this.lastAct[loser] = '比牌输了';
      this.compares.push([seat, tg, loser]);
      this.event = `${this.lbl(seat)} 和 ${this.lbl(tg)} 比牌，${this.lbl(loser)} 输了${s235 ? '（235 逆袭吃豹子！）' : ''}`;
      if (s235) {
        this._emitCallout('bomb', wSeat, `💥 235 吃豹子！${this.lbl(wSeat)} 逆袭击败 ${this.lbl(loser)}`);
      } else {
        this._emitCallout('info', seat, `⚔️ ${this.lbl(seat)} 与 ${this.lbl(tg)} 比牌，${this.lbl(loser)} 出局`);
      }
    } else if (t === 'allin') {
      if (this.chips[seat] >= c) return '筹码够跟注，不需要孤注一掷';
      this.pay(seat, this.chips[seat]);
      let lose = false;
      for (const o of this.active()) {
        if (o !== seat && zjhCompare(this.hands[seat], this.hands[o], this.special235) <= 0) {
          lose = true;
        }
      }
      if (lose) {
        this.folded[seat] = true;
        this.lastAct[seat] = '孤注一掷失败';
        this.event = `${this.lbl(seat)} 孤注一掷，没有赢过所有人，出局`;
        this._emitCallout('alert', seat, `💀 ${this.lbl(seat)} 孤注一掷失败出局`);
      } else {
        for (const o of this.active()) {
          if (o !== seat) {
            this.folded[o] = true;
            this.lastAct[o] = '被孤注一掷击败';
          }
        }
        this.lastAct[seat] = '孤注一掷成功';
        this.event = `${this.lbl(seat)} 孤注一掷，赢过了所有人！`;
        this._emitCallout('bomb', seat, `🔥 ${this.lbl(seat)} 孤注一掷全胜！`);
      }
    } else {
      return '无效操作';
    }
    this.turns[seat] += 1;
    this.advance();
    return '';
  }

  private checkSingle(): boolean {
    const act = this.active();
    if (act.length <= 1) {
      this.win(act.length === 1 ? [act[0]] : [this.currentSeat()], '');
      return true;
    }
    return false;
  }

  private advance(): void {
    if (this.checkSingle()) return;
    const n = this.order.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.turnI + k) % n;
      const s = this.order[i];
      if (!this.folded[s]) {
        this.turnI = i;
        break;
      }
    }
    if ((this.turns[this.currentSeat()] ?? 0) >= this.maxRounds) {
      this.showdown();
    }
  }

  private showdown(): void {
    const act = this.active();
    let best = [act[0]];
    for (let k = 1; k < act.length; k++) {
      const s = act[k];
      const r = zjhCompare(this.hands[s], this.hands[best[0]], this.special235);
      if (r > 0) best = [s];
      else if (r === 0) best.push(s);
    }
    for (const s of act) {
      if (!best.includes(s)) this.lastAct[s] = '开牌输了';
    }
    this.win(best, `已经比满${this.maxRounds}轮，所有人开牌：`);
  }

  private win(ws: number[], prefix: string): void {
    const p = this.pot();
    const share = Math.floor(p / ws.length);
    const rem = p - share * ws.length;
    ws.forEach((s, k) => {
      this.chips[s] += share + (k === 0 ? rem : 0);
    });
    this.winnersList = [...ws];
    const anyBusted = this.order.some((s) => this.chips[s] < this.base);
    if (this.matchHand >= this.matchHands || anyBusted) {
      this.over = true;
      this.phase = 'done';
    } else {
      this.over = false;
      this.phase = 'round_end';
    }
    const names = ws.map((s) => this.lbl(s));
    const hName = zjhHandName(this.hands[ws[0]]);
    this.event = `${prefix}${names.join('、')} 赢得底池 ${p}（${hName}）`;
    if (this.over && (this.matchHands > 1 || anyBusted)) {
      this.event += anyBusted ? '｜ 有玩家筹码输光，整局即刻结束！' : `｜ 打满${this.matchHands}手，整局结束！`;
    }
    if (anyBusted) {
      this._emitCallout('hu', ws[0], `🏆 ${names.join('、')} 赢底池 ${p} · 有玩家筹码输光，整局结束！`);
    } else if (prefix !== '' || zjhCategory(zjhKey(this.hands[ws[0]])) >= 3) {
      this._emitCallout('hu', ws[0], `🏆 ${names.join('、')} ${hName} 赢底池 ${p}`);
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
    return { chips: cc, dealer: this.order[this.dealerI], rebuys: rb };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.over || this.phase === 'round_end';
    const ps = this.order.map((s) => {
      const show = handDone || (s === v && this.seen[s]);
      return {
        seat: s,
        chips: this.chips[s],
        paid: this.paid[s],
        seen: this.seen[s],
        folded: this.folded[s],
        act: this.lastAct[s],
        cards: show ? [...this.hands[s]] : [],
        hand: show ? zjhHandName(this.hands[s]) : '',
        rebuys: this.rebuys[s],
      };
    });
    let me: Record<string, unknown> = {};
    if (v in this.hands && !handDone) {
      me = { seen: this.seen[v], folded: this.folded[v], chips: this.chips[v] };
      if (v === this.currentSeat()) {
        const c = this.cost(v);
        const ns = Math.min(this.stake * 2, this.maxStake());
        const rc = ns * (this.seen[v] ? 2 : 1);
        me.cost = c;
        me.can_call = this.chips[v] >= c;
        me.raise_cost = rc;
        me.can_raise = this.stake < this.maxStake() && this.chips[v] >= rc;
        me.can_compare = this.canCompare(v) && this.chips[v] >= c;
        me.need_allin = this.chips[v] < c;
        me.targets = this.active().filter((o) => o !== v);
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
    const cur = this.currentSeat();
    let ruleHint = '';
    if (!handDone && v === cur && this.phase === 'play' && v in this.hands) {
      const seenTxt = this.seen[v] ? '已看牌（跟注/加注×2）' : '闷牌中（可随时看牌）';
      const cmpTxt = !this.canCompare(v)
        ? '第 1 轮禁比牌'
        : this.chips[v] < this.cost(v)
        ? '筹码不足，只能孤注一掷或弃牌'
        : `第 ${(this.turns[v] ?? 0) + 1}/${this.maxRounds} 轮 · 可比牌`;
      ruleHint = `${seenTxt} · ${cmpTxt}`;
    }
    return {
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_hand: this.matchHand,
      match_hands: this.matchHands,
      net_scores: netMap,
      players: ps,
      dealer: this.order[this.dealerI],
      pot: this.pot(),
      stake: this.stake,
      base: this.base,
      zjh_round: cur >= 0 && this.phase === 'play' ? (this.turns[cur] ?? 0) + 1 : 0,
      round: cur >= 0 && this.phase === 'play' ? (this.turns[cur] ?? 0) + 1 : 0,
      max_rounds: this.maxRounds,
      me,
      current_seat: cur,
      compares: this.compares.map((c) => [...c]),
      callout: this.callout,
      rule_hint: ruleHint,
      over: this.over,
      winners: matchWinners,
      hand_winners: [...this.winnersList],
      event: this.event,
    };
  }

  private strength(s: number): number {
    const k = zjhKey(this.hands[s]);
    const cat = zjhCategory(k);
    if (cat === 0) {
      const hi = Math.floor(k / 256) % 16;
      if (this.special235 && is235(this.hands[s])) return 0.05;
      return Math.max(0.02, Math.min(0.45, (hi - 8) * 0.07));
    }
    if (cat === 1) return 0.55 + (Math.floor(k / 256) % 16) * 0.012;
    return [0, 0, 0.8, 0.86, 0.95, 0.99][cat];
  }

  private randTarget(s: number): number {
    const tg = this.active().filter((o) => o !== s);
    return tg[randInt(tg.length)];
  }

  timeoutAction(): Record<string, unknown> {
    return { type: 'fold' };
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (!this.seen[s] && ((this.turns[s] ?? 0) >= 2 || this.stake >= this.base * 4 || Math.random() < 0.35)) {
      return { type: 'look' };
    }
    const c = this.cost(s);
    const st = this.seen[s] ? this.strength(s) : 0.5;
    if (this.chips[s] < c) {
      return st >= 0.6 || (!this.seen[s] && Math.random() < 0.4) ? { type: 'allin' } : { type: 'fold' };
    }
    const cmp = this.canCompare(s);
    const t = this.turns[s] ?? 0;
    if (this.seen[s]) {
      if (st < 0.2) {
        if (cmp && Math.random() < 0.25) return { type: 'compare', target: this.randTarget(s) };
        return { type: 'fold' };
      }
      if (st < 0.45) {
        if (cmp && (t >= 3 || this.stake >= this.base * 4)) {
          return { type: 'compare', target: this.randTarget(s) };
        }
        if (this.stake >= this.base * 8 && Math.random() < 0.5) return { type: 'fold' };
        return { type: 'call' };
      }
      if (st < 0.75) {
        if (cmp && t >= 4 && Math.random() < 0.5) return { type: 'compare', target: this.randTarget(s) };
        return { type: 'call' };
      }
      if (this.stake < this.maxStake() && this.chips[s] >= Math.min(this.stake * 2, this.maxStake()) * 2 && Math.random() < 0.6) {
        return { type: 'raise' };
      }
      if (cmp && t >= 5) return { type: 'compare', target: this.randTarget(s) };
      return { type: 'call' };
    }
    if (this.stake < this.maxStake() && Math.random() < 0.12 && this.chips[s] >= this.stake * 2) {
      return { type: 'raise' };
    }
    if (cmp && t >= 4 && Math.random() < 0.3) return { type: 'compare', target: this.randTarget(s) };
    return { type: 'call' };
  }
}
