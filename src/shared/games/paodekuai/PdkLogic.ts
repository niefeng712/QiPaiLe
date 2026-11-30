import type { GameLogic } from '../../types.ts';
import * as R from './PdkRules.ts';
import type { PdkPattern } from './PdkRules.ts';
import { shuffle } from '../utils.ts';

interface TableEntry {
  kind?: 'play' | 'pass';
  cards?: number[];
  desc?: string;
}

export class PdkLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  n = 3;
  hands: number[][] = [];
  startN = 16;
  turn = 0;
  lastPlay: { seat: number; pattern: PdkPattern } | null = null;
  passes = 0;
  table: TableEntry[] = [];
  plays: number[] = [];
  bombs: number[] = [];
  scores: number[] = [];
  matchScores: number[] = [];
  matchLen = 3;
  matchRound = 1;
  phase = 'play';
  winner = -1;
  handWinners: number[] = [];
  matchOver = false;
  firstCard = -1;
  must = true;
  event = '';
  playedCount = 0;
  private firstLead = false;
  private prevWinner = -1;
  private baseRoundNo = 1;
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

  setup(_players: number[], gameRules: Record<string, unknown>, rn = 1): void {
    this.rules = { ...gameRules };
    this.must = String(this.rules.must ?? 'on') === 'on';
    const ml = Number(this.rules.match_len ?? '8');
    this.matchLen = Number.isFinite(ml) && ml >= 1 ? Math.min(99, Math.trunc(ml)) : 8;
    this.matchRound = 1;
    this.matchScores = [0, 0, 0];
    this.matchOver = false;
    this.handWinners = [];
    this.baseRoundNo = Math.max(1, rn);
    const carry = this.rules._carry as Record<string, unknown> | undefined;
    this.prevWinner = carry && typeof carry.winner === 'number' ? carry.winner : -1;
    this._dealHand();
  }

  private _dealHand(): void {
    const deck: number[] = [];
    const small = String(this.rules.deck ?? '16') === '15';
    for (let c = 0; c < 52; c++) {
      const r = R.rank(c);
      const s = R.suit(c);
      if (r === 15 && s !== 0) continue;
      if (!small && r === 14 && s === 0) continue;
      if (small && r === 14 && s !== 0) continue;
      if (small && r === 13 && s === 0) continue;
      deck.push(c);
    }
    shuffle(deck);
    this.startN = Math.floor(deck.length / 3);
    this.hands = [[], [], []];
    for (let i = 0; i < deck.length; i++) {
      this.hands[i % 3].push(deck[i]);
    }
    for (let s = 0; s < 3; s++) {
      this.hands[s] = R.sortHand(this.hands[s]);
    }
    this.plays = [0, 0, 0];
    this.bombs = [0, 0, 0];
    this.scores = [0, 0, 0];
    this.table = [{}, {}, {}];
    this.lastPlay = null;
    this.passes = 0;
    this.winner = -1;
    this.handWinners = [];
    this.phase = 'play';
    this.playedCount = 0;
    this.firstCard = -1;
    this.firstLead = false;
    this.callout = null;
    const prefix = this.matchLen > 1 ? `第${this.matchRound}/${this.matchLen}盘 · ` : '';
    if (String(this.rules.spade3 ?? 'on') === 'on' && this.matchRound === 1 && (this.prevWinner < 0 || this.baseRoundNo <= 1)) {
      const s3 = R.cardId(3, 0);
      for (let s = 0; s < 3; s++) {
        if (this.hands[s].includes(s3)) {
          this.turn = s;
          this.firstCard = s3;
          this.firstLead = true;
        }
      }
      this.event = `${prefix}${this.lbl(this.turn)} 有♠3，先出（第一手要带♠3）`;
    } else {
      this.turn = this.prevWinner >= 0 ? this.prevWinner : (this.baseRoundNo + this.matchRound - 2) % 3;
      this.event = `${prefix}${this.lbl(this.turn)} 先出`;
    }
  }

  isOver(): boolean {
    return this.matchOver;
  }

  noTimer(): boolean {
    return this.phase === 'round_end';
  }

  currentSeat(): number {
    if (this.isOver()) return -1;
    if (this.phase === 'round_end') return 0;
    return this.turn;
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 0.9;
  }

  private lead(s: number): boolean {
    return !this.lastPlay || this.lastPlay.seat === s;
  }

  private next(s: number): number {
    return (s + 1) % this.n;
  }

  private singleRule(s: number, cards: number[]): string {
    if (cards.length === 1 && this.hands[this.next(s)].length === 1) {
      const mx = R.maxCard(this.hands[s]);
      if (R.rank(cards[0]) !== R.rank(mx)) {
        return `下家报单了，出单张必须出你最大的牌（${R.rankText(R.rank(mx))}）`;
      }
    }
    return '';
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.isOver()) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一盘';
      this.prevWinner = this.winner;
      this.matchRound += 1;
      this._dealHand();
      return '';
    }
    if (seat !== this.turn) return '还没轮到你';
    if (t === 'pass') {
      if (this.lead(seat)) return '你是首家，必须出牌';
      if (this.must && R.candidates(this.hands[seat], this.lastPlay?.pattern ?? null).length > 0) {
        return '有大必压：你有能管上的牌，不能不出';
      }
      this.table[seat] = { kind: 'pass' };
      this.passes += 1;
      this.event = `${this.lbl(seat)} 要不起`;
      this.turn = this.next(seat);
      if (this.passes >= this.n - 1) {
        this.lastPlay = null;
        this.passes = 0;
      }
      return '';
    }
    if (t !== 'play') return '无效操作';
    const raw = a.cards;
    if (!Array.isArray(raw) || raw.length === 0) return '请先选牌';
    const cards: number[] = [];
    for (const c of raw) {
      const ci = Number(c);
      if (cards.includes(ci) || !this.hands[seat].includes(ci)) return '选的牌不对';
      cards.push(ci);
    }
    if (this.firstLead && this.firstCard >= 0 && !cards.includes(this.firstCard)) {
      return '第一手要带♠3';
    }
    const p = R.classify(cards, cards.length === this.hands[seat].length);
    if (!p) return '这不是有效的牌型';
    const isLead = this.lead(seat);
    if (!isLead && !R.canBeat(p, this.lastPlay?.pattern ?? null)) return '管不上上家的牌';
    const sr = this.singleRule(seat, cards);
    if (sr) return sr;
    if (isLead) this.table = [{}, {}, {}];
    this.firstLead = false;
    for (const c of cards) {
      const idx = this.hands[seat].indexOf(c);
      if (idx >= 0) this.hands[seat].splice(idx, 1);
    }
    this.playedCount += cards.length;
    this.plays[seat] += 1;
    this.table[seat] = { kind: 'play', cards: R.sortHand(cards), desc: R.describe(p) };
    this.lastPlay = { seat, pattern: p };
    this.passes = 0;
    this.event = `${this.lbl(seat)} 出了${R.describe(p)}`;
    const isBombPlay = p.type === 'bomb';
    if (isBombPlay) {
      this.bombs[seat] += 1;
      for (let o = 0; o < this.n; o++) {
        if (o !== seat) {
          this.scores[o] -= 10;
          this.scores[seat] += 10;
        }
      }
      this.event += '，其他人各给他10分';
    }
    const rem = this.hands[seat].length;
    if (rem === 0) {
      this.finish(seat);
      return '';
    }
    if (rem === 1) this.event += '，报单（剩1张）！';
    else if (rem === 2) this.event += '（剩2张）';

    if (isBombPlay && (rem === 1 || rem === 2)) {
      this._emitCallout('bomb', seat, `💣 ${this.lbl(seat)} 炸弹！且仅剩 ${rem} 张牌`);
    } else if (rem === 1) {
      this._emitCallout('alert', seat, `🚨 ${this.lbl(seat)} 报单！仅剩 1 张牌`);
    } else if (rem === 2) {
      this._emitCallout('alert', seat, `⚠️ ${this.lbl(seat)} 报双！仅剩 2 张牌`);
    } else if (isBombPlay) {
      this._emitCallout('bomb', seat, `💣 ${this.lbl(seat)} 炸弹！每人+10分`);
    }
    this.turn = this.next(seat);
    return '';
  }

  private finish(w: number): void {
    this.winner = w;
    this.handWinners = [w];
    const parts: string[] = [];
    for (let s = 0; s < this.n; s++) {
      if (s === w) continue;
      const left = this.hands[s].length;
      let pay = left === 1 ? 0 : left;
      let tag = '';
      if (this.plays[s] === 0) {
        pay = left * 2;
        tag = '（被关，双倍）';
      }
      this.scores[s] -= pay;
      this.scores[w] += pay;
      parts.push(`${this.lbl(s)}剩${left}张输${pay}分${tag}`);
    }
    for (let s = 0; s < this.n; s++) {
      this.matchScores[s] = (this.matchScores[s] ?? 0) + this.scores[s];
    }
    if (this.matchRound >= this.matchLen) {
      this.matchOver = true;
      this.phase = 'done';
      this.turn = -1;
    } else {
      this.phase = 'round_end';
      this.turn = 0;
    }
    const prefix = this.matchLen > 1 ? `第${this.matchRound}/${this.matchLen}盘：` : '';
    this.event = `${prefix}${this.lbl(w)} 出完了！${parts.join('，')}`;
    if (this.matchOver && this.matchLen > 1) {
      this.event += `｜ 满${this.matchLen}盘整局结算完成！`;
    }
  }

  winners(): number[] {
    if (this.matchOver && this.matchLen > 1) {
      const mx = Math.max(...this.matchScores);
      const mn = Math.min(...this.matchScores);
      if (mx === mn) return [];
      return [0, 1, 2].filter((s) => this.matchScores[s] === mx);
    }
    return [...this.handWinners];
  }

  roundScores(): number[] {
    return [...this.matchScores];
  }

  carryOut(): Record<string, unknown> {
    return { winner: this.winner };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.isOver() || this.phase === 'round_end';
    const counts = this.hands.map((h) => h.length);
    const alerts = counts.map((c) => (c > 0 && c <= 2 ? c : 0));
    const nextSingleWarn =
      !handDone && v >= 0 && v < this.n ? this.hands[this.next(v)].length === 1 : false;
    const nextSingleMax =
      v >= 0 && v < this.n && this.hands[v].length > 0
        ? R.rankText(R.rank(R.maxCard(this.hands[v])))
        : '';
    const reveal = handDone ? this.hands.map((h) => R.sortHand(h)) : [];
    return {
      n: this.n,
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_round: this.matchRound,
      match_len: this.matchLen,
      match_scores: [...this.matchScores],
      current_seat: this.currentSeat(),
      my_hand: v >= 0 && v < this.n ? R.sortHand(this.hands[v]) : [],
      counts,
      alerts,
      next_single_warn: nextSingleWarn,
      next_single_max: nextSingleMax,
      callout: this.callout,
      table: this.table.map((t) => ({ ...t, cards: t.cards ? [...t.cards] : undefined })),
      lead: this.lead(this.turn),
      last_pattern: this.lastPlay ? { ...this.lastPlay.pattern } : {},
      must: this.must,
      first_card: this.firstLead ? this.firstCard : -1,
      scores: [...this.scores],
      reveal,
      over: this.isOver(),
      winners: this.winners(),
      hand_winners: [...this.handWinners],
      event: this.event,
    };
  }

  botAction(s: number): Record<string, unknown> {
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    const h = this.hands[s];
    const danger = this.hands[this.next(s)].length === 1;
    if (this.lead(s)) {
      const opts = R.candidates(h, null);
      const good: [number[], PdkPattern][] = [];
      for (const it of opts) {
        const cards = it[0];
        if (this.firstLead && this.firstCard >= 0 && !cards.includes(this.firstCard)) continue;
        if (this.singleRule(s, cards) !== '') continue;
        good.push(it);
      }
      for (const it of good) {
        if (it[0].length === h.length) return { type: 'play', cards: it[0] };
      }
      const low = this.firstLead ? 3 : Math.min(...h.map((c) => R.rank(c)));
      let best: number[] = [];
      for (const it of good) {
        if (it[1].type === 'bomb') continue;
        if (R.minRank(it[0]) !== low) continue;
        if (it[0].length > best.length) best = it[0];
      }
      if (danger) {
        for (const it of good) {
          if (it[0].length >= 2 && it[1].type !== 'bomb' && best.length < 2) {
            best = it[0];
          }
        }
      }
      if (best.length === 0) {
        if (good.length > 0) best = good[0][0];
        else if (this.firstLead && this.firstCard >= 0) best = [this.firstCard];
        else best = [R.maxCard(h)];
      }
      return { type: 'play', cards: best };
    }
    const prev = this.lastPlay?.pattern ?? null;
    const cands = R.candidates(h, prev).filter((it) => this.singleRule(s, it[0]) === '');
    if (cands.length === 0) return { type: 'pass' };
    for (const it of cands) {
      if (it[0].length === h.length) return { type: 'play', cards: it[0] };
    }
    cands.sort(
      (a, b) =>
        (a[1].type === 'bomb' ? 1 : 0) * 100 +
        a[1].rank -
        ((b[1].type === 'bomb' ? 1 : 0) * 100 + b[1].rank),
    );
    const pick = cands[0];
    if (pick[1].type === 'bomb' && !this.must && !danger && h.length > 6 && Math.random() < 0.5) {
      return { type: 'pass' };
    }
    return { type: 'play', cards: pick[0] };
  }
}
