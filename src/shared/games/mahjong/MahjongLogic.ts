import type { GameLogic } from '../../types.ts';
import { randIntRange, shuffle } from '../utils.ts';
import * as M from './MjRules.ts';

const MODE_NAMES: Record<string, string> = {
  xuezhan: '血战到底',
  tuidao: '广东推倒胡',
  dazhong: '大众麻将',
  jiangxi: '南昌麻将（江西）',
  fuzhou: '抚州麻将',
  ganzhou: '赣州冲关麻将',
};

interface Meld {
  k: string;
  tiles: number[];
  from: number;
}

interface ClaimOpt {
  act: string;
  use?: [number, number];
}

export class MahjongLogic implements GameLogic {
  rules: Record<string, string> = {};
  mode = 'xuezhan';
  nTypes = 27;
  roundNo = 1;
  dealer = 0;
  wall: number[] = [];
  hands: number[][] = [];
  melds: Meld[][] = [];
  discards: number[][] = [];
  que: number[] = [];
  won: boolean[] = [];
  wins: Array<Record<string, unknown>> = [];
  scores: number[] = [];
  matchScores: number[] = [0, 0, 0, 0];
  matchLen = 4;
  matchRound = 1;
  phase = 'turn';
  turn = 0;
  drawn = -1;
  afterGang = false;
  lastDiscard: { seat?: number; tile?: number; gang_pao?: boolean } = {};
  claimQueue: Array<{ seat: number; opts: ClaimOpt[] }> = [];
  claimOpts: ClaimOpt[] = [];
  claimHu: number[] = [];
  claimCtx: { kind?: string; seat?: number; tile?: number; t?: number } = {};
  exchPick: number[][] = [];
  exchDir = 0;
  ma: number[] = [];
  maHits = 0;
  over = false;
  capFan = 4;
  allowPao = true;
  useHuan = false;
  maN = 0;
  wildTile = -1;
  wildShow = -1;
  useFeiBao = false;
  feiBao: number[] = [0, 0, 0, 0];
  lianZhuang = 0;
  honorSeq: M.HonorSeqMode = 'off';
  allowLan13 = false;
  allowQingFake = false;
  bangYiPao = false;
  minFanRule = '0';
  checks: string[] = [];
  event = '';
  private _noHaidi = false;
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

  private _checkLowWall(seat: number): void {
    if (this.wall.length === 4) {
      this._emitCallout('alert', seat, '⚠️ 牌山仅剩 4 张，注意海底捞月！');
    }
  }

  private _lbl(s: number): string {
    return `座位${s + 1}`;
  }

  private _isJxMode(): boolean {
    return this.mode === 'jiangxi' || this.mode === 'fuzhou' || this.mode === 'ganzhou';
  }

  private _canChiMode(): boolean {
    if (this.mode === 'dazhong' || this.mode === 'jiangxi') return true;
    if (this.mode === 'fuzhou') return String(this.rules.chi ?? 'off') === 'on';
    return false;
  }

  private _four<T>(v: T): T[] {
    return Array.from({ length: 4 }, () => (Array.isArray(v) ? ([...v] as unknown as T) : v));
  }

  setup(_players: number[], gameRules: Record<string, string>, rn: number): void {
    this.rules = { ...gameRules };
    this.mode = String(this.rules.mode ?? 'xuezhan');
    if (!MODE_NAMES[this.mode]) this.mode = 'xuezhan';
    this.nTypes = this.mode === 'xuezhan' ? 27 : 34;
    const ml = Number(this.rules.match_len ?? '8');
    this.matchLen = Number.isFinite(ml) && ml >= 1 ? Math.min(99, Math.trunc(ml)) : 8;
    this.matchRound = 1;
    this.matchScores = this._four(0);
    const cp = String(this.rules.cap ?? '4');
    this.capFan = /^\d+$/.test(cp) ? Number(cp) : 99;
    if (this.mode === 'tuidao') {
      this.allowPao = String(this.rules.pao ?? 'zimo') === 'pao';
    } else if (this.mode === 'fuzhou') {
      this.allowPao = String(this.rules.pao ?? 'pao') === 'pao';
    } else {
      this.allowPao = true;
    }
    this.useHuan = this.mode === 'xuezhan' && String(this.rules.huan ?? 'on') === 'on';
    const mv = String(this.rules.ma ?? '0');
    this.maN = (this.mode === 'tuidao' || this.mode === 'fuzhou') && /^\d+$/.test(mv) ? Number(mv) : 0;

    if (this.mode === 'fuzhou') {
      const hs = String(this.rules.honor_seq ?? 'grouped');
      this.honorSeq = hs === 'off' || hs === 'grouped' || hs === 'all7' ? hs : 'grouped';
      this.allowLan13 = String(this.rules.lan13 ?? 'on') === 'on';
      this.allowQingFake = String(this.rules.qingyise_fake ?? 'on') === 'on';
      this.bangYiPao = String(this.rules.bangyipao ?? 'on') === 'on';
      this.minFanRule = String(this.rules.min_fan ?? '0');
    } else {
      this.honorSeq = 'off';
      this.allowLan13 = this.mode === 'jiangxi' || this.mode === 'ganzhou';
      this.allowQingFake = false;
      this.bangYiPao = false;
      this.minFanRule = '0';
    }

    this.roundNo = Math.max(rn, 1);
    this.dealer = (this.roundNo - 1) % 4;
    this.lianZhuang = 0;
    this.over = false;
    this._dealHand();
  }

