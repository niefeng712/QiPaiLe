import type { GameLogic } from '../../types.ts';
import { BOMB, ENGINEER, FLAG, JqBoard, MINE } from './JqBoard.ts';

const VALUE = [0, 100, 80, 60, 45, 35, 25, 15, 10, 20, 50, 15, 1000];
const WIN_P = [0, 0.92, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.12, 1.0, 0.0, 0.0];

export class JunqiLogic implements GameLogic {
  rules: Record<string, string> = {};
  board: JqBoard = new JqBoard(4);
  n = 4;
  seats: number[] = [];
  occ: number[] = [];
  code: number[] = [];
  moved: boolean[] = [];
  strong: boolean[] = [];
  phase = 'deploy';
  ready: boolean[] = [];
  alive: boolean[] = [];
  flagShown: boolean[] = [];
  turn = 0;
  plies = 0;
  maxPlies = 1200;
  lastPath: number[] = [];
  lastFight: Record<string, unknown> = {};
  over = false;
  winTeam = -1;
  view = 'dark';
  event = '';
  outOrder: number[] = [];
  pendingReq: { kind: 'draw'; from: number; to: number } | null = null;

  private _lbl(s: number): string {
    return `座位${s + 1}`;
  }

  team(s: number): number {
    return s % 2;
  }

  isEnemy(a: number, b: number): boolean {
    return a >= 0 && b >= 0 && this.team(a) !== this.team(b) && this.alive[b];
  }

  setup(_players: number[], gameRules: Record<string, string>, _rn: number): void {
    this.rules = { ...gameRules };
    this.n = String(this.rules.board ?? '4') === '2' ? 2 : 4;
    this.board = new JqBoard(this.n);
    this.view = String(this.rules.view ?? 'dark');
    this.maxPlies = this.n === 4 ? 1200 : 600;
    this.seats = Array.from({ length: this.n }, (_, s) => s);
    const cnt = this.board.count();
    this.occ = Array(cnt).fill(-1);
    this.code = Array(cnt).fill(0);
    this.moved = Array(cnt).fill(false);
    this.strong = Array(cnt).fill(false);
    for (let s = 0; s < this.n; s++) {
      const lay = this.board.randomLayout(s);
      for (const [k, v] of Object.entries(lay)) {
        const idx = Number(k);
        this.occ[idx] = s;
        this.code[idx] = v;
      }
    }
    this.ready = Array(this.n).fill(false);
    this.alive = Array(this.n).fill(true);
    this.flagShown = Array(this.n).fill(false);
    this.phase = 'deploy';
    this.turn = 0;
    this.plies = 0;
    this.lastPath = [];
    this.lastFight = {};
    this.over = false;
    this.winTeam = -1;
    this.outOrder = [];
    this.pendingReq = null;
    this.event = '布阵：点两个棋子交换位置，或点「一键重排」随机换阵，摆好后点「布阵完成」';
  }

  isOver(): boolean {
    return this.over;
  }

  currentSeat(): number {
    if (this.over) return -1;
    if (this.phase === 'deploy') {
      for (let s = 0; s < this.n; s++) {
        if (!this.ready[s]) return s;
      }
      return -1;
    }
    if (this.pendingReq) return this.pendingReq.to;
    return this.turn;
  }

  noTimer(): boolean {
    return this.phase === 'deploy';
  }

