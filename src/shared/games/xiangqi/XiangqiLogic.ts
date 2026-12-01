import type { GameLogic } from '../../types.ts';
import { randInt } from '../utils.ts';
import * as X from './XqRules.ts';

const MAX_PLIES = 300;
const LEVELS: Record<string, [number, number]> = {
  easy: [2, 2000],
  normal: [3, 7000],
  hard: [4, 18000],
};

interface XqSnap {
  board: number[];
  side: number;
  plies: number;
  last: number[];
  check: boolean;
  captured: { '1': number[]; '-1': number[] };
  event: string;
}

export class XiangqiLogic implements GameLogic {
  board: number[] = [];
  players: number[] = [0, 1];
  rules: Record<string, string> = {};
  baseRoundNo = 1;
  matchLen = 5;
  matchMode: 'total' | 'bo' = 'total';
  targetWins = 5;
  subRound = 1;
  matchWins: Record<number, number> = { 0: 0, 1: 0 };
  phase = 'play';
  redSeat = 0;
  blackSeat = 1;
  side = 1;
  plies = 0;
  last: number[] = [];
  check = false;
  over = false;
  draw = false;
  winner = -1;
  matchWinner = -1;
  resigned = false;
  captured: { '1': number[]; '-1': number[] } = { '1': [], '-1': [] };
  level = 'normal';
  event = '';
  history: XqSnap[] = [];
  undoUsed: Record<number, number> = {};
  pendingReq: { kind: 'undo' | 'draw'; from: number; to: number } | null = null;

  setup(players: number[], rules: Record<string, string>, rn: number): void {
    this.players = [Number(players[0]), Number(players[1])];
    this.rules = { ...rules };
    this.baseRoundNo = Math.max(1, rn);
    const legacy = String(rules.match_format ?? '');
    const defLen = legacy === '1' ? 1 : legacy === 'bo3' ? 3 : 5;
    const ml = Number(rules.match_len ?? defLen);
    this.matchLen = Number.isFinite(ml) && ml >= 1 ? Math.min(99, Math.trunc(ml)) : defLen;
    const mm = rules.match_mode !== undefined ? String(rules.match_mode) : legacy === 'bo3' ? 'bo' : 'total';
    this.matchMode = mm === 'bo' ? 'bo' : 'total';
    this.targetWins = this.matchMode === 'bo' ? Math.floor(this.matchLen / 2) + 1 : this.matchLen;
    this.subRound = 1;
    this.matchWins = { [this.players[0]]: 0, [this.players[1]]: 0 };
    this.matchWinner = -1;
    this.over = false;
    this.level = String(rules.level ?? 'normal');
    if (!LEVELS[this.level]) this.level = 'normal';
    this._initBoard();
  }

  private _initBoard(): void {
    const a = this.players[0];
    const b = this.players[1];
    const first = String(this.rules.first ?? 'alternate');
    let swap = false;
    if (first === 'random') swap = randInt(2) === 1;
    else if (first === 'alternate') swap = (this.baseRoundNo + this.subRound - 1) % 2 === 0;
    this.redSeat = swap ? b : a;
    this.blackSeat = swap ? a : b;
    this.board = X.initial();
    this.side = 1;
    this.plies = 0;
    this.last = [];
    this.check = false;
    this.phase = 'play';
    this.over = false;
    this.draw = false;
    this.winner = -1;
    this.resigned = false;
    this.captured = { '1': [], '-1': [] };
    this.history = [];
    this.undoUsed = { [a]: 0, [b]: 0 };
    this.pendingReq = null;
    const prefix = this.matchLen > 1 ? `第${this.subRound}/${this.matchLen}盘（${this.matchWins[0]}-${this.matchWins[1]}）：` : '';
    this.event = `${prefix}游戏开始，红方先走`;
  }

  private _seatOf(sg: number): number {
    return sg > 0 ? this.redSeat : this.blackSeat;
  }

  private _sideOf(seat: number): number {
    if (seat === this.redSeat) return 1;
    if (seat === this.blackSeat) return -1;
    return 0;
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
    if (this.pendingReq) return this.pendingReq.to;
    return this._seatOf(this.side);
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 0.3;
  }