  private _dealHand(): void {
    this.wall = [];
    for (let t = 0; t < this.nTypes; t++) {
      for (let k = 0; k < 4; k++) this.wall.push(t * 4 + k);
    }
    shuffle(this.wall);
    this.hands = [[], [], [], []];
    this.melds = [[], [], [], []];
    this.discards = [[], [], [], []];
    this.exchPick = [[], [], [], []];
    this.que = this._four(-1);
    this.won = this._four(false);
    this.scores = this._four(0);
    this.feiBao = this._four(0);
    this.wins = [];
    this.checks = [];
    this.ma = [];
    this.maHits = 0;
    this.over = false;
    this.lastDiscard = {};
    this.afterGang = false;
    this.drawn = -1;
    this.wildTile = -1;
    this.wildShow = -1;
    this.callout = null;
    this._clearClaims();
    for (let r = 0; r < 13; r++) {
      for (let k = 0; k < 4; k++) {
        this.hands[(this.dealer + k) % 4].push(this.wall.shift()!);
      }
    }
    const extra = this.wall.shift()!;
    this.hands[this.dealer].push(extra);
    for (let s = 0; s < 4; s++) this.hands[s].sort((a, b) => a - b);

    const hasWild =
      this.mode === 'fuzhou'
        ? String(this.rules.bao ?? 'on') === 'on'
        : (this.mode === 'jiangxi' || this.mode === 'ganzhou') && String(this.rules.jing ?? 'on') === 'on';
    if (hasWild && this.wall.length > 0) {
      const ind = this.wall.pop()!;
      this.wildShow = Math.floor(ind / 4);
      this.wildTile = M.nextWildTile(this.wildShow);
    }
    this.useFeiBao = this.mode === 'fuzhou' && this.wildTile >= 0 && String(this.rules.feibao ?? 'on') === 'on';

    this.turn = this.dealer;
    const prefix = this.matchLen > 1 ? `第${this.matchRound}/${this.matchLen}盘 · ` : '';
    const lzTxt = this.mode === 'fuzhou' && this.lianZhuang > 0 ? `（连庄×${this.lianZhuang}）` : '';
    if (this.useHuan) {
      this.phase = 'exchange';
      this.event = `${prefix}发牌完成，请每人选3张同一花色的牌换出去（${this._lbl(this.dealer)}先选）`;
    } else if (this.mode === 'xuezhan') {
      this.phase = 'dingque';
      this.event = `${prefix}发牌完成，请定缺`;
    } else {
      this.phase = 'turn';
      this.drawn = extra;
      const wildTxt =
        this.wildTile >= 0
          ? `，翻出 ${M.tname(this.wildShow)}，${M.tname(this.wildTile)} 为${this.mode === 'fuzhou' ? '宝牌' : '正精'}`
          : '';
      this.event = `${prefix}发牌完成${wildTxt}，${this._lbl(this.dealer)}（庄家${lzTxt}）先出牌`;
    }
  }

  private _clearClaims(): void {
    this.claimQueue = [];
    this.claimOpts = [];
    this.claimHu = [];
    this.claimCtx = {};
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
    return this.turn;
  }

  botDelay(): number {
    if (this.phase === 'round_end') return 1.1;
    return this.phase === 'claim' ? 0.5 : 0.7;
  }

  private _cnt(s: number): number[] {
    return M.countsOf(this.hands[s]);
  }

  private _isQueT(s: number, t: number): boolean {
    return this.mode === 'xuezhan' && this.que[s] >= 0 && M.tsuit(t) === this.que[s];
  }

  private _hasQue(s: number): boolean {
    if (this.mode !== 'xuezhan' || this.que[s] < 0) return false;
    return this.hands[s].some((i) => M.tsuit(Math.floor(i / 4)) === this.que[s]);
  }

  private _canWinWith(
    s: number,
    t: number,
    winCtx?: { zimo?: boolean; rob?: boolean; gangPao?: boolean },
  ): boolean {
    if (this.won[s]) return false;
    if (this.mode === 'xuezhan') {
      if (t >= 0 && this._isQueT(s, t)) return false;
      if (this._hasQue(s)) return false;
    }
    const c = this._cnt(s);
    if (t >= 0) c[t]++;
    const ok =
      M.isWinWild(
        c,
        this.melds[s].length,
        this.wildTile,
        true,
        this.mode !== 'xuezhan',
        this.allowLan13,
        this.honorSeq,
      ) || (this.mode === 'fuzhou' && this.allowQingFake && M.isPureOneSuit(c, this.melds[s], this.wildTile));
    if (!ok) return false;
    if (this.mode === 'fuzhou' && this.minFanRule !== '0' && winCtx) {
      const wt =
        t >= 0
          ? t
          : Math.floor(
              (this.drawn >= 0 && this.hands[s].includes(this.drawn)
                ? this.drawn
                : this.hands[s][this.hands[s].length - 1]) / 4,
            );
      const fans = this._fans(
        s,
        c,
        wt,
        Boolean(winCtx.zimo),
        Boolean(winCtx.rob),
        Boolean(winCtx.gangPao),
        Boolean(winCtx.zimo && this.afterGang),
      );
      const patternFan = fans.some(([k, v]) => v > 0 && k !== '绑一炮');
      if (this.minFanRule === '1' && !patternFan) return false;
      if (this.minFanRule === 'zimo_pinghu' && !winCtx.zimo && !winCtx.rob && !patternFan) return false;
    }
    return true;
  }

  private _nextActive(from: number): number {
    for (let k = 1; k <= 4; k++) {
      const s = (from + k) % 4;
      if (!this.won[s]) return s;
    }
    return from;
  }

  private _othersAlive(s: number): number[] {
    const out: number[] = [];
    for (let o = 0; o < 4; o++) {
      if (o !== s && !this.won[o]) out.push(o);
    }
    return out;
  }

  private _pay(to: number, from: number, amount: number): void {
    this.scores[from] -= amount;
    this.scores[to] += amount;
  }

