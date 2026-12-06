import type { GameLogic } from '../../types.ts';
import { randInt, randIntRange, shuffle } from '../utils.ts';
import * as R from './DdzRules.ts';

export class DoudizhuLogic implements GameLogic {
  rules: Record<string, string> = {};
  n = 3;
  decks = 1;
  roundNo = 1;
  hands: number[][] = [];
  bottom: number[] = [];
  phase = 'bid';
  turn = 0;
  startSeat = 0;
  redeals = 0;
  says: string[] = [];
  bidMode = 'score';
  bidCount = 0;
  bidBest = 0;
  bidBestSeat = -1;
  robCaller = -1;
  robHolder = -1;
  robs = 0;
  declined: number[] = [];
  robQueue: number[] = [];
  robFinalDone = false;
  useMing = false;
  shown: boolean[] = [];
  mingDone: boolean[] = [];
  mingCount = 0;
  mingMult = 1;
  useDouble = false;
  doubles: number[] = [];
  doubleQueue: number[] = [];
  counterOn = true;
  counterRobOn = true;
  provisionalLandlord = -1;
  counterQueue: number[] = [];
  counterRobs = 0;
  counterBonus: number[] = [];
  counterPendingMsg = '';
  landlord = -1;
  laizi = 0;
  lastPlay: { seat: number; cards: number[]; pattern: R.DdzPattern } | null = null;
  passes = 0;
  table: Array<{ kind?: string; cards?: number[]; desc?: string }> = [];
  bombs = 0;
  plays: number[] = [];
  playedCards = 0;
  playedRank: number[] = [];
  winner = -1;
  handWinners: number[] = [];
  spring = '';
  scores: number[] = [];
  matchScores: number[] = [];
  matchLen = 3;
  matchRound = 1;
  matchOver = false;
  finalMult = 1;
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

  setup(_players: number[], gameRules: Record<string, string>, rn: number): void {
    this.rules = { ...gameRules };
    this.n = String(this.rules.players ?? '3') === '4' ? 4 : 3;
    this.decks = this.n === 4 ? 2 : 1;
    const defLen = 8;
    const ml = Number(this.rules.match_len ?? defLen);
    this.matchLen = Number.isFinite(ml) && ml >= 1 ? Math.min(99, Math.trunc(ml)) : defLen;
    this.matchRound = 1;
    this.matchOver = false;
    this.matchScores = this._filled(0);
    this.handWinners = [];
    this.bidMode = String(this.rules.bidmode ?? 'score') === 'rob' ? 'rob' : 'score';
    this.useMing = String(this.rules.mingpai ?? 'off') === 'on';
    this.useDouble = String(this.rules.double ?? 'off') === 'on';
    this.counterOn = String(this.rules.counter ?? 'on') === 'on';
    this.counterRobOn = String(this.rules.counter_rob ?? 'on') !== 'off';
    this.roundNo = Math.max(rn, 1);
    this.startSeat = (this.roundNo - 1) % this.n;
    this.redeals = 0;
    this._deal();
    if (this.phase === 'ming') {
      this.event = `第1/${this.matchLen}盘发牌完成，请选择是否明牌开始`;
    } else {
      this.event = `第1/${this.matchLen}盘发牌完成，${this._lbl(this.startSeat)}开始叫地主`;
    }
  }

  private _lbl(s: number): string {
    return `座位${s + 1}`;
  }

  private _filled<T>(v: T): T[] {
    return Array.from({ length: this.n }, () => v);
  }

  private _clumpedDeck(): number[] {
    const groups: number[][] = [];
    for (let r = 0; r < 13; r++) {
      const g: number[] = [];
      for (let d = 0; d < this.decks; d++) {
        for (let k = 0; k < 4; k++) {
          g.push(d * 54 + r * 4 + k);
        }
      }
      shuffle(g);
      groups.push(g);
    }
    const jg: number[] = [];
    for (let d = 0; d < this.decks; d++) {
      jg.push(d * 54 + 52);
      jg.push(d * 54 + 53);
    }
    groups.push(jg);
    shuffle(groups);
    const deck: number[] = [];
    for (const g of groups) deck.push(...g);
    for (let i = 0; i < 14 * this.decks; i++) {
      const a = randInt(deck.length);
      const b = randInt(deck.length);
      const tmp = deck[a];
      deck[a] = deck[b];
      deck[b] = tmp;
    }
    const cut = randInt(deck.length);
    return [...deck.slice(cut), ...deck.slice(0, cut)];
  }

