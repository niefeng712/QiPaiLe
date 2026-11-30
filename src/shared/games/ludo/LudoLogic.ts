import type { GameLogic } from '../../types.ts';
import { randInt } from '../utils.ts';

export const TRACK_LEN = 52;
export const LAST_MAIN = 51; // 1..51 on main track, 0 = takeoff apron, -1 = hangar
export const HOME_START_POS = 52; // 52..56 home stretch
export const FINISH = 57; // arrived at center target
export const SHORTCUT_START = 19;
export const SHORTCUT_END = 31;
export const JUMP = 4;
export const CNAMES = ['红方', '黄方', '蓝方', '绿方'];

export interface LudoMoveTrace {
  seq: number;
  seat: number;
  plane: number;
  waypoints: number[]; // pos sequence (-1, 0, 1..57)
  jumped: boolean;
  shortcut: boolean;
  captured: Array<{ seat: number; plane: number }>;
  bouncedSelf: boolean;
}

export class LudoLogic implements GameLogic {
  players: number[] = [];
  pos: number[][] = [];
  turn = 0;
  phase = 'roll';
  dice = 0;
  movable: number[] = [];
  sixCount = 0;
  lastMovedPlane: number[] = [-1, -1, -1, -1];
  finishedOrder: number[] = [];
  over = false;
  event = '';
  rules: Record<string, unknown> = {};
  moveSeq = 0;
  lastMove: LudoMoveTrace | null = null;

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
    this.lastMovedPlane = [-1, -1, -1, -1];
    this.finishedOrder = [];
    this.over = false;
    this.moveSeq = 0;
    this.lastMove = null;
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
    return 0.72;
  }

  /** Map main track pos (1..51) to global 0..51 tile index. */
  private square(seat: number, p: number): number {
    return (seat * 13 + p - 1) % TRACK_LEN;
  }

  private canTakeoff(d: number): boolean {
    const mode = String(this.rules.takeoff ?? '6');
    if (d === 6) return true;
    if (mode === '56') return d === 5;
    if (mode === '246') return d === 2 || d === 4;
    return false;
  }

  private target(p: number, d: number): number {
    if (p < 0) return 0; // hangar -> takeoff launch apron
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

  private isOwnColorTile(p: number): boolean {
    // Because color(TRACK[i]) = (i + 2) % 4 and p=1 maps to TRACK[0],
    // seat's own color squares on 1..51 are exactly p % 4 === 3 (3, 7, 11, 15, 19, ..., 47, 51)
    return p >= 1 && p <= LAST_MAIN && p % 4 === 3;
  }

  private jumpApplies(fromPos: number, t: number): boolean {
    if (String(this.rules.jump ?? 'on') !== 'on') return false;
    if (fromPos < 0) return false; // just took off onto apron
    return this.isOwnColorTile(t) && t + JUMP <= LAST_MAIN && t !== SHORTCUT_START;
  }

  private shortcutEnabled(): boolean {
    return String(this.rules.shortcut ?? 'on') !== 'off';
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

  private opponentsAtSquare(seat: number, t: number): Array<{ seat: number; plane: number }> {
    if (t < 1 || t > LAST_MAIN) return [];
    const sq = this.square(seat, t);
    const list: Array<{ seat: number; plane: number }> = [];
    for (const s of this.players) {
      if (s === seat) continue;
      for (let k = 0; k < 4; k++) {
        const q = this.pos[s][k];
        if (q >= 1 && q <= LAST_MAIN && this.square(s, q) === sq) {
          list.push({ seat: s, plane: k });
        }
      }
    }
    return list;
  }

  private captureAt(
    seat: number,
    plane: number,
    t: number,
  ): { captured: Array<{ seat: number; plane: number }>; bouncedSelf: boolean } {
    if (t < 1 || t > LAST_MAIN) return { captured: [], bouncedSelf: false };
    const hits = this.opponentsAtSquare(seat, t);
    if (hits.length === 0) return { captured: [], bouncedSelf: false };

    const stackRule = String(this.rules.stack_rule ?? 'block');
    if (stackRule === 'block') {
      // Group defenders by seat; if any enemy seat has >=2 planes stacked here, attacker gets bounced back!
      const bySeat = new Map<number, number[]>();
      for (const h of hits) {
        const arr = bySeat.get(h.seat) ?? [];
        arr.push(h.plane);
        bySeat.set(h.seat, arr);
      }
      const ownCountAtSquare = this.pos[seat].filter(
        (qp) => qp >= 1 && qp <= LAST_MAIN && this.square(seat, qp) === this.square(seat, t),
      ).length;

      for (const [, planes] of bySeat.entries()) {
        if (planes.length >= 2 && ownCountAtSquare < planes.length) {
          this.pos[seat][plane] = -1;
          return { captured: [], bouncedSelf: true };
        }
      }
    }

    for (const h of hits) {
      this.pos[h.seat][h.plane] = -1;
    }
    return { captured: hits, bouncedSelf: false };
  }

  private shortcutKnockdown(seat: number, dryRun = false): Array<{ seat: number; plane: number }> {
    // Flying shortcut (19 -> 31) crosses opponent (seat + 2) % 4's home stretch tile pos = 56
    const crossedSeat = (seat + 2) % 4;
    if (!this.players.includes(crossedSeat)) return [];
    const knocked: Array<{ seat: number; plane: number }> = [];
    for (let k = 0; k < 4; k++) {
      if (this.pos[crossedSeat][k] === HOME_START_POS + 4) {
        if (!dryRun) this.pos[crossedSeat][k] = -1;
        knocked.push({ seat: crossedSeat, plane: k });
      }
    }
    return knocked;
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

      // Check QQ triple-6 penalty
      if (this.dice === 6 && this.sixCount >= 2 && String(this.rules.triple6 ?? 'back') === 'back') {
        const lastP = this.lastMovedPlane[seat];
        let penaltyTxt = `${CNAMES[seat]}连续掷出3个6`;
        if (lastP >= 0 && this.pos[seat][lastP] >= 0 && this.pos[seat][lastP] < FINISH) {
          this.pos[seat][lastP] = -1;
          penaltyTxt += `，${lastP + 1}号飞机退回基地！`;
        } else {
          penaltyTxt += '，本回合直接作废！';
        }
        this.event = penaltyTxt;
        this.sixCount = 0;
        this.advanceSeatOnly();
        return '';
      }

      this.movable = this.computeMovable(seat, this.dice);
      if (this.movable.length === 0) {
        this.event = `${CNAMES[seat]}掷出 ${this.dice}，没有可起飞或移动的飞机`;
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
      this.lastMovedPlane[seat] = i;
      if (this.allFinished(seat)) {
        this.finishedOrder.push(seat);
        this.event += '，四架飞机全部到达终点！';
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
    const waypoints: number[] = [p];
    const parts: string[] = [];
    const capturedAll: Array<{ seat: number; plane: number }> = [];
    let bouncedSelf = false;
    let jumped = false;
    let shortcut = false;

    if (p === -1) {
      this.pos[seat][i] = 0;
      waypoints.push(0);
      parts.push(`${CNAMES[seat]} ${i + 1}号飞机滑出停机坪`);
    } else {
      let cur = p;
      const t = this.target(p, d);
      parts.push(`${CNAMES[seat]} ${i + 1}号飞机前进${d}步`);
      if (p + d > FINISH && String(this.rules.over ?? 'bounce') === 'bounce') {
        parts.push('超出终点回弹');
      }
      cur = t;
      waypoints.push(cur);
      this.pos[seat][i] = cur;

      const cap1 = this.captureAt(seat, i, cur);
      capturedAll.push(...cap1.captured);
      if (cap1.bouncedSelf) {
        bouncedSelf = true;
        parts.push('撞上敌方叠机，反被弹回基地！');
      }

      if (!bouncedSelf) {
        if (cur === SHORTCUT_START && this.shortcutEnabled()) {
          // Direct landing on shortcut entrance -> fly 19 -> 31, then jump +4 if jump enabled
          shortcut = true;
          cur = SHORTCUT_END;
          this.pos[seat][i] = cur;
          waypoints.push(cur);
          parts.push('乘虚线航线超级飞越！');
          capturedAll.push(...this.shortcutKnockdown(seat));
          const capFly = this.captureAt(seat, i, cur);
          capturedAll.push(...capFly.captured);
          if (capFly.bouncedSelf) {
            bouncedSelf = true;
            parts.push('飞越落地撞上敌方叠机，退回基地！');
          } else if (String(this.rules.jump ?? 'on') === 'on') {
            jumped = true;
            cur += JUMP;
            this.pos[seat][i] = cur;
            waypoints.push(cur);
            parts.push('再顺势同色跳4格');
            const capJ = this.captureAt(seat, i, cur);
            capturedAll.push(...capJ.captured);
            if (capJ.bouncedSelf) {
              bouncedSelf = true;
              parts.push('跳跃撞上敌方叠机，退回基地！');
            }
          }
        } else if (this.jumpApplies(p, cur)) {
          jumped = true;
          cur += JUMP;
          this.pos[seat][i] = cur;
          waypoints.push(cur);
          parts.push('踩同色格跳4格');
          const cap2 = this.captureAt(seat, i, cur);
          capturedAll.push(...cap2.captured);
          if (cap2.bouncedSelf) {
            bouncedSelf = true;
            parts.push('跳跃撞上敌方叠机，退回基地！');
          } else if (cur === SHORTCUT_START && this.shortcutEnabled()) {
            shortcut = true;
            cur = SHORTCUT_END;
            this.pos[seat][i] = cur;
            waypoints.push(cur);
            parts.push('直连航线超级飞越！');
            capturedAll.push(...this.shortcutKnockdown(seat));
            const cap3 = this.captureAt(seat, i, cur);
            capturedAll.push(...cap3.captured);
            if (cap3.bouncedSelf) {
              bouncedSelf = true;
              parts.push('落地撞上敌方叠机，退回基地！');
            }
          }
        }
      }

      if (capturedAll.length > 0) parts.push(`击落${capturedAll.length}架敌机`);
      if (!bouncedSelf && this.pos[seat][i] === FINISH) parts.push('安全抵达终点！');
    }

    this.moveSeq += 1;
    this.lastMove = {
      seq: this.moveSeq,
      seat,
      plane: i,
      waypoints,
      jumped,
      shortcut,
      captured: capturedAll,
      bouncedSelf,
    };
    this.event = parts.join('，');
  }

  private advanceSeatOnly(): void {
    this.movable = [];
    this.phase = 'roll';
    for (let k = 0; k < this.players.length; k++) {
      this.turn = (this.turn + 1) % this.players.length;
      if (!this.finishedOrder.includes(this.players[this.turn])) return;
    }
  }

  private nextTurn(extra: boolean): void {
    this.movable = [];
    this.phase = 'roll';
    const maxSix = String(this.rules.triple6 ?? 'back') === 'back' ? 3 : 2;
    if (extra && this.sixCount < maxSix) {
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
      six_count: this.sixCount,
      movable: [...this.movable],
      over: this.over,
      winners: [...this.finishedOrder],
      last_move: this.lastMove,
      event: this.event,
    };
  }

  winners(): number[] {
    return [...this.finishedOrder];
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
      const s = this.evalMove(seat, i, this.dice) + Math.random() * 0.5;
      if (s > best) {
        best = s;
        bi = i;
      }
    }
    return { type: 'move', plane: bi };
  }

  private evalMove(seat: number, i: number, d: number): number {
    const p = this.pos[seat][i];
    if (p === -1) return 55;
    let t = this.target(p, d);
    let score = 0;
    if (t === FINISH) score += 140;
    if (p <= LAST_MAIN && t > LAST_MAIN) score += 45;

    const evalSquare = (posVal: number): number => {
      const hits = this.opponentsAtSquare(seat, posVal);
      if (hits.length === 0) return 0;
      if (String(this.rules.stack_rule ?? 'block') === 'block') {
        const byS = new Map<number, number>();
        for (const h of hits) byS.set(h.seat, (byS.get(h.seat) ?? 0) + 1);
        for (const cnt of byS.values()) {
          if (cnt >= 2) return -90;
        }
      }
      return 65 * hits.length;
    };

    score += evalSquare(t);
    if (t === SHORTCUT_START && this.shortcutEnabled()) {
      score += 55 + 50 * this.shortcutKnockdown(seat, true).length;
      t = SHORTCUT_END;
      score += evalSquare(t);
      if (String(this.rules.jump ?? 'on') === 'on') {
        score += 18 + evalSquare(t + JUMP);
      }
    } else if (this.jumpApplies(p, t)) {
      t += JUMP;
      score += 20 + evalSquare(t);
      if (t === SHORTCUT_START && this.shortcutEnabled()) {
        score += 55 + 50 * this.shortcutKnockdown(seat, true).length;
      }
    }
    score += t * 0.65;
    return score;
  }
}
