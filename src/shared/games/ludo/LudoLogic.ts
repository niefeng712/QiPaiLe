import type { GameLogic } from '../../types.ts';
import { randInt } from '../utils.ts';

export const TRACK_LEN = 52;
export const LAST_MAIN = 50;
export const FINISH = 56;
export const JUMP = 4;
export const CNAMES = ['红方', '黄方', '蓝方', '绿方'];

export class LudoLogic implements GameLogic {
  players: number[] = [];
  pos: number[][] = [];
  turn = 0;
  phase = 'roll';
  dice = 0;
  movable: number[] = [];
  sixCount = 0;
  finishedOrder: number[] = [];
  over = false;
  event = '';
  rules: Record<string, unknown> = {};

  setup(seatList: number[], gameRules: Record<string, unknown>, roundNo = 1): void {
    this.players = seatList.map((s) => Number(s)).sort((a, b) => a - b);
    this.rules = { ...gameRules };
    this.pos = [
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
    ];
    this.turn = (Math.max(roundNo, 1) - 1) % this.players.length;
    this.phase = 'roll';
    this.dice = 0;
    this.movable = [];
    this.sixCount = 0;
    this.finishedOrder = [];
    this.over = false;
    this.event = `游戏开始，${CNAMES[this.players[this.turn]]}先掷骰子`;
  }

  isOver(): boolean {
    return this.over;
  }

  currentSeat(): number {
    if (this.over) return -1;
    return this.players[this.turn];
  }

  botDelay(): number {
    return 0.7;
  }

  private square(seat: number, p: number): number {
    return (seat * 13 + p) % TRACK_LEN;
  }

  private canTakeoff(d: number): boolean {
    if (d === 6) return true;
    return d === 5 && String(this.rules.takeoff ?? '6') === '56';
  }

  private target(p: number, d: number): number {
    if (p < 0) return 0;
    let t = p + d;
    if (t > FINISH) {
      if (String(this.rules.over ?? 'bounce') === 'bounce') {
        t = FINISH - (t - FINISH);
      } else {
        t = FINISH;
      }
    }
    return t;
  }

  private jumpApplies(p: number, t: number): boolean {
    if (String(this.rules.jump ?? 'on') !== 'on') return false;
    return p >= 0 && t > 0 && t <= LAST_MAIN && t % 4 === 0 && t + JUMP <= LAST_MAIN;
  }

  private computeMovable(seat: number, d: number): number[] {
    const res: number[] = [];
    for (let i = 0; i < 4; i++) {
      const p = this.pos[seat][i];
      if (p === FINISH) continue;
      if (p === -1) {
        if (this.canTakeoff(d)) res.push(i);
      } else {
        res.push(i);
      }
    }
    return res;
  }

  private opponentsAt(seat: number, t: number): number {
    if (t < 0 || t > LAST_MAIN) return 0;
    const sq = this.square(seat, t);
    let n = 0;
    for (const s of this.players) {
      if (s === seat) continue;
      for (let k = 0; k < 4; k++) {
        const q = this.pos[s][k];
        if (q >= 0 && q <= LAST_MAIN && this.square(s, q) === sq) n += 1;
      }
    }
    return n;
  }

  private capture(seat: number, t: number): number {
    if (t < 0 || t > LAST_MAIN) return 0;
    const sq = this.square(seat, t);
    let n = 0;
    for (const s of this.players) {
      if (s === seat) continue;
      for (let k = 0; k < 4; k++) {
        const q = this.pos[s][k];
        if (q >= 0 && q <= LAST_MAIN && this.square(s, q) === sq) {
          this.pos[s][k] = -1;
          n += 1;
        }
      }
    }
    return n;
  }