  botDelay(): number {
    return this.phase === 'deploy' ? 0.2 : 0.7;
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    if (seat < 0 || seat >= this.n) return '你不在对局中';
    const t = String(a.type ?? '');
    if (this.phase === 'deploy') {
      if (this.ready[seat]) return '你已经布阵完成，等其他人';
      if (t === 'swap') return this._swap(seat, Math.trunc(Number(a.a ?? -1)), Math.trunc(Number(a.b ?? -1)));
      if (t === 'shuffle_deploy') {
        const lay = this.board.randomLayout(seat);
        for (const [k, v] of Object.entries(lay)) {
          const idx = Number(k);
          this.occ[idx] = seat;
          this.code[idx] = v;
        }
        this.event = `${this._lbl(seat)} 随机重排了阵型`;
        return '';
      }
      if (t === 'ready') {
        this.ready[seat] = true;
        this.event = `${this._lbl(seat)} 布阵完成`;
        if (this.ready.every(Boolean)) {
          this.phase = 'play';
          this.turn = 0;
          this.event = `全部布阵完成，${this._lbl(this.turn)}先走`;
          this._skipStuck();
        }
        return '';
      }
      return '现在是布阵阶段';
    }
    if (t === 'resign') {
      if (!this.alive[seat]) return '你已经出局了';
      this.pendingReq = null;
      const wasTurn = seat === this.turn;
      this._eliminate(seat, '认输');
      if (!this.over && wasTurn) {
        this._nextTurn();
      }
      return '';
    }
    if (t === 'draw_offer') {
      if (!this.alive[seat]) return '你已经出局了';
      if (this.pendingReq) return '当前有待处理的求和请求';
      let target = -1;
      for (let o = 0; o < this.n; o++) {
        if (this.isEnemy(seat, o)) {
          target = o;
          break;
        }
      }
      if (target < 0) return '没有可求和的对手';
      this.pendingReq = { kind: 'draw', from: seat, to: target };
      this.event = `${this._lbl(seat)} 请求和棋，等待对方回应`;
      return '';
    }
    if (t === 'draw_resp') {
      if (!this.pendingReq || this.pendingReq.kind !== 'draw') return '当前没有求和请求';
      if (seat !== this.pendingReq.to) return '等待对方回应求和';
      const accept = Boolean(a.accept);
      this.pendingReq = null;
      if (accept) {
        this.over = true;
        this.winTeam = -1;
        this.phase = 'done';
        this.event = '双方同意和棋';
      } else {
        this.event = `${this._lbl(seat)} 拒绝了和棋，继续战斗`;
      }
      return '';
    }
    if (this.pendingReq) return '请先回应当前的和棋请求';
    if (seat !== this.turn) return '还没轮到你';
    if (t === 'move') return this._move(seat, Math.trunc(Number(a.from ?? -1)), Math.trunc(Number(a.to ?? -1)));
    if (t === 'pass') {
      if (this._hasMove(seat)) return '你还有棋可以走';
      this._eliminate(seat, '无棋可走');
      this._nextTurn();
      return '';
    }
    return '无效操作';
  }

  private _swap(s: number, i: number, j: number): string {
    if (i < 0 || j < 0 || i >= this.occ.length || j >= this.occ.length || this.occ[i] !== s || this.occ[j] !== s) {
      return '只能交换自己的棋子';
    }
    const ci = this.code[i];
    const cj = this.code[j];
    if (!this.board.slotOk(j, ci) || !this.board.slotOk(i, cj)) {
      return '不能这样换：军旗只能放在大本营；地雷只能放在最后两排；炸弹不能放在第一排';
    }
    this.code[i] = cj;
    this.code[j] = ci;
    return '';
  }

  private _hasMove(s: number): boolean {
    for (let i = 0; i < this.occ.length; i++) {
      if (
        this.occ[i] === s &&
        Object.keys(this.board.destinations(this.occ, i, this.code[i], (o) => this.isEnemy(s, o))).length > 0
      ) {
        return true;
      }
    }
    return false;
  }

  legalMoves(s: number): Array<[number, number, number[]]> {
    const out: Array<[number, number, number[]]> = [];
    for (let i = 0; i < this.occ.length; i++) {
      if (this.occ[i] !== s) continue;
      const d = this.board.destinations(this.occ, i, this.code[i], (o) => this.isEnemy(s, o));
      for (const [jk, path] of Object.entries(d)) {
        out.push([i, Number(jk), path]);
      }
    }
    return out;
  }

  private _move(s: number, f: number, t: number): string {
    if (f < 0 || f >= this.occ.length || this.occ[f] !== s) return '请选择自己的棋子';
    const c = this.code[f];
    if (c === MINE || c === FLAG) return '地雷和军旗不能移动';
    if (this.board.hq[f]) return '大本营里的棋子不能再动';
    const d = this.board.destinations(this.occ, f, c, (o) => this.isEnemy(s, o));
    if (!d[t]) return '走不到那里（铁路只能直走，只有工兵能拐弯）';
    this.lastPath = [...d[t]];
    this.plies++;
    this.moved[f] = false;
    if (this.occ[t] === -1) {
      this.occ[t] = s;
      this.code[t] = c;
      this.moved[t] = true;
      this.strong[t] = this.strong[f];
      this.occ[f] = -1;
      this.code[f] = 0;
      this.strong[f] = false;
      this.lastFight = {};
      this.event = `${this._lbl(s)} 走了一步`;
    } else {
      const o = this.occ[t];
      const dc = this.code[t];
      const res = JqBoard.fight(c, dc);
      this.lastFight = { att: s, def: o, res, at: t };
      this.occ[f] = -1;
      this.code[f] = 0;
      this.strong[f] = false;
      if (res === 'att') {
        this.occ[t] = s;
        this.code[t] = c;
        this.moved[t] = true;
        this.strong[t] = true;
        this.event = `${this._lbl(s)} 进攻 ${this._lbl(o)}：进攻方胜`;
      } else if (res === 'def') {
        this.strong[t] = true;
        this.event = `${this._lbl(s)} 进攻 ${this._lbl(o)}：进攻方阵亡`;
        if (dc === MINE) this.event += '（踩到地雷）';
      } else {
        this.occ[t] = -1;
        this.code[t] = 0;
        this.strong[t] = false;
        this.event = `${this._lbl(s)} 进攻 ${this._lbl(o)}：同归于尽`;
      }
      if (res !== 'att' && c === 1) this._showFlag(s);
      if (res !== 'def' && dc === 1) this._showFlag(o);
      if (dc === FLAG && res === 'att') {
        this._eliminate(o, '军旗被扛');
        this.event = `${this._lbl(s)} 扛走了 ${this._lbl(o)} 的军旗！`;
      }
    }
    if (!this.over) this._checkCap();
    if (!this.over) this._nextTurn();
    return '';
  }

