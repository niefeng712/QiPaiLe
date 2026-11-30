import type { GameLogic } from '../../types.ts';

const SIZE = 15;
const DIRS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export class GomokuLogic implements GameLogic {
  board: number[] = [];
  players: number[] = [0, 1];
  rules: Record<string, unknown> = {};
  baseRoundNo = 1;
  matchLen = 5;
  matchMode: 'total' | 'bo' = 'total';
  targetWins = 5;
  subRound = 1;
  matchWins: Record<number, number> = { 0: 0, 1: 0 };
  phase = 'play';
  blackSeat = 0;
  whiteSeat = 1;
  turnColor = 0;
  winnerColor = -1;
  handWinner = -1;
  matchWinner = -1;
  matchOver = false;
  draw = false;
  lastMove: number[] = [];
  winLine: number[] = [];
  moves = 0;

  setup(players: number[], rules: Record<string, unknown>, roundNo = 1): void {
    this.players = [Number(players[0]), Number(players[1])];
    this.rules = { ...rules };
    this.baseRoundNo = Math.max(1, roundNo);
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
    this.matchOver = false;
    this._initBoard();
  }

  private _initBoard(): void {
    this.board = new Array(SIZE * SIZE).fill(-1);
    const a = this.players[0];
    const b = this.players[1];
    const first = String(this.rules.first ?? 'alternate');
    let swap = false;
    if (first === 'random') {
      swap = Math.random() < 0.5;
    } else if (first === 'alternate') {
      swap = (this.baseRoundNo + this.subRound - 1) % 2 === 0;
    }
    if (swap) {
      this.blackSeat = b;
      this.whiteSeat = a;
    } else {
      this.blackSeat = a;
      this.whiteSeat = b;
    }
    this.phase = 'play';
    this.turnColor = 0;
    this.winnerColor = -1;
    this.handWinner = -1;
    this.draw = false;
    this.lastMove = [];
    this.winLine = [];
    this.moves = 0;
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
    return this.turnColor === 0 ? this.blackSeat : this.whiteSeat;
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 0.5;
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  }

  private at(x: number, y: number): number {
    return this.board[y * SIZE + x];
  }

  private isEmpty(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.at(x, y) === -1;
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.isOver()) return '本局已结束';
    const t = String(a.type ?? '');
    if (this.phase === 'round_end') {
      if (t !== 'next_hand') return '请先点继续下一盘';
      this.subRound += 1;
      this._initBoard();
      return '';
    }
    if (seat !== this.currentSeat()) return '还没轮到你';
    if (t !== 'place') return '无效操作';
    const x = Number(a.x ?? -1);
    const y = Number(a.y ?? -1);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !this.inBounds(x, y)) return '位置无效';
    if (this.at(x, y) !== -1) return '这里已经有棋子了';
    this.board[y * SIZE + x] = this.turnColor;
    this.moves += 1;
    this.lastMove = [x, y];
    const line = this.fiveLine(x, y, this.turnColor);
    if (line.length > 0) {
      this.winnerColor = this.turnColor;
      this.winLine = line;
      this.handWinner = this.turnColor === 0 ? this.blackSeat : this.whiteSeat;
      this.matchWins[this.handWinner] = (this.matchWins[this.handWinner] ?? 0) + 1;
      const doneBo = this.matchMode === 'bo' && this.matchWins[this.handWinner] >= this.targetWins;
      const doneTotal = this.matchMode === 'total' && this.subRound >= this.matchLen;
      if (doneBo || doneTotal) {
        const w0 = this.matchWins[this.players[0]] ?? 0;
        const w1 = this.matchWins[this.players[1]] ?? 0;
        if (this.matchMode === 'bo') {
          this.matchWinner = this.handWinner;
        } else if (w0 > w1) {
          this.matchWinner = this.players[0];
        } else if (w1 > w0) {
          this.matchWinner = this.players[1];
        } else {
          this.matchWinner = -1;
          this.draw = true;
        }
        this.matchOver = true;
        this.phase = 'done';
      } else {
        this.phase = 'round_end';
      }
    } else if (this.moves >= SIZE * SIZE) {
      this.draw = true;
      if (this.matchLen === 1 || (this.matchMode === 'total' && this.subRound >= this.matchLen)) {
        const w0 = this.matchWins[this.players[0]] ?? 0;
        const w1 = this.matchWins[this.players[1]] ?? 0;
        if (w0 > w1) {
          this.matchWinner = this.players[0];
          this.draw = false;
        } else if (w1 > w0) {
          this.matchWinner = this.players[1];
          this.draw = false;
        } else {
          this.matchWinner = -1;
        }
        this.matchOver = true;
        this.phase = 'done';
      } else {
        this.phase = 'round_end';
      }
    } else {
      this.turnColor = 1 - this.turnColor;
    }
    return '';
  }

  private countDir(x: number, y: number, dx: number, dy: number, c: number): number {
    let n = 0;
    let cx = x + dx;
    let cy = y + dy;
    while (this.inBounds(cx, cy) && this.at(cx, cy) === c) {
      n += 1;
      cx += dx;
      cy += dy;
    }
    return n;
  }

  private fiveLine(x: number, y: number, c: number): number[] {
    for (const [dx, dy] of DIRS) {
      const f = this.countDir(x, y, dx, dy, c);
      const b = this.countDir(x, y, -dx, -dy, c);
      if (f + b + 1 >= 5) {
        return [x - dx * b, y - dy * b, x + dx * f, y + dy * f];
      }
    }
    return [];
  }

  getState(): Record<string, unknown> {
    const winners = this.matchOver
      ? this.matchWinner >= 0
        ? [this.matchWinner]
        : []
      : this.handWinner >= 0
        ? [this.handWinner]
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
      size: SIZE,
      black_seat: this.blackSeat,
      white_seat: this.whiteSeat,
      current_seat: this.currentSeat(),
      last: [...this.lastMove],
      win_line: [...this.winLine],
      over: this.isOver(),
      draw: this.draw,
      winners,
      hand_winner: this.handWinner,
      moves: this.moves,
    };
  }

  roundScores(): number[] {
    if (this.matchWinner < 0) return [0, 0];
    return [0, 1].map((s) => (s === this.matchWinner ? 1 : -1));
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.moves === 0) {
      return { type: 'place', x: Math.floor(SIZE / 2), y: Math.floor(SIZE / 2) };
    }
    const me = seat === this.blackSeat ? 0 : 1;
    let best = -1;
    let bx = -1;
    let by = -1;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (this.at(x, y) !== -1 || !this.hasNeighbor(x, y, 2)) continue;
        const att = this.scorePoint(x, y, me);
        const de = this.scorePoint(x, y, 1 - me);
        const s = att * 1.1 + de + Math.random() * 0.5;
        if (s > best) {
          best = s;
          bx = x;
          by = y;
        }
      }
    }
    if (bx === -1) {
      for (let i = 0; i < SIZE * SIZE; i++) {
        if (this.board[i] === -1) {
          return { type: 'place', x: i % SIZE, y: Math.floor(i / SIZE) };
        }
      }
      return {};
    }
    return { type: 'place', x: bx, y: by };
  }

  private hasNeighbor(x: number, y: number, r: number): boolean {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (this.inBounds(nx, ny) && this.at(nx, ny) !== -1) return true;
      }
    }
    return false;
  }

  private scorePoint(x: number, y: number, c: number): number {
    let total = 0;
    for (const [dx, dy] of DIRS) {
      const f = this.countDir(x, y, dx, dy, c);
      const b = this.countDir(x, y, -dx, -dy, c);
      const n = f + b + 1;
      let openEnds = 0;
      if (this.isEmpty(x + dx * (f + 1), y + dy * (f + 1))) openEnds += 1;
      if (this.isEmpty(x - dx * (b + 1), y - dy * (b + 1))) openEnds += 1;
      total += this.patternScore(n, openEnds);
    }
    return total;
  }

  private patternScore(n: number, openEnds: number): number {
    if (n >= 5) return 100000;
    if (openEnds === 0) return 0;
    if (n === 4) return openEnds === 2 ? 10000 : 1200;
    if (n === 3) return openEnds === 2 ? 1000 : 120;
    if (n === 2) return openEnds === 2 ? 100 : 12;
    return openEnds === 2 ? 2 : 1;
  }
}
