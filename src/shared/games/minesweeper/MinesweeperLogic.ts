import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';

const PRESETS: Record<string, { rows: number; cols: number; mines: number; label: string }> = {
  easy: { rows: 9, cols: 9, mines: 10, label: '初级 9×9' },
  medium: { rows: 16, cols: 16, mines: 40, label: '中级 16×16' },
  hard: { rows: 16, cols: 30, mines: 99, label: '高级 30×16' },
};

// Cell mark values: 0 = unrevealed, 1 = flagged, 2 = question mark, 3 = revealed
export class MinesweeperLogic implements GameLogic {
  diff = 'easy';
  qmark = true;
  rows = 9;
  cols = 9;
  minesCount = 10;
  mines: boolean[] = [];
  adj: number[] = [];
  cellState: number[] = []; // 0=hidden, 1=flag, 2=question, 3=open
  started = false;
  elapsed = 0;
  over = false;
  won = false;
  boomIdx = -1;
  revealedCount = 0;
  flagCount = 0;
  event = '';
  private _lastShownSec = 0;
  private _botSteps = 0;

  setup(_players: number[], rules: Record<string, unknown>, _rn?: number): void {
    const d = String(rules.diff ?? 'easy');
    this.diff = PRESETS[d] ? d : 'easy';
    this.qmark = String(rules.qmark ?? 'on') !== 'off';
    this._resetBoard();
  }

  private _resetBoard(): void {
    const p = PRESETS[this.diff] ?? PRESETS.easy;
    this.rows = p.rows;
    this.cols = p.cols;
    this.minesCount = p.mines;
    const total = this.rows * this.cols;
    this.mines = Array(total).fill(false);
    this.adj = Array(total).fill(0);
    this.cellState = Array(total).fill(0);
    this.started = false;
    this.elapsed = 0;
    this._lastShownSec = 0;
    this.over = false;
    this.won = false;
    this.boomIdx = -1;
    this.revealedCount = 0;
    this.flagCount = 0;
    this._botSteps = 0;
    this.event = `${p.label}（${this.minesCount}颗雷）· 左键翻开，右键插旗`;
  }

  private _idx(r: number, c: number): number {
    return r * this.cols + c;
  }