  private _showFlag(s: number): void {
    if (!this.flagShown[s]) {
      this.flagShown[s] = true;
      this.event += `。${this._lbl(s)} 的司令阵亡，亮出军旗`;
    }
  }

  private _eliminate(s: number, why: string): void {
    if (!this.alive[s]) return;
    this.alive[s] = false;
    this.outOrder.push(s);
    for (let i = 0; i < this.occ.length; i++) {
      if (this.occ[i] === s) {
        this.occ[i] = -1;
        this.code[i] = 0;
      }
    }
    this.event += `。${this._lbl(s)} ${why}，出局`;
    const tm = this.team(s);
    let teamAlive = false;
    for (let o = 0; o < this.n; o++) {
      if (this.team(o) === tm && this.alive[o]) teamAlive = true;
    }
    if (!teamAlive) {
      this.over = true;
      this.winTeam = 1 - tm;
      this.phase = 'done';
      const label =
        this.n === 4 ? (this.winTeam === 0 ? '座位1、3' : '座位2、4') : this._lbl(this.winTeam);
      this.event += `。${label} 获胜！`;
    }
  }

  private _checkCap(): void {
    if (this.plies < this.maxPlies) return;
    const tot = [0, 0];
    for (let i = 0; i < this.occ.length; i++) {
      const o = this.occ[i];
      if (o >= 0) {
        tot[this.team(o)] += this.code[i] !== FLAG ? VALUE[this.code[i]] : 0;
      }
    }
    this.over = true;
    this.phase = 'done';
    if (tot[0] === tot[1]) {
      this.winTeam = -1;
      this.event += `。已走满${this.maxPlies}步，双方兵力相当，和棋`;
    } else {
      this.winTeam = tot[0] > tot[1] ? 0 : 1;
      const label =
        this.n === 4 ? (this.winTeam === 0 ? '座位1、3' : '座位2、4') : this._lbl(this.winTeam);
      this.event += `。已走满${this.maxPlies}步，按剩余兵力判${label}获胜`;
    }
  }

  private _nextTurn(): void {
    if (this.over) return;
    for (let k = 0; k < this.n; k++) {
      this.turn = (this.turn + 1) % this.n;
      if (this.alive[this.turn]) break;
    }
    this._skipStuck();
  }

  private _skipStuck(): void {
    for (let guard = 0; guard < this.n; guard++) {
      if (this.over || !this.alive[this.turn] || this._hasMove(this.turn)) return;
      this._eliminate(this.turn, '无棋可走');
      if (this.over) return;
      for (let k = 0; k < this.n; k++) {
        this.turn = (this.turn + 1) % this.n;
        if (this.alive[this.turn]) break;
      }
    }
  }

  winners(): number[] {
    const out: number[] = [];
    if (this.winTeam >= 0) {
      for (let s = 0; s < this.n; s++) {
        if (this.team(s) === this.winTeam) out.push(s);
      }
    }
    return out;
  }

  roundScores(): number[] {
    const w = this.winners();
    return Array.from({ length: this.n }, (_, s) => (w.length === 0 ? 0 : w.includes(s) ? 1 : -1));
  }