  private _deal(): void {
    this.hands = Array.from({ length: this.n }, () => []);
    const total = 54 * this.decks;
    const per = this.n === 3 ? 17 : 25;
    let deck: number[] = [];
    if (String(this.rules.deal ?? 'shuffle') === 'noshuffle') {
      deck = this._clumpedDeck();
      let idx = 0;
      const packs = this.n === 3 ? [3, 3, 3, 3, 3, 2] : [5, 5, 5, 5, 5];
      for (const pk of packs) {
        for (let k = 0; k < this.n; k++) {
          const s = (this.startSeat + k) % this.n;
          for (let j = 0; j < pk; j++) {
            this.hands[s].push(deck[idx++]);
          }
        }
      }
    } else {
      for (let i = 0; i < total; i++) deck.push(i);
      shuffle(deck);
      for (let i = 0; i < per * this.n; i++) {
        this.hands[i % this.n].push(deck[i]);
      }
    }
    this.bottom = deck.slice(per * this.n, total);
    for (let s = 0; s < this.n; s++) {
      this.hands[s] = R.sortHand(this.hands[s]);
    }
    this.says = this._filled('');
    this.bidCount = 0;
    this.bidBest = 0;
    this.bidBestSeat = -1;
    this.robCaller = -1;
    this.robHolder = -1;
    this.robs = 0;
    this.declined = [];
    this.robQueue = [];
    this.robFinalDone = false;
    this.shown = this._filled(false);
    this.mingDone = this._filled(!this.useMing);
    this.mingCount = 0;
    this.mingMult = 1;
    this.doubles = this._filled(1);
    this.doubleQueue = [];
    this.provisionalLandlord = -1;
    this.counterQueue = [];
    this.counterRobs = 0;
    this.counterBonus = this._filled(0);
    this.counterPendingMsg = '';
    this.landlord = -1;
    this.laizi = 0;
    this.lastPlay = null;
    this.passes = 0;
    this._clearTable();
    this.bombs = 0;
    this.plays = this._filled(0);
    this.playedCards = 0;
    this.playedRank = Array(18).fill(0);
    this.winner = -1;
    this.spring = '';
    this.scores = this._filled(0);
    this.finalMult = 1;
    this.callout = null;
    this.phase = this.useMing ? 'ming' : 'bid';
    this.turn = this.startSeat;
  }

  private _clearTable(): void {
    this.table = Array.from({ length: this.n }, () => ({}));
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
    if (this.phase === 'round_end') return 1.1;
    return this.phase === 'play' ? 1.0 : 0.8;
  }

  private _cap(): number {
    const c = String(this.rules.cap ?? 'none');
    if (c === 'none' || !/^\d+$/.test(c)) return 0;
    return Number(c);
  }

  private _globalMult(): number {
    let m = 1;
    for (let i = 0; i < this.bombs; i++) m *= 2;
    if (this.spring !== '') m *= 2;
    for (let i = 0; i < this.robs; i++) m *= 2;
    m *= this.mingMult;
    return m;
  }

  private _farmerMult(f: number): number {
    const dl = this.landlord >= 0 ? this.doubles[this.landlord] : 1;
    let m = this._globalMult() * this.doubles[f] * dl;
    const cap = this._cap();
    if (cap > 0) m = Math.min(m, cap);
    return m;
  }

  multiplier(): number {
    return this._globalMult();
  }

  private _myMult(v: number): number {
    if (this.landlord < 0 || v < 0 || v >= this.n) return this._globalMult();
    if (v === this.landlord) {
      let t = 0;
      for (let s = 0; s < this.n; s++) {
        if (s !== this.landlord) t += this._farmerMult(s);
      }
      return t;
    }
    return this._farmerMult(v);
  }

