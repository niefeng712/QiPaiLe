import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';
import * as T from './TljRules.ts';

interface DeclareOpt {
  suit: number;
  str: number;
  label: string;
}

export class TuolajiLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  roundNo = 1;
  levels: [number, number] = [2, 2];
  dealer = -1;
  nextDealer = -1;
  matchRounds = 0;
  level = 2;
  trump = -1;
  ctx: T.TljCtx = T.makeCtx(2, -2);
  hands: number[][] = [];
  bottom: number[] = [];
  phase = 'declare';
  turn = 0;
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
  winnerTeam = -1;
  handWinners: number[] = [];
  result: Record<string, unknown> = {};
  targetLv = 14;
  matchOver = false;
  matchWinner = -1;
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

  setup(_players: number[], gameRules: Record<string, unknown>, rn: number): void {
    this.rules = { ...gameRules };
    this.roundNo = Math.max(rn, 1);
    this.throwOn = String(this.rules.throw ?? 'on') === 'on';
    this.bottomRule = String(this.rules.bottom ?? 'size');
    const me = String(this.rules.match_end ?? 'A');
    this.targetLv = me === '6' ? 6 : me === '10' ? 10 : 14;
    const carry = this.rules._carry as
      | { levels?: number[]; dealer?: number; rounds?: number; over?: boolean }
      | undefined;
    if (carry && typeof carry === 'object' && carry.levels && !carry.over) {
      this.levels = [Number(carry.levels[0]), Number(carry.levels[1])];
      this.dealer = Number(carry.dealer ?? -1);
      this.matchRounds = Number(carry.rounds ?? 0);
    } else {
      this.levels = [2, 2];
      this.dealer = -1;
      this.matchRounds = 0;
    }
    this.matchOver = false;
    this.matchWinner = -1;
    this.matchWinners = [];
    this.nextDealer = -1;
    this._dealHand();
  }

  private _dealHand(): void {
    this.level = this.dealer >= 0 ? this.levels[this.dealer % 2] : this.levels[0];
    const deck: number[] = [];
    for (let i = 0; i < 108; i++) deck.push(i);
    shuffle(deck);
    this.hands = [[], [], [], []];
    for (let i = 0; i < 100; i++) this.hands[i % 4].push(deck[i]);
    this.bottom = deck.slice(100, 108);
    this.trump = -2;
    this.ctx = T.makeCtx(this.level, -2);
    this.phase = 'declare';
    this.decl = {};
    this.declPasses = 0;
    this.turn = this.dealer >= 0 ? this.dealer : (this.roundNo - 1) % 4;
    this.trick = [];
    this.bestSeat = -1;
    this.bestVal = [-1, -1];
    this.lastTrick = [];
    this.lastWinner = -1;
    this.points = 0;
    this.allPoints = 0;
    this.playedCount = 0;
    this.tricksDone = 0;
    this.winnerTeam = -1;
    this.handWinners = [];
    this.result = {};
    this.noTrump = [false, false, false, false];
    this.voidSuits = [
      [false, false, false, false],
      [false, false, false, false],
      [false, false, false, false],
      [false, false, false, false],
    ];
    this.callout = null;
    if (this.dealer >= 0) {
      this.event = `第${this.matchRounds + 1}副，${this._lbl(this.dealer)}坐庄，打${T.rankText(this.level)}。可以亮${T.rankText(this.level)}定主`;
    } else {
      this.event = `新的一场，从${T.rankText(this.level)}打起（目标打过${T.rankText(this.targetLv)}）。亮${T.rankText(this.level)}定主，第一副亮主的人坐庄`;
    }
    this._advanceDeclare();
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
    return this.phase === 'declare' ? 0.7 : 0.9;
  }

  attackersTeam(): number {
    return this.dealer < 0 ? -1 : 1 - (this.dealer % 2);
  }

  declareOptions(seat: number): DeclareOpt[] {
    const out: DeclareOpt[] = [];
    if (this.phase !== 'declare' || seat !== this.turn || seat < 0) return out;
    if (this.decl.seat !== undefined && this.decl.seat === seat) return out;
    const cur = this.decl.str ?? 0;
    const cnt = new Map<number, number>();
    for (const c of this.hands[seat]) {
      const f = c % 54;
      cnt.set(f, (cnt.get(f) ?? 0) + 1);
    }
    const lt = T.rankText(this.level);
    for (let s = 0; s < 4; s++) {
      const k = cnt.get((this.level - 2) * 4 + s) ?? 0;
      if (k >= 1 && cur < 1) out.push({ suit: s, str: 1, label: `亮 ${T.SUITS[s]}${T.SUIT_NAMES[s]}${lt}` });
      if (k >= 2 && cur < 2) out.push({ suit: s, str: 2, label: `亮一对 ${T.SUITS[s]}${T.SUIT_NAMES[s]}${lt}` });
    }
    if ((cnt.get(52) ?? 0) >= 2 && cur < 3) {
      out.push({ suit: -1, str: 3, label: '一对小王·无主' });
    }
    if ((cnt.get(53) ?? 0) >= 2 && cur < 4) {
      out.push({ suit: -1, str: 4, label: '一对大王·无主' });
    }
    return out;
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
        if (c % 54 < 52 && T.rank(c) !== this.level) {
          s = T.suit(c);
          break;
        }
      }
      this.trump = s;
      if (this.dealer < 0) this.dealer = (this.roundNo - 1) % 4;
      msg = `没有人亮主，翻底牌定主：${T.trumpText(this.trump)}`;
    } else {
      this.trump = this.decl.suit!;
      if (this.dealer < 0) this.dealer = this.decl.seat!;
      msg = `${this._lbl(this.decl.seat!)}亮主成功，主牌：${T.trumpText(this.trump)}`;
    }
    this.level = this.levels[this.dealer % 2];
    this.ctx = T.makeCtx(this.level, this.trump);
    this.hands[this.dealer] = [...this.hands[this.dealer], ...this.bottom];
    this.bottom = [];
    this.phase = 'bury';
    this.turn = this.dealer;
    this.event = `${msg}，${this._lbl(this.dealer)}坐庄，请庄家扣底`;
  }

  private _applyBury(seat: number, raw: unknown): string {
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
    this.event = `庄家扣底完成，${this._lbl(this.dealer)}先出牌`;
    return '';
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.isOver()) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一副';
      if (this.nextDealer >= 0) this.dealer = this.nextDealer;
      this._dealHand();
      return '';
    }
    if (seat !== this.turn) return '还没轮到你';
    if (this.phase === 'declare') {
      if (t !== 'declare') return '现在是亮主阶段';
      return this._applyDeclare(seat, a);
    }
    if (this.phase === 'bury') {
      if (t !== 'bury') return '请先扣底（选8张牌）';
      return this._applyBury(seat, a.cards);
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
    this.trick.push([seat, T.sortDisplay(cards, this.ctx)]);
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
      if (!T.sameSuit(cards, this.ctx)) return '首家出的牌必须是同一花色（或都是主牌）';
      const d = T.decompose(cards, this.ctx);
      let forced: number[] = [];
      if (T.nComponents(d) > 1) {
        if (!this.throwOn) return '本房间不允许甩牌，请出单张、对子或拖拉机';
        const others: number[][] = [];
        for (let s = 0; s < 4; s++) {
          if (s !== seat) others.push(this.hands[s]);
        }
        forced = T.throwFail(cards, others, this.ctx);
      }
      let desc = T.describe(cards, this.ctx);
      if (forced.length > 0) {
        cards = forced;
        desc = `甩牌失败，只能出${T.describe(cards, this.ctx)}`;
        this._emitCallout('alert', seat, `❌ ${this._lbl(seat)} 甩牌失败！改出${T.describe(cards, this.ctx)}`);
      }
      this._put(seat, cards);
      this.bestSeat = seat;
      this.bestVal = T.playValue(cards, cards, this.ctx);
      const leadEff = T.eff(cards[0], this.ctx);
      if (forced.length === 0 && leadEff === T.TRUMP) {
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
      const err = T.checkFollow(this.hands[seat], cards, lead, this.ctx);
      if (err !== '') return err;
      this._put(seat, cards);
      const v = T.playValue(cards, lead, this.ctx);
      const ls = T.eff(lead[0], this.ctx);
      const hasOff = cards.some((c) => T.eff(c, this.ctx) !== ls);
      if (hasOff && ls === T.TRUMP && !this.noTrump[seat]) {
        this.noTrump[seat] = true;
        revealNote = `${this._lbl(seat)} 没主了！`;
      } else if (hasOff && ls >= 0 && ls < 4 && !this.voidSuits[seat][ls]) {
        this.voidSuits[seat][ls] = true;
        revealNote = `${this._lbl(seat)} 断${T.SUITS[ls]}了！`;
      }
      const prevWasTrump = this.bestVal[0] === T.TRUMP;
      if (T.better(v, this.bestVal)) {
        this.bestSeat = seat;
        this.bestVal = v;
        if (v[0] === T.TRUMP && ls !== T.TRUMP) {
          const killTxt = prevWasTrump ? '超毙（盖毙）' : '主杀（毙牌）';
          this.event = `${this._lbl(seat)} ${killTxt}${revealNote ? ' · ' + revealNote : ''}`;
          this._emitCallout('bomb', seat, `💥 ${this._lbl(seat)} ${killTxt}！`);
        } else {
          this.event = `${this._lbl(seat)} 管上了${revealNote ? '（' + revealNote + '）' : ''}`;
          if (revealNote) {
            this._emitCallout(ls === T.TRUMP ? 'alert' : 'info', seat, (ls === T.TRUMP ? '🚨 ' : '📢 ') + revealNote);
          }
        }
      } else {
        this.event = `${this._lbl(seat)} 跟牌${revealNote ? '（' + revealNote + '）' : ''}`;
        if (revealNote) {
          this._emitCallout(ls === T.TRUMP ? 'alert' : 'info', seat, (ls === T.TRUMP ? '🚨 ' : '📢 ') + revealNote);
        }
      }
    }
    if (this.trick.length >= 4) {
      this._endTrick(revealNote);
    } else {
      this.turn = (this.turn + 1) % 4;
    }
    return '';
  }

  private _endTrick(revealNote = ''): void {
    let pts = 0;
    for (const p of this.trick) pts += T.sumPoints(p[1]);
    this.allPoints += pts;
    const att = this.attackersTeam();
    const lead = this.trick[0][1];
    if (this.bestSeat % 2 === att) this.points += pts;
    this.lastTrick = this.trick.map(([s, cs]) => [s, [...cs]]);
    this.lastWinner = this.bestSeat;
    this.tricksDone++;
    this.trick = [];
    this.turn = this.bestSeat;
    this.event = `${this._lbl(this.bestSeat)} 这一轮最大`;
    if (pts > 0) {
      this.event += `，${this.bestSeat % 2 === att ? '闲家' : '庄家方'}得${pts}分`;
    }
    if (revealNote) {
      this.event += `（${revealNote}）`;
    }
    if (this.hands[0].length === 0) {
      this._finish(lead);
    }
  }

  private _finish(lead: number[]): void {
    const att = this.attackersTeam();
    const dt = this.dealer % 2;
    const bp = T.sumPoints(this.bottom);
    let mult = 0;
    let bonus = 0;
    if (this.lastWinner % 2 === att && bp > 0) {
      mult = this.bottomRule === '2' ? 2 : 2 * T.maxComponentSize(T.decompose(lead, this.ctx));
      bonus = bp * mult;
      this.points += bonus;
    }
    const keep = this.points < 80;
    let up = 0;
    if (keep) {
      this.winnerTeam = dt;
      if (this.points === 0) up = 3;
      else if (this.points < 40) up = 2;
      else up = 1;
      this.nextDealer = (this.dealer + 2) % 4;
    } else {
      this.winnerTeam = att;
      up = Math.floor((this.points - 80) / 40);
      this.nextDealer = (this.dealer + 1) % 4;
    }
    const old: [number, number] = [this.levels[0], this.levels[1]];
    this.levels[this.winnerTeam] += up;
    this.handWinners = [this.winnerTeam, this.winnerTeam + 2];
    this.matchRounds++;
    if (this.levels[this.winnerTeam] > this.targetLv) {
      this.matchOver = true;
      this.matchWinner = this.winnerTeam;
      this.matchWinners = [this.winnerTeam, this.winnerTeam + 2];
      this.phase = 'done';
      this.turn = -1;
    } else {
      this.phase = 'round_end';
      this.turn = 0;
    }
    const who = `座位${this.winnerTeam + 1}、${this.winnerTeam + 3}`;
    let txt = `闲家共得${this.points}分`;
    if (bonus > 0) {
      txt += `（抠底：底牌${bp}分×${mult}）`;
    } else if (this.lastWinner % 2 !== att && bp > 0) {
      txt += `（底牌${bp}分，庄家方守住了）`;
    }
    if (keep) {
      txt += `。庄家方（${who}）守庄，升${up}级`;
    } else if (up > 0) {
      txt += `。闲家（${who}）上台，升${up}级`;
    } else {
      txt += `。闲家（${who}）上台`;
    }
    txt += `，现在：座位1、3打${T.levelText(this.levels[0])}，座位2、4打${T.levelText(this.levels[1])}`;
    if (this.matchOver) txt += `。🎉 ${who}打过${T.rankText(this.targetLv)}，赢得整场比赛！`;
    this.event = txt;
    this.result = {
      points: this.points,
      bottom_points: bp,
      mult,
      bonus,
      keep,
      up,
      old_levels: old,
      levels: [...this.levels],
      next_dealer: this.nextDealer,
      next_level: this.levels[this.nextDealer % 2],
    };
  }

  winners(): number[] {
    return this.matchOver ? [...this.matchWinners] : [...this.handWinners];
  }

  roundScores(): number[] {
    const w = this.matchOver ? this.matchWinners : this.handWinners;
    return [0, 1, 2, 3].map((s) => (w.length === 0 ? 0 : w.includes(s) ? 1 : -1));
  }

  carryOut(): Record<string, unknown> {
    return {
      levels: [...this.levels],
      dealer: this.nextDealer,
      rounds: this.matchRounds,
      over: this.matchOver,
    };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(viewer: number): Record<string, unknown> {
    const counts = [0, 1, 2, 3].map((s) => this.hands[s].length);
    let shownTrump = this.trump;
    if (this.phase === 'declare') {
      shownTrump = this.decl.seat !== undefined ? (this.decl.suit ?? -2) : -2;
    }
    const vctx = this.phase !== 'declare' ? this.ctx : T.makeCtx(this.level, shownTrump);
    const my = viewer >= 0 && viewer < 4 ? T.sortDisplay(this.hands[viewer], vctx) : [];
    const showBottom =
      this.isOver() || this.phase === 'round_end' || (viewer === this.dealer && this.phase === 'play')
        ? T.sortDisplay(this.bottom, vctx)
        : [];
    const nextLv = this.nextDealer >= 0 ? this.levels[this.nextDealer % 2] : this.level;
    let followHint = '';
    if (this.phase === 'play' && viewer >= 0 && viewer < 4 && viewer === this.turn) {
      if (this.trick.length === 0) {
        followHint = '你是首家：可出单张、对子、拖拉机或甩同花色牌（出主牌为吊主）';
      } else {
        const lead = this.trick[0][1];
        const ls = T.eff(lead[0], this.ctx);
        const sName = this._suitName(ls);
        const hs = T.suitCards(this.hands[viewer], ls, this.ctx);
        if (hs.length >= lead.length) {
          const ld = T.decompose(lead, this.ctx);
          const needShape = ld.tractors.length > 0 ? '（有拖拉机必跟拖拉机）' : ld.pairs.length > 0 ? '（有对必跟对）' : '';
          followHint =
            ls === T.TRUMP
              ? `有人吊主！请跟出 ${lead.length} 张主牌${needShape}`
              : `请跟出 ${lead.length} 张${sName}${needShape}`;
        } else if (hs.length > 0) {
          followHint = `${sName}不足 ${lead.length} 张：必须先出完这 ${hs.length} 张${sName}，其余可垫牌`;
        } else if (ls === T.TRUMP) {
          followHint = `⚠️ 你已没主！请任选 ${lead.length} 张副牌垫牌`;
        } else {
          followHint = `你已断${sName}！可出 ${lead.length} 张主牌主杀（需压过当前最大牌），或任选牌垫牌`;
        }
      }
    }
    return {
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      current_seat: this.currentSeat(),
      level: this.level,
      next_level: nextLv,
      target_lv: this.targetLv,
      levels: [...this.levels],
      dealer: this.dealer,
      trump: shownTrump,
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
      attackers: this.attackersTeam(),
      tricks_done: this.tricksDone,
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

  private _support(seat: number, o: DeclareOpt): number {
    const s = o.suit;
    let n = 0;
    for (const ci of this.hands[seat]) {
      const f = ci % 54;
      const r = T.rank(ci);
      if (s >= 0) {
        if (f >= 52 || r === this.level || T.suit(ci) === s) n++;
      } else {
        if (f >= 52 || r === this.level) n += 2;
      }
    }
    return n + (o.str - 1);
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.phase === 'declare') {
      const opts = this.declareOptions(seat);
      if (
        opts.length === 0 ||
        (this.decl.seat !== undefined && this.decl.seat % 2 === seat % 2)
      ) {
        return { type: 'declare', pass: true };
      }
      let best = opts[0];
      let bs = -1;
      for (const o of opts) {
        const v = this._support(seat, o);
        if (v > bs) {
          bs = v;
          best = o;
        }
      }
      const need = this.decl.seat === undefined ? 10 : 12;
      if (bs >= need) return { type: 'declare', suit: best.suit, str: best.str };
      return { type: 'declare', pass: true };
    }
    if (this.phase === 'bury') {
      return { type: 'bury', cards: T.burySuggest(this.hands[seat], this.ctx) };
    }
    const h = this.hands[seat];
    if (this.trick.length === 0) {
      return { type: 'play', cards: T.leadSuggest(h, this.ctx) };
    }
    const lead = this.trick[0][1];
    const n = lead.length;
    if (this.bestSeat % 2 === seat % 2) {
      return { type: 'play', cards: T.followPlay(h, lead, this.ctx, 'feed') };
    }
    const s = T.eff(lead[0], this.ctx);
    const hs = T.suitCards(h, s, this.ctx);
    if (hs.length >= n) {
      const hi = T.buildFollow(hs, lead, this.ctx, 'high');
      if (T.better(T.playValue(hi, lead, this.ctx), this.bestVal)) {
        return { type: 'play', cards: hi };
      }
      return { type: 'play', cards: T.buildFollow(hs, lead, this.ctx, 'low') };
    }
    if (hs.length === 0) {
      const tr = T.suitCards(h, T.TRUMP, this.ctx);
      let pts = 0;
      for (const p of this.trick) pts += T.sumPoints(p[1]);
      if (tr.length >= n && (pts > 0 || n >= 2 || Math.random() < 0.35)) {
        for (const mode of ['low', 'high']) {
          const r = T.buildFollow(tr, lead, this.ctx, mode);
          if (T.better(T.playValue(r, lead, this.ctx), this.bestVal)) {
            return { type: 'play', cards: r };
          }
        }
      }
    }
    return { type: 'play', cards: T.followPlay(h, lead, this.ctx, 'low') };
  }
}
