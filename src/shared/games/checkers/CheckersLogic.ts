import type { GameLogic } from '../../types.ts';
import * as C from './CcRules.ts';

const LAYOUT: Record<number, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  6: [0, 1, 2, 3, 4, 5],
};
const CNAMES = ['红方', '黄方', '绿方', '蓝方', '紫方', '橙方'];
const MAX_ROUNDS = 220;
const BLOCK_ROUNDS = 60;

export class CheckersLogic implements GameLogic {
  rules: Record<string, string> = {};
  order: number[] = [];
  home: Record<number, number> = {};
  occ: number[] = [];
  pieces = 10;
  far = false;
  endMode = 'first';
  turnI = 0;
  finished: number[] = [];
  phase = 'play';
  over = false;
  moves = 0;
  lastPath: number[] = [];
  lastSeat = -1;
  ranking: number[] = [];
  resigned: number[] = [];
  capped = false;
  matchLen = 5;
  matchMode: 'total' | 'bo' = 'total';
  targetWins = 5;
  subRound = 1;
  baseRoundNo = 1;
  matchWins: Record<number, number> = {};
  matchPts: Record<number, number> = {};
  matchWinner = -1;
  event = '';
  private _targets: Record<number, number[]> = {};

  private _lbl(s: number): string {
    return `座位${s + 1}`;
  }

  private _cname(s: number): string {
    return CNAMES[this.home[s]] ?? '';
  }

  setup(players: number[], gameRules: Record<string, string>, rn: number): void {
    this.rules = { ...gameRules };
    this.baseRoundNo = Math.max(rn, 1);
    const legacy = String(this.rules.match_format ?? '');
    const defLen = legacy === '1' ? 1 : legacy === 'bo3' ? 3 : 5;
    const ml = Number(this.rules.match_len ?? defLen);
    this.matchLen = Number.isFinite(ml) && ml >= 1 ? Math.min(99, Math.trunc(ml)) : defLen;
    const mm = this.rules.match_mode !== undefined ? String(this.rules.match_mode) : legacy === 'bo3' ? 'bo' : 'total';
    this.matchMode = mm === 'bo' ? 'bo' : 'total';
    this.targetWins = this.matchMode === 'bo' ? Math.floor(this.matchLen / 2) + 1 : this.matchLen;
    this.subRound = 1;
    this.pieces = String(this.rules.pieces ?? '10') === '6' ? 6 : 10;
    const jumpRule = String(this.rules.jump ?? 'fly');
    this.far = jumpRule === 'fly' || jumpRule === 'far';
    this.endMode = String(this.rules.end ?? 'first') === 'all' ? 'all' : 'first';
    let ps = players.map((p) => Number(p)).sort((a, b) => a - b);
    let n = ps.length;
    if (!LAYOUT[n]) {
      n = 2;
      ps = ps.slice(0, 2);
    }
    const pts = LAYOUT[n];
    this.home = {};
    this.order = [];
    this.matchWins = {};
    this.matchPts = {};
    for (let i = 0; i < n; i++) {
      this.home[ps[i]] = pts[i];
      this.order.push(ps[i]);
      this.matchWins[ps[i]] = 0;
      this.matchPts[ps[i]] = 0;
    }
    this.matchWinner = -1;
    this.over = false;
    this._initBoard();
  }

  private _initBoard(): void {
    const n = this.order.length;
    this.occ = Array(C.count()).fill(-1);
    this._targets = {};
    for (const s of this.order) {
      for (const c of C.zone(this.home[s], this.pieces)) {
        this.occ[c] = s;
      }
      this._targets[s] = C.zone((this.home[s] + 3) % 6, this.pieces);
    }
    this.turnI = (this.baseRoundNo + this.subRound - 2) % n;
    this.finished = [];
    this.phase = 'play';
    this.over = false;
    this.moves = 0;
    this.lastPath = [];
    this.lastSeat = -1;
    this.ranking = [];
    this.resigned = [];
    this.capped = false;
    const prefix = this.matchLen > 1 ? `第${this.subRound}/${this.matchLen}盘 · ` : '';
    const modeTag = this.far ? '飞棋模式' : '传统模式';
    this.event = `${prefix}游戏开始（${modeTag}），${this._lbl(this.order[this.turnI])}（${this._cname(this.order[this.turnI])}）先走`;
  }

