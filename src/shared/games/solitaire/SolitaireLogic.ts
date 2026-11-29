import type { GameLogic } from '../../types.ts';
import { shuffle } from '../utils.ts';

export const SOL_RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function solSuit(c: number): number {
  return Math.floor(c / 13);
}

export function solRank(c: number): number {
  return (c % 13) + 1;
}

export function solIsRed(su: number): boolean {
  return su === 1 || su === 3;
}

interface Snapshot {
  stock: number[];
  waste: number[];
  foundations: number[][];
  cols: number[][];
  downCount: number[];
  moves: number;
  score: number;
}

export class SolitaireLogic implements GameLogic {
  drawCount = 1;
  stock: number[] = [];
  waste: number[] = [];
  foundations: number[][] = [[], [], [], []];
  cols: number[][] = [[], [], [], [], [], [], []];
  downCount: number[] = [0, 0, 0, 0, 0, 0, 0];
  history: Snapshot[] = [];
  moves = 0;
  score = 0;
  won = false;
  over = false;
  event = '';
  private _botSteps = 0;
  private _botDrawStreak = 0;

  setup(_players: number[], rules: Record<string, string>, _rn: number): void {
    this.drawCount = String(rules.draw ?? '1') === '3' ? 3 : 1;
    const deck: number[] = [];
    for (let i = 0; i < 52; i++) deck.push(i);
    shuffle(deck);

    this.cols = [[], [], [], [], [], [], []];
    this.downCount = [];
    let idx = 0;
    for (let c = 0; c < 7; c++) {
      for (let r = 0; r <= c; r++) {
        this.cols[c].push(deck[idx++]);
      }
      this.downCount.push(c);
    }
    this.stock = deck.slice(idx);
    this.waste = [];
    this.foundations = [[], [], [], []];
    this.history = [];
    this.moves = 0;
    this.score = 0;
    this.won = false;
    this.over = false;
    this._botSteps = 0;
    this._botDrawStreak = 0;
    this.event = `发牌完成（每次翻${this.drawCount}张），把4种花色按 A→K 收到右上角`;
  }

  private _saveSnap(): void {
    this.history.push({
      stock: [...this.stock],
      waste: [...this.waste],
      foundations: this.foundations.map((f) => [...f]),
      cols: this.cols.map((col) => [...col]),
      downCount: [...this.downCount],
      moves: this.moves,
      score: this.score,
    });
    if (this.history.length > 120) this.history.shift();
  }

  private _canToFound(card: number, fIdx: number): boolean {
    if (fIdx < 0 || fIdx > 3) return false;
    if (solSuit(card) !== fIdx) return false;
    return solRank(card) === this.foundations[fIdx].length + 1;
  }

  private _canToCol(card: number, colIdx: number): boolean {
    if (colIdx < 0 || colIdx > 6) return false;
    const target = this.cols[colIdx];
    const r = solRank(card);
    if (target.length === 0) return r === 13;
    const top = target[target.length - 1];
    return solIsRed(solSuit(card)) !== solIsRed(solSuit(top)) && r === solRank(top) - 1;
  }

  private _checkWin(): void {
    const totalFound = this.foundations.reduce((s, f) => s + f.length, 0);
    if (totalFound === 52) {
      this.won = true;
      this.over = true;
      this.event = `恭喜通关！共走了 ${this.moves} 步，得分 ${this.score}`;
    }
  }

