import type { GameLogic } from '../../types.ts';
import { randRange, shuffle } from '../utils.ts';

export const LLK_KINDS = [
  '福', '禄', '寿', '喜', '财', '吉', '祥', '如', '意', '春', '夏', '秋', '冬',
  '梅', '兰', '竹', '菊', '龙', '凤', '虎', '鹤', '鹿', '松', '日', '月', '星', '云', '山',
];

const SIZES: Record<string, [number, number]> = {
  small: [10, 6],
  normal: [14, 8],
  large: [16, 9],
};

const BOT_SPEED: Record<string, [number, number]> = {
  easy: [4.0, 7.0],
  normal: [2.5, 4.5],
  hard: [1.4, 2.6],
};

export class LlkLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  W = 14;
  H = 8;
  players: number[] = [];
  boards: Record<number, number[]> = {};
  scores: Record<number, number> = {};
  hints: Record<number, number> = {};
  shuffles: Record<number, number> = {};
  last: Record<number, number[]> = {};
  done: number[] = [];
  timeLeft = 300;
  over = false;
  winnersList: number[] = [];
  event = '';
  botCd: Record<number, number> = {};
  botSpeed: [number, number] = [2.5, 4.5];
  private syncAccum = 0;
  hintPair: Record<number, number[]> = {};

  setup(seatList: number[], gameRules: Record<string, unknown>): void {
    this.rules = { ...gameRules };
    const sz = SIZES[String(this.rules.size ?? 'normal')] ?? SIZES.normal;
    this.W = sz[0];
    this.H = sz[1];
    const tl = Number(this.rules.time ?? 300);
    this.timeLeft = Number.isFinite(tl) && tl > 0 ? tl : 300;
    this.botSpeed = BOT_SPEED[String(this.rules.level ?? 'normal')] ?? BOT_SPEED.normal;
    this.players = seatList.map((s) => Number(s));
    const base = this.newBoard();
    this.boards = {};
    this.scores = {};
    this.hints = {};
    this.shuffles = {};
    this.last = {};
    this.botCd = {};
    for (const s of this.players) {
      this.boards[s] = [...base];
      this.scores[s] = 0;
      this.hints[s] = 3;
      this.shuffles[s] = 2;
      this.last[s] = [];
      this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]) + 1.0;
    }
    this.done = [];
    this.over = false;
    this.winnersList = [];
    this.syncAccum = 0;
    this.hintPair = {};
    this.event =
      this.players.length === 1
        ? `开始！${Math.floor(this.timeLeft)}秒内消完全部${this.W * this.H}张牌`
        : `开始！比谁先消完${this.W * this.H}张牌`;
  }

  private gw(): number {
    return this.W + 2;
  }

  private gh(): number {
    return this.H + 2;
  }

  private newBoard(): number[] {
    const tiles: number[] = [];
    const pairs = Math.floor((this.W * this.H) / 2);
    const kinds = Math.min(LLK_KINDS.length, Math.max(Math.floor(pairs / 2), 1));
    for (let k = 0; k < pairs; k++) {
      const t = k % kinds;
      tiles.push(t, t);
    }
    const b = new Array(this.gw() * this.gh()).fill(-1);
    for (let guard = 0; guard < 50; guard++) {
      shuffle(tiles);
      let k = 0;
      for (let y = 0; y < this.H; y++) {
        for (let x = 0; x < this.W; x++) {
          b[(y + 1) * this.gw() + x + 1] = tiles[k++];
        }
      }
      if (this.findPair(b).length > 0) break;
    }
    return b;
  }

  isOver(): boolean {
    return this.over;
  }

  currentSeat(): number {
    return -1;
  }

  botDelay(): number {
    return 1.0;
  }

  connectPath(b: number[], a: number, c: number): [number, number][] {
    if (a === c || b[a] < 0 || b[a] !== b[c]) return [];
    const gw = this.gw();
    const gh = this.gh();
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const start: [number, number] = [a % gw, Math.floor(a / gw)];
    const goal: [number, number] = [c % gw, Math.floor(c / gw)];
    const best = new Map<number, number>();
    const queue: [[number, number], number, number, [number, number][]][] = [];
    for (let d = 0; d < 4; d++) {
      queue.push([start, d, 0, [start]]);
    }
    while (queue.length > 0) {
      const [p, d2, turns, pts] = queue.shift()!;
      const np: [number, number] = [p[0] + dirs[d2][0], p[1] + dirs[d2][1]];
      if (np[0] < 0 || np[1] < 0 || np[0] >= gw || np[1] >= gh) continue;
      const idx = np[1] * gw + np[0];
      if (np[0] === goal[0] && np[1] === goal[1]) {
        return [...pts, np];
      }
      if (b[idx] !== -1) continue;
      const key = idx * 4 + d2;
      const prevBest = best.get(key);
      if (prevBest !== undefined && prevBest <= turns) continue;
      best.set(key, turns);
      for (let nd = 0; nd < 4; nd++) {
        if (nd === d2) {
          queue.unshift([np, nd, turns, pts]);
        } else if (
          turns < 2 &&
          !(dirs[nd][0] === -dirs[d2][0] && dirs[nd][1] === -dirs[d2][1])
        ) {
          queue.push([np, nd, turns + 1, [...pts, np]]);
        }
      }
    }
    return [];
  }

  findPair(b: number[]): number[] {
    const byKind = new Map<number, number[]>();
    for (let i = 0; i < b.length; i++) {
      const k = b[i];
      if (k >= 0) {
        const list = byKind.get(k);
        if (list) list.push(i);
        else byKind.set(k, [i]);
      }
    }
    const ks = shuffle(Array.from(byKind.keys()));
    for (const k of ks) {
      const arr = byKind.get(k)!;
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          if (this.connectPath(b, arr[i], arr[j]).length > 0) {
            return [arr[i], arr[j]];
          }
        }
      }
    }
    return [];
  }

  private left(s: number): number {
    let n = 0;
    for (const v of this.boards[s]) {
      if (v >= 0) n += 1;
    }
    return n;
  }

  private reshuffle(s: number): void {
    const b = this.boards[s];
    const cells: number[] = [];
    const vals: number[] = [];
    for (let i = 0; i < b.length; i++) {
      if (b[i] >= 0) {
        cells.push(i);
        vals.push(b[i]);
      }
    }
    for (let guard = 0; guard < 60; guard++) {
      shuffle(vals);
      for (let k = 0; k < cells.length; k++) {
        b[cells[k]] = vals[k];
      }
      if (cells.length === 0 || this.findPair(b).length > 0) return;
    }
  }

  private lbl(s: number): string {
    return `座位${s + 1}`;
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    if (!(seat in this.boards)) return '你不在这局游戏里';
    if (this.done.includes(seat)) return '你已经消完了';
    const t = String(a.type ?? '');
    const b = this.boards[seat];
    if (t === 'pick') {
      const i = Number(a.a ?? -1);
      const j = Number(a.b ?? -1);
      if (i < 0 || j < 0 || i >= b.length || j >= b.length) return '位置无效';
      if (b[i] < 0 || b[i] !== b[j]) return '两张牌不一样';
      const path = this.connectPath(b, i, j);
      if (path.length === 0) return '连不上（最多拐两个弯）';
      b[i] = -1;
      b[j] = -1;
      delete this.hintPair[seat];
      this.last[seat] = path.map((p) => p[1] * this.gw() + p[0]);
      this.scores[seat] = (this.scores[seat] ?? 0) + 10;
      if (this.left(seat) === 0) {
        this.done.push(seat);
        this.scores[seat] = (this.scores[seat] ?? 0) + Math.floor(this.timeLeft);
        this.event = `${this.lbl(seat)} 全部消完！`;
        this.finish();
      } else if (this.findPair(b).length === 0) {
        this.reshuffle(seat);
        if (seat === this.players[0] || this.players.length === 1) {
          this.event = '没有能消的牌了，自动重排';
        }
      }
      return '';
    }
    if (t === 'hint') {
      if ((this.hints[seat] ?? 0) <= 0) return '提示用完了';
      this.hints[seat] -= 1;
      this.hintPair[seat] = this.findPair(b);
      return '';
    }
    if (t === 'shuffle') {
      if ((this.shuffles[seat] ?? 0) <= 0) return '重排用完了';
      this.shuffles[seat] -= 1;
      this.reshuffle(seat);
      delete this.hintPair[seat];
      return '';
    }
    return '无效操作';
  }

  tick(dt: number): boolean {
    if (this.over) return false;
    this.timeLeft -= dt;
    for (const s of Object.keys(this.botCd)) {
      const k = Number(s);
      this.botCd[k] -= dt;
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.event = '时间到！';
      this.finish();
      return true;
    }
    this.syncAccum += dt;
    if (this.syncAccum >= 5.0) {
      this.syncAccum = 0;
      return true;
    }
    return false;
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over || !(s in this.boards) || this.done.includes(s) || (this.botCd[s] ?? 1) > 0) {
      return {};
    }
    this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]);
    const p = this.findPair(this.boards[s]);
    if (p.length === 0) {
      return (this.shuffles[s] ?? 0) > 0 ? { type: 'shuffle' } : {};
    }
    return { type: 'pick', a: p[0], b: p[1] };
  }

  private finish(): void {
    this.over = true;
    if (this.players.length === 1) {
      const s = this.players[0];
      if (this.done.includes(s)) {
        this.winnersList = [s];
        this.event += `得分 ${this.scores[s]}`;
      } else {
        this.winnersList = [];
        this.event += `还剩 ${this.left(s)} 张没消，挑战失败`;
      }
      return;
    }
    if (this.done.length > 0) {
      this.winnersList = [this.done[0]];
    } else {
      let best = -1;
      for (const s of this.players) {
        const v = this.W * this.H - this.left(s);
        if (v > best) {
          best = v;
          this.winnersList = [s];
        } else if (v === best) {
          this.winnersList.push(s);
        }
      }
      this.event += '按消掉的数量排名';
    }
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const me = v in this.boards ? v : this.players.length > 0 ? this.players[0] : -1;
    const others = this.players.map((s) => ({
      seat: s,
      left: this.left(s),
      score: this.scores[s],
      done: this.done.includes(s),
    }));
    return {
      hint: [...(this.hintPair[me] ?? [])],
      w: this.W,
      h: this.H,
      board: me >= 0 ? [...this.boards[me]] : [],
      me,
      playing: v in this.boards,
      score: this.scores[me] ?? 0,
      hints: this.hints[me] ?? 0,
      shuffles: this.shuffles[me] ?? 0,
      last: [...(this.last[me] ?? [])],
      players: others,
      time_left: this.timeLeft,
      current_seat: -1,
      over: this.over,
      winners: [...this.winnersList],
      event: this.event,
    };
  }

  roundScores(): number[] {
    if (this.players.length <= 1) {
      return [this.winnersList.includes(this.players[0] ?? 0) ? 1 : 0];
    }
    const mx = Math.max(0, ...this.players);
    const out = new Array(mx + 1).fill(0);
    for (const s of this.players) {
      out[s] = this.winnersList.length === 0 ? 0 : this.winnersList.includes(s) ? 1 : -1;
    }
    return out;
  }
}