  private _neighbors(r: number, c: number): Array<[number, number, number]> {
    const out: Array<[number, number, number]> = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
          out.push([nr, nc, nr * this.cols + nc]);
        }
      }
    }
    return out;
  }

  private _placeMines(safeR: number, safeC: number): void {
    const total = this.rows * this.cols;
    const safeSet = new Set<number>();
    safeSet.add(this._idx(safeR, safeC));
    for (const [, , idx] of this._neighbors(safeR, safeC)) {
      safeSet.add(idx);
    }

    let pool: number[] = [];
    for (let i = 0; i < total; i++) {
      if (!safeSet.has(i)) pool.push(i);
    }
    if (pool.length < this.minesCount) {
      pool = [];
      const selfIdx = this._idx(safeR, safeC);
      for (let i = 0; i < total; i++) {
        if (i !== selfIdx) pool.push(i);
      }
    }

    shuffle(pool);
    this.mines.fill(false);
    for (let i = 0; i < this.minesCount && i < pool.length; i++) {
      this.mines[pool[i]] = true;
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        if (this.mines[i]) {
          this.adj[i] = -1;
          continue;
        }
        let cnt = 0;
        for (const [, , ni] of this._neighbors(r, c)) {
          if (this.mines[ni]) cnt++;
        }
        this.adj[i] = cnt;
      }
    }
    this.started = true;
  }

  private _floodOpen(startR: number, startC: number): void {
    const queue: Array<[number, number]> = [[startR, startC]];
    let head = 0;
    while (head < queue.length) {
      const [r, c] = queue[head++];
      const idx = this._idx(r, c);
      if (this.cellState[idx] === 3 || this.cellState[idx] === 1) continue;
      if (this.mines[idx]) continue;

      this.cellState[idx] = 3;
      this.revealedCount++;

      if (this.adj[idx] === 0) {
        for (const [nr, nc, ni] of this._neighbors(r, c)) {
          if (this.cellState[ni] === 0 || this.cellState[ni] === 2) {
            queue.push([nr, nc]);
          }
        }
      }
    }
  }

  private _checkWin(): void {
    const safeTotal = this.rows * this.cols - this.minesCount;
    if (this.revealedCount >= safeTotal) {
      this.over = true;
      this.won = true;
      // Classic Windows Minesweeper automatically flags all remaining mines on victory
      for (let i = 0; i < this.mines.length; i++) {
        if (this.mines[i] && this.cellState[i] !== 1) {
          this.cellState[i] = 1;
          this.flagCount++;
        }
      }
      const sec = Math.min(999, Math.max(1, Math.floor(this.elapsed)));
      this.event = `排雷成功！用时 ${sec} 秒`;
    }
  }

  private _explode(idx: number): void {
    this.over = true;
    this.won = false;
    this.boomIdx = idx;
    this.cellState[idx] = 3;
    const sec = Math.min(999, Math.floor(this.elapsed));
    this.event = `踩中地雷！用时 ${sec} 秒，点击笑脸重新开始`;
  }

  apply(_seat: number, action: Record<string, unknown>): string {
    const tp = String(action.type ?? '');

    if (tp === 'restart') {
      const nextDiff = String(action.diff ?? '');
      if (PRESETS[nextDiff]) {
        this.diff = nextDiff;
      }
      if (typeof action.qmark === 'boolean') {
        this.qmark = action.qmark;
      }
      this._resetBoard();
      return '';
    }

    if (this.over) return '本局已结束，点击笑脸重新开始';

    const r = Number(action.r ?? -1);
    const c = Number(action.c ?? -1);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return '无效格子位置';
    }
    const idx = this._idx(r, c);

    if (tp === 'flag') {
      const cur = this.cellState[idx];
      if (cur === 3) return '已翻开的格子不能标旗';
      if (cur === 0) {
        this.cellState[idx] = 1;
        this.flagCount++;
      } else if (cur === 1) {
        this.flagCount--;
        this.cellState[idx] = this.qmark ? 2 : 0;
      } else {
        this.cellState[idx] = 0;
      }
      this.event = `剩余地雷 ${this.minesCount - this.flagCount}`;
      return '';
    }

    if (tp === 'reveal') {
      if (this.cellState[idx] === 1 || this.cellState[idx] === 3) return '该格子不能翻开';
      if (!this.started) {
        this._placeMines(r, c);
      }
      if (this.mines[idx]) {
        this._explode(idx);
        return '';
      }
      this._floodOpen(r, c);
      this._checkWin();
      if (!this.over) {
        this.event = `剩余地雷 ${this.minesCount - this.flagCount}`;
      }
      return '';
    }

    if (tp === 'chord') {
      if (this.cellState[idx] !== 3 || this.adj[idx] <= 0) return '该数字格不可双击扫雷';
      const neighbors = this._neighbors(r, c);
      let adjFlags = 0;
      for (const [, , ni] of neighbors) {
        if (this.cellState[ni] === 1) adjFlags++;
      }
      if (adjFlags !== this.adj[idx]) {
        return `周围标旗数(${adjFlags})与数字(${this.adj[idx]})不一致`;
      }
      let openedAny = false;
      for (const [nr, nc, ni] of neighbors) {
        if (this.cellState[ni] === 0 || this.cellState[ni] === 2) {
          openedAny = true;
          if (this.mines[ni]) {
            this._explode(ni);
            return '';
          }
          this._floodOpen(nr, nc);
        }
      }
      if (!openedAny) return '周围没有可翻开的格子';
      this._checkWin();
      if (!this.over) {
        this.event = `剩余地雷 ${this.minesCount - this.flagCount}`;
      }
      return '';
    }

    return '未知操作';
  }

  tick(dt: number): boolean {
    if (!this.started || this.over) return false;
    this.elapsed = Math.min(999, this.elapsed + dt);
    const sec = Math.floor(this.elapsed);
    if (sec !== this._lastShownSec) {
      this._lastShownSec = sec;
      return true;
    }
    return false;
  }

  getState(): Record<string, unknown> {
    const total = this.rows * this.cols;
    // Only send visible cell data while active; reveal full mine map when over
    const visibleAdj: number[] = Array(total).fill(-2);
    const mineFlags: number[] = Array(total).fill(0); // 0=none, 1=mine, 2=boom, 3=wrong_flag
    for (let i = 0; i < total; i++) {
      if (this.cellState[i] === 3) {
        visibleAdj[i] = this.adj[i];
      }
      if (this.over) {
        if (i === this.boomIdx) {
          mineFlags[i] = 2;
        } else if (this.mines[i] && this.cellState[i] !== 1) {
          mineFlags[i] = 1;
        } else if (!this.mines[i] && this.cellState[i] === 1) {
          mineFlags[i] = 3;
        }
      }
    }
    return {
      diff: this.diff,
      qmark: this.qmark,
      rows: this.rows,
      cols: this.cols,
      mines_count: this.minesCount,
      mines_left: this.minesCount - this.flagCount,
      elapsed: Math.min(999, Math.floor(this.elapsed)),
      started: this.started,
      cell_state: this.cellState,
      visible_adj: visibleAdj,
      mine_flags: mineFlags,
      over: this.over,
      won: this.won,
      winners: this.won ? [0] : [],
      current_seat: 0,
      event: this.event,
    };
  }

  currentSeat(): number {
    return 0;
  }

  isOver(): boolean {
    return this.over;
  }

  noTimer(): boolean {
    return true;
  }

  roundScores(): number[] {
    return [this.won ? 1 : 0];
  }

  botAction(_seat: number): Record<string, unknown> {
    if (this.over) return { type: 'restart' };
    this._botSteps++;
    if (!this.started) {
      return { type: 'reveal', r: Math.floor(this.rows / 2), c: Math.floor(this.cols / 2) };
    }
    // 1. Flag obvious mines or reveal obvious safe cells around revealed numbers
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = this._idx(r, c);
        if (this.cellState[idx] !== 3 || this.adj[idx] <= 0) continue;
        const nbs = this._neighbors(r, c);
        const hidden: Array<[number, number, number]> = [];
        let flags = 0;
        for (const nb of nbs) {
          const st = this.cellState[nb[2]];
          if (st === 1) flags++;
          else if (st === 0 || st === 2) hidden.push(nb);
        }
        if (hidden.length > 0 && flags === this.adj[idx]) {
          return { type: 'chord', r, c };
        }
        if (hidden.length > 0 && flags + hidden.length === this.adj[idx]) {
          return { type: 'flag', r: hidden[0][0], c: hidden[0][1] };
        }
      }
    }
    // 2. Fallback: pick an unrevealed non-flagged cell (preferably safe if bot needs to finish smoke test)
    const hiddenCells: Array<[number, number, boolean]> = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = this._idx(r, c);
        if (this.cellState[idx] === 0 || this.cellState[idx] === 2) {
          hiddenCells.push([r, c, this.mines[idx]]);
        }
      }
    }
    if (hiddenCells.length === 0) return { type: 'restart' };
    const safe = hiddenCells.find((x) => !x[2]) ?? hiddenCells[0];
    return { type: 'reveal', r: safe[0], c: safe[1] };
  }

  botDelay(): number {
    return 0.15;
  }
}