  private _revealIfNeeded(colIdx: number): void {
    if (colIdx < 0 || colIdx > 6) return;
    const len = this.cols[colIdx].length;
    if (len > 0 && this.downCount[colIdx] >= len) {
      this.downCount[colIdx] = len - 1;
      this.score += 5;
    } else if (len === 0) {
      this.downCount[colIdx] = 0;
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
      this.waste = snap.waste;
      this.foundations = snap.foundations;
      this.cols = snap.cols;
      this.downCount = snap.downCount;
      this.moves = snap.moves;
      this.score = snap.score;
      this.event = '已撤销上一步';
      return '';
    }

    if (type === 'giveup') {
      this.over = true;
      this.won = false;
      this.event = `本局结束，共完成 ${this.foundations.reduce((s, f) => s + f.length, 0)}/52 张牌`;
      return '';
    }

    if (type === 'draw') {
      if (this.stock.length === 0 && this.waste.length === 0) return '牌堆已经空了';
      this._saveSnap();
      if (this.stock.length > 0) {
        const n = Math.min(this.drawCount, this.stock.length);
        for (let i = 0; i < n; i++) {
          this.waste.push(this.stock.pop()!);
        }
        this.event = `翻出 ${n} 张牌`;
      } else {
        this.stock = [...this.waste].reverse();
        this.waste = [];
        this.score = Math.max(0, this.score - 20);
        this.event = '废牌重新洗回发牌堆';
      }
      this.moves++;
      return '';
    }

    if (type === 'auto_complete') {
      const allUp = this.stock.length === 0 && this.waste.length === 0 && this.downCount.every((d) => d === 0);
      if (!allUp) {
        // Try moving one safe card to foundation
        if (this.waste.length > 0) {
          const top = this.waste[this.waste.length - 1];
          const su = solSuit(top);
          if (this._canToFound(top, su)) {
            return this.apply(seat, { type: 'move', from: 'waste', fromIdx: 0, to: 'found', toIdx: su });
          }
        }
        for (let c = 0; c < 7; c++) {
          const col = this.cols[c];
          if (col.length > 0) {
            const top = col[col.length - 1];
            const su = solSuit(top);
            if (this._canToFound(top, su)) {
              return this.apply(seat, {
                type: 'move',
                from: 'col',
                fromIdx: c,
                cardIdx: col.length - 1,
                to: 'found',
                toIdx: su,
              });
            }
          }
        }
        return '还有未翻开的牌，暂时不能一键全收';
      }
      this._saveSnap();
      let moved = 0;
      let progress = true;
      while (progress) {
        progress = false;
        for (let c = 0; c < 7; c++) {
          const col = this.cols[c];
          if (col.length > 0) {
            const top = col[col.length - 1];
            const su = solSuit(top);
            if (this._canToFound(top, su)) {
              this.foundations[su].push(col.pop()!);
              this.score += 10;
              this.moves++;
              moved++;
              progress = true;
            }
          }
        }
      }
      this._checkWin();
      if (!this.over) this.event = moved > 0 ? `自动收牌 ${moved} 张` : '没有可自动收的牌';
      return '';
    }

    if (type === 'auto_move') {
      const from = String(action.from ?? '');
      const fromIdx = Math.trunc(Number(action.fromIdx ?? 0));
      const cardIdx = Math.trunc(Number(action.cardIdx ?? -1));
      if (from === 'waste' && this.waste.length > 0) {
        const card = this.waste[this.waste.length - 1];
        const su = solSuit(card);
        if (this._canToFound(card, su)) {
          return this.apply(seat, { type: 'move', from: 'waste', fromIdx: 0, to: 'found', toIdx: su });
        }
        for (let c = 0; c < 7; c++) {
          if (this._canToCol(card, c)) {
            return this.apply(seat, { type: 'move', from: 'waste', fromIdx: 0, to: 'col', toIdx: c });
          }
        }
        return '这张牌暂时没地方放';
      }
      if (from === 'col' && fromIdx >= 0 && fromIdx < 7) {
        const col = this.cols[fromIdx];
        const ci = cardIdx < 0 ? col.length - 1 : cardIdx;
        if (ci < this.downCount[fromIdx] || ci >= col.length) return '这张牌不能移动';
        const card = col[ci];
        if (ci === col.length - 1) {
          const su = solSuit(card);
          if (this._canToFound(card, su)) {
            return this.apply(seat, { type: 'move', from: 'col', fromIdx, cardIdx: ci, to: 'found', toIdx: su });
          }
        }
        for (let c = 0; c < 7; c++) {
          if (c !== fromIdx && this._canToCol(card, c)) {
            return this.apply(seat, { type: 'move', from: 'col', fromIdx, cardIdx: ci, to: 'col', toIdx: c });
          }
        }
        return '这组牌暂时没地方放';
      }
      return '无效操作';
    }

    if (type === 'move') {
      const from = String(action.from ?? '');
      const fromIdx = Math.trunc(Number(action.fromIdx ?? 0));
      const to = String(action.to ?? '');
      const toIdx = Math.trunc(Number(action.toIdx ?? 0));
      let moving: number[] = [];

      if (from === 'waste') {
        if (this.waste.length === 0) return '废牌区为空';
        moving = [this.waste[this.waste.length - 1]];
      } else if (from === 'found') {
        if (fromIdx < 0 || fromIdx > 3 || this.foundations[fromIdx].length === 0) return '回收区为空';
        moving = [this.foundations[fromIdx][this.foundations[fromIdx].length - 1]];
      } else if (from === 'col') {
        if (fromIdx < 0 || fromIdx > 6) return '来源列无效';
        const col = this.cols[fromIdx];
        const ci = action.cardIdx !== undefined ? Math.trunc(Number(action.cardIdx)) : col.length - 1;
        if (ci < this.downCount[fromIdx] || ci >= col.length) return '盖着的牌不能移动';
        moving = col.slice(ci);
      } else {
        return '无效来源';
      }

      if (moving.length === 0) return '没有选中牌';

      if (to === 'found') {
        if (moving.length !== 1) return '只能一张一张收到回收区';
        if (!this._canToFound(moving[0], toIdx)) return '回收区需同花色按 A→K 依次放入';
        this._saveSnap();
        if (from === 'waste') this.waste.pop();
        else if (from === 'col') {
          this.cols[fromIdx].pop();
          this._revealIfNeeded(fromIdx);
        } else if (from === 'found') {
          this.foundations[fromIdx].pop();
        }
        this.foundations[toIdx].push(moving[0]);
        this.score += 10;
        this.moves++;
        this.event = `收回 ${SOL_RANK_TXT[solRank(moving[0])]}`;
        this._checkWin();
        return '';
      }

      if (to === 'col') {
        if (from === 'col' && fromIdx === toIdx) return '不能放到同一列';
        if (!this._canToCol(moving[0], toIdx)) return '必须红黑交替且点数小1（空列只能放K）';
        this._saveSnap();
        if (from === 'waste') {
          this.waste.pop();
          this.score += 5;
        } else if (from === 'found') {
          this.foundations[fromIdx].pop();
          this.score = Math.max(0, this.score - 15);
        } else if (from === 'col') {
          this.cols[fromIdx].splice(this.cols[fromIdx].length - moving.length, moving.length);
          this._revealIfNeeded(fromIdx);
        }
        this.cols[toIdx].push(...moving);
        this.moves++;
        this.event = `移动了 ${moving.length} 张牌`;
        return '';
      }
      return '目标位置无效';
    }

    return '无效操作';
  }