  private _take(s: number, t: number, n: number): number[] {
    const out: number[] = [];
    for (let i = this.hands[s].length - 1; i >= 0; i--) {
      if (out.length >= n) break;
      if (Math.floor(this.hands[s][i] / 4) === t) out.push(this.hands[s][i]);
    }
    for (const id of out) {
      const pos = this.hands[s].indexOf(id);
      if (pos >= 0) this.hands[s].splice(pos, 1);
    }
    return out;
  }

  private _selfOpts(s: number): { hu: boolean; gangs: number[] } {
    const hu = this.hands[s].length % 3 === 2 && this._canWinWith(s, -1, { zimo: true });
    const gangs: number[] = [];
    if (this.wall.length > 0 && this.hands[s].length % 3 === 2) {
      const c = this._cnt(s);
      for (let t = 0; t < this.nTypes; t++) {
        if (t === this.wildTile) continue;
        if (c[t] === 4 && !this._isQueT(s, t)) gangs.push(t);
      }
      for (const m of this.melds[s]) {
        if (m.k === 'peng') {
          const t2 = Math.floor(m.tiles[0] / 4);
          if (t2 !== this.wildTile && c[t2] >= 1 && !gangs.includes(t2)) gangs.push(t2);
        }
      }
    }
    return { hu, gangs };
  }

  private _discardOk(s: number, id: number): boolean {
    if (!this.hands[s].includes(id)) return false;
    if (this._hasQue(s) && M.tsuit(Math.floor(id / 4)) !== this.que[s]) return false;
    return true;
  }

  private _startTurn(s: number, draw: boolean): void {
    this._clearClaims();
    this.phase = 'turn';
    this.turn = s;
    this.drawn = -1;
    this.afterGang = false;
    if (draw) {
      if (this.wall.length === 0) {
        this._endWall();
        return;
      }
      const tile = this.wall.shift()!;
      this.hands[s].push(tile);
      this.drawn = tile;
      this._checkLowWall(s);
    }
  }

