import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';

export const SPD_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function spdSuit(c: number): number {
  return Math.floor((c % 52) / 13);
}

export function spdRank(c: number): number {
  return (c % 13) + 1;
}

interface Snapshot {
  stock: number[];
  cols: number[][];
  downCount: number[];
  completed: number[];
  moves: number;
  score: number;
}

export class SpiderLogic implements GameLogic {
  numSuits = 1;
  stock: number[] = [];
  cols: number[][] = [];
  downCount: number[] = [];
  completed: number[] = [];
  history: Snapshot[] = [];
  moves = 0;
  score = 500;
  won = false;
  over = false;
  event = '';
  private _botSteps = 0;
  private _lastMoveSig = '';

  setup(_players: number[], rules: Record<string, string>, _rn: number): void {
    const s = String(rules.suits ?? '1');
    this.numSuits = s === '4' ? 4 : s === '2' ? 2 : 1;

    const deck: number[] = [];
    if (this.numSuits === 1) {
      for (let copy = 0; copy < 8; copy++) {
        for (let r = 0; r < 13; r++) deck.push(copy * 52 + r);
      }
    } else if (this.numSuits === 2) {
      for (let copy = 0; copy < 4; copy++) {
        for (let su = 0; su < 2; su++) {
          for (let r = 0; r < 13; r++) deck.push(copy * 52 + su * 13 + r);
        }
      }
    } else {
      for (let copy = 0; copy < 2; copy++) {
        for (let su = 0; su < 4; su++) {
          for (let r = 0; r < 13; r++) deck.push(copy * 52 + su * 13 + r);
        }
      }
    }
    shuffle(deck);

    this.cols = Array.from({ length: 10 }, () => []);
    this.downCount = [];
    let idx = 0;
    for (let c = 0; c < 10; c++) {
      const cnt = c < 4 ? 6 : 5;
      for (let k = 0; k < cnt; k++) {
        this.cols[c].push(deck[idx++]);
      }
      this.downCount.push(cnt - 1);
    }
    this.stock = deck.slice(idx);
    this.completed = [];
    this.history = [];
    this.moves = 0;
    this.score = 500;
    this.won = false;
    this.over = false;
    this._botSteps = 0;
    this._lastMoveSig = '';
    const modeTxt = this.numSuits === 1 ? '单花色' : this.numSuits === 2 ? '双花色' : '四花色';
    this.event = `蜘蛛纸牌（${modeTxt}）发牌完成，凑齐同花色 K→A 即可自动收起`;
  }

  private _saveSnap(): void {
    this.history.push({
      stock: [...this.stock],
      cols: this.cols.map((c) => [...c]),
      downCount: [...this.downCount],
      completed: [...this.completed],
      moves: this.moves,
      score: this.score,
    });
    if (this.history.length > 100) this.history.shift();
  }

  private _isMovableTail(colIdx: number, cardIdx: number): boolean {
    const col = this.cols[colIdx];
    if (cardIdx < this.downCount[colIdx] || cardIdx >= col.length) return false;
    for (let i = cardIdx; i < col.length - 1; i++) {
      if (spdSuit(col[i]) !== spdSuit(col[i + 1]) || spdRank(col[i]) !== spdRank(col[i + 1]) + 1) {
        return false;
      }
    }
    return true;
  }

  private _revealIfNeeded(colIdx: number): void {
    const len = this.cols[colIdx].length;
    if (len > 0 && this.downCount[colIdx] >= len) {
      this.downCount[colIdx] = len - 1;
    } else if (len === 0) {
      this.downCount[colIdx] = 0;
    }
  }

  private _checkCompletedRun(colIdx: number): number {
    const col = this.cols[colIdx];
    const dc = this.downCount[colIdx];
    if (col.length - dc < 13) return 0;
    const start = col.length - 13;
    const su = spdSuit(col[start]);
    for (let k = 0; k < 13; k++) {
      const c = col[start + k];
      if (spdSuit(c) !== su || spdRank(c) !== 13 - k) return 0;
    }
    col.splice(start, 13);
    this.completed.push(su);
    this._revealIfNeeded(colIdx);
    this.score += 100;
    return 1;
  }

  private _checkWin(): void {
    if (this.completed.length >= 8) {
      this.won = true;
      this.over = true;
      this.event = `恭喜收齐全部8副同花色！用时 ${this.moves} 步，得分 ${this.score}`;
    }
  }

  isOver(): boolean {
    return this.over;
  }

  currentSeat(): number {
    return this.over ? -1 : 0;
  }

  botDelay(): number {
    return 0.15;
  }

  winners(): number[] {
    return this.won ? [0] : [];
  }

  roundScores(): number[] {
    return [this.won ? 1 : 0];
  }

