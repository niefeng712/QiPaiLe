import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';
import * as J from './Jx27KingRules.ts';

interface DeclareOpt {
  suit: number;
  str: number;
  label: string;
}

const BID_OPTIONS = [80, 75, 70, 65, 60, 50, 40, 30];

export class Jx27KingLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  nPlayers = 3;
  roundNo = 1;
  levels: number[] = [3, 3, 3];
  dealer = -1;
  nextDealer = -1;
  firstBidder = 0;
  matchRounds = 0;
  level = 3;
  trump = -2;
  ctx: J.Jx27Ctx = J.makeCtx(3, -2, true);
  hands: number[][] = [];
  bottom: number[] = [];
  phase = 'bid';
  turn = 0;

  // 3-player bid state
  bidBest = 85;
  bidWinner = -1;
  bidPasses = 0;
  bidTarget = 80;
  bidSays: string[] = [];

  // 4-player declare state
  decl: { seat?: number; suit?: number; str?: number } = {};
  declPasses = 0;

  trick: Array<[number, number[]]> = [];
  bestSeat = -1;
  bestVal: [number, number] = [-1, -1];
  lastTrick: Array<[number, number[]]> = [];
  lastWinner = -1;
  points = 0;
  allPoints = 0;
  playedCount = 0;
  tricksDone = 0;
  handWinners: number[] = [];
  result: Record<string, unknown> = {};
  targetLv = 14;
  matchOver = false;
  matchWinners: number[] = [];
  event = '';
  throwOn = true;
  bottomRule = 'size';
  noTrump: boolean[] = [false, false, false, false];
  voidSuits: boolean[][] = [
    [false, false, false, false],
    [false, false, false, false],
    [false, false, false, false],
    [false, false, false, false],
  ];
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

  private _suitName(e: number): string {
    return ['♠黑桃', '♥红桃', '♣梅花', '♦方块', '主牌'][e] ?? '';
  }

  private _lbl(s: number): string {
    return `座位${s + 1}`;
  }

  private _is3p(): boolean {
    return this.nPlayers === 3;
  }

  private _totalTricks(): number {
    return this._is3p() ? 28 : 25;
  }

  private _isAttacker(s: number): boolean {
    if (this.dealer < 0) return false;
    return this._is3p() ? s !== this.dealer : s % 2 !== this.dealer % 2;
  }

  private _levelOf(s: number): number {
    return this._is3p() ? (this.levels[s] ?? 3) : (this.levels[s % 2] ?? 3);
  }

  setup(players: number[], gameRules: Record<string, unknown>, rn = 1): void {
    this.rules = { ...gameRules };
    this.nPlayers = players.length === 4 ? 4 : 3;
    this.roundNo = Math.max(rn, 1);
    this.throwOn = String(this.rules.throw ?? 'on') === 'on';
    this.bottomRule = String(this.rules.bottom ?? 'size');
    const me = String(this.rules.match_end ?? 'A');
    this.targetLv = me === '6' ? 6 : me === '10' ? 10 : 14;

    const carry = this.rules._carry as
      | { levels?: number[]; dealer?: number; rounds?: number; over?: boolean; nPlayers?: number }
      | undefined;
    if (carry && typeof carry === 'object' && carry.levels && !carry.over && carry.nPlayers === this.nPlayers) {
      this.levels = carry.levels.map((lv) => (lv === 2 ? 3 : lv === 7 ? 8 : lv));
      this.dealer = Number(carry.dealer ?? -1);
      this.matchRounds = Number(carry.rounds ?? 0);
    } else {
      this.levels = this._is3p() ? [3, 3, 3] : [3, 3];
      this.dealer = -1;
      this.matchRounds = 0;
    }
    this.firstBidder = this.dealer >= 0 ? this.dealer : (this.roundNo - 1) % this.nPlayers;
    this.matchOver = false;
    this.matchWinners = [];
    this.nextDealer = -1;
    this._dealHand();
  }

  private _dealHand(): void {
    const deck: number[] = [];
    for (let i = 0; i < 108; i++) {
      const r = J.rank(i);
      if (this._is3p() && (r === 3 || r === 4)) continue;
      deck.push(i);
    }
    shuffle(deck);
    const per = this._totalTricks();
    this.hands = Array.from({ length: this.nPlayers }, () => []);
    for (let i = 0; i < per * this.nPlayers; i++) {
      this.hands[i % this.nPlayers].push(deck[i]);
    }
    this.bottom = deck.slice(per * this.nPlayers, per * this.nPlayers + 8);
    this.trump = -2;
    this.trick = [];
    this.bestSeat = -1;
    this.bestVal = [-1, -1];
    this.lastTrick = [];
    this.lastWinner = -1;
    this.points = 0;
    this.allPoints = 0;
    this.playedCount = 0;
    this.tricksDone = 0;
    this.handWinners = [];
    this.result = {};
    this.noTrump = Array.from({ length: this.nPlayers }, () => false);
    this.voidSuits = Array.from({ length: this.nPlayers }, () => [false, false, false, false]);
    this.callout = null;

    if (this._is3p()) {
      this.dealer = -1;
      this.level = this.levels[this.firstBidder] ?? 3;
      this.ctx = J.makeCtx(this.level, -2, true);
      this.phase = 'bid';
      this.turn = this.firstBidder;
      this.bidBest = 85;
      this.bidWinner = -1;
      this.bidPasses = 0;
      this.bidTarget = 80;
      this.bidSays = ['', '', ''];
      this.event =
        this.matchRounds === 0
          ? `3人江西27王开始，从3打过${J.rankText(this.targetLv)}（2·7不打为固定基本主）！${this._lbl(this.turn)}先叫分抢庄`
          : `第${this.matchRounds + 1}副，${this._lbl(this.turn)}先叫分抢庄（叫小做庄）`;
    } else {
      this.level = this.dealer >= 0 ? this.levels[this.dealer % 2] : this.levels[0];
      this.ctx = J.makeCtx(this.level, -2, false);
      this.phase = 'declare';
      this.decl = {};
      this.declPasses = 0;
      this.bidTarget = 80;
      this.turn = this.dealer >= 0 ? this.dealer : (this.roundNo - 1) % 4;
      this.event =
        this.dealer >= 0
          ? `第${this.matchRounds + 1}副，${this._lbl(this.dealer)}坐庄（战绩${J.rankText(this.level)}），请亮7或王对定主（2为基本主不能报主）`
          : `4人江西27王（大王·小王·7·2为固定基本主），从3打过${J.rankText(this.targetLv)}（2·7不打）！请亮7或王对定主（2仅作基本主，不能亮2）`;
      this._advanceDeclare();
    }
  }

  isOver(): boolean {
    return this.phase === 'done';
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
    if (this.phase === 'round_end') return 1.1;
    return this.phase === 'declare' || this.phase === 'bid' ? 0.65 : 0.85;
  }

  declareOptions(seat: number): DeclareOpt[] {
    const out: DeclareOpt[] = [];
    if (this._is3p() || this.phase !== 'declare' || seat !== this.turn || seat < 0) return out;
    if (this.decl.seat !== undefined && this.decl.seat === seat) return out;
    const cur = this.decl.str ?? 0;
    const cnt = new Map<number, number>();
    for (const c of this.hands[seat]) {
      const f = c % 54;
      cnt.set(f, (cnt.get(f) ?? 0) + 1);
    }
    for (let s = 0; s < 4; s++) {
      const k7 = cnt.get((7 - 2) * 4 + s) ?? 0; // rank 7 face index is 20 + s; rank 2 is permanent trump only and cannot declare
      if (k7 >= 1 && cur < 1) out.push({ suit: s, str: 1, label: `亮 ${J.SUITS[s]}${J.SUIT_NAMES[s]}7` });
      if (k7 >= 2 && cur < 2) out.push({ suit: s, str: 2, label: `一对 ${J.SUITS[s]}${J.SUIT_NAMES[s]}7` });
    }
    if ((cnt.get(52) ?? 0) >= 2 && cur < 3) out.push({ suit: -1, str: 3, label: '一对小王·无主' });
    if ((cnt.get(53) ?? 0) >= 2 && cur < 4) out.push({ suit: -1, str: 4, label: '一对大王·无主' });
    return out;
  }

  bidOptions(): number[] {
    if (!this._is3p() || this.phase !== 'bid') return [];
    return BID_OPTIONS.filter((v) => v < this.bidBest);
  }

  private _applyBid(seat: number, a: Record<string, unknown>): string {
    if (Boolean(a.pass)) {
      this.bidPasses += 1;
      this.bidSays[seat] = '不叫';
      this.event = `${this._lbl(seat)} 不叫`;
    } else {
      const val = Math.trunc(Number(a.bid ?? -1));
      if (!this.bidOptions().includes(val)) return '叫分无效（必须小于当前叫分）';
      this.bidBest = val;
      this.bidWinner = seat;
      this.bidPasses = 0;
      this.bidSays[seat] = `叫${val}分`;
      this.event = `${this._lbl(seat)} 叫 ${val} 分`;
      if (val === 30) {
        this._finishBid();
        return '';
      }
    }
    const done = this.bidWinner < 0 ? this.bidPasses >= 3 : this.bidPasses >= 2;
    if (done) {
      this._finishBid();
      return '';
    }
    this.turn = (this.turn + 1) % 3;
    return '';
  }

  private _finishBid(): void {
    if (this.bidWinner < 0) {
      this.dealer = this.firstBidder;
      this.bidTarget = 80;
    } else {
      this.dealer = this.bidWinner;
      this.bidTarget = this.bidBest;
    }
    this.level = this.levels[this.dealer];
    this.trump = this._bestTrumpSuit(this.dealer);
    this.ctx = J.makeCtx(this.level, this.trump, true);
    this.hands[this.dealer] = [...this.hands[this.dealer], ...this.bottom];
    this.bottom = [];
    this.phase = 'bury';
    this.turn = this.dealer;
    this.event = `${this._lbl(this.dealer)} 以 ${this.bidTarget} 分坐庄（打${J.rankText(this.level)}），请选主并扣8张底牌`;
  }

  private _bestTrumpSuit(seat: number): number {
    let bestS = 0;
    let bestCnt = -1;
    for (let s = 0; s < 4; s++) {
      let c = 0;
      for (const id of this.hands[seat]) {
        if (id % 54 < 52 && J.suit(id) === s) c += 1;
      }
      if (c > bestCnt) {
        bestCnt = c;
        bestS = s;
      }
    }
    return bestS;
  }

  private _declDone(): boolean {
    return this.decl.seat === undefined ? this.declPasses >= 4 : this.declPasses >= 3;
  }

  private _advanceDeclare(): void {
    for (let guard = 0; guard < 8; guard++) {
      if (this._declDone()) {
        this._finishDeclare();
        return;
      }
      if (this.declareOptions(this.turn).length > 0) return;
      this.declPasses++;
      this.turn = (this.turn + 1) % 4;
    }
  }

  private _applyDeclare(seat: number, a: Record<string, unknown>): string {
    if (Boolean(a.pass)) {
      this.declPasses++;
      this.event = `${this._lbl(seat)} 不亮`;
    } else {
      const s = Number(a.suit ?? -9);
      const k = Number(a.str ?? 0);
      let label = '';
      for (const o of this.declareOptions(seat)) {
        if (o.suit === s && o.str === k) label = o.label;
      }
      if (label === '') return '不能这样亮主';
      const wasDecl = this.decl.seat !== undefined && this.decl.seat !== seat;
      this.decl = { seat, suit: s, str: k };
      this.declPasses = 0;
      this.event = `${this._lbl(seat)} ${wasDecl ? '反主：' : ''}${label}`;
      this._emitCallout(
        'trump',
        seat,
        wasDecl ? `⚡ ${this._lbl(seat)} 反主！${label}` : `★ ${this._lbl(seat)} ${label}`,
      );
    }
    this.turn = (this.turn + 1) % 4;
    this._advanceDeclare();
    return '';
  }

  private _finishDeclare(): void {
    let msg = '';
    if (this.decl.seat === undefined) {
      let s = 0;
      for (const c of this.bottom) {
        if (c % 54 < 52 && !J.isPermTrumpRank(J.rank(c))) {
          s = J.suit(c);
          break;
        }
      }
      this.trump = s;
      if (this.dealer < 0) this.dealer = (this.roundNo - 1) % 4;
      msg = `无人亮主，翻底定主：${J.trumpText(this.trump)}`;
    } else {
      this.trump = this.decl.suit!;
      if (this.dealer < 0) this.dealer = this.decl.seat!;
      msg = `${this._lbl(this.decl.seat!)}亮主成功，主牌：${J.trumpText(this.trump)}`;
    }
    this.level = this.levels[this.dealer % 2];
    this.ctx = J.makeCtx(this.level, this.trump, false);
    this.hands[this.dealer] = [...this.hands[this.dealer], ...this.bottom];
    this.bottom = [];
    this.phase = 'bury';
    this.turn = this.dealer;
    this.event = `${msg}，${this._lbl(this.dealer)}坐庄，请庄家扣底`;
  }

  private _applyBury(seat: number, a: Record<string, unknown>): string {
    if (this._is3p() && a.trump !== undefined) {
      const ts = Math.trunc(Number(a.trump));
      if (ts >= -1 && ts <= 3) {
        this.trump = ts;
        this.ctx = J.makeCtx(this.level, this.trump, true);
      }
    }
    const raw = a.cards;
    if (!Array.isArray(raw) || raw.length !== 8) return '请选择8张牌扣底';
    const cards: number[] = [];
    for (const c of raw) {
      const ci = Math.trunc(Number(c));
      if (cards.includes(ci) || !this.hands[seat].includes(ci)) return '选的牌不对';
      cards.push(ci);
    }
    for (const c of cards) {
      const pos = this.hands[seat].indexOf(c);
      if (pos >= 0) this.hands[seat].splice(pos, 1);
    }
    this.bottom = cards;
    this.phase = 'play';
    this.turn = this.dealer;
    this.trick = [];
    this.event = `庄家扣底完成（主：${J.trumpText(this.trump)}），${this._lbl(this.dealer)}先出牌`;
    return '';
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.isOver()) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一副';
      if (this.nextDealer >= 0) {
        this.dealer = this.nextDealer;
        this.firstBidder = this.nextDealer;
      }
      this._dealHand();
      return '';
    }
    if (seat !== this.turn) return '还没轮到你';
    if (this.phase === 'bid') {
      if (t !== 'bid') return '请先叫分抢庄';
      return this._applyBid(seat, a);
    }
    if (this.phase === 'declare') {
      if (t !== 'declare') return '现在是亮主阶段';
      return this._applyDeclare(seat, a);
    }
    if (this.phase === 'bury') {
      if (t !== 'bury') return '请先扣底（选8张牌）';
      return this._applyBury(seat, a);
    }
    if (this.phase === 'play' && t === 'play') {
      return this._applyPlay(seat, a.cards);
    }
    return '无效操作';
  }

  private _put(seat: number, cards: number[]): void {
    for (const c of cards) {
      const pos = this.hands[seat].indexOf(c);
      if (pos >= 0) this.hands[seat].splice(pos, 1);
    }
    this.playedCount += cards.length;
    this.trick.push([seat, J.sortDisplay(cards, this.ctx)]);
  }

  private _applyPlay(seat: number, raw: unknown): string {
    if (!Array.isArray(raw) || raw.length === 0) return '请先选牌';
    let cards: number[] = [];
    for (const c of raw) {
      const ci = Math.trunc(Number(c));
      if (cards.includes(ci)) return '选牌有重复';
      if (!this.hands[seat].includes(ci)) return '你没有这张牌';
      cards.push(ci);
    }
    let revealNote = '';
    if (this.trick.length === 0) {
      if (!J.sameSuit(cards, this.ctx)) return '首家出的牌必须是同一花色（或都是主牌）';
      const d = J.decompose(cards, this.ctx);
      let forced: number[] = [];
      if (J.nComponents(d) > 1) {
        if (!this.throwOn) return '本房间不允许甩牌，请出单张、对子或拖拉机';
        const others: number[][] = [];
        for (let s = 0; s < this.nPlayers; s++) {
          if (s !== seat) others.push(this.hands[s]);
        }
        forced = J.throwFail(cards, others, this.ctx);
      }
      let desc = J.describe(cards, this.ctx);
      if (forced.length > 0) {
        cards = forced;
        desc = `甩牌失败，只能出${J.describe(cards, this.ctx)}`;
        this._emitCallout('alert', seat, `❌ ${this._lbl(seat)} 甩牌失败！改出${J.describe(cards, this.ctx)}`);
      }
      this._put(seat, cards);
      this.bestSeat = seat;
      this.bestVal = J.playValue(cards, cards, this.ctx);
      const leadEff = J.eff(cards[0], this.ctx);
      if (forced.length === 0 && leadEff === J.TRUMP) {
        this.event = `${this._lbl(seat)} 吊主（出主牌${desc}）`;
        this._emitCallout('trump', seat, `🎺 ${this._lbl(seat)} 吊主！（出主牌${desc}）`);
      } else {
        this.event = `${this._lbl(seat)} 出${desc}`;
        if (forced.length === 0 && (desc === '甩牌' || desc === '拖拉机')) {
          this._emitCallout('info', seat, `🔥 ${this._lbl(seat)} 出${desc}`);
        }
      }
    } else {
      const lead = this.trick[0][1];
      const err = J.checkFollow(this.hands[seat], cards, lead, this.ctx);
      if (err !== '') return err;
      this._put(seat, cards);
      const v = J.playValue(cards, lead, this.ctx);
      const ls = J.eff(lead[0], this.ctx);
      const hasOff = cards.some((c) => J.eff(c, this.ctx) !== ls);
      if (hasOff && ls === J.TRUMP && !this.noTrump[seat]) {
        this.noTrump[seat] = true;
        revealNote = `${this._lbl(seat)} 没主了！`;
      } else if (hasOff && ls >= 0 && ls < 4 && !this.voidSuits[seat][ls]) {
        this.voidSuits[seat][ls] = true;
        revealNote = `${this._lbl(seat)} 断${J.SUITS[ls]}了！`;
      }
      const prevWasTrump = this.bestVal[0] === J.TRUMP;
      if (J.better(v, this.bestVal)) {
        this.bestSeat = seat;
        this.bestVal = v;
        if (v[0] === J.TRUMP && ls !== J.TRUMP) {
          const killTxt = prevWasTrump ? '超毙（盖毙）' : '主杀（毙牌）';
          this.event = `${this._lbl(seat)} ${killTxt}${revealNote ? ' · ' + revealNote : ''}`;
          this._emitCallout('bomb', seat, `💥 ${this._lbl(seat)} ${killTxt}！`);
        } else {
          this.event = `${this._lbl(seat)} 管上了${revealNote ? '（' + revealNote + '）' : ''}`;
          if (revealNote) {
            this._emitCallout(ls === J.TRUMP ? 'alert' : 'info', seat, (ls === J.TRUMP ? '🚨 ' : '📢 ') + revealNote);
          }
        }
      } else {
        this.event = `${this._lbl(seat)} 跟牌${revealNote ? '（' + revealNote + '）' : ''}`;
        if (revealNote) {
          this._emitCallout(ls === J.TRUMP ? 'alert' : 'info', seat, (ls === J.TRUMP ? '🚨 ' : '📢 ') + revealNote);
        }
      }
    }
    if (this.trick.length >= this.nPlayers) {
      this._endTrick(revealNote);
    } else {
      this.turn = (this.turn + 1) % this.nPlayers;
    }
    return '';
  }

  private _endTrick(revealNote = ''): void {
    let pts = 0;
    for (const p of this.trick) pts += J.sumPoints(p[1]);
    this.allPoints += pts;
    const lead = this.trick[0][1];
    if (this._isAttacker(this.bestSeat)) this.points += pts;
    this.lastTrick = this.trick.map(([s, cs]) => [s, [...cs]]);
    this.lastWinner = this.bestSeat;
    this.tricksDone++;
    this.trick = [];
    this.turn = this.bestSeat;
    this.event = `${this._lbl(this.bestSeat)} 这一轮最大`;
    if (pts > 0) {
      this.event += `，${this._isAttacker(this.bestSeat) ? '闲家' : '庄家'}得${pts}分`;
    }
    if (revealNote) {
      this.event += `（${revealNote}）`;
    }
    if (this.hands[0].length === 0) {
      this._finish(lead);
    }
  }

  private _finish(lead: number[]): void {
    const bp = J.sumPoints(this.bottom);
    let mult = 0;
    let bonus = 0;
    if (this._isAttacker(this.lastWinner) && bp > 0) {
      mult = this.bottomRule === '2' ? 2 : 2 * J.maxComponentSize(J.decompose(lead, this.ctx));
      bonus = bp * mult;
      this.points += bonus;
    }

    const old = [...this.levels];
    const target = this._is3p() ? this.bidTarget : 80;
    const keep = this.points < target;
    let up = 0;

    if (this._is3p()) {
      if (keep) {
        this.handWinners = [this.dealer];
        up = this.points === 0 ? 3 : this.points < Math.floor(target / 2) ? 2 : 1;
        this.levels[this.dealer] = J.advanceJx27Level(this.levels[this.dealer], up);
        this.nextDealer = this.dealer;
      } else {
        this.handWinners = [0, 1, 2].filter((s) => s !== this.dealer);
        up = 1 + Math.floor((this.points - target) / 40);
        for (const s of this.handWinners) this.levels[s] = J.advanceJx27Level(this.levels[s], up);
        this.nextDealer = (this.dealer + 1) % 3;
      }
      this.matchRounds++;
      const passed = [0, 1, 2].filter((s) => this.levels[s] > this.targetLv);
      if (passed.length > 0) {
        this.matchOver = true;
        const maxLv = Math.max(...passed.map((s) => this.levels[s]));
        this.matchWinners = passed.filter((s) => this.levels[s] === maxLv);
      }
    } else {
      const dt = this.dealer % 2;
      const att = 1 - dt;
      const winTeam = keep ? dt : att;
      if (keep) {
        up = this.points === 0 ? 3 : this.points < 40 ? 2 : 1;
        this.nextDealer = (this.dealer + 2) % 4;
      } else {
        up = Math.floor((this.points - 80) / 40);
        this.nextDealer = (this.dealer + 1) % 4;
      }
      this.handWinners = [winTeam, winTeam + 2];
      this.levels[winTeam] = J.advanceJx27Level(this.levels[winTeam], up);
      this.matchRounds++;
      if (this.levels[winTeam] > this.targetLv) {
        this.matchOver = true;
        this.matchWinners = [winTeam, winTeam + 2];
      }
    }

    let txt = `闲家共得${this.points}分（目标${target}分）`;
    if (bonus > 0) txt += `（抠底：${bp}×${mult}）`;
    else if (!this._isAttacker(this.lastWinner) && bp > 0) txt += `（庄家守住底牌${bp}分）`;

    if (keep) txt += `。庄家守庄，升${up}级`;
    else if (up > 0) txt += `。闲家胜出，升${up}级`;
    else txt += '。闲家上台';

    if (this._is3p()) {
      txt += `｜ 级别：${[0, 1, 2].map((s) => `${this._lbl(s)}打${J.levelText(this.levels[s], this.targetLv)}`).join(' · ')}`;
    } else {
      txt += `｜ 座位1/3打${J.levelText(this.levels[0], this.targetLv)}，座位2/4打${J.levelText(this.levels[1], this.targetLv)}`;
    }

    if (this.matchOver) {
      this.phase = 'done';
      this.turn = -1;
      txt += `。🎉 已打过${J.rankText(this.targetLv)}，本完整局结束！`;
    } else {
      this.phase = 'round_end';
      this.turn = 0;
    }

    this.event = txt;
    this.result = {
      points: this.points,
      target,
      bottom_points: bp,
      mult,
      bonus,
      keep,
      up,
      old_levels: old,
      levels: [...this.levels],
      next_dealer: this.nextDealer,
      next_level: this._levelOf(this.nextDealer),
    };
  }

  winners(): number[] {
    return this.matchOver ? [...this.matchWinners] : [...this.handWinners];
  }

  roundScores(): number[] {
    const w = this.matchOver ? this.matchWinners : this.handWinners;
    return Array.from({ length: this.nPlayers }, (_, s) => (w.length === 0 ? 0 : w.includes(s) ? 1 : -1));
  }

  carryOut(): Record<string, unknown> {
    return {
      levels: [...this.levels],
      dealer: this.nextDealer,
      rounds: this.matchRounds,
      over: this.matchOver,
      nPlayers: this.nPlayers,
    };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(viewer: number): Record<string, unknown> {
    const counts = this.hands.map((h) => h.length);
    let shownTrump = this.trump;
    if (this.phase === 'declare') {
      shownTrump = this.decl.seat !== undefined ? (this.decl.suit ?? -2) : -2;
    }
    const vctx = this.phase !== 'declare' && this.phase !== 'bid' ? this.ctx : J.makeCtx(this.level, shownTrump, this._is3p());
    const my = viewer >= 0 && viewer < this.nPlayers ? J.sortDisplay(this.hands[viewer], vctx) : [];
    const showBottom =
      this.phase === 'done' || this.phase === 'round_end' || (viewer === this.dealer && this.phase === 'play')
        ? J.sortDisplay(this.bottom, vctx)
        : [];
    const nextLv = this.nextDealer >= 0 ? this._levelOf(this.nextDealer) : this.level;
    let followHint = '';
    if (this.phase === 'play' && viewer >= 0 && viewer < this.nPlayers && viewer === this.turn) {
      if (this.trick.length === 0) {
        followHint = '你是首家：可出单张、对子、拖拉机或甩同花色牌（出主牌为吊主）';
      } else {
        const lead = this.trick[0][1];
        const ls = J.eff(lead[0], this.ctx);
        const sName = this._suitName(ls);
        const hs = J.suitCards(this.hands[viewer], ls, this.ctx);
        if (hs.length >= lead.length) {
          const ld = J.decompose(lead, this.ctx);
          const needShape = ld.tractors.length > 0 ? '（有拖拉机必跟拖拉机）' : ld.pairs.length > 0 ? '（有对必跟对）' : '';
          followHint =
            ls === J.TRUMP
              ? `有人吊主！请跟出 ${lead.length} 张主牌${needShape}`
              : `请跟出 ${lead.length} 张${sName}${needShape}`;
        } else if (hs.length > 0) {
          followHint = `${sName}不足 ${lead.length} 张：必须先出完这 ${hs.length} 张${sName}，其余可垫牌`;
        } else if (ls === J.TRUMP) {
          followHint = `⚠️ 你已没主！请任选 ${lead.length} 张副牌垫牌`;
        } else {
          followHint = `你已断${sName}！可出 ${lead.length} 张主牌主杀（需压过当前最大牌），或任选牌垫牌`;
        }
      }
    }
    return {
      n_players: this.nPlayers,
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      current_seat: this.currentSeat(),
      level: this.level,
      next_level: nextLv,
      target_lv: this.targetLv,
      levels: [...this.levels],
      dealer: this.dealer,
      trump: shownTrump,
      bid_best: this.bidBest,
      bid_target: this.bidTarget,
      bid_winner: this.bidWinner,
      bid_says: [...this.bidSays],
      bid_opts: viewer === this.turn && this.phase === 'bid' ? this.bidOptions() : [],
      decl: { ...this.decl },
      declare_opts: this.declareOptions(viewer),
      counts,
      no_trump: [...this.noTrump],
      void_suits: this.voidSuits.map((row) => [0, 1, 2, 3].filter((s) => row[s])),
      follow_hint: followHint,
      callout: this.callout,
      my_hand: my,
      trick: this.trick.map(([s, cs]) => [s, [...cs]]),
      last_trick: this.lastTrick.map(([s, cs]) => [s, [...cs]]),
      last_winner: this.lastWinner,
      best_seat: this.trick.length > 0 ? this.bestSeat : -1,
      lead_cards: this.trick.length > 0 ? [...this.trick[0][1]] : [],
      points: this.points,
      tricks_done: this.tricksDone,
      total_tricks: this._totalTricks(),
      bottom: showBottom,
      throw_on: this.throwOn,
      over: this.isOver(),
      winners: this.winners(),
      hand_winners: [...this.handWinners],
      result: { ...this.result },
      match_over: this.matchOver,
      rounds: this.matchRounds,
      event: this.event,
    };
  }

  private _support(seat: number, suitOpt: number, str = 1): number {
    let n = 0;
    for (const ci of this.hands[seat]) {
      const f = ci % 54;
      const r = J.rank(ci);
      if (suitOpt >= 0) {
        if (f >= 52 || r === 2 || r === 7 || J.suit(ci) === suitOpt) n++;
      } else {
        if (f >= 52 || r === 2 || r === 7) n += 2;
      }
    }
    return n + (str - 1);
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.phase === 'bid') {
      const opts = this.bidOptions();
      if (opts.length === 0) return { type: 'bid', pass: true };
      const bestSuit = this._bestTrumpSuit(seat);
      const sup = this._support(seat, bestSuit, 1);
      const maxWant = sup >= 19 ? 50 : sup >= 16 ? 60 : sup >= 13 ? 70 : sup >= 11 ? 80 : 999;
      const cand = opts.filter((b) => b >= maxWant);
      if (cand.length > 0) return { type: 'bid', bid: cand[0] };
      return { type: 'bid', pass: true };
    }
    if (this.phase === 'declare') {
      const opts = this.declareOptions(seat);
      if (opts.length === 0 || (this.decl.seat !== undefined && this.decl.seat % 2 === seat % 2)) {
        return { type: 'declare', pass: true };
      }
      let best = opts[0];
      let bs = -1;
      for (const o of opts) {
        const v = this._support(seat, o.suit, o.str);
        if (v > bs) {
          bs = v;
          best = o;
        }
      }
      const need = this.decl.seat === undefined ? 12 : 14;
      if (bs >= need) return { type: 'declare', suit: best.suit, str: best.str };
      return { type: 'declare', pass: true };
    }
    if (this.phase === 'bury') {
      const bestSuit = this._is3p() ? this._bestTrumpSuit(seat) : this.trump;
      const bctx = J.makeCtx(this.level, bestSuit, this._is3p());
      return { type: 'bury', cards: J.burySuggest(this.hands[seat], bctx), trump: bestSuit };
    }
    const h = this.hands[seat];
    if (this.trick.length === 0) {
      return { type: 'play', cards: J.leadSuggest(h, this.ctx) };
    }
    const lead = this.trick[0][1];
    const n = lead.length;
    const sameSide = this._is3p() ? this._isAttacker(seat) && this._isAttacker(this.bestSeat) : this.bestSeat % 2 === seat % 2;
    if (sameSide) {
      return { type: 'play', cards: J.followPlay(h, lead, this.ctx, 'feed') };
    }
    const s = J.eff(lead[0], this.ctx);
    const hs = J.suitCards(h, s, this.ctx);
    if (hs.length >= n) {
      const hi = J.buildFollow(hs, lead, this.ctx, 'high');
      if (J.better(J.playValue(hi, lead, this.ctx), this.bestVal)) {
        return { type: 'play', cards: hi };
      }
      return { type: 'play', cards: J.buildFollow(hs, lead, this.ctx, 'low') };
    }
    if (hs.length === 0) {
      const tr = J.suitCards(h, J.TRUMP, this.ctx);
      let pts = 0;
      for (const p of this.trick) pts += J.sumPoints(p[1]);
      if (tr.length >= n && (pts > 0 || n >= 2 || Math.random() < 0.35)) {
        for (const mode of ['low', 'high']) {
          const r = J.buildFollow(tr, lead, this.ctx, mode);
          if (J.better(J.playValue(r, lead, this.ctx), this.bestVal)) {
            return { type: 'play', cards: r };
          }
        }
      }
    }
    return { type: 'play', cards: J.followPlay(h, lead, this.ctx, 'low') };
  }
}
