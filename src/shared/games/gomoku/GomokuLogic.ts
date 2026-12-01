import type { GameLogic } from '../../types.ts';

const SIZE = 15;
const DIRS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

interface GomokuSnap {
  board: number[];
  lastMove: number[];
  moves: number;
  turnColor: number;
}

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
  forbid = true;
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
  history: GomokuSnap[] = [];
  undoUsed: Record<number, number> = {};
  pendingReq: { kind: 'undo' | 'draw'; from: number; to: number } | null = null;
  event = '';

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
    this.forbid = String(rules.forbid ?? 'on') !== 'off';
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
    this.history = [];
    this.undoUsed = { [a]: 0, [b]: 0 };
    this.pendingReq = null;
    this.event = this.forbid ? '有禁手模式（黑棋禁三三·四四·长连），黑方先落子' : '无禁手自由模式，黑方先落子';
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
    if (this.pendingReq) return this.pendingReq.to;
    return this.turnColor === 0 ? this.blackSeat : this.whiteSeat;
  }

  botDelay(): number {
    return this.phase === 'round_end' ? 1.1 : 0.45;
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

  private otherPlayer(seat: number): number {
    return seat === this.players[0] ? this.players[1] : this.players[0];
  }

  private _finishHandWin(winSeat: number, winColor: number, msg: string): void {
    this.pendingReq = null;
    this.winnerColor = winColor;
    this.handWinner = winSeat;
    this.matchWins[winSeat] = (this.matchWins[winSeat] ?? 0) + 1;
    this.event = msg;
    const doneBo = this.matchMode === 'bo' && this.matchWins[winSeat] >= this.targetWins;
    const doneTotal = this.matchMode === 'total' && this.subRound >= this.matchLen;
    if (doneBo || doneTotal) {
      const w0 = this.matchWins[this.players[0]] ?? 0;
      const w1 = this.matchWins[this.players[1]] ?? 0;
      if (this.matchMode === 'bo') {
        this.matchWinner = winSeat;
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
  }

  private _finishHandDraw(msg: string): void {
    this.pendingReq = null;
    this.draw = true;
    this.handWinner = -1;
    this.event = msg;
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
    if (!this.players.includes(seat)) return '你不在对局中';

    if (t === 'resign') {
      const winSeat = this.otherPlayer(seat);
      const loseColor = seat === this.blackSeat ? '黑方' : '白方';
      const winColorNum = winSeat === this.blackSeat ? 0 : 1;
      this._finishHandWin(winSeat, winColorNum, `${loseColor}认输，${winColorNum === 0 ? '黑方' : '白方'}获胜`);
      return '';
    }

    if (t === 'undo_req') {
      if (this.pendingReq) return '当前有待处理的请求';
      if (this.history.length === 0) return '当前还没有可悔的棋';
      this.pendingReq = { kind: 'undo', from: seat, to: this.otherPlayer(seat) };
      this.event = `${seat === this.blackSeat ? '黑方' : '白方'}请求悔棋，等待对方回应`;
      return '';
    }

    if (t === 'undo_resp') {
      if (!this.pendingReq || this.pendingReq.kind !== 'undo') return '当前没有悔棋请求';
      if (seat !== this.pendingReq.to) return '等待对方回应悔棋请求';
      const fromSeat = this.pendingReq.from;
      const accept = Boolean(a.accept);
      this.pendingReq = null;
      if (!accept) {
        this.event = '对方拒绝了悔棋请求，继续对弈';
        return '';
      }
      const normalSeat = this.turnColor === 0 ? this.blackSeat : this.whiteSeat;
      const steps = fromSeat === normalSeat && this.history.length >= 2 ? 2 : 1;
      let snap: GomokuSnap | undefined;
      for (let k = 0; k < steps && this.history.length > 0; k++) {
        snap = this.history.pop();
      }
      if (snap) {
        this.board = [...snap.board];
        this.lastMove = [...snap.lastMove];
        this.moves = snap.moves;
        this.turnColor = snap.turnColor;
        this.undoUsed[fromSeat] = (this.undoUsed[fromSeat] ?? 0) + 1;
      }
      this.event = `对方同意悔棋，轮到${this.turnColor === 0 ? '黑方' : '白方'}落子`;
      return '';
    }

    if (t === 'draw_offer') {
      if (this.pendingReq) return '当前有待处理的请求';
      this.pendingReq = { kind: 'draw', from: seat, to: this.otherPlayer(seat) };
      this.event = `${seat === this.blackSeat ? '黑方' : '白方'}请求和棋，等待对方回应`;
      return '';
    }

    if (t === 'draw_resp') {
      if (!this.pendingReq || this.pendingReq.kind !== 'draw') return '当前没有求和请求';
      if (seat !== this.pendingReq.to) return '等待对方回应求和请求';
      const accept = Boolean(a.accept);
      this.pendingReq = null;
      if (accept) {
        this._finishHandDraw('双方协议和棋');
      } else {
        this.event = '对方拒绝了和棋，继续对弈';
      }
      return '';
    }

    if (this.pendingReq) return '请先回应当前的请求';
    if (seat !== this.currentSeat()) return '还没轮到你';
    if (t !== 'place') return '无效操作';
    const x = Number(a.x ?? -1);
    const y = Number(a.y ?? -1);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !this.inBounds(x, y)) return '位置无效';
    if (this.at(x, y) !== -1) return '这里已经有棋子了';

    if (this.forbid && this.turnColor === 0) {
      const fb = this.checkForbidden(x, y);
      if (fb) {
        return `黑棋${fb}，禁止在此落子！`;
      }
    }

    this.history.push({
      board: [...this.board],
      lastMove: [...this.lastMove],
      moves: this.moves,
      turnColor: this.turnColor,
    });

    this.board[y * SIZE + x] = this.turnColor;
    this.moves += 1;
    this.lastMove = [x, y];
    const line = this.fiveLine(x, y, this.turnColor);
    if (line.length > 0) {
      this.winLine = line;
      const winSeat = this.turnColor === 0 ? this.blackSeat : this.whiteSeat;
      this._finishHandWin(winSeat, this.turnColor, `${this.turnColor === 0 ? '黑方' : '白方'}五连获胜！`);
    } else if (this.moves >= SIZE * SIZE) {
      this._finishHandDraw('棋盘已满，本盘和棋');
    } else {
      this.turnColor = 1 - this.turnColor;
      this.event = `轮到${this.turnColor === 0 ? '黑方' : '白方'}落子`;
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
      const total = f + b + 1;
      if (c === 0 && this.forbid ? total === 5 : total >= 5) {
        return [x - dx * b, y - dy * b, x + dx * f, y + dy * f];
      }
    }
    return [];
  }

  checkForbidden(x: number, y: number): '' | '长连禁手' | '四四禁手' | '三三禁手' {
    if (!this.forbid || !this.inBounds(x, y) || this.at(x, y) !== -1) return '';
    return this._checkForbiddenAt(x, y, 0);
  }

  private _checkForbiddenAt(x: number, y: number, depth: number): '' | '长连禁手' | '四四禁手' | '三三禁手' {
    this.board[y * SIZE + x] = 0;
    try {
      let hasOverline = false;
      for (const [dx, dy] of DIRS) {
        const f = this.countDir(x, y, dx, dy, 0);
        const b = this.countDir(x, y, -dx, -dy, 0);
        const len = f + b + 1;
        if (len === 5) return '';
        if (len >= 6) hasOverline = true;
      }
      if (hasOverline) return '长连禁手';

      let fours = 0;
      let threes = 0;

      for (const [dx, dy] of DIRS) {
        const HALF = 8;
        const line: number[] = [];
        const coords: Array<[number, number]> = [];
        for (let step = -HALF; step <= HALF; step++) {
          const cx = x + dx * step;
          const cy = y + dy * step;
          coords.push([cx, cy]);
          if (!this.inBounds(cx, cy)) {
            line.push(2);
          } else {
            line.push(this.at(cx, cy));
          }
        }
        const C = HALF;

        const runSpan = (arr: number[]): [number, number] => {
          let l = C;
          let r = C;
          while (l > 0 && arr[l - 1] === 0) l--;
          while (r + 1 < arr.length && arr[r + 1] === 0) r++;
          return [l, r];
        };

        const [baseL, baseR] = runSpan(line);
        const exactFiveSpots: number[] = [];
        for (let e = Math.max(1, C - 4); e <= Math.min(line.length - 2, C + 4); e++) {
          if (line[e] !== -1) continue;
          line[e] = 0;
          const [nl, nr] = runSpan(line);
          if (nr - nl + 1 === 5) exactFiveSpots.push(e);
          line[e] = -1;
        }

        let axisFours = 0;
        if (
          baseR - baseL + 1 === 4 &&
          exactFiveSpots.length === 2 &&
          exactFiveSpots[0] === baseL - 1 &&
          exactFiveSpots[1] === baseR + 1
        ) {
          axisFours = 1;
        } else {
          axisFours = exactFiveSpots.length;
        }
        fours += axisFours;

        let hasLiveThree = false;
        for (let e = Math.max(2, C - 4); e <= Math.min(line.length - 3, C + 4); e++) {
          if (line[e] !== -1) continue;
          line[e] = 0;
          const [nl, nr] = runSpan(line);
          const span = nr - nl + 1;
          const isOpenFour =
            span === 4 &&
            nl >= 2 &&
            nr <= line.length - 3 &&
            line[nl - 1] === -1 &&
            line[nr + 1] === -1 &&
            line[nl - 2] !== 0 &&
            line[nr + 2] !== 0;
          line[e] = -1;
          if (isOpenFour) {
            if (depth >= 1) {
              hasLiveThree = true;
              break;
            }
            const [ex, ey] = coords[e];
            this.board[y * SIZE + x] = 0;
            const nested = this._checkForbiddenAt(ex, ey, depth + 1);
            this.board[y * SIZE + x] = 0;
            if (!nested) {
              hasLiveThree = true;
              break;
            }
          }
        }
        if (hasLiveThree) threes += 1;
      }

      if (fours >= 2) return '四四禁手';
      if (threes >= 2) return '三三禁手';
      return '';
    } finally {
      this.board[y * SIZE + x] = -1;
    }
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
      forbid: this.forbid,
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
    if (this.isOver()) return {};
    if (this.phase === 'round_end') return { type: 'next_hand' };
    if (this.pendingReq && this.pendingReq.to === seat) {
      if (this.pendingReq.kind === 'undo') {
        const used = this.undoUsed[this.pendingReq.from] ?? 0;
        return { type: 'undo_resp', accept: used < 3 };
      }
      const me = seat === this.blackSeat ? 0 : 1;
      let maxBotThreat = 0;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (this.at(x, y) === -1 && this.hasNeighbor(x, y, 2)) {
            maxBotThreat = Math.max(maxBotThreat, this.scorePoint(x, y, me));
          }
        }
      }
      return { type: 'draw_resp', accept: this.moves >= 24 && maxBotThreat < 4000 };
    }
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
        if (me === 0 && this.forbid && this.checkForbidden(x, y) !== '') continue;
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
          const fx = i % SIZE;
          const fy = Math.floor(i / SIZE);
          if (me === 0 && this.forbid && this.checkForbidden(fx, fy) !== '') continue;
          return { type: 'place', x: fx, y: fy };
        }
      }
      return { type: 'resign' };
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