  private _gangDraw(s: number): void {
    this._clearClaims();
    if (this.wall.length === 0) {
      this._endWall();
      return;
    }
    const tile = this.wall.pop()!;
    this.hands[s].push(tile);
    this.drawn = tile;
    this.afterGang = true;
    this.phase = 'turn';
    this.turn = s;
    this._checkLowWall(s);
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一盘';
      if (this.mode === 'fuzhou') {
        const dealerWon = this.wins.some((w) => Number(w.seat) === this.dealer);
        if (this.wins.length === 0 || dealerWon) {
          this.lianZhuang += 1;
        } else {
          this.dealer = (this.dealer + 1) % 4;
          this.lianZhuang = 0;
        }
      } else {
        this.dealer = (this.dealer + 1) % 4;
      }
      this.matchRound += 1;
      this._dealHand();
      return '';
    }
    if (seat !== this.turn) return '还没轮到你';
    if (this.phase === 'exchange') {
      if (t !== 'exchange') return '请先选3张同一花色的牌换出去';
      return this._applyExchange(seat, a.tiles);
    }
    if (this.phase === 'dingque') {
      if (t !== 'que') return '请先定缺';
      return this._applyQue(seat, Math.trunc(Number(a.suit ?? -1)));
    }
    if (this.phase === 'turn') {
      if (t === 'hu') return this._applyZimo(seat);
      if (t === 'gang') return this._applySelfGang(seat, Math.trunc(Number(a.t ?? -1)));
      if (t === 'discard') return this._applyDiscard(seat, Math.trunc(Number(a.tile ?? -1)));
      return '现在请出牌';
    }
    if (this.phase === 'claim') {
      if (t !== 'claim') return '请选择 碰/杠/胡/过';
      return this._applyClaim(seat, a);
    }
    return '无效操作';
  }

  private _applyExchange(s: number, raw: unknown): string {
    if (!Array.isArray(raw) || raw.length !== 3) return '请选3张牌';
    const ids: number[] = [];
    let su = -1;
    for (const i of raw) {
      const id = Math.trunc(Number(i));
      if (ids.includes(id) || !this.hands[s].includes(id)) return '选的牌不对';
      const ts = M.tsuit(Math.floor(id / 4));
      if (su === -1) su = ts;
      else if (ts !== su) return '换三张必须是同一花色';
      ids.push(id);
    }
    for (const id of ids) {
      const pos = this.hands[s].indexOf(id);
      if (pos >= 0) this.hands[s].splice(pos, 1);
    }
    this.exchPick[s] = ids;
    this.event = `${this._lbl(s)} 选好了换三张`;
    for (let o = 0; o < 4; o++) {
      if (this.exchPick[o].length !== 3) {
        this.turn = (s + 1) % 4;
        return '';
      }
    }
    this.exchDir = randIntRange(1, 3);
    for (let o = 0; o < 4; o++) {
      this.hands[(o + this.exchDir) % 4].push(...this.exchPick[o]);
    }
    for (let o = 0; o < 4; o++) this.hands[o].sort((a, b) => a - b);
    const dn = this.exchDir === 1 ? '换给下家' : this.exchDir === 2 ? '和对家互换' : '换给上家';
    this.phase = 'dingque';
    this.turn = this.dealer;
    this.event = `换三张完成（${dn}），请定缺`;
    return '';
  }

  private _applyQue(s: number, su: number): string {
    if (su < 0 || su > 2) return '请选万、条或筒';
    this.que[s] = su;
    for (let o = 0; o < 4; o++) {
      if (this.que[o] < 0) {
        this.turn = (s + 1) % 4;
        this.event = `${this._lbl(s)} 定缺好了`;
        return '';
      }
    }
    const parts = [0, 1, 2, 3].map((o) => `${this._lbl(o)}缺${M.SUIT_CH[this.que[o]]}`);
    this._startTurn(this.dealer, false);
    this.event = `定缺完成：${parts.join('，')}。${this._lbl(this.dealer)}先出牌`;
    return '';
  }

  private _applyZimo(s: number): string {
    if (!this._selfOpts(s).hu) return '现在还不能胡';
    const tile =
      this.drawn >= 0 && this.hands[s].includes(this.drawn)
        ? this.drawn
        : this.hands[s][this.hands[s].length - 1];
    this._recordWin(s, tile, true, -1, false, false);
    this._afterWins(s);
    return '';
  }

  private _applySelfGang(s: number, t: number): string {
    if (!this._selfOpts(s).gangs.includes(t)) return '不能杠这张牌';
    const c = this._cnt(s);
    if (c[t] === 4) {
      const ids = this._take(s, t, 4);
      this.melds[s].push({ k: 'agang', tiles: ids, from: s });
      for (const o of this._othersAlive(s)) this._pay(s, o, 2);
      this.event = `${this._lbl(s)} 暗杠`;
      this._emitCallout('info', s, `🀅 ${this._lbl(s)} 暗杠 ${M.tname(t)}`);
      this._gangDraw(s);
      return '';
    }
    const id = M.idOf(this.hands[s], t);
    const robbers: Array<{ seat: number; opts: ClaimOpt[] }> = [];
    for (let k = 1; k < 4; k++) {
      const o = (s + k) % 4;
      if (this._canWinWith(o, t, { zimo: false, rob: true })) robbers.push({ seat: o, opts: [{ act: 'hu' }] });
    }
    if (robbers.length > 0) {
      this.claimCtx = { kind: 'rob', seat: s, tile: id, t };
      this.claimQueue = robbers;
      this.claimHu = [];
      this.phase = 'claim';
      this.event = `${this._lbl(s)} 补杠 ${M.tname(t)}`;
      this._askNext();
      return '';
    }
    this._completeBugang(s, id);
    return '';
  }

  private _completeBugang(s: number, id: number): void {
    const t = Math.floor(id / 4);
    const pos = this.hands[s].indexOf(id);
    if (pos >= 0) this.hands[s].splice(pos, 1);
    for (const m of this.melds[s]) {
      if (m.k === 'peng' && Math.floor(m.tiles[0] / 4) === t) {
        m.k = 'bgang';
        m.tiles.push(id);
        break;
      }
    }
    for (const o of this._othersAlive(s)) this._pay(s, o, 1);
    this.event = `${this._lbl(s)} 补杠 ${M.tname(t)}`;
    this._emitCallout('info', s, `🀅 ${this._lbl(s)} 补杠 ${M.tname(t)}`);
    this._gangDraw(s);
  }

  private _applyDiscard(s: number, id: number): string {
    if (!this.hands[s].includes(id)) return '你没有这张牌';
    if (!this._discardOk(s, id)) {
      return `要先把缺的那门（${M.SUIT_CH[this.que[s]]}）打完`;
    }
    const pos = this.hands[s].indexOf(id);
    if (pos >= 0) this.hands[s].splice(pos, 1);
    this.hands[s].sort((a, b) => a - b);
    this.discards[s].push(id);
    const t = Math.floor(id / 4);
    this.lastDiscard = { seat: s, tile: id, gang_pao: this.afterGang };
    this.afterGang = false;
    this.drawn = -1;
    if (this.useFeiBao && t === this.wildTile) {
      this.feiBao[s] += 1;
      this.event = `${this._lbl(s)} 飞宝打出 ${M.tname(t)}（已飞${this.feiBao[s]}宝，+1番）`;
      this._emitCallout('trump', s, `✨ ${this._lbl(s)} 飞宝 ${M.tname(t)}（+1番）`);
      this._startTurn(this._nextActive(s), true);
      return '';
    }
    this.event = `${this._lbl(s)} 打出 ${M.tname(t)}`;
    this._buildClaims(s, id);
    return '';
  }

  private _buildClaims(d: number, id: number): void {
    const t = Math.floor(id / 4);
    const tierHu: Array<{ seat: number; opts: ClaimOpt[] }> = [];
    const tierPg: Array<{ seat: number; opts: ClaimOpt[] }> = [];
    const tierChi: Array<{ seat: number; opts: ClaimOpt[] }> = [];
    for (let k = 1; k < 4; k++) {
      const s = (d + k) % 4;
      if (this.won[s]) continue;
      const opts: ClaimOpt[] = [];
      const hasHu = this.allowPao && this._canWinWith(s, t, { zimo: false, gangPao: this.afterGang });
      if (hasHu) opts.push({ act: 'hu' });
      let hasPg = false;
      if (!this._isQueT(s, t) && t !== this.wildTile) {
        const c = this._cnt(s);
        if (c[t] >= 2) {
          opts.push({ act: 'peng' });
          hasPg = true;
        }
        if (c[t] >= 3 && this.wall.length > 0) opts.push({ act: 'gang' });
        if (this._canChiMode() && s === this._nextActive(d)) {
          if (t < 27) {
            const n = t % 9;
            const combos: Array<[number, number]> = [];
            if (n >= 2) combos.push([t - 2, t - 1]);
            if (n >= 1 && n <= 7) combos.push([t - 1, t + 1]);
            if (n <= 6) combos.push([t + 1, t + 2]);
            for (const cb of combos) {
              if (cb[0] !== this.wildTile && cb[1] !== this.wildTile && c[cb[0]] > 0 && c[cb[1]] > 0) {
                opts.push({ act: 'chi', use: cb });
              }
            }
          } else if (this.honorSeq !== 'off') {
            const honorCombos = M.canHonorChi(t, c, this.wildTile, this.honorSeq);
            for (const cb of honorCombos) {
              opts.push({ act: 'chi', use: cb });
            }
          }
        }
      }
      if (opts.length === 0) continue;
      const e = { seat: s, opts };
      if (hasHu) tierHu.push(e);
      else if (hasPg) tierPg.push(e);
      else tierChi.push(e);
    }
    const q = [...tierHu, ...tierPg, ...tierChi];
    if (q.length === 0) {
      this._startTurn(this._nextActive(d), true);
      return;
    }
    this.claimCtx = { kind: 'discard', seat: d, tile: id, t };
    this.claimQueue = q;
    this.claimHu = [];
    this.phase = 'claim';
    this._askNext();
  }

  private _askNext(): void {
    while (this.claimQueue.length > 0) {
      const e = this.claimQueue.shift()!;
      let opts = e.opts;
      if (this.claimHu.length > 0) {
        const only = opts.filter((o) => o.act === 'hu');
        if (only.length === 0) continue;
        opts = only;
      }
      this.turn = e.seat;
      this.claimOpts = opts;
      return;
    }
    this._resolveClaims();
  }

  private _resolveClaims(): void {
    const ctx = this.claimCtx;
    if (this.claimHu.length > 0) {
      const hus = [...this.claimHu];
      const id = ctx.tile!;
      const from = ctx.seat!;
      const rob = ctx.kind === 'rob';
      const gp = !rob && Boolean(this.lastDiscard.gang_pao);
      for (const s of hus) this._recordWin(s, id, false, from, rob, gp);
      if (rob) {
        const pos = this.hands[from].indexOf(id);
        if (pos >= 0) this.hands[from].splice(pos, 1);
      } else {
        const pos = this.discards[from].indexOf(id);
        if (pos >= 0) this.discards[from].splice(pos, 1);
      }
      this.hands[hus[0]].push(id);
      this._afterWins(hus[hus.length - 1]);
      return;
    }
    if (ctx.kind === 'rob') {
      this._completeBugang(ctx.seat!, ctx.tile!);
    } else {
      this._startTurn(this._nextActive(ctx.seat!), true);
    }
  }

  private _applyClaim(s: number, a: Record<string, unknown>): string {
    const act = String(a.act ?? '');
    if (act === 'pass') {
      this._askNext();
      return '';
    }
    let ok = false;
    for (const o of this.claimOpts) {
      if (o.act !== act) continue;
      if (act === 'chi') {
        const use = a.use;
        if (Array.isArray(use) && use.length === 2 && Number(use[0]) === o.use![0] && Number(use[1]) === o.use![1]) {
          ok = true;
        }
      } else {
        ok = true;
      }
    }
    if (!ok) return '现在不能这样做';
    const t = this.claimCtx.t!;
    const id = this.claimCtx.tile!;
    const d = this.claimCtx.seat!;
    if (act === 'hu') {
      this.claimHu.push(s);
      if (this.mode !== 'xuezhan' && this.mode !== 'fuzhou') this.claimQueue = [];
      this._askNext();
      return '';
    }
    if (act === 'peng') {
      const ids = this._take(s, t, 2);
      const dp = this.discards[d].indexOf(id);
      if (dp >= 0) this.discards[d].splice(dp, 1);
      ids.push(id);
      this.melds[s].push({ k: 'peng', tiles: ids, from: d });
      this._startTurn(s, false);
      this.event = `${this._lbl(s)} 碰 ${M.tname(t)}`;
      return '';
    }
    if (act === 'gang') {
      const ids2 = this._take(s, t, 3);
      const dp = this.discards[d].indexOf(id);
      if (dp >= 0) this.discards[d].splice(dp, 1);
      ids2.push(id);
      this.melds[s].push({ k: 'mgang', tiles: ids2, from: d });
      this._pay(s, d, 2);
      this.event = `${this._lbl(s)} 杠 ${M.tname(t)}`;
      this._emitCallout('info', s, `🀅 ${this._lbl(s)} 明杠 ${M.tname(t)}`);
      this._gangDraw(s);
      return '';
    }
    if (act === 'chi') {
      const use2 = a.use as number[];
      const ids3 = [...this._take(s, Number(use2[0]), 1), ...this._take(s, Number(use2[1]), 1)];
      const dp = this.discards[d].indexOf(id);
      if (dp >= 0) this.discards[d].splice(dp, 1);
      ids3.push(id);
      ids3.sort((x, y) => x - y);
      this.melds[s].push({ k: 'chi', tiles: ids3, from: d });
      this._startTurn(s, false);
      this.event = `${this._lbl(s)} 吃 ${M.tname(t)}`;
      return '';
    }
    return '无效操作';
  }

  private _fans(
    s: number,
    c: number[],
    winTile: number,
    zimo: boolean,
    rob: boolean,
    gangPao: boolean,
    flower: boolean,
  ): Array<[string, number]> {
    const out: Array<[string, number]> = [];
    const ms = this.melds[s];
    const ex = ms.length;
    const tot = [...c];
    let open = false;
    let allPung = true;
    for (const m of ms) {
      for (const i of m.tiles) tot[Math.floor(i / 4)]++;
      if (m.k !== 'agang') open = true;
      if (m.k === 'chi') allPung = false;
    }
    let seven = false;
    let specialTop = false;
    const lan = ex === 0 && this.allowLan13 ? M.isShisanlan(c, this.wildTile) : { ok: false, qixing: false };
    if (ex === 0 && this.mode !== 'xuezhan' && M.isKokushi(c)) {
      out.push(['十三幺', 5]);
      specialTop = true;
    } else if (lan.ok) {
      out.push(lan.qixing ? ['七星十三烂', 4] : ['十三烂', 2]);
      specialTop = true;
    } else if (ex === 0 && M.isSevenPairsWild(c, this.wildTile)) {
      seven = true;
      const g4 = c.filter((v, idx) => idx !== this.wildTile && v === 4).length;
      out.push(g4 > 0 ? ['龙七对', 3] : ['七对', 2]);
    } else if (allPung && M.isAllTripletsWild(c, this.wildTile)) {
      out.push(['对对胡', 1]);
    }
    if (this.mode === 'xuezhan' && M.total(c) === 2) {
      out.push(['金钩钓', 1]);
    }
    const suits = new Set<number>();
    let honors = false;
    for (let t = 0; t < 34; t++) {
      if (t === this.wildTile) continue;
      if (tot[t] > 0) {
        if (t >= 27) honors = true;
        else suits.add(Math.floor(t / 9));
      }
    }
    const isTruePattern =
      this.mode === 'fuzhou' && this.allowQingFake
        ? M.isWinWild(
            c,
            ex,
            this.wildTile,
            true,
            true,
            this.allowLan13,
            this.honorSeq,
          )
        : true;
    const isPureSuit = suits.size === 1 && !honors;
    const isQingFake = this.mode === 'fuzhou' && this.allowQingFake && isPureSuit && !isTruePattern;
    if (specialTop) {
      // keep 十三幺 / 十三烂
    } else if (suits.size === 0 && honors) {
      out.push(['字一色', 3]);
    } else if (isPureSuit) {
      if (this.mode === 'fuzhou' && this.allowQingFake) {
        out.push(isQingFake ? ['清一色假胡', 1] : ['清一色真胡', 3]);
      } else {
        out.push(['清一色', 2]);
      }
    } else if (suits.size === 1 && honors) {
      out.push(['混一色', 1]);
    }
    if (this.mode === 'fuzhou' && !seven && !specialTop && !isQingFake) {
      if (M.hasHonorStraightMeld(c, ms, this.wildTile, this.honorSeq)) {
        out.push(['字牌顺', 1]);
      }
      if (M.hasPureStraight(tot, ex, this.wildTile, this.honorSeq)) {
        out.push(['一条龙', 2]);
      }
    }
    if (this.mode === 'xuezhan') {
      let roots = tot.filter((v) => v === 4).length;
      if (seven && roots > 0) roots--;
      if (roots > 0) out.push([`根×${roots}`, roots]);
    }
    if (this.wildTile >= 0) {
      const wc = c[this.wildTile];
      if (wc === 0) {
        if (!isQingFake) {
          out.push([this.mode === 'fuzhou' ? '德国（无宝）' : '德国', 2]);
        }
      } else {
        out.push([`${this.mode === 'fuzhou' ? '有宝' : '精牌'}×${wc}`, wc]);
        if (
          this.mode === 'fuzhou' &&
          !seven &&
          !specialTop &&
          !isQingFake &&
          M.isJingDiao(c, this.wildTile, winTile, this.honorSeq)
        ) {
          out.push(['精吊', 1]);
        }
      }
      if (this.mode === 'fuzhou' && (this.feiBao[s] ?? 0) > 0) {
        out.push([`飞宝×${this.feiBao[s]}`, this.feiBao[s]]);
      }
    }
    if (this.mode === 'fuzhou' && s === this.dealer) {
      const lzFan = this.lianZhuang > 0 ? Math.min(3, 1 + this.lianZhuang) : 1;
      out.push([this.lianZhuang > 0 ? `连庄×${this.lianZhuang}` : '庄家', lzFan]);
    }
    if ((this.mode === 'dazhong' || this._isJxMode()) && !open && !isQingFake) out.push(['门清', 1]);
    if (flower) out.push(['杠上开花', 1]);
    if (gangPao) out.push(['杠上炮', 1]);
    if (rob) out.push(['抢杠胡', 1]);
    if (this.wall.length === 0 && !this._noHaidi) {
      out.push([zimo ? '海底捞月' : '海底炮', 1]);
    }
    if (zimo && this.mode !== 'tuidao') out.push(['自摸', 1]);
    if (this.bangYiPao) out.push(['绑一炮', 1]);
    if (out.length === 0) out.push([this.mode === 'tuidao' ? '鸡胡' : '平胡', 0]);
    return out;
  }

  private _fanTotal(fans: Array<[string, number]>): number {
    let f = 0;
    for (const x of fans) f += x[1];
    return Math.min(f, this.capFan);
  }

  private _recordWin(
    s: number,
    id: number,
    zimo: boolean,
    from: number,
    rob: boolean,
    gangPao: boolean,
  ): void {
    const t = Math.floor(id / 4);
    const c = this._cnt(s);
    if (!zimo) c[t]++;
    const fans = this._fans(s, c, t, zimo, rob, gangPao, zimo && this.afterGang);
    const fan = this._fanTotal(fans);
    const pts = 1 << Math.min(fan, 20);
    let hits = 0;
    const mtiles: number[] = [];
    if (this.maN > 0) {
      const cnt = Math.min(this.maN, this.wall.length);
      for (let k = 0; k < cnt; k++) {
        const m = this.wall.pop()!;
        mtiles.push(m);
        const mt = Math.floor(m / 4);
        const v = mt >= 27 ? mt - 27 : mt % 9;
        if (v % 4 === 0) hits++;
      }
      this.ma.push(...mtiles);
      this.maHits += hits;
    }
    const mult = 1 + hits;
    const payers = zimo ? this._othersAlive(s) : [from];
    for (const p of payers) this._pay(s, p, pts * mult);
    this.won[s] = true;
    this.wins.push({
      seat: s,
      tile: t,
      zimo,
      from,
      fans,
      fan,
      pts: pts * mult,
      payers: payers.length,
      ma: mtiles,
      hits,
      order: this.wins.length + 1,
    });
    const names = fans.map((x) => x[0]);
    let how = zimo ? '自摸' : `胡了${this._lbl(from)}打出的`;
    if (rob) how = `抢${this._lbl(from)}的杠`;
    this.event = `${this._lbl(s)} ${how}${M.tname(t)}！${names.join('、')}，${fan}番`;
    if (this.maN > 0) this.event += `，买马中${hits}匹`;
    this._emitCallout('hu', s, `🀄 ${this._lbl(s)} ${zimo ? '自摸' : rob ? '抢杠胡' : '胡牌'} ${M.tname(t)}（${fan}番）`);
  }

  private _afterWins(last: number): void {
    this._clearClaims();
    if (this.mode !== 'xuezhan') {
      this._endRound();
      return;
    }
    const alive = this.won.filter((w) => !w).length;
    if (alive <= 1) {
      this._endRound();
      return;
    }
    const ev = this.event;
    this._startTurn(this._nextActive(last), true);
    if (!this.over) this.event = ev;
  }

  private _endWall(): void {
    if (this.mode === 'xuezhan') this._chaJiao();
    this._endRound();
  }

  private _chaJiao(): void {
    const alive: number[] = [];
    for (let s = 0; s < 4; s++) {
      if (!this.won[s]) alive.push(s);
    }
    if (alive.length < 2) return;
    const hz: number[] = [];
    const ting = new Map<number, number>();
    this._noHaidi = true;
    for (const s of alive) {
      if (this._hasQue(s)) {
        hz.push(s);
        continue;
      }
      let bestf = -1;
      const c = this._cnt(s);
      for (let t = 0; t < this.nTypes; t++) {
        if (this._canWinWith(s, t)) {
          c[t]++;
          bestf = Math.max(bestf, this._fanTotal(this._fans(s, c, t, false, false, false, false)));
          c[t]--;
        }
      }
      if (bestf >= 0) ting.set(s, bestf);
    }
    this._noHaidi = false;
    const capPts = 1 << Math.min(this.capFan, 6);
    for (const h of hz) {
      for (const o of alive) {
        if (o !== h && !hz.includes(o)) this._pay(o, h, capPts);
      }
      this.checks.push(`${this._lbl(h)} 是花猪（还有缺门的牌），赔每家${capPts}分`);
    }
    for (const s of alive) {
      if (hz.includes(s) || ting.has(s)) continue;
      for (const [o, fan] of ting.entries()) {
        this._pay(o, s, 1 << fan);
      }
      if (ting.size > 0) this.checks.push(`${this._lbl(s)} 没听牌，被查大叫`);
    }
    for (const o of ting.keys()) {
      this.checks.push(`${this._lbl(o)} 听牌`);
    }
  }

  private _endRound(): void {
    for (let s = 0; s < 4; s++) {
      this.matchScores[s] = (this.matchScores[s] ?? 0) + (this.scores[s] ?? 0);
    }
    this._clearClaims();
    if (this.matchRound >= this.matchLen) {
      this.over = true;
      this.phase = 'done';
      this.turn = -1;
    } else {
      this.over = false;
      this.phase = 'round_end';
      this.turn = 0;
    }
    const prefix = this.matchLen > 1 ? `第${this.matchRound}/${this.matchLen}盘` : '本局';
    if (this.wins.length === 0) {
      this.event = `${prefix}流局：牌摸完了，没有人胡`;
    } else {
      const parts = this.wins.map(
        (w) => `${this._lbl(Number(w.seat))}${w.zimo ? '自摸' : ''}胡（${w.fan}番）`,
      );
      this.event = `${prefix}结束：${parts.join('，')}`;
    }
    if (this.checks.length > 0) this.event += `。${this.checks.join('；')}`;
    if (this.over && this.matchLen > 1) {
      this.event += `｜ 已打满${this.matchLen}盘，一圈结束总结算！`;
    }
  }

  winners(): number[] {
    if (this.over && this.matchLen > 1) {
      const mx = Math.max(...this.matchScores);
      const mn = Math.min(...this.matchScores);
      if (mx === mn) return [];
      const w: number[] = [];
      for (let s = 0; s < 4; s++) {
        if (this.matchScores[s] === mx) w.push(s);
      }
      return w;
    }
    return this.wins.map((w) => Number(w.seat));
  }

  roundScores(): number[] {
    return [...this.matchScores];
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  private _sorted(ids: number[]): number[] {
    return [...ids].sort((a, b) => a - b);
  }

  getStateFor(v: number): Record<string, unknown> {
    const handDone = this.over || this.phase === 'round_end';
    const counts = [0, 1, 2, 3].map((s) => this.hands[s].length);
    let my: number[] = [];
    let myDrawn = -1;
    if (v >= 0 && v < 4) {
      my = this._sorted(this.hands[v]);
      if (v === this.turn && this.phase === 'turn' && this.drawn >= 0) {
        const pos = my.indexOf(this.drawn);
        if (pos >= 0) {
          my.splice(pos, 1);
          myDrawn = this.drawn;
        }
      }
    }
    const shownQue = [...this.que];
    if (this.phase === 'dingque') {
      for (let s = 0; s < 4; s++) {
        if (s !== v) shownQue[s] = this.que[s] < 0 ? -1 : -2;
      }
    }
    const reveal: number[][] = [];
    for (let s = 0; s < 4; s++) {
      reveal.push(handDone || (this.mode === 'xuezhan' && this.won[s]) ? this._sorted(this.hands[s]) : []);
    }
    let opts: Record<string, unknown> = {};
    let copts: ClaimOpt[] = [];
    let cur = this.currentSeat();
    if (v >= 0 && v === this.turn && !handDone) {
      if (this.phase === 'turn') opts = this._selfOpts(v);
      else if (this.phase === 'claim') copts = this.claimOpts.map((o) => ({ ...o, use: o.use ? [...o.use] : undefined }));
    }
    if (this.phase === 'claim' && v !== this.turn) cur = -1;
    const ting: number[] = [];
    if (
      v >= 0 &&
      v < 4 &&
      !this.won[v] &&
      this.hands[v].length % 3 === 1 &&
      (this.phase === 'turn' || this.phase === 'claim')
    ) {
      const tingCtx = this.minFanRule === '1' ? { zimo: true } : undefined;
      for (let t = 0; t < this.nTypes; t++) {
        if (this._canWinWith(v, t, tingCtx)) ting.push(t);
      }
    }
    return {
      mode: this.mode,
      mode_name: MODE_NAMES[this.mode],
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_round: this.matchRound,
      match_len: this.matchLen,
      match_scores: [...this.matchScores],
      current_seat: cur,
      dealer: this.dealer,
      lian_zhuang: this.lianZhuang,
      fei_bao: [...this.feiBao],
      honor_seq: this.honorSeq,
      allow_lan13: this.allowLan13,
      allow_qing_fake: this.allowQingFake,
      allow_chi: this._canChiMode(),
      wall: this.wall.length,
      counts,
      my_hand: my,
      drawn: myDrawn,
      melds: this.melds.map((ms) => ms.map((m) => ({ ...m, tiles: [...m.tiles] }))),
      discards: this.discards.map((d) => [...d]),
      last_discard: { ...this.lastDiscard },
      que: shownQue,
      won: [...this.won],
      wins: this.wins.map((w) => ({ ...w })),
      reveal,
      opts,
      claim: copts,
      claim_tile: this.phase === 'claim' && v === this.turn ? (this.claimCtx.t ?? -1) : -1,
      claim_from: this.phase === 'claim' && v === this.turn ? (this.claimCtx.seat ?? -1) : -1,
      claim_kind: this.phase === 'claim' && v === this.turn ? (this.claimCtx.kind ?? '') : '',
      picked: v >= 0 && v < 4 && this.exchPick[v].length === 3,
      ting,
      scores: [...this.scores],
      checks: [...this.checks],
      ma: [...this.ma],
      ma_hits: this.maHits,
      wild_tile: this.wildTile,
      wild_show: this.wildShow,
      wild_label: this.mode === 'fuzhou' ? '宝' : '精',
      callout: this.callout,
      over: this.over,
      winners: this.winners(),
      hand_winners: this.wins.map((w) => Number(w.seat)),
      event: this.event,
    };
  }

  private _aiCounts(s: number): number[] {
    const c = this._cnt(s);
    if (this.mode === 'xuezhan' && this.que[s] >= 0) {
      const q = this.que[s];
      for (let t = q * 9; t < q * 9 + 9; t++) c[t] = 0;
    }
    return c;
  }

  timeoutAction(s: number): Record<string, unknown> {
    if (this.phase === 'claim') {
      for (const o of this.claimOpts) {
        if (o.act === 'hu') return { type: 'claim', act: 'hu' };
      }
      return { type: 'claim', act: 'pass' };
    }
    if (this.phase === 'turn') {
      if (this._selfOpts(s).hu) return { type: 'hu' };
      if (this.drawn >= 0 && this._discardOk(s, this.drawn)) {
        return { type: 'discard', tile: this.drawn };
      }
    }
    return {};
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.phase === 'exchange') return { type: 'exchange', tiles: M.suggestExchange(this.hands[s]) };
    if (this.phase === 'dingque') return { type: 'que', suit: M.suggestQue(this.hands[s]) };
    const ex = this.melds[s].length;
    if (this.phase === 'claim') {
      const acts = new Set(this.claimOpts.map((o) => o.act));
      if (acts.has('hu')) return { type: 'claim', act: 'hu' };
      const t = this.claimCtx.t!;
      if (this.mode === 'fuzhou' && this.allowQingFake) {
        const chase = M.pureSuitChaseInfo(this.hands[s], this.melds[s], this.wildTile);
        if (
          chase &&
          chase.offTiles.length <= 2 &&
          t !== this.wildTile &&
          (t >= 27 || Math.floor(t / 9) !== chase.targetSuit)
        ) {
          return { type: 'claim', act: 'pass' };
        }
      }
      const c = this._aiCounts(s);
      const cur = M.shanten(c, ex, ex === 0, this.honorSeq);
      if (acts.has('gang')) {
        c[t] -= 3;
        const sg = M.shanten(c, ex + 1, false, this.honorSeq);
        c[t] += 3;
        if (sg <= cur) return { type: 'claim', act: 'gang' };
      }
      if (acts.has('peng')) {
        c[t] -= 2;
        const sp = M.shanten(c, ex + 1, false, this.honorSeq);
        c[t] += 2;
        if (sp < cur || (sp === cur && t >= 27)) return { type: 'claim', act: 'peng' };
      }
      for (const o of this.claimOpts) {
        if (o.act === 'chi' && o.use) {
          c[o.use[0]]--;
          c[o.use[1]]--;
          const sc = M.shanten(c, ex + 1, false, this.honorSeq);
          c[o.use[0]]++;
          c[o.use[1]]++;
          if (sc < cur) return { type: 'claim', act: 'chi', use: [o.use[0], o.use[1]] };
        }
      }
      return { type: 'claim', act: 'pass' };
    }
    if (this.phase === 'turn') {
      const so = this._selfOpts(s);
      if (so.hu) return { type: 'hu' };
      const c2 = this._aiCounts(s);
      const base = M.shanten(c2, ex, ex === 0, this.honorSeq);
      for (const gt of so.gangs) {
        if (c2[gt] >= 4) {
          c2[gt] -= 4;
          const s4 = M.shanten(c2, ex + 1, false, this.honorSeq);
          c2[gt] += 4;
          if (s4 <= base) return { type: 'gang', t: gt };
        } else {
          return { type: 'gang', t: gt };
        }
      }
      const q = this.mode === 'xuezhan' ? this.que[s] : -1;
      const id = M.suggestDiscard(
        this.hands[s],
        ex,
        q,
        this.nTypes,
        this.wildTile,
        this.allowLan13,
        this.honorSeq,
        this.allowQingFake,
        this.melds[s],
      );
      return { type: 'discard', tile: id };
    }
    return {};
  }
}
