import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';

export const HRT_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const HRT_SUIT_TXT = ['♠', '♥', '♣', '♦'];
const DISPLAY_SUIT_ORDER: Record<number, number> = { 2: 0, 3: 1, 0: 2, 1: 3 }; // ♣, ♦, ♠, ♥

export function hrtSuit(c: number): number {
  return Math.floor(c / 13);
}

export function hrtRank(c: number): number {
  return (c % 13) + 1;
}

export function hrtEffRank(c: number): number {
  const r = hrtRank(c);
  return r === 1 ? 14 : r;
}

export function hrtPoints(c: number): number {
  if (hrtSuit(c) === 1) return 1; // ♥ = 1
  if (c === 11) return 13; // ♠Q = 13
  return 0;
}

export function hrtLabel(c: number): string {
  return `${HRT_SUIT_TXT[hrtSuit(c)]}${HRT_RANK_TXT[hrtRank(c)]}`;
}

export function hrtSortHand(cards: number[]): number[] {
  return [...cards].sort((a, b) => {
    const sa = DISPLAY_SUIT_ORDER[hrtSuit(a)] ?? 0;
    const sb = DISPLAY_SUIT_ORDER[hrtSuit(b)] ?? 0;
    if (sa !== sb) return sa - sb;
    return hrtEffRank(a) - hrtEffRank(b);
  });
}

export type PassDir = 'left' | 'right' | 'across' | 'hold';

const PASS_DIRS: PassDir[] = ['left', 'right', 'across', 'hold'];
const PASS_TEXT: Record<PassDir, string> = {
  left: '向左传 3 张牌',
  right: '向右传 3 张牌',
  across: '向对家传 3 张牌',
  hold: '本轮不传牌',
};