  private _nextCounterRobFee(): number {
    return 3 * Math.max(1, this.bidBest) * (1 << this.counterRobs);
  }

  private _buildCounterQueue(holder: number): number[] {
    const q: number[] = [];
    for (let k = 1; k < this.n; k++) {
      q.push((holder + k) % this.n);
    }
    return q;
  }

  private _enterCounterOrFinish(msg: string): void {
    if (!this.counterRobOn || this.n < 2) {
      this._finishBidding(msg);
      return;
    }
    this.provisionalLandlord = this.bidBestSeat;
    this.counterPendingMsg = msg;
    this.counterQueue = this._buildCounterQueue(this.provisionalLandlord);
    this.phase = 'counter_rob';
    this.turn = this.counterQueue[0];
    for (let s = 0; s < this.n; s++) {
      this.says[s] = s === this.provisionalLandlord ? '暂定地主' : '';
    }
    const fee = this._nextCounterRobFee();
    this.event = `${this._lbl(this.provisionalLandlord)} 暂夺地主！进入高代价反抢地主环节（×4倍·赔${fee}分）`;
    this._emitCallout(
      'alert',
      this.provisionalLandlord,
      `⚔️ ${this._lbl(this.provisionalLandlord)} 暂定地主！其余玩家可高代价反抢地主`,
    );
  }

  private _finishBidding(msg: string): void {
    this.provisionalLandlord = -1;
    this.counterQueue = [];
    this.event = msg;
    this.landlord = this.bidBestSeat;
    this.hands[this.landlord] = R.sortHand([...this.hands[this.landlord], ...this.bottom]);
    if (String(this.rules.laizi ?? 'off') === 'on' && this.decks === 1) {
      this.laizi = randIntRange(3, 15);
      this.event += `，本局癞子是 ${R.rankText(this.laizi)}`;
    }
    for (let s = 0; s < this.n; s++) this.says[s] = '';
    if (this.useMing && !this.shown[this.landlord]) {
      this.phase = 'lming';
      this.turn = this.landlord;
      this.event += '，地主可以选择明牌';
    } else {
      this._afterLming();
    }
  }

  private _afterLming(): void {
    if (this.useDouble) {
      this.phase = 'double';
      this.doubleQueue = [];
      for (let k = 1; k < this.n; k++) {
        this.doubleQueue.push((this.landlord + k) % this.n);
      }
      this.doubleQueue.push(this.landlord);
      this.turn = this.doubleQueue.shift()!;
      this.event += '，请选择是否加倍';
    } else {
      this._startPlay();
      this.event += '，地主先出牌';
    }
  }

  private _startPlay(): void {
    this.phase = 'play';
    this.turn = this.landlord;
    this.lastPlay = null;
    this.passes = 0;
    this._clearTable();
    for (let s = 0; s < this.n; s++) this.says[s] = '';
  }