  findHint(): { from: string; fromIdx: number; cardIdx: number; to: string; toIdx: number; desc: string } | null {
    if (this.waste.length > 0) {
      const w = this.waste[this.waste.length - 1];
      const su = solSuit(w);
      if (this._canToFound(w, su)) {
        return { from: 'waste', fromIdx: 0, cardIdx: 0, to: 'found', toIdx: su, desc: '将废牌区的牌收到回收区' };
      }
    }
    for (let c = 0; c < 7; c++) {
      const col = this.cols[c];
      if (col.length > 0) {
        const top = col[col.length - 1];
        const su = solSuit(top);
        if (this._canToFound(top, su)) {
          return { from: 'col', fromIdx: c, cardIdx: col.length - 1, to: 'found', toIdx: su, desc: '将列顶牌收到回收区' };
        }
      }
    }
    // Prefer moving a stack that reveals a face-down card or frees a column for K
    for (let c = 0; c < 7; c++) {
      const col = this.cols[c];
      const dc = this.downCount[c];
      if (dc >= col.length) continue;
      const head = col[dc];
      for (let t = 0; t < 7; t++) {
        if (t === c) continue;
        if (solRank(head) === 13 && dc === 0 && this.cols[t].length === 0) continue;
        if (this._canToCol(head, t)) {
          return { from: 'col', fromIdx: c, cardIdx: dc, to: 'col', toIdx: t, desc: `移动第${c + 1}列到第${t + 1}列` };
        }
      }
    }
    if (this.waste.length > 0) {
      const w = this.waste[this.waste.length - 1];
      for (let t = 0; t < 7; t++) {
        if (this._canToCol(w, t)) {
          return { from: 'waste', fromIdx: 0, cardIdx: 0, to: 'col', toIdx: t, desc: `将废牌移到第${t + 1}列` };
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
    if (this._botSteps > 240) {
      return { type: 'giveup' };
    }
    const allUp = this.stock.length === 0 && this.waste.length === 0 && this.downCount.every((d) => d === 0);
    if (allUp) return { type: 'auto_complete' };
    const h = this.findHint();
    if (h) {
      this._botDrawStreak = 0;
      return { type: 'move', from: h.from, fromIdx: h.fromIdx, cardIdx: h.cardIdx, to: h.to, toIdx: h.toIdx };
    }
    if ((this.stock.length > 0 || this.waste.length > 0) && this._botDrawStreak < 30) {
      this._botDrawStreak++;
      return { type: 'draw' };
    }
    return { type: 'giveup' };
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(0);
  }

  getStateFor(_seat: number): Record<string, unknown> {
    return {
      draw_count: this.drawCount,
      stock_count: this.stock.length,
      waste: [...this.waste],
      foundations: this.foundations.map((f) => [...f]),
      cols: this.cols.map((c) => [...c]),
      down_count: [...this.downCount],
      can_undo: this.history.length > 0,
      can_auto:
        this.stock.length === 0 &&
        this.waste.length === 0 &&
        this.downCount.every((d) => d === 0) &&
        !this.over,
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