  private allFinished(seat: number): boolean {
    return this.pos[seat].every((p) => p === FINISH);
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    if (seat !== this.currentSeat()) return '还没轮到你';
    const t = String(a.type ?? '');
    if (t === 'roll') {
      if (this.phase !== 'roll') return '请先选择要走的飞机';
      this.dice = randInt(6) + 1;
      this.movable = this.computeMovable(seat, this.dice);
      if (this.movable.length === 0) {
        this.event = `${CNAMES[seat]}掷出 ${this.dice}，没有可以走的飞机`;
        this.nextTurn(false);
      } else {
        this.phase = 'move';
        this.event = `${CNAMES[seat]}掷出 ${this.dice}`;
      }
      return '';
    }
    if (t === 'move') {
      if (this.phase !== 'move') return '请先掷骰子';
      const i = Number(a.plane ?? -1);
      if (!this.movable.includes(i)) return '这架飞机不能走';
      this.doMove(seat, i, this.dice);
      if (this.allFinished(seat)) {
        this.finishedOrder.push(seat);
        this.event += '，四架飞机全部到达！';
        if (this.finishedOrder.length >= this.players.length - 1) {
          for (const s of this.players) {
            if (!this.finishedOrder.includes(s)) this.finishedOrder.push(s);
          }
          this.over = true;
          this.phase = 'done';
          this.movable = [];
          return '';
        }
        this.nextTurn(false);
      } else {
        this.nextTurn(this.dice === 6);
      }
      return '';
    }
    return '无效操作';
  }

  private doMove(seat: number, i: number, d: number): void {
    const p = this.pos[seat][i];
    let t = this.target(p, d);
    const parts: string[] = [];
    if (p === -1) {
      parts.push(`${CNAMES[seat]}起飞了${i + 1}号飞机`);
    } else {
      parts.push(`${CNAMES[seat]}的${i + 1}号飞机前进${d}步`);
      if (p + d > FINISH && String(this.rules.over ?? 'bounce') === 'bounce') {
        parts.push('超出终点回弹');
      }
    }
    this.pos[seat][i] = t;
    let caps = this.capture(seat, t);
    if (this.jumpApplies(p, t)) {
      t += JUMP;
      this.pos[seat][i] = t;
      parts.push('踩到同色格，跳4格');
      caps += this.capture(seat, t);
    }
    if (caps > 0) parts.push(`撞回${caps}架飞机`);
    if (t === FINISH) parts.push('到达终点');
    this.event = parts.join('，');
  }

  private nextTurn(extra: boolean): void {
    this.movable = [];
    this.phase = 'roll';
    if (extra && this.sixCount < 2) {
      this.sixCount += 1;
      this.event += '，掷出6再掷一次';
      return;
    }
    this.sixCount = 0;
    for (let k = 0; k < this.players.length; k++) {
      this.turn = (this.turn + 1) % this.players.length;
      if (!this.finishedOrder.includes(this.players[this.turn])) return;
    }
  }

  getState(): Record<string, unknown> {
    return {
      players: [...this.players],
      pos: this.pos.map((row) => [...row]),
      current_seat: this.currentSeat(),
      phase: this.phase,
      dice: this.dice,
      movable: [...this.movable],
      over: this.over,
      winners: [...this.finishedOrder],
      event: this.event,
    };
  }

  roundScores(): number[] {
    const mx = Math.max(0, ...this.players);
    const out = new Array(mx + 1).fill(0);
    if (this.finishedOrder.length === 0) return out;
    const win = this.finishedOrder[0];
    for (const s of this.players) {
      out[s] = s === win ? 1 : -1;
    }
    return out;
  }

  botAction(seat: number): Record<string, unknown> {
    if (this.phase === 'roll') return { type: 'roll' };
    if (this.movable.length === 0) return {};
    let best = -1e9;
    let bi = this.movable[0];
    for (const i of this.movable) {
      const s = this.evalMove(seat, i, this.dice) + Math.random();
      if (s > best) {
        best = s;
        bi = i;
      }
    }
    return { type: 'move', plane: bi };
  }

  private evalMove(seat: number, i: number, d: number): number {
    const p = this.pos[seat][i];
    const t = this.target(p, d);
    let score = 0;
    if (p === -1) score += 40;
    if (t === FINISH) score += 100;
    if (p <= LAST_MAIN && t > LAST_MAIN) score += 25;
    score += 60 * this.opponentsAt(seat, t);
    if (this.jumpApplies(p, t)) {
      score += 10;
      score += 60 * this.opponentsAt(seat, t + JUMP);
    }
    if (p >= 0) score += t * 0.5;
    return score;
  }
}