  private _noLandlord(): void {
    this.redeals++;
    if (this.redeals >= 3) {
      this.bidBest = 1;
      this.bidBestSeat = this.startSeat;
      this.robs = 0;
      this._finishBidding(`连续三次没人叫，${this._lbl(this.startSeat)} 当地主（1分）`);
      return;
    }
    this.startSeat = (this.startSeat + 1) % this.n;
    this._deal();
    if (this.phase === 'ming') {
      this.event = '没人叫地主，重新发牌，请选择是否明牌开始';
    } else {
      this.event = `没人叫地主，重新发牌，${this._lbl(this.startSeat)}先叫`;
    }
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.isOver()) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一盘';
      this.matchRound += 1;
      this.startSeat = (this.startSeat + 1) % this.n;
      this.redeals = 0;
      this._deal();
      if ((this.phase as string) === 'ming') {
        this.event = `第${this.matchRound}/${this.matchLen}盘发牌完成，请选择是否明牌开始`;
      } else {
        this.event = `第${this.matchRound}/${this.matchLen}盘发牌完成，${this._lbl(this.startSeat)}开始叫地主`;
      }
      return '';
    }
    if (seat !== this.turn) return '还没轮到你';
    if (this.phase === 'ming' || this.phase === 'lming') {
      if (t !== 'ming') return '请先选择是否明牌';
      return this._applyMing(seat, Boolean(a.yes));
    }
    if (this.phase === 'bid') {
      if (this.bidMode === 'rob') {
        if (t !== 'rob') return '现在是叫地主/抢地主阶段';
        return this._applyRob(seat, Boolean(a.yes));
      }
      if (t !== 'bid') return '现在是叫地主阶段';
      return this._applyBid(seat, Number(a.score ?? 0));
    }
    if (this.phase === 'counter_rob') {
      if (t !== 'counter_rob') return '现在是反抢地主阶段';
      return this._applyCounterRob(seat, Boolean(a.yes));
    }
    if (this.phase === 'double') {
      if (t !== 'double') return '请先选择是否加倍';
      return this._applyDouble(seat, Number(a.x ?? 1));
    }
    if (this.phase === 'play') {
      if (t === 'pass') return this._applyPass(seat);
      if (t === 'play') return this._applyPlay(seat, a.cards);
    }
    return '无效操作';
  }

  private _applyMing(seat: number, yes: boolean): string {
    if (this.phase === 'lming') {
      if (yes) {
        this.shown[seat] = true;
        this.mingMult = Math.max(this.mingMult, 2);
        this.event = `${this._lbl(seat)}（地主）明牌了`;
        this._emitCallout('info', seat, `👁️ ${this._lbl(seat)}（地主）明牌！倍数×2`);
      } else {
        this.event = `${this._lbl(seat)}（地主）不明牌`;
      }
      this._afterLming();
      return '';
    }
    this.mingDone[seat] = true;
    if (yes) {
      this.shown[seat] = true;
      this.mingMult = Math.max(this.mingMult, 5);
      this.says[seat] = '明牌';
      this.event = `${this._lbl(seat)} 明牌开始，倍数×5`;
      this._emitCallout('info', seat, `👁️ ${this._lbl(seat)} 明牌开始！倍数×5`);
    } else {
      this.event = `${this._lbl(seat)} 不明牌`;
    }
    this.mingCount++;
    if (this.mingCount >= this.n) {
      this.phase = 'bid';
      this.turn = this.startSeat;
      for (let s = 0; s < this.n; s++) this.says[s] = '';
      this.event += `，${this._lbl(this.startSeat)}开始叫地主`;
    } else {
      this.turn = (this.turn + 1) % this.n;
    }
    return '';
  }

  private _applyBid(seat: number, sc: number): string {
    if (sc !== 0 && (sc <= this.bidBest || sc > 3)) {
      return '叫分必须比当前更高（1~3分）';
    }
    this.bidCount++;
    if (sc > 0) {
      this.bidBest = sc;
      this.bidBestSeat = seat;
      this.says[seat] = `${sc}分`;
      this.event = `${this._lbl(seat)} 叫 ${sc} 分`;
    } else {
      this.says[seat] = '不叫';
      this.event = `${this._lbl(seat)} 不叫`;
    }
    if (sc === 3 || this.bidCount >= this.n) {
      if (this.bidBestSeat === -1) {
        this._noLandlord();
        return '';
      }
      this._enterCounterOrFinish(`${this._lbl(this.bidBestSeat)} 当地主（${this.bidBest}分）`);
      return '';
    }
    this.turn = (this.turn + 1) % this.n;
    return '';
  }

  private _applyRob(seat: number, yes: boolean): string {
    if (this.robCaller === -1) {
      if (yes) {
        this.robCaller = seat;
        this.robHolder = seat;
        this.says[seat] = '叫地主';
        this.event = `${this._lbl(seat)} 叫地主`;
        this.robQueue = [];
        for (let k = 1; k < this.n; k++) {
          const s2 = (seat + k) % this.n;
          if (!this.declined.includes(s2)) this.robQueue.push(s2);
        }
      } else {
        this.declined.push(seat);
        this.says[seat] = '不叫';
        this.event = `${this._lbl(seat)} 不叫`;
        if (this.declined.length >= this.n) {
          this._noLandlord();
          return '';
        }
        this.turn = (seat + 1) % this.n;
        return '';
      }
    } else {
      if (yes) {
        this.robHolder = seat;
        this.robs++;
        this.says[seat] = '抢地主';
        this.event = `${this._lbl(seat)} 抢地主，倍数×2`;
      } else {
        this.says[seat] = '不抢';
        this.event = `${this._lbl(seat)} 不抢`;
      }
    }
    if (this.robQueue.length > 0) {
      this.turn = this.robQueue.shift()!;
      return '';
    }
    if (this.robs > 0 && !this.robFinalDone && this.robHolder !== this.robCaller) {
      this.robFinalDone = true;
      this.turn = this.robCaller;
      return '';
    }
    this.bidBest = 1;
    this.bidBestSeat = this.robHolder;
    const extra = this.robs > 0 ? `（抢了${this.robs}次，×${1 << this.robs}）` : '';
    this._enterCounterOrFinish(`${this._lbl(this.robHolder)} 当地主${extra}`);
    return '';
  }

  private _applyCounterRob(seat: number, yes: boolean): string {
    this.counterQueue.shift();
    if (!yes) {
      this.says[seat] = '不反抢';
      this.event = `${this._lbl(seat)} 放弃反抢地主`;
      if (this.counterQueue.length === 0) {
        this._finishBidding(this.counterPendingMsg);
      } else {
        this.turn = this.counterQueue[0];
      }
      return '';
    }
    const fee = this._nextCounterRobFee();
    const prev = this.provisionalLandlord;
    this.counterBonus[seat] -= fee;
    this.counterBonus[prev] += fee;
    this.robs += 2;
    this.counterRobs += 1;
    this.provisionalLandlord = seat;
    this.bidBestSeat = seat;
    this.robHolder = seat;
    this.says[seat] = `⚡反抢(-${fee}分)`;
    this.says[prev] = `让位(+${fee}分)`;
    this.counterPendingMsg = `${this._lbl(seat)} 反抢坐定地主（公共倍数×${this._globalMult()}）`;
    this.event = `${this._lbl(seat)} 赔付 ${fee} 分反抢地主成功，公共倍数×4！`;
    this._emitCallout(
      'bomb',
      seat,
      `⚡ ${this._lbl(seat)} 高价反抢地主！倍数×4（赔${this._lbl(prev)} ${fee}分）`,
    );
    if (this.counterRobs >= 2) {
      this._finishBidding(this.counterPendingMsg);
    } else {
      this.counterQueue = this._buildCounterQueue(seat);
      this.turn = this.counterQueue[0];
    }
    return '';
  }

  private _applyDouble(seat: number, x: number): string {
    if (x !== 1 && x !== 2 && !(x === 4 && seat === this.landlord)) {
      return '无效的加倍选择';
    }
    this.doubles[seat] = x;
    const txt = x === 1 ? '不加倍' : x === 2 ? '加倍' : '超级加倍';
    this.says[seat] = txt;
    this.event = `${this._lbl(seat)} ${txt}`;
    if (this.doubleQueue.length === 0) {
      this._startPlay();
      this.event += '，地主先出牌';
    } else {
      this.turn = this.doubleQueue.shift()!;
    }
    return '';
  }

  private _leadNeeded(seat: number): boolean {
    return this.lastPlay === null || this.lastPlay.seat === seat;
  }

  private _applyPass(seat: number): string {
    if (this._leadNeeded(seat)) return '你是首家，必须出牌';
    this.table[seat] = { kind: 'pass' };
    this.passes++;
    this.event = `${this._lbl(seat)} 不出`;
    this.turn = (this.turn + 1) % this.n;
    if (this.passes >= this.n - 1) {
      this.lastPlay = null;
      this.passes = 0;
    }
    return '';
  }

  private _applyPlay(seat: number, raw: unknown): string {
    if (!Array.isArray(raw) || raw.length === 0) return '请先选牌';
    const cards: number[] = [];
    for (const c of raw) {
      const ci = Math.trunc(Number(c));
      if (cards.includes(ci)) return '选牌有重复';
      if (!this.hands[seat].includes(ci)) return '你没有这张牌';
      cards.push(ci);
    }
    const twoDecks = this.decks === 2;
    const lead = this._leadNeeded(seat);
    const prev = lead ? null : this.lastPlay!.pattern;
    const p = R.choosePattern(cards, this.laizi, prev, twoDecks);
    if (!p) {
      if (R.evaluate(cards, this.laizi, twoDecks).length === 0) {
        return '这不是有效的牌型';
      }
      return '管不上上家的牌';
    }
    if (lead) this._clearTable();
    for (const c of cards) {
      const idx = this.hands[seat].indexOf(c);
      if (idx >= 0) this.hands[seat].splice(idx, 1);
      this.playedRank[R.cardRank(c)]++;
    }
    this.playedCards += cards.length;
    this.plays[seat]++;
    const isBombPlay = R.isBomb(p);
    if (isBombPlay) this.bombs++;
    const desc = R.describe(p, twoDecks);
    this.table[seat] = { kind: 'play', cards: R.sortHand(cards), desc };
    this.lastPlay = { seat, cards, pattern: p };
    this.passes = 0;
    this.event = `${this._lbl(seat)} 出了${desc}`;
    const rem = this.hands[seat].length;
    if (rem === 0) {
      this._finish(seat);
      return '';
    }
    if (rem === 1) this.event += '（报单！剩1张！）';
    else if (rem === 2) this.event += '（报双！剩2张）';

    if (isBombPlay && (rem === 1 || rem === 2)) {
      const btag = p.type === 'rocket' ? '💥 王炸' : '💣 炸弹';
      this._emitCallout('bomb', seat, `${btag}！${this._lbl(seat)} 仅剩 ${rem} 张牌`);
    } else if (rem === 1) {
      this._emitCallout('alert', seat, `🚨 ${this._lbl(seat)} 报单！仅剩 1 张牌`);
    } else if (rem === 2) {
      this._emitCallout('alert', seat, `⚠️ ${this._lbl(seat)} 报双！仅剩 2 张牌`);
    } else if (isBombPlay) {
      this._emitCallout(
        'bomb',
        seat,
        p.type === 'rocket' ? `💥 ${this._lbl(seat)} 王炸！倍数×2` : `💣 ${this._lbl(seat)} 炸弹！倍数×2`,
      );
    }
    this.turn = (this.turn + 1) % this.n;
    return '';
  }

  private _finish(seat: number): void {
    this.winner = seat;
    const landlordWin = seat === this.landlord;
    let farmerPlays = 0;
    for (let s = 0; s < this.n; s++) {
      if (s !== this.landlord) farmerPlays += this.plays[s];
    }
    if (landlordWin && farmerPlays === 0) {
      this.spring = '春天';
    } else if (!landlordWin && this.plays[this.landlord] === 1) {
      this.spring = '反春';
    }
    this.finalMult = this._globalMult();
    let total = 0;
    for (let s = 0; s < this.n; s++) {
      if (s === this.landlord) continue;
      const u = this.bidBest * this._farmerMult(s);
      this.scores[s] = landlordWin ? -u : u;
      total += this.scores[s];
    }
    this.scores[this.landlord] = -total;
    for (let s = 0; s < this.n; s++) {
      this.scores[s] += this.counterBonus[s] ?? 0;
      this.matchScores[s] = (this.matchScores[s] ?? 0) + this.scores[s];
    }
    if (landlordWin) {
      this.handWinners = [this.landlord];
    } else {
      const hw: number[] = [];
      for (let s = 0; s < this.n; s++) {
        if (s !== this.landlord) hw.push(s);
      }
      this.handWinners = hw;
    }
    if (this.matchRound >= this.matchLen) {
      this.matchOver = true;
      this.phase = 'done';
      this.turn = -1;
    } else {
      this.phase = 'round_end';
      this.turn = 0;
    }
    const who = landlordWin ? '地主' : '农民';
    this.event = `第${this.matchRound}/${this.matchLen}盘：${who}获胜！底分${this.bidBest}，公共倍数×${this.finalMult}`;
    if (this.spring !== '') this.event += `（${this.spring}）`;
    if (this.matchOver && this.matchLen > 1) {
      this.event += `｜ 满${this.matchLen}盘整局结算完成！`;
    }
  }

  winners(): number[] {
    if (this.matchOver && this.matchLen > 1) {
      const mx = Math.max(...this.matchScores);
      const mn = Math.min(...this.matchScores);
      if (mx === mn) return [];
      const w: number[] = [];
      for (let s = 0; s < this.n; s++) {
        if (this.matchScores[s] === mx) w.push(s);
      }
      return w;
    }
    return [...this.handWinners];
  }

  roundScores(): number[] {
    return [...this.matchScores];
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(viewer: number): Record<string, unknown> {
    const handDone = this.isOver() || this.phase === 'round_end';
    const counts: number[] = [];
    const open: number[][] = [];
    for (let s = 0; s < this.n; s++) {
      counts.push(this.hands[s].length);
      if (this.shown[s] && !handDone) {
        open.push([...this.hands[s]]);
      } else {
        open.push([]);
      }
    }
    let myHand: number[] = [];
    let hidden = false;
    if (viewer >= 0 && viewer < this.n) {
      if (this.phase === 'ming' && !this.mingDone[viewer]) {
        hidden = true;
      } else {
        myHand = [...this.hands[viewer]];
      }
    }
    const reveal: number[][] = [];
    if (handDone) {
      for (let s = 0; s < this.n; s++) reveal.push([...this.hands[s]]);
    }
    let lead = true;
    let lastPattern: Record<string, unknown> = {};
    if (this.lastPlay) {
      lastPattern = { ...this.lastPlay.pattern };
      lead = this.lastPlay.seat === this.turn;
    }
    const alerts = counts.map((c) => (c > 0 && c <= 2 ? c : 0));
    let dangerWarn = '';
    if (
      !handDone &&
      this.phase === 'play' &&
      viewer >= 0 &&
      viewer < this.n &&
      viewer === this.turn &&
      this.landlord >= 0
    ) {
      let minOpp = 99;
      for (let s = 0; s < this.n; s++) {
        if (s === viewer) continue;
        if (viewer === this.landlord || s === this.landlord) {
          if (counts[s] > 0 && counts[s] < minOpp) minOpp = counts[s];
        }
      }
      if (minOpp <= 2) {
        dangerWarn = `⚠️ 注意：对手仅剩 ${minOpp} 张牌！${minOpp === 1 ? '谨防报单走牌，注意顶大牌' : '注意顶牌拦截'}`;
      }
    }
    return {
      n: this.n,
      decks: this.decks,
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_round: this.matchRound,
      match_len: this.matchLen,
      match_scores: [...this.matchScores],
      current_seat: this.currentSeat(),
      landlord: this.landlord,
      provisional_landlord: this.provisionalLandlord,
      bid_mode: this.bidMode,
      bid_best: this.bidBest,
      rob_caller: this.robCaller,
      robs: this.robs,
      counter_rob: this.counterRobOn,
      counter_robs: this.counterRobs,
      counter_fee: this.phase === 'counter_rob' ? this._nextCounterRobFee() : 0,
      counter_bonus: [...this.counterBonus],
      says: [...this.says],
      doubles: [...this.doubles],
      shown: [...this.shown],
      open,
      laizi: this.laizi,
      bottom: this.landlord >= 0 ? [...this.bottom] : [],
      bottom_count: this.bottom.length,
      counts,
      alerts,
      danger_warn: dangerWarn,
      callout: this.callout,
      my_hand: myHand,
      hand_hidden: hidden,
      reveal,
      table: this.table.map((t) => ({ ...t, cards: t.cards ? [...t.cards] : undefined })),
      lead,
      last_pattern: lastPattern,
      last_seat: this.lastPlay ? this.lastPlay.seat : -1,
      bombs: this.bombs,
      mult: handDone ? this.finalMult : this._globalMult(),
      my_mult: this._myMult(viewer),
      counter_on: this.counterOn,
      played: [...this.playedRank],
      spring: this.spring,
      scores: [...this.scores],
      over: this.isOver(),
      winners: this.winners(),
      hand_winners: [...this.handWinners],
      event: this.event,
    };
  }

  private _strength(h: number[]): number {
    const g = R.groupsOf(h);
    let s = 0;
    for (const [r, cards] of g.entries()) {
      const c = cards.length;
      if (r === 17) s += 4 * c;
      else if (r === 16) s += 3 * c;
      else if (r === 15) s += 2 * c;
      else if (r === 14) s += c;
      if (r < 16 && c >= 4) s += 4 + (c - 4) * 2;
    }
    if (this.decks === 2) s /= 1.6;
    return s;
  }

  timeoutAction(seat: number): Record<string, unknown> {
    const twoDecks = this.decks === 2;
    if (this.phase === 'ming' || this.phase === 'lming') return { type: 'ming', yes: false };
    if (this.phase === 'bid') {
      if (this.bidMode === 'rob') return { type: 'rob', yes: false };
      return { type: 'bid', score: 0 };
    }
    if (this.phase === 'counter_rob') return { type: 'counter_rob', yes: false };
    if (this.phase === 'double') return { type: 'double', x: 1 };
    if (this.phase === 'play') {
      if (this._leadNeeded(seat)) {
        return { type: 'play', cards: R.botLead(this.hands[seat], this.laizi, false, twoDecks) };
      }
      return { type: 'pass' };
    }
    return {};
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    const twoDecks = this.decks === 2;
    const h = this.hands[seat];
    const st = this._strength(h);
    if (this.phase === 'ming') return { type: 'ming', yes: st >= 15.0 };
    if (this.phase === 'lming') return { type: 'ming', yes: st >= 17.0 };
    if (this.phase === 'bid') {
      if (this.bidMode === 'rob') {
        const need = this.robCaller === -1 ? 5.0 : 8.0;
        return { type: 'rob', yes: st >= need };
      }
      let want = 0;
      if (st >= 11.0) want = 3;
      else if (st >= 8.0) want = 2;
      else if (st >= 5.0) want = 1;
      if (want <= this.bidBest) want = 0;
      return { type: 'bid', score: want };
    }
    if (this.phase === 'counter_rob') {
      const need = this.counterRobs === 0 ? 12.5 : 15.5;
      return { type: 'counter_rob', yes: st >= need && Math.random() < 0.72 };
    }
    if (this.phase === 'double') {
      let x = 1;
      if (seat === this.landlord) {
        if (st >= 16.0) x = 4;
        else if (st >= 11.0) x = 2;
      } else if (st >= 8.0) {
        x = 2;
      }
      return { type: 'double', x };
    }
    if (this._leadNeeded(seat)) {
      const nxt = (seat + 1) % this.n;
      const danger = this.hands[nxt].length === 1 && (seat === this.landlord || nxt === this.landlord);
      return { type: 'play', cards: R.botLead(h, this.laizi, danger, twoDecks) };
    }
    const prev = this.lastPlay!.pattern;
    const cands = R.followCandidates(h, this.laizi, prev, twoDecks);
    if (cands.length === 0) return { type: 'pass' };
    for (const c of cands) {
      if (c.length === h.length) return { type: 'play', cards: c };
    }
    const ps = this.lastPlay!.seat;
    const teammate = seat !== this.landlord && ps !== this.landlord;
    if (teammate) return { type: 'pass' };
    const normal: number[][] = [];
    const bombList: number[][] = [];
    for (const c of cands) {
      if (R.isBomb(R.choosePattern(c, this.laizi, prev, twoDecks))) {
        bombList.push(c);
      } else {
        normal.push(c);
      }
    }
    if (normal.length > 0) return { type: 'play', cards: normal[0] };
    let oppMin = 99;
    for (let s = 0; s < this.n; s++) {
      if (s === seat) continue;
      if (seat === this.landlord || s === this.landlord) {
        oppMin = Math.min(oppMin, this.hands[s].length);
      }
    }
    if (oppMin <= 6 || h.length <= 6 || Math.random() < 0.3) {
      return { type: 'play', cards: bombList[0] };
    }
    return { type: 'pass' };
  }
}
