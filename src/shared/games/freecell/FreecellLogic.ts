import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';

export const FC_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function fcSuit(c: number): number {
  return Math.floor(c / 13);
}

export function fcRank(c: number): number {
  return (c % 13) + 1;
}

export function fcIsRed(su: number): boolean {
  return su === 1 || su === 3;
}

interface Snapshot {
  free: Array<number | null>;
  foundations: number[][];
  cols: number[][];
  moves: number;
}

export class FreecellLogic implements GameLogic {
  free: Array<number | null> = [null, null, null, null];
  foundations: number[][] = [[], [], [], []];
  cols: number[][] = Array.from({ length: 8 }, () => []);
  history: Snapshot[] = [];
  moves = 0;
  won = false;
  over = false;
  event = '';
  private _botSteps = 0;

  setup(_players: number[], _rules: Record<string, string>, _rn: number): void {
    const deck: number[] = [];
    for (let i = 0; i < 52; i++) deck.push(i);
    shuffle(deck);

    this.cols = Array.from({ length: 8 }, () => []);
    for (let i = 0; i < 52; i++) {
      this.cols[i % 8].push(deck[i]);
    }
    this.free = [null, null, null, null];
    this.foundations = [[], [], [], []];
    this.history = [];
    this.moves = 0;
    this.won = false;
    this.over = false;
    this._botSteps = 0;
    this.event = '空当接龙发牌完成，左上角有4个临时空当，右上角按花色 A→K 收牌';
  }

  private _saveSnap(): void {
    this.history.push({
      free: [...this.free],
      foundations: this.foundations.map((f) => [...f]),
      cols: this.cols.map((c) => [...c]),
      moves: this.moves,
    });
    if (this.history.length > 120) this.history.shift();
  }

  private _isOrderedStack(colIdx: number, cardIdx: number): boolean {
    const col = this.cols[colIdx];
    if (cardIdx < 0 || cardIdx >= col.length) return false;
    for (let i = cardIdx; i < col.length - 1; i++) {
      if (fcIsRed(fcSuit(col[i])) === fcIsRed(fcSuit(col[i + 1])) || fcRank(col[i]) !== fcRank(col[i + 1]) + 1) {
        return false;
      }
    }
    return true;
  }

  private _maxMovable(targetColEmpty: boolean): number {
    const emptyFree = this.free.filter((x) => x === null).length;
    let emptyCols = this.cols.filter((c) => c.length === 0).length;
    if (targetColEmpty && emptyCols > 0) emptyCols--;
    return (1 + emptyFree) * Math.pow(2, emptyCols);
  }

  private _canToFound(card: number, fIdx: number): boolean {
    if (fIdx < 0 || fIdx > 3) return false;
    return fcSuit(card) === fIdx && fcRank(card) === this.foundations[fIdx].length + 1;
  }

  private _canToCol(card: number, colIdx: number): boolean {
    if (colIdx < 0 || colIdx > 7) return false;
    const dst = this.cols[colIdx];
    if (dst.length === 0) return true;
    const top = dst[dst.length - 1];
    return fcIsRed(fcSuit(card)) !== fcIsRed(fcSuit(top)) && fcRank(card) === fcRank(top) - 1;
  }

  private _autoCollectSafe(): number {
    let moved = 0;
    let changed = true;
    while (changed) {
      changed = false;
      const minOppositeRed = Math.min(this.foundations[1].length, this.foundations[3].length);
      const minOppositeBlack = Math.min(this.foundations[0].length, this.foundations[2].length);
      const isSafe = (c: number) => {
        const r = fcRank(c);
        if (r <= 2) return true;
        const opp = fcIsRed(fcSuit(c)) ? minOppositeBlack : minOppositeRed;
        return r <= opp + 2;
      };
      for (let i = 0; i < 4; i++) {
        const c = this.free[i];
        if (c !== null && this._canToFound(c, fcSuit(c)) && isSafe(c)) {
          this.free[i] = null;
          this.foundations[fcSuit(c)].push(c);
          moved++;
          changed = true;
        }
      }
      for (let colIdx = 0; colIdx < 8; colIdx++) {
        const col = this.cols[colIdx];
        if (col.length > 0) {
          const c = col[col.length - 1];
          if (this._canToFound(c, fcSuit(c)) && isSafe(c)) {
            col.pop();
            this.foundations[fcSuit(c)].push(c);
            moved++;
            changed = true;
          }
        }
      }
    }
    return moved;
  }