  apply(seat: number, action: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    if (seat !== 0) return '不是你的回合';
    const type = String(action.type ?? '');

    if (type === 'undo') {
      const snap = this.history.pop();
      if (!snap) return '没有可撤销的步骤';
      this.stock = snap.stock;
      this.cols = snap.cols;
      this.downCount = snap.downCount;
      this.completed = snap.completed;
      this.moves = snap.moves;
      this.score = snap.score;
      this.event = '已撤销上一步';
      return '';
    }

    if (type === 'giveup') {
      this.over = true;
      this.won = false;
      this.event = `本局结束，共收起 ${this.completed.length}/8 组`;
      return '';
    }

    if (type === 'deal') {
      if (this.stock.length < 10) return '发牌堆已发完';
      const totalCards = this.cols.reduce((s, c) => s + c.length, 0);
      if (totalCards >= 10 && this.cols.some((c) => c.length === 0)) {
        return '有空列时请先放牌填满空列再发牌';
      }
      this._saveSnap();
      let collected = 0;
      for (let c = 0; c < 10; c++) {
        this.cols[c].push(this.stock.pop()!);
        collected += this._checkCompletedRun(c);
      }
      this.moves++;
      this.score = Math.max(0, this.score - 1);
      this.event = collected > 0 ? `发了一轮新牌，并自动收起 ${collected} 组！` : '已发一轮新牌';
      this._checkWin();
      return '';
    }

    if (type === 'move') {
      const fromIdx = Math.trunc(Number(action.fromIdx ?? -1));
      const cardIdx = Math.trunc(Number(action.cardIdx ?? -1));
      const toIdx = Math.trunc(Number(action.toIdx ?? -1));
      if (fromIdx < 0 || fromIdx >= 10 || toIdx < 0 || toIdx >= 10 || fromIdx === toIdx) {
        return '列选择无效';
      }
      if (!this._isMovableTail(fromIdx, cardIdx)) {
        return '只能拖动同花色连续递减的牌组';
      }
      const moving = this.cols[fromIdx].slice(cardIdx);
      const dst = this.cols[toIdx];
      if (dst.length > 0 && spdRank(dst[dst.length - 1]) !== spdRank(moving[0]) + 1) {
        return '只能放到比它大1点的牌下面';
      }
      this._saveSnap();
      this.cols[fromIdx].splice(cardIdx, moving.length);
      this._revealIfNeeded(fromIdx);
      this.cols[toIdx].push(...moving);
      this.moves++;
      this.score = Math.max(0, this.score - 1);
      const collected = this._checkCompletedRun(toIdx);
      this.event = collected > 0 ? `收起一组同花色 K→A！` : `移动了 ${moving.length} 张牌`;
      this._checkWin();
      return '';
    }

    return '无效操作';
  }

  findHint(): { fromIdx: number; cardIdx: number; toIdx: number; desc: string } | null {
    let bestScore = -999;
    let best: { fromIdx: number; cardIdx: number; toIdx: number; desc: string } | null = null;
    for (let f = 0; f < 10; f++) {
      const col = this.cols[f];
      const dc = this.downCount[f];
      for (let ci = dc; ci < col.length; ci++) {
        if (!this._isMovableTail(f, ci)) continue;
        // Skip breaking an already connected same-suit parent unless moving whole suit run
        const head = col[ci];
        const attachedSameSuit =
          ci > dc && spdSuit(col[ci - 1]) === spdSuit(head) && spdRank(col[ci - 1]) === spdRank(head) + 1;
        if (attachedSameSuit) continue;

        for (let t = 0; t < 10; t++) {
          if (t === f) continue;
          const dst = this.cols[t];
          if (dst.length === 0) {
            if (ci === 0) continue; // pointless empty->empty
            const sc = dc > 0 && ci === dc ? 4 : 1;
            if (sc > bestScore) {
              bestScore = sc;
              best = { fromIdx: f, cardIdx: ci, toIdx: t, desc: `将第${f + 1}列移到空列${t + 1}` };
            }
          } else if (spdRank(dst[dst.length - 1]) === spdRank(head) + 1) {
            const sameSuit = spdSuit(dst[dst.length - 1]) === spdSuit(head);
            const reveals = ci === dc && dc > 0;
            const sc = (sameSuit ? 10 : 3) + (reveals ? 6 : 0);
            if (sc > bestScore) {
              bestScore = sc;
              best = { fromIdx: f, cardIdx: ci, toIdx: t, desc: `将第${f + 1}列移到第${t + 1}列` };
            }
          }
        }
      }
    }
    return best;
  }

  timeoutAction(_seat: number): Record<string, unknown> {
    return {};
  }

  botAction(_seat: number): Record<string, unknown> {
    if (this.over) return {};
    this._botSteps++;
    if (this._botSteps > 220) {
      return { type: 'giveup' };
    }
    const h = this.findHint();
    if (h) {
      const sig = `${h.fromIdx}:${h.cardIdx}:${h.toIdx}`;
      if (sig !== this._lastMoveSig) {
        this._lastMoveSig = `${h.toIdx}:${this.cols[h.toIdx].length}:${h.fromIdx}`;
        return { type: 'move', fromIdx: h.fromIdx, cardIdx: h.cardIdx, toIdx: h.toIdx };
      }
    }
    if (this.stock.length >= 10 && !this.cols.some((c) => c.length === 0)) {
      this._lastMoveSig = '';
      return { type: 'deal' };
    }
    return { type: 'giveup' };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(0);
  }

  getStateFor(_seat: number): Record<string, unknown> {
    return {
      num_suits: this.numSuits,
      stock_deals: Math.floor(this.stock.length / 10),
      cols: this.cols.map((c) => [...c]),
      down_count: [...this.downCount],
      completed: [...this.completed],
      can_undo: this.history.length > 0,
      moves: this.moves,
      score: this.score,
      won: this.won,
      over: this.over,
      current_seat: this.currentSeat(),
      winners: this.winners(),
      event: this.event,
    };
  }
}