  private _visible(viewer: number, i: number): boolean {
    const o = this.occ[i];
    if (o < 0) return false;
    if (this.over || this.view === 'open' || o === viewer) return true;
    if (this.view === 'team' && viewer >= 0 && this.team(viewer) === this.team(o)) return true;
    if (this.code[i] === FLAG && this.flagShown[o]) return true;
    return false;
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(viewer: number): Record<string, unknown> {
    const vis = this.occ.map((o, i) => (this._visible(viewer, i) ? this.code[i] : o < 0 ? 0 : -1));
    return {
      n: this.n,
      phase: this.phase,
      current_seat: this.phase !== 'deploy' ? this.currentSeat() : -1,
      turn: this.turn,
      occ: [...this.occ],
      code: vis,
      ready: [...this.ready],
      alive: [...this.alive],
      flag_shown: [...this.flagShown],
      last_path: [...this.lastPath],
      last_fight: { ...this.lastFight },
      plies: this.plies,
      max_plies: this.maxPlies,
      view: this.view,
      over: this.over,
      winners: this.winners(),
      pending_req: this.pendingReq ? { ...this.pendingReq } : null,
      event: this.event,
    };
  }

  private _enemyHqs(s: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.occ.length; i++) {
      const a = this.board.army[i];
      if (a >= 0 && this.isEnemy(s, a) && this.board.hq[i]) out.push(i);
    }
    return out;
  }

  private _dist(i: number, targets: number[]): number {
    let best = 999;
    const p = this.board.pos[i];
    for (const t of targets) {
      const q = this.board.pos[t];
      best = Math.min(best, Math.abs(p.x - q.x) + Math.abs(p.y - q.y));
    }
    return best;
  }

  private _guess(t: number): { mine: number; flag: number; val: number } {
    const o = this.occ[t];
    const a = this.board.army[t];
    const r = a === o ? this.board.local[t].x : 0;
    let mineP = 0;
    let flagP = 0;
    if (!this.moved[t]) {
      if (this.board.hq[t] && a === o) {
        flagP = this.flagShown[o] ? 0 : 0.5;
        mineP = 0.3;
      } else if (r >= 4 && a === o) {
        mineP = 0.35;
      }
    }
    const val = this.strong[t] ? 70 : 30;
    return { mine: mineP, flag: flagP, val };
  }

  botAction(s: number): Record<string, unknown> {
    if (this.over) return {};
    if (this.phase === 'deploy') return { type: 'ready' };
    if (this.pendingReq && this.pendingReq.to === s) {
      const tot = [0, 0];
      for (let i = 0; i < this.occ.length; i++) {
        const o = this.occ[i];
        if (o >= 0 && this.code[i] !== FLAG) {
          tot[this.team(o)] += VALUE[this.code[i]] ?? 0;
        }
      }
      const myT = this.team(s);
      const diff = tot[myT] - tot[1 - myT];
      return { type: 'draw_resp', accept: this.plies >= 20 && diff <= 50 };
    }
    const moves = this.legalMoves(s);
    if (moves.length === 0) return { type: 'pass' };
    const hqs = this._enemyHqs(s);
    let best = moves[0];
    let bv = -1e9;
    for (const m of moves) {
      const f = m[0];
      const t = m[1];
      const c = this.code[f];
      let sc = (this._dist(f, hqs) - this._dist(t, hqs)) * 2 + Math.random() * 3;
      if (this.board.camp[t]) sc += 3;
      if (this.occ[t] >= 0) {
        const known = this._visible(s, t);
        const dc = this.code[t];
        if (known) {
          const res = JqBoard.fight(c, dc);
          if (res === 'att') sc += VALUE[dc] + (dc === FLAG ? 2000 : 0);
          else if (res === 'both') sc += VALUE[dc] - VALUE[c];
          else sc -= VALUE[c];
        } else {
          const g = this._guess(t);
          const other = Math.max(0, 1 - g.mine - g.flag);
          let gain = g.flag * 2000;
          if (c === BOMB) {
            gain += g.mine * (15 - VALUE[c]) + other * (g.val - VALUE[c]);
            if (!this.strong[t]) gain -= 25;
          } else if (c === ENGINEER) {
            gain += g.mine * 15 + other * (WIN_P[c] * g.val - (1 - WIN_P[c]) * VALUE[c]);
          } else {
            let wp = WIN_P[c];
            if (this.strong[t]) wp *= 0.6;
            gain += -g.mine * VALUE[c] + other * (wp * g.val - (1 - wp) * VALUE[c]);
          }
          sc += gain;
        }
      }
      if (c <= 2 && this.occ[t] < 0) sc -= 1;
      if (sc > bv) {
        bv = sc;
        best = m;
      }
    }
    return { type: 'move', from: best[0], to: best[1] };
  }
}