  private _checkWin(): void {
    const total = this.foundations.reduce((s, f) => s + f.length, 0);
    if (total === 52) {
      this.won = true;
      this.over = true;
      this.event = `恭喜通关空当接龙！共用 ${this.moves} 步`;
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
      this.free = snap.free;
      this.foundations = snap.foundations;
      this.cols = snap.cols;
      this.moves = snap.moves;
      this.event = '已撤销上一步';
      return '';
    }

    if (type === 'giveup') {
      this.over = true;
      this.won = false;
      this.event = `本局结束，已收 ${this.foundations.reduce((s, f) => s + f.length, 0)}/52 张牌`;
      return '';
    }

    if (type === 'auto_collect') {
      this._saveSnap();
      let moved = 0;
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < 4; i++) {
          const c = this.free[i];
          if (c !== null && this._canToFound(c, fcSuit(c))) {
            this.free[i] = null;
            this.foundations[fcSuit(c)].push(c);
            moved++;
            changed = true;
          }
        }
        for (let colIdx = 0; colIdx < 8; colIdx++) {
          const col = this.cols[colIdx];
          if (col.length > 0) {
            const c = col[col.length - 1];
            if (this._canToFound(c, fcSuit(c))) {
              col.pop();
              this.foundations[fcSuit(c)].push(c);
              moved++;
              changed = true;
            }
          }
        }
      }
      if (moved === 0) {
        this.history.pop();
        return '当前没有可直接收入回收区的牌';
      }
      this.moves += moved;
      this.event = `自动收牌 ${moved} 张`;
      this._checkWin();
      return '';
    }

    if (type === 'auto_move') {
      const from = String(action.from ?? '');
      const fromIdx = Math.trunc(Number(action.fromIdx ?? 0));
      const cardIdx = Math.trunc(Number(action.cardIdx ?? -1));
      if (from === 'free' && fromIdx >= 0 && fromIdx < 4 && this.free[fromIdx] !== null) {
        const c = this.free[fromIdx]!;
        if (this._canToFound(c, fcSuit(c))) {
          return this.apply(seat, { type: 'move', from: 'free', fromIdx, to: 'found', toIdx: fcSuit(c) });
        }
        for (let t = 0; t < 8; t++) {
          if (this.cols[t].length > 0 && this._canToCol(c, t)) {
            return this.apply(seat, { type: 'move', from: 'free', fromIdx, to: 'col', toIdx: t });
          }
        }
        for (let t = 0; t < 8; t++) {
          if (this.cols[t].length === 0) {
            return this.apply(seat, { type: 'move', from: 'free', fromIdx, to: 'col', toIdx: t });
          }
        }
        return '这张牌暂时没地方放';
      }
      if (from === 'col' && fromIdx >= 0 && fromIdx < 8) {
        const col = this.cols[fromIdx];
        const ci = cardIdx < 0 ? col.length - 1 : cardIdx;
        if (!this._isOrderedStack(fromIdx, ci)) return '这段牌不是红黑交替递减序列';
        const moving = col.slice(ci);
        if (moving.length === 1 && this._canToFound(moving[0], fcSuit(moving[0]))) {
          return this.apply(seat, {
            type: 'move',
            from: 'col',
            fromIdx,
            cardIdx: ci,
            to: 'found',
            toIdx: fcSuit(moving[0]),
          });
        }
        for (let t = 0; t < 8; t++) {
          if (t !== fromIdx && this.cols[t].length > 0 && this._canToCol(moving[0], t)) {
            if (moving.length <= this._maxMovable(false)) {
              return this.apply(seat, { type: 'move', from: 'col', fromIdx, cardIdx: ci, to: 'col', toIdx: t });
            }
          }
        }
        if (moving.length === 1) {
          const ef = this.free.indexOf(null);
          if (ef >= 0) {
            return this.apply(seat, { type: 'move', from: 'col', fromIdx, cardIdx: ci, to: 'free', toIdx: ef });
          }
        }
        for (let t = 0; t < 8; t++) {
          if (t !== fromIdx && this.cols[t].length === 0 && moving.length <= this._maxMovable(true)) {
            return this.apply(seat, { type: 'move', from: 'col', fromIdx, cardIdx: ci, to: 'col', toIdx: t });
          }
        }
        return '没有可移动的位置或空当不足';
      }
      return '无效操作';
    }

    if (type === 'move') {
      const from = String(action.from ?? '');
      const fromIdx = Math.trunc(Number(action.fromIdx ?? 0));
      const to = String(action.to ?? '');
      const toIdx = Math.trunc(Number(action.toIdx ?? 0));
      let moving: number[] = [];

      if (from === 'free') {
        if (fromIdx < 0 || fromIdx > 3 || this.free[fromIdx] === null) return '空当为空';
        moving = [this.free[fromIdx]!];
      } else if (from === 'found') {
        if (fromIdx < 0 || fromIdx > 3 || this.foundations[fromIdx].length === 0) return '回收区为空';
        moving = [this.foundations[fromIdx][this.foundations[fromIdx].length - 1]];
      } else if (from === 'col') {
        if (fromIdx < 0 || fromIdx > 7) return '来源列无效';
        const col = this.cols[fromIdx];
        const ci = action.cardIdx !== undefined ? Math.trunc(Number(action.cardIdx)) : col.length - 1;
        if (!this._isOrderedStack(fromIdx, ci)) return '多张移动需红黑交替且点数连续递减';
        moving = col.slice(ci);
      } else {
        return '无效来源';
      }

      if (to === 'free') {
        if (toIdx < 0 || toIdx > 3 || this.free[toIdx] !== null) return '该空当已有牌';
        if (moving.length !== 1) return '空当只能放1张牌';
        this._saveSnap();
        if (from === 'free') this.free[fromIdx] = null;
        else if (from === 'found') this.foundations[fromIdx].pop();
        else this.cols[fromIdx].pop();
        this.free[toIdx] = moving[0];
        this.moves++;
        this._autoCollectSafe();
        this.event = `将 ${FC_RANK_TXT[fcRank(moving[0])]} 放入空当`;
        this._checkWin();
        return '';
      }

      if (to === 'found') {
        if (moving.length !== 1) return '只能一张一张收入回收区';
        if (!this._canToFound(moving[0], toIdx)) return '回收区需同花色按 A→K 依次放入';
        this._saveSnap();
        if (from === 'free') this.free[fromIdx] = null;
        else if (from === 'found') this.foundations[fromIdx].pop();
        else this.cols[fromIdx].pop();
        this.foundations[toIdx].push(moving[0]);
        this.moves++;
        this._autoCollectSafe();
        this.event = `收回 ${FC_RANK_TXT[fcRank(moving[0])]}`;
        this._checkWin();
        return '';
      }

      if (to === 'col') {
        if (from === 'col' && fromIdx === toIdx) return '不能放到同一列';
        if (!this._canToCol(moving[0], toIdx)) return '必须红黑交替且点数小1';
        const cap = this._maxMovable(this.cols[toIdx].length === 0);
        if (moving.length > cap) return `当前最多一次移动 ${cap} 张（空当或空列不够）`;
        this._saveSnap();
        if (from === 'free') this.free[fromIdx] = null;
        else if (from === 'found') this.foundations[fromIdx].pop();
        else this.cols[fromIdx].splice(this.cols[fromIdx].length - moving.length, moving.length);
        this.cols[toIdx].push(...moving);
        this.moves++;
        this._autoCollectSafe();
        this.event = `移动了 ${moving.length} 张牌`;
        this._checkWin();
        return '';
      }
      return '目标位置无效';
    }

    return '无效操作';
  }

  findHint(): { from: string; fromIdx: number; cardIdx: number; to: string; toIdx: number; desc: string } | null {
    for (let i = 0; i < 4; i++) {
      const c = this.free[i];
      if (c !== null && this._canToFound(c, fcSuit(c))) {
        return { from: 'free', fromIdx: i, cardIdx: 0, to: 'found', toIdx: fcSuit(c), desc: '将空当的牌收到回收区' };
      }
    }
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = this.cols[colIdx];
      if (col.length > 0) {
        const c = col[col.length - 1];
        if (this._canToFound(c, fcSuit(c))) {
          return { from: 'col', fromIdx: colIdx, cardIdx: col.length - 1, to: 'found', toIdx: fcSuit(c), desc: `将第${colIdx + 1}列顶牌收到回收区` };
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const c = this.free[i];
      if (c === null) continue;
      for (let t = 0; t < 8; t++) {
        if (this.cols[t].length > 0 && this._canToCol(c, t)) {
          return { from: 'free', fromIdx: i, cardIdx: 0, to: 'col', toIdx: t, desc: `将空当的牌移到第${t + 1}列` };
        }
      }
    }
    for (let f = 0; f < 8; f++) {
      const col = this.cols[f];
      if (col.length === 0) continue;
      let start = col.length - 1;
      while (start > 0 && this._isOrderedStack(f, start - 1)) start--;
      const head = col[start];
      for (let t = 0; t < 8; t++) {
        if (t === f) continue;
        if (this.cols[t].length === 0 && start === 0) continue;
        if (this._canToCol(head, t) && col.length - start <= this._maxMovable(this.cols[t].length === 0)) {
          return { from: 'col', fromIdx: f, cardIdx: start, to: 'col', toIdx: t, desc: `将第${f + 1}列移到第${t + 1}列` };
        }
      }
    }
    return null;
  }

  timeoutAction(_seat: number): Record<string, unknown> {
    return {};
  }

  botAction(_seat: number): Record<string, unknown> {
    if (this.over) return {};
    this._botSteps++;
    if (this._botSteps > 240) return { type: 'giveup' };
    const h = this.findHint();
    if (h) {
      return { type: 'move', from: h.from, fromIdx: h.fromIdx, cardIdx: h.cardIdx, to: h.to, toIdx: h.toIdx };
    }
    const ef = this.free.indexOf(null);
    if (ef >= 0) {
      for (let c = 0; c < 8; c++) {
        if (this.cols[c].length > 1) {
          return { type: 'move', from: 'col', fromIdx: c, cardIdx: this.cols[c].length - 1, to: 'free', toIdx: ef };
        }
      }
    }
    return { type: 'giveup' };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(0);
  }

  getStateFor(_seat: number): Record<string, unknown> {
    return {
      free: [...this.free],
      foundations: this.foundations.map((f) => [...f]),
      cols: this.cols.map((c) => [...c]),
      can_undo: this.history.length > 0,
      moves: this.moves,
      won: this.won,
      over: this.over,
      current_seat: this.currentSeat(),
      winners: this.winners(),
      event: this.event,
    };
  }
}