  targetPoint(s: number): number {
    return (this.home[s] + 3) % 6;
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
    return this.phase === 'round_end' ? 1.1 : 0.6;
  }

  private _inTarget(s: number, i: number): boolean {
    return C.depth(i, this.targetPoint(s)) >= C.minDepth(this.pieces);
  }

  private _done(s: number): boolean {
    let own = 0;
    let full = true;
    for (const c of this._targets[s]) {
      const v = this.occ[c];
      if (v === -1) full = false;
      else if (v === s) own++;
    }
    if (own === this.pieces) return true;
    return full && own > 0 && Math.floor(this.moves / Math.max(this.order.length, 1)) >= BLOCK_ROUNDS;
  }

  legalMoves(s: number, from: number): Record<number, number[]> {
    if (from < 0 || from >= this.occ.length || this.occ[from] !== s) return {};
    const r = C.reachable(this.occ, from, this.far);
    if (this._inTarget(s, from)) {
      for (const key of Object.keys(r)) {
        const d = Number(key);
        if (!this._inTarget(s, d)) delete r[d];
      }
    }
    return r;
  }

  private _myPieces(s: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.occ.length; i++) {
      if (this.occ[i] === s) out.push(i);
    }
    return out;
  }

  private _hasAnyMove(s: number): boolean {
    for (const p of this._myPieces(s)) {
      if (Object.keys(this.legalMoves(s, p)).length > 0) return true;
    }
    return false;
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一盘';
      this.subRound += 1;
      this._initBoard();
      return '';
    }
    if (t === 'resign') {
      if (!this.order.includes(seat) || this.finished.includes(seat) || this.resigned.includes(seat)) {
        return '你当前无法认输';
      }
      this.resigned.push(seat);
      for (let i = 0; i < this.occ.length; i++) {
        if (this.occ[i] === seat) this.occ[i] = -1;
      }
      this.event = `${this._lbl(seat)}（${this._cname(seat)}）认输退出本盘`;
      const activeLeft = this.order.filter((s) => !this.finished.includes(s) && !this.resigned.includes(s));
      if (activeLeft.length <= 1) {
        if (activeLeft.length === 1 && !this.finished.includes(activeLeft[0])) {
          this.finished.push(activeLeft[0]);
        }
        this._finish(false);
        return '';
      }
      if (seat === this.currentSeat()) {
        this._next();
      }
      return '';
    }
    if (seat !== this.currentSeat()) return '还没轮到你';
    if (t === 'pass') {
      if (this._hasAnyMove(seat)) return '还有棋可以走';
      this.event = `${this._lbl(seat)} 无棋可走，跳过`;
      this._next();
      return '';
    }
    if (t !== 'move') return '无效操作';
    const from = Math.trunc(Number(a.from ?? -1));
    const to = Math.trunc(Number(a.to ?? -1));
    if (from < 0 || from >= this.occ.length || this.occ[from] !== seat) {
      return '请选择你自己的棋子';
    }
    const lm = this.legalMoves(seat, from);
    if (!lm[to]) {
      if (this._inTarget(seat, from) && C.reachable(this.occ, from, this.far)[to]) {
        return '已经进了终点的棋子不能再出来';
      }
      return '这颗棋子走不到那里';
    }
    this.occ[from] = -1;
    this.occ[to] = seat;
    this.lastPath = [...lm[to]];
    this.lastSeat = seat;
    this.moves++;
    const hops = this.lastPath.length - 1;
    let hasFlyHop = false;
    if (this.far && !this._adjacent(from, to)) {
      for (let k = 0; k < hops; k++) {
        const ca = C.cell(this.lastPath[k]);
        const cb = C.cell(this.lastPath[k + 1]);
        const hexDist = Math.max(Math.abs(ca[0] - cb[0]), Math.abs(ca[1] - cb[1]), Math.abs(ca[2] - cb[2]));
        if (hexDist > 2) {
          hasFlyHop = true;
          break;
        }
      }
    }
    if (hops >= 2) {
      this.event = `${this._lbl(seat)} ${hasFlyHop ? '连续飞跳' : '连跳'}${hops}次`;
    } else if (this._adjacent(from, to)) {
      this.event = `${this._lbl(seat)} 走了一步`;
    } else {
      this.event = `${this._lbl(seat)} ${hasFlyHop ? '隔空飞跳了一步' : '跳了一步'}`;
    }
    if (this._done(seat)) {
      this.finished.push(seat);
      this.event += `，全部到达！第${this.finished.length}名`;
      if (this.endMode === 'first' || this.finished.length >= this.order.length - 1) {
        this._finish(false);
        return '';
      }
    }
    if (this.moves >= MAX_ROUNDS * this.order.length) {
      this._finish(true);
      return '';
    }
    this._next();
    return '';
  }

  private _adjacent(a: number, b: number): boolean {
    for (let d = 0; d < 6; d++) {
      if (C.nbr(a, d) === b) return true;
    }
    return false;
  }

  private _next(): void {
    for (let k = 0; k < this.order.length; k++) {
      this.turnI = (this.turnI + 1) % this.order.length;
      const cand = this.order[this.turnI];
      if (!this.finished.includes(cand) && !this.resigned.includes(cand)) return;
    }
  }

  remaining(s: number): number {
    const tp = this.targetPoint(s);
    const md = C.minDepth(this.pieces);
    let tot = 0;
    for (const p of this._myPieces(s)) {
      tot += Math.max(0, md - C.depth(p, tp));
    }
    return tot;
  }

  inTargetCount(s: number): number {
    let n = 0;
    for (const p of this._myPieces(s)) {
      if (this._inTarget(s, p)) n++;
    }
    return n;
  }

  private _finish(cap: boolean): void {
    this.capped = cap;
    this.ranking = [...this.finished];
    const rest: Array<[number, number]> = [];
    for (const s of this.order) {
      if (!this.ranking.includes(s) && !this.resigned.includes(s)) {
        rest.push([this.inTargetCount(s) * -1000 + this.remaining(s), s]);
      }
    }
    rest.sort((a, b) => a[0] - b[0]);
    for (const r of rest) this.ranking.push(r[1]);
    for (let i = this.resigned.length - 1; i >= 0; i--) {
      if (!this.ranking.includes(this.resigned[i])) {
        this.ranking.push(this.resigned[i]);
      }
    }
    if (cap) {
      this.event = `已走满${MAX_ROUNDS}轮，按离终点的远近排名`;
    }
    const w = this.ranking[0];
    this.matchWins[w] = (this.matchWins[w] ?? 0) + 1;
    for (let idx = 0; idx < this.ranking.length; idx++) {
      const s = this.ranking[idx];
      this.matchPts[s] = (this.matchPts[s] ?? 0) + (this.ranking.length - 1 - idx);
    }
    const doneBo = this.matchMode === 'bo' && (this.matchWins[w] ?? 0) >= this.targetWins;
    const doneTotal = this.matchMode === 'total' && this.subRound >= this.matchLen;
    if (doneBo || doneTotal) {
      if (this.matchMode === 'bo') {
        this.matchWinner = w;
      } else {
        const sorted = [...this.order].sort(
          (a, b) =>
            (this.matchWins[b] ?? 0) * 1000 +
            (this.matchPts[b] ?? 0) -
            ((this.matchWins[a] ?? 0) * 1000 + (this.matchPts[a] ?? 0)),
        );
        this.matchWinner = sorted[0];
      }
      this.over = true;
      this.phase = 'done';
      this.event += `。${this._lbl(this.matchWinner)}（${this._cname(this.matchWinner)}）赢得整局！`;
    } else {
      this.over = false;
      this.phase = 'round_end';
      this.event += `。${this._lbl(w)}（${this._cname(w)}）赢下第${this.subRound}盘！`;
    }
  }

  getState(): Record<string, unknown> {
    const hm: Record<string, number> = {};
    const prog: Record<string, number> = {};
    for (const s of this.order) {
      hm[String(s)] = this.home[s];
      prog[String(s)] = this.inTargetCount(s);
    }
    const winners = this.over
      ? this.matchWinner >= 0
        ? [this.matchWinner]
        : []
      : this.ranking.length > 0
        ? [this.ranking[0]]
        : [];
    return {
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_len: this.matchLen,
      match_mode: this.matchMode,
      target_wins: this.targetWins,
      sub_round: this.subRound,
      match_wins: { ...this.matchWins },
      occ: [...this.occ],
      order: [...this.order],
      home: hm,
      progress: prog,
      pieces: this.pieces,
      far: this.far,
      current_seat: this.currentSeat(),
      last_path: [...this.lastPath],
      last_seat: this.lastSeat,
      finished: [...this.finished],
      resigned: [...this.resigned],
      moves: this.moves,
      rounds: Math.floor(this.moves / Math.max(this.order.length, 1)),
      max_rounds: MAX_ROUNDS,
      over: this.over,
      winners,
      hand_winner: this.ranking[0] ?? -1,
      ranking: [...this.ranking],
      event: this.event,
    };
  }

  roundScores(): number[] {
    const mx = Math.max(0, ...this.order);
    const out = new Array(mx + 1).fill(0);
    if (this.matchWinner < 0) return out;
    for (const s of this.order) {
      out[s] = s === this.matchWinner ? 1 : -1;
    }
    return out;
  }

  private _pieceValue(s: number, i: number): number {
    const tp = this.targetPoint(s);
    const d = C.depth(i, tp);
    let v = d * 10.0;
    if (!this._inTarget(s, i)) v -= C.lateral(i, tp) * 1.5;
    return v;
  }

  private _total(s: number): number {
    const tp = this.targetPoint(s);
    let tot = 0;
    let mn = 99;
    for (const p of this._myPieces(s)) {
      tot += this._pieceValue(s, p);
      mn = Math.min(mn, C.depth(p, tp));
    }
    return tot + mn * 4.0;
  }

  private _allMoves(s: number): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    for (const p of this._myPieces(s)) {
      const lm = this.legalMoves(s, p);
      for (const d of Object.keys(lm)) {
        out.push([p, Number(d)]);
      }
    }
    return out;
  }

  private _bestFollowup(s: number): number {
    const base = this._total(s);
    let best = 0;
    for (const p of this._myPieces(s)) {
      const lm = this.legalMoves(s, p);
      for (const dk of Object.keys(lm)) {
        const d = Number(dk);
        this.occ[p] = -1;
        this.occ[d] = s;
        best = Math.max(best, this._total(s) - base);
        this.occ[d] = -1;
        this.occ[p] = s;
      }
    }
    return best;
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    const mv = this._allMoves(s);
    if (mv.length === 0) return { type: 'pass' };
    const base = this._total(s);
    const scored: Array<[number, number, number]> = [];
    for (const [f, t] of mv) {
      this.occ[f] = -1;
      this.occ[t] = s;
      let g = this._total(s) - base;
      if (this._done(s)) g += 100000;
      this.occ[t] = -1;
      this.occ[f] = s;
      scored.push([g + Math.random() * 0.6, f, t]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    let best = scored[0];
    let bv = -1e9;
    for (let k = 0; k < Math.min(8, scored.length); k++) {
      const it = scored[k];
      const f2 = it[1];
      const t2 = it[2];
      this.occ[f2] = -1;
      this.occ[t2] = s;
      const v = it[0] + 0.6 * this._bestFollowup(s);
      this.occ[t2] = -1;
      this.occ[f2] = s;
      if (v > bv) {
        bv = v;
        best = it;
      }
    }
    return { type: 'move', from: best[1], to: best[2] };
  }
}