export class HeartsLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  targetScore = 100;
  moonMode: 'opp' | 'self' = 'opp';

  subRound = 1;
  phase: 'pass' | 'play' = 'pass';
  passDir: PassDir = 'left';
  hands: number[][] = [[], [], [], []];
  passChoice: Array<number[] | null> = [null, null, null, null];
  receivedCards: number[][] = [[], [], [], []];

  cur = 0;
  trickNo = 1;
  trick: Array<{ seat: number; card: number }> = [];
  lastTrick: Array<{ seat: number; card: number }> = [];
  lastTrickWinner = -1;
  heartsBroken = false;

  handScores = [0, 0, 0, 0];
  totalScores = [0, 0, 0, 0];
  takenCards: number[][] = [[], [], [], []];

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

  setup(_players: number[], rules: Record<string, unknown>, _rn?: number): void {
    this.rules = { ...rules };
    const tgt = Math.trunc(Number(rules.target ?? 100));
    this.targetScore = Number.isFinite(tgt) && tgt >= 10 ? Math.min(999, tgt) : 100;
    this.moonMode = String(rules.moon ?? 'opp') === 'self' ? 'self' : 'opp';
    this.subRound = 1;
    this.totalScores = [0, 0, 0, 0];
    this.over = false;
    this.winnersList = [];
    this._dealSubHand();
  }

  private _dealSubHand(): void {
    const deck: number[] = [];
    for (let i = 0; i < 52; i++) deck.push(i);
    shuffle(deck);

    this.hands = [[], [], [], []];
    for (let i = 0; i < 52; i++) {
      this.hands[i % 4].push(deck[i]);
    }
    for (let s = 0; s < 4; s++) {
      this.hands[s] = hrtSortHand(this.hands[s]);
    }

    this.passChoice = [null, null, null, null];
    this.receivedCards = [[], [], [], []];
    this.handScores = [0, 0, 0, 0];
    this.takenCards = [[], [], [], []];
    this.trick = [];
    this.lastTrick = [];
    this.lastTrickWinner = -1;
    this.trickNo = 1;
    this.heartsBroken = false;
    this.callout = null;

    this.passDir = PASS_DIRS[(this.subRound - 1) % 4];
    if (this.passDir === 'hold') {
      this.phase = 'play';
      this.cur = this._findClub2Owner();
      this.event = `第 ${this.subRound} 局（不传牌），持 ♣2 者先出`;
    } else {
      this.phase = 'pass';
      this.cur = 0;
      this.event = `第 ${this.subRound} 局：请选 3 张牌${PASS_TEXT[this.passDir]}`;
    }
  }

  private _findClub2Owner(): number {
    for (let s = 0; s < 4; s++) {
      if (this.hands[s].includes(27)) return s; // 27 = ♣2
    }
    return 0;
  }

  private _passTarget(fromSeat: number): number {
    if (this.passDir === 'left') return (fromSeat + 1) % 4;
    if (this.passDir === 'right') return (fromSeat + 3) % 4;
    if (this.passDir === 'across') return (fromSeat + 2) % 4;
    return fromSeat;
  }

  private _legalPlays(seat: number): number[] {
    const hand = this.hands[seat];
    if (hand.length === 0) return [];

    // Trick 1 lead MUST be ♣2 (27)
    if (this.trickNo === 1 && this.trick.length === 0) {
      if (hand.includes(27)) return [27];
    }

    if (this.trick.length === 0) {
      // Leading a new trick
      if (this.heartsBroken) return [...hand];
      const nonHearts = hand.filter((c) => hrtSuit(c) !== 1);
      return nonHearts.length > 0 ? nonHearts : [...hand];
    }

    const leadSuit = hrtSuit(this.trick[0].card);
    const sameSuit = hand.filter((c) => hrtSuit(c) === leadSuit);
    if (sameSuit.length > 0) return sameSuit;

    // Off-suit discard
    if (this.trickNo === 1) {
      const safe = hand.filter((c) => hrtPoints(c) === 0);
      if (safe.length > 0) return safe;
    }
    return [...hand];
  }

  apply(seat: number, action: Record<string, unknown>): string {
    if (this.over) return '本场游戏已结束';
    if (seat < 0 || seat > 3) return '无效座位';
    const tp = String(action.type ?? '');

    if (this.phase === 'pass') {
      if (tp !== 'pass') return '当前处于传牌阶段，请选择3张牌传出';
      if (this.passChoice[seat] !== null) return '你已经选好要传出的牌了，请等待其他玩家';
      const rawCards = Array.isArray(action.cards) ? (action.cards as number[]).map(Number) : [];
      if (rawCards.length !== 3) return '必须选择恰好 3 张牌';
      const uniq = new Set(rawCards);
      if (uniq.size !== 3) return '选择的牌不能重复';
      for (const c of rawCards) {
        if (!this.hands[seat].includes(c)) return '选择的牌不在你的手牌中';
      }
      this.passChoice[seat] = [...rawCards];
      this.receivedCards = [[], [], [], []];

      // Check if all 4 players have chosen
      if (this.passChoice.every((p) => p !== null)) {
        const incoming: number[][] = [[], [], [], []];
        for (let s = 0; s < 4; s++) {
          const chosen = this.passChoice[s]!;
          const dst = this._passTarget(s);
          this.hands[s] = this.hands[s].filter((c) => !chosen.includes(c));
          incoming[dst].push(...chosen);
        }
        for (let s = 0; s < 4; s++) {
          this.receivedCards[s] = [...incoming[s]];
          this.hands[s] = hrtSortHand([...this.hands[s], ...incoming[s]]);
        }
        this.phase = 'play';
        this.cur = this._findClub2Owner();
        this.event = `换牌完成，持 ♣2（座位${this.cur + 1}）先出`;
      } else {
        const nextPending = this.passChoice.findIndex((p) => p === null);
        this.cur = nextPending >= 0 ? nextPending : 0;
        const doneCnt = this.passChoice.filter((p) => p !== null).length;
        this.event = `传牌中（${doneCnt}/4 已选择）· ${PASS_TEXT[this.passDir]}`;
      }
      return '';
    }

    // Play phase
    if (seat !== this.cur) return '还没轮到你出牌';
    if (tp !== 'play') return '请出牌';
    const card = Number(action.card ?? -1);
    if (!this.hands[seat].includes(card)) return '你没有这张牌';

    const legal = this._legalPlays(seat);
    if (!legal.includes(card)) {
      if (this.trickNo === 1 && this.trick.length === 0) return '第一墩必须先出 ♣2';
      if (this.trick.length === 0) return '红心尚未破心，不能先出 ♥';
      if (this.trickNo === 1 && hrtPoints(card) > 0) return '第一墩不能垫 ♥ 或 ♠Q';
      return '必须跟出首家花色';
    }

    // Clear previous completed trick display once the next lead card hits the table
    if (this.trick.length === 0) {
      this.lastTrick = [];
      this.lastTrickWinner = -1;
    }

    this.hands[seat] = this.hands[seat].filter((c) => c !== card);
    this.receivedCards[seat] = [];
    this.trick.push({ seat, card });
    if (hrtSuit(card) === 1 && !this.heartsBroken) {
      this.heartsBroken = true;
      this._emitCallout('alert', seat, `💔 座位${seat + 1} 破心！之后领出可打 ♥`);
    } else if (card === 11) {
      this._emitCallout('bomb', seat, `🐷 座位${seat + 1} 打出 ♠Q（猪）！`);
    }

    if (this.trick.length < 4) {
      this.cur = (seat + 1) % 4;
      this.event = `座位${seat + 1} 打出 ${hrtLabel(card)}`;
      return '';
    }

    // Resolve trick
    const leadSuit = hrtSuit(this.trick[0].card);
    let winEntry = this.trick[0];
    let pts = 0;
    for (const entry of this.trick) {
      pts += hrtPoints(entry.card);
      if (hrtSuit(entry.card) === leadSuit && hrtEffRank(entry.card) > hrtEffRank(winEntry.card)) {
        winEntry = entry;
      }
    }

    const wSeat = winEntry.seat;
    this.handScores[wSeat] += pts;
    for (const entry of this.trick) {
      if (hrtPoints(entry.card) > 0) {
        this.takenCards[wSeat].push(entry.card);
      }
    }
    this.lastTrick = [...this.trick];
    this.lastTrickWinner = wSeat;
    this.trick = [];

    if (this.trickNo < 13) {
      this.trickNo += 1;
      this.cur = wSeat;
      this.event = `座位${wSeat + 1} 收下第 ${this.trickNo - 1} 墩${pts > 0 ? `（+${pts}分）` : ''}`;
      return '';
    }

    // Hand finished (13 tricks)
    this._finishSubHand();
    return '';
  }

  private _finishSubHand(): void {
    const moonSeat = this.handScores.findIndex((s) => s === 26);
    let moonMsg = '';
    if (moonSeat >= 0) {
      if (this.moonMode === 'self') {
        this.handScores[moonSeat] = -26;
        for (let s = 0; s < 4; s++) {
          if (s !== moonSeat) this.handScores[s] = 0;
        }
        moonMsg = ` 🌙 座位${moonSeat + 1} 全收猪羊（自己 -26 分）！`;
      } else {
        for (let s = 0; s < 4; s++) {
          this.handScores[s] = s === moonSeat ? 0 : 26;
        }
        moonMsg = ` 🌙 座位${moonSeat + 1} 猪羊全收（其余各 +26 分）！`;
      }
      this._emitCallout('hu', moonSeat, `🌙 座位${moonSeat + 1} 猪羊全收！`);
    }

    for (let s = 0; s < 4; s++) {
      this.totalScores[s] += this.handScores[s];
    }

    const maxScore = Math.max(...this.totalScores);
    if (maxScore >= this.targetScore) {
      this.over = true;
      const minScore = Math.min(...this.totalScores);
      this.winnersList = [];
      for (let s = 0; s < 4; s++) {
        if (this.totalScores[s] === minScore) this.winnersList.push(s);
      }
      const winTxt = this.winnersList.map((s) => `座位${s + 1}`).join('、');
      this.event = `本场结束！${moonMsg} ${winTxt} 以 ${minScore} 分获胜`;
    } else {
      const summary = this.totalScores.map((sc, i) => `座位${i + 1}:${sc}`).join(' ');
      this.subRound += 1;
      this._dealSubHand();
      this.event = `上轮结算${moonMsg} [${summary}] · ${this.event}`;
    }
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(seat: number): Record<string, unknown> {
    const counts = this.hands.map((h) => h.length);
    const displayTrick = this.trick.length > 0 ? this.trick : this.lastTrick;
    let ruleHint = '';
    if (!this.over && this.phase === 'pass' && seat >= 0 && seat < 4) {
      ruleHint = this.passChoice[seat] === null ? `传牌规则：请选 3 张牌${PASS_TEXT[this.passDir]}` : '已选好传牌，等待其他玩家…';
    } else if (!this.over && this.phase === 'play' && seat === this.cur && seat >= 0 && seat < 4) {
      if (this.trickNo === 1 && this.trick.length === 0) {
        ruleHint = '第 1 墩首家必须先出 ♣2';
      } else if (this.trick.length === 0) {
        ruleHint = this.heartsBroken
          ? '♥ 已破心：本墩可自由领出任意花色'
          : '♥ 尚未破心：领出不能先出 ♥（除非只剩红心）';
      } else {
        const ls = hrtSuit(this.trick[0].card);
        const hasSuit = this.hands[seat].some((c) => hrtSuit(c) === ls);
        if (hasSuit) {
          ruleHint = `必须跟出首家花色 ${HRT_SUIT_TXT[ls]}`;
        } else if (this.trickNo === 1) {
          ruleHint = `无 ${HRT_SUIT_TXT[ls]} 可垫牌（第 1 墩不可垫 ♥ 或 ♠Q）`;
        } else {
          ruleHint = `手牌已无 ${HRT_SUIT_TXT[ls]}：可自由垫牌（可甩 ♥ 或 ♠Q）`;
        }
      }
    }
    return {
      phase: this.phase,
      pass_dir: this.passDir,
      sub_round: this.subRound,
      target_score: this.targetScore,
      moon_mode: this.moonMode,
      cur: this.cur,
      current_seat: this.cur,
      trick_no: this.trickNo,
      hearts_broken: this.heartsBroken,
      trick: displayTrick,
      trick_active_len: this.trick.length,
      last_trick_winner: this.lastTrickWinner,
      counts,
      hand: seat >= 0 && seat < 4 ? this.hands[seat] : [],
      legal_plays: seat >= 0 && seat === this.cur && this.phase === 'play' ? this._legalPlays(seat) : [],
      passed_done: this.passChoice.map((p) => p !== null),
      passed_cards: seat >= 0 && seat < 4 ? this.passChoice[seat] ?? [] : [],
      received_cards: seat >= 0 && seat < 4 ? this.receivedCards[seat] : [],
      hand_scores: this.handScores,
      total_scores: this.totalScores,
      taken_cards: this.takenCards,
      callout: this.callout,
      rule_hint: ruleHint,
      over: this.over,
      winners: this.winnersList,
      event: this.event,
    };
  }

  currentSeat(): number {
    return this.cur;
  }

  isOver(): boolean {
    return this.over;
  }

  roundScores(): number[] {
    return [0, 1, 2, 3].map((s) => (this.winnersList.length === 0 ? 0 : this.winnersList.includes(s) ? 1 : -1));
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'pass') {
      const hand = [...this.hands[seat]];
      // Score how dangerous each card is to keep
      const scored = hand.map((c) => {
        const su = hrtSuit(c);
        const er = hrtEffRank(c);
        let danger = er;
        if (c === 11) danger += 40; // ♠Q
        else if (su === 0 && er >= 12) danger += 24; // ♠K, ♠A
        else if (su === 1) danger += 12 + er; // ♥
        return { c, danger };
      });
      scored.sort((a, b) => b.danger - a.danger);
      return { type: 'pass', cards: scored.slice(0, 3).map((x) => x.c) };
    }

    const legal = this._legalPlays(seat);
    if (legal.length === 0) return {};

    if (this.trick.length === 0) {
      // Lead lowest non-queen-spade card (prefer low club/diamond)
      const sorted = [...legal].sort((a, b) => {
        const da = (a === 11 ? 100 : 0) + (hrtSuit(a) === 0 && hrtEffRank(a) >= 12 ? 30 : 0) + hrtEffRank(a);
        const db = (b === 11 ? 100 : 0) + (hrtSuit(b) === 0 && hrtEffRank(b) >= 12 ? 30 : 0) + hrtEffRank(b);
        return da - db;
      });
      return { type: 'play', card: sorted[0] };
    }

    const leadSuit = hrtSuit(this.trick[0].card);
    const sameSuit = legal.filter((c) => hrtSuit(c) === leadSuit);
    if (sameSuit.length > 0) {
      let curHigh = 0;
      for (const e of this.trick) {
        if (hrtSuit(e.card) === leadSuit && hrtEffRank(e.card) > curHigh) {
          curHigh = hrtEffRank(e.card);
        }
      }
      const under = sameSuit.filter((c) => hrtEffRank(c) < curHigh);
      if (under.length > 0) {
        // Play highest safe card strictly under current winner
        under.sort((a, b) => hrtEffRank(b) - hrtEffRank(a));
        return { type: 'play', card: under[0] };
      }
      // Last seat in trick with 0 points on table -> safe to play highest card of suit to shed it!
      const trickPts = this.trick.reduce((acc, e) => acc + hrtPoints(e.card), 0);
      if (this.trick.length === 3 && trickPts === 0) {
        sameSuit.sort((a, b) => hrtEffRank(b) - hrtEffRank(a));
        // Don't take with ♠Q unnecessarily if another card exists
        if (sameSuit[0] === 11 && sameSuit.length > 1) return { type: 'play', card: sameSuit[1] };
        return { type: 'play', card: sameSuit[0] };
      }
      sameSuit.sort((a, b) => hrtEffRank(a) - hrtEffRank(b));
      return { type: 'play', card: sameSuit[0] };
    }

    // Off-suit slough: dump ♠Q first, then highest ♥, then highest ♠K/♠A, then highest rank
    const slough = [...legal].sort((a, b) => {
      const score = (c: number): number => {
        if (c === 11) return 1000;
        if (hrtSuit(c) === 1) return 200 + hrtEffRank(c);
        if (hrtSuit(c) === 0 && hrtEffRank(c) >= 12) return 150 + hrtEffRank(c);
        return hrtEffRank(c);
      };
      return score(b) - score(a);
    });
    return { type: 'play', card: slough[0] };
  }

  botDelay(): number {
    return 0.75;
  }

  timeoutAction(seat: number): Record<string, unknown> {
    return this.botAction(seat);
  }
}