  private _finishBoard(winSeat: number, isDraw: boolean): void {
    this.winner = winSeat;
    this.draw = isDraw;
    if (winSeat >= 0) {
      this.matchWins[winSeat] = (this.matchWins[winSeat] ?? 0) + 1;
    }
    const doneBo = this.matchMode === 'bo' && winSeat >= 0 && this.matchWins[winSeat] >= this.targetWins;
    const doneTotal = this.matchMode === 'total' && this.subRound >= this.matchLen;
    const doneSingleDraw = isDraw && this.matchLen === 1;
    if (doneBo || doneTotal || doneSingleDraw) {
      const w0 = this.matchWins[this.players[0]] ?? 0;
      const w1 = this.matchWins[this.players[1]] ?? 0;
      if (this.matchMode === 'bo' && winSeat >= 0) {
        this.matchWinner = winSeat;
      } else if (w0 > w1) {
        this.matchWinner = this.players[0];
        this.draw = false;
      } else if (w1 > w0) {
        this.matchWinner = this.players[1];
        this.draw = false;
      } else {
        this.matchWinner = -1;
        this.draw = true;
      }
      this.over = true;
      this.phase = 'done';
      if (this.matchLen > 1) {
        this.event += `｜ 比分 ${w0}:${w1}，${this.matchWinner >= 0 ? '整场结束！' : '整场和棋！'}`;
      }
    } else {
      this.over = false;
      this.phase = 'round_end';
    }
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
      const sg = this._sideOf(seat);
      if (sg === 0) return '你不在对局中';
      this.pendingReq = null;
      this.resigned = true;
      const winSeat = this._seatOf(-sg);
      this.event = `${sg > 0 ? '红方' : '黑方'}认输，${sg > 0 ? '黑方' : '红方'}获胜`;
      this._finishBoard(winSeat, false);
      return '';
    }
    if (t === 'undo_req') {
      if (this._sideOf(seat) === 0) return '你不在对局中';
      if (this.pendingReq) return '当前有待处理的请求';
      if (this.history.length === 0) return '还没有可悔的棋';
      const to = seat === this.redSeat ? this.blackSeat : this.redSeat;
      this.pendingReq = { kind: 'undo', from: seat, to };
      this.event = `${seat === this.redSeat ? '红方' : '黑方'}请求悔棋，等待对方回应`;
      return '';
    }
    if (t === 'undo_resp') {
      if (!this.pendingReq || this.pendingReq.kind !== 'undo') return '当前没有悔棋请求';
      if (seat !== this.pendingReq.to) return '等待对方回应悔棋';
      const fromSeat = this.pendingReq.from;
      const accept = Boolean(a.accept);
      this.pendingReq = null;
      if (!accept) {
        this.event = '对方拒绝了悔棋请求，继续对弈';
        return '';
      }
      const normalSeat = this._seatOf(this.side);
      const steps = fromSeat === normalSeat && this.history.length >= 2 ? 2 : 1;
      let snap: XqSnap | undefined;
      for (let k = 0; k < steps && this.history.length > 0; k++) {
        snap = this.history.pop();
      }
      if (snap) {
        this.board = [...snap.board];
        this.side = snap.side;
        this.plies = snap.plies;
        this.last = [...snap.last];
        this.check = snap.check;
        this.captured = { '1': [...snap.captured['1']], '-1': [...snap.captured['-1']] };
        this.undoUsed[fromSeat] = (this.undoUsed[fromSeat] ?? 0) + 1;
      }
      this.event = `对方同意悔棋，轮到${this.side > 0 ? '红方' : '黑方'}走棋`;
      return '';
    }
    if (t === 'draw_offer') {
      if (this._sideOf(seat) === 0) return '你不在对局中';
      if (this.pendingReq) return '当前有待处理的请求';
      const to = seat === this.redSeat ? this.blackSeat : this.redSeat;
      this.pendingReq = { kind: 'draw', from: seat, to };
      this.event = `${seat === this.redSeat ? '红方' : '黑方'}请求和棋，等待对方回应`;
      return '';
    }
    if (t === 'draw_resp') {
      if (!this.pendingReq || this.pendingReq.kind !== 'draw') return '当前没有求和请求';
      if (seat !== this.pendingReq.to) return '等待对方回应求和';
      const accept = Boolean(a.accept);
      this.pendingReq = null;
      if (accept) {
        this.event = '双方协议和棋';
        this._finishBoard(-1, true);
      } else {
        this.event = '对方拒绝了和棋，继续对弈';
      }
      return '';
    }
    if (this.pendingReq) return '请先回应当前的请求';
    if (seat !== this.currentSeat()) return '还没轮到你';
    if (t !== 'move') return '无效操作';
    const f = Math.trunc(Number(a.from ?? -1));
    const to = Math.trunc(Number(a.to ?? -1));
    if (f < 0 || f >= 90 || to < 0 || to >= 90) return '位置无效';
    const p = this.board[f];
    if (p === 0 || p > 0 !== this.side > 0) return '请选择自己的棋子';
    if (!X.legalFrom(this.board, this.side, f).includes(to)) {
      return '这步棋不合规则（可能会被将军）';
    }
    this.history.push({
      board: [...this.board],
      side: this.side,
      plies: this.plies,
      last: [...this.last],
      check: this.check,
      captured: { '1': [...this.captured['1']], '-1': [...this.captured['-1']] },
      event: this.event,
    });
    const cap = this.board[to];
    this.board[to] = p;
    this.board[f] = 0;
    this.last = [f, to];
    this.plies++;
    const who = this.side > 0 ? '红方' : '黑方';
    this.event = `${who} ${X.pieceName(p)}`;
    if (cap !== 0) {
      this.captured[String(this.side) as '1' | '-1'].push(cap);
      this.event += ` 吃 ${X.pieceName(cap)}`;
    }
    this.side = -this.side;
    this.check = X.inCheck(this.board, this.side);
    if (X.legal(this.board, this.side).length === 0) {
      const winSeat = this._seatOf(-this.side);
      this.event += `，${this.check ? '绝杀' : '困毙（无棋可走）'}！${who}获胜`;
      this._finishBoard(winSeat, false);
      return '';
    }
    if (this.check) this.event += '，将军！';
    if (this.plies >= MAX_PLIES) {
      this.event += `。已走满${MAX_PLIES / 2}回合，判和棋`;
      this._finishBoard(-1, true);
    }
    return '';
  }

  getState(): Record<string, unknown> {
    const winners = this.over
      ? this.matchWinner >= 0
        ? [this.matchWinner]
        : []
      : this.winner >= 0
        ? [this.winner]
        : [];
    return {
      phase: this.phase,
      sub_over: this.phase === 'round_end',
      match_len: this.matchLen,
      match_mode: this.matchMode,
      target_wins: this.targetWins,
      sub_round: this.subRound,
      match_wins: { ...this.matchWins },
      board: [...this.board],
      red_seat: this.redSeat,
      black_seat: this.blackSeat,
      side: this.side,
      current_seat: this.currentSeat(),
      last: [...this.last],
      check: this.check,
      plies: this.plies,
      captured: { '1': [...this.captured['1']], '-1': [...this.captured['-1']] },
      over: this.over,
      draw: this.draw,
      winners,
      hand_winner: this.winner,
      pending_req: this.pendingReq ? { ...this.pendingReq } : null,
      undo_used: { ...this.undoUsed },
      event: this.event,
    };
  }

  roundScores(): number[] {
    if (this.matchWinner < 0) return [0, 0];
    return [0, 1].map((s) => (s === this.matchWinner ? 1 : -1));
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.pendingReq && this.pendingReq.to === seat) {
      if (this.pendingReq.kind === 'undo') {
        return { type: 'undo_resp', accept: (this.undoUsed[this.pendingReq.from] ?? 0) < 3 };
      }
      const sg = this._sideOf(seat);
      const score = X.evaluate(this.board) * sg;
      return { type: 'draw_resp', accept: this.plies >= 16 && score <= 120 };
    }
    const lv = LEVELS[this.level] ?? LEVELS.normal;
    const m = X.bestMove(this.board, this.side, lv[0], lv[1]);
    if (!m) return {};
    return { type: 'move', from: m[0], to: m[1] };
  }
}
