import { randInt, shuffle } from '../utils.ts';

export interface Vec2i {
  x: number;
  y: number;
}

export const NAMES = ['', '司令', '军长', '师长', '旅长', '团长', '营长', '连长', '排长', '工兵', '炸弹', '地雷', '军旗'];
export const SHORT = ['', '司', '军', '师', '旅', '团', '营', '连', '排', '工', '炸', '雷', '旗'];
export const COUNTS: Record<number, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 2,
  5: 2,
  6: 2,
  7: 3,
  8: 3,
  9: 3,
  10: 2,
  11: 3,
  12: 1,
};
export const CAMPS: Vec2i[] = [
  { x: 1, y: 1 },
  { x: 1, y: 3 },
  { x: 2, y: 2 },
  { x: 3, y: 1 },
  { x: 3, y: 3 },
];
export const HQS: Vec2i[] = [
  { x: 5, y: 1 },
  { x: 5, y: 3 },
];
export const ENGINEER = 9;
export const BOMB = 10;
export const MINE = 11;
export const FLAG = 12;

function hasVec(list: Vec2i[], v: Vec2i): boolean {
  return list.some((p) => p.x === v.x && p.y === v.y);
}

function posKey(p: Vec2i): string {
  return `${p.x},${p.y}`;
}

export class JqBoard {
  armies = 4;
  pos: Vec2i[] = [];
  army: number[] = [];
  local: Vec2i[] = [];
  camp: boolean[] = [];
  hq: boolean[] = [];
  rail: boolean[] = [];
  road: number[][] = [];
  railAdj: number[][] = [];
  lines: number[][] = [];
  lineOf: Array<Array<[number, number]>> = [];
  grid: Vec2i = { x: 17, y: 17 };
  private _at = new Map<string, number>();
  private _home = new Map<string, number>();

  constructor(nArmies = 4) {
    this.armies = nArmies;
    if (nArmies === 4) this._build4();
    else this._build2();
    this._finish();
  }

  private _rot(p: Vec2i, k: number): Vec2i {
    let q = { ...p };
    for (let i = 0; i < k; i++) q = { x: 16 - q.y, y: q.x };
    return q;
  }

  private _add(p: Vec2i, a: number, l: Vec2i): number {
    const i = this.pos.length;
    this.pos.push(p);
    this.army.push(a);
    this.local.push(l);
    this.camp.push(a >= 0 && hasVec(CAMPS, l));
    this.hq.push(a >= 0 && hasVec(HQS, l));
    this.rail.push(false);
    this.road.push([]);
    this.railAdj.push([]);
    this.lineOf.push([]);
    this._at.set(posKey(p), i);
    if (a >= 0) this._home.set(`${a},${l.x},${l.y}`, i);
    return i;
  }

  node(a: number, r: number, c: number): number {
    return this._home.get(`${a},${r},${c}`) ?? -1;
  }

  private _col(a: number, c: number, rows: number[]): number[] {
    return rows.map((r) => this.node(a, r, c));
  }

  private _row(a: number, r: number): number[] {
    return [0, 1, 2, 3, 4].map((c) => this.node(a, r, c));
  }

  private _between(i: number, j: number): number[] {
    const p = this.pos[i];
    const q = this.pos[j];
    const out: number[] = [];
    const dx = Math.sign(q.x - p.x);
    const dy = Math.sign(q.y - p.y);
    let cur = { x: p.x + dx, y: p.y + dy };
    while (cur.x !== q.x || cur.y !== q.y) {
      const idx = this._at.get(posKey(cur));
      if (idx !== undefined) out.push(idx);
      cur = { x: cur.x + dx, y: cur.y + dy };
    }
    return out;
  }

  private _build4(): void {
    this.grid = { x: 17, y: 17 };
    for (let k = 0; k < 4; k++) {
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 5; c++) {
          this._add(this._rot({ x: 11 + r, y: 6 + c }, k), k, { x: r, y: c });
        }
      }
    }
    for (const row of [6, 8, 10]) {
      for (const col of [6, 8, 10]) {
        this._add({ x: row, y: col }, -1, { x: -1, y: -1 });
      }
    }
    const down = [4, 3, 2, 1, 0];
    const up = [0, 1, 2, 3, 4];
    for (let k = 0; k < 4; k++) {
      this.lines.push(this._row(k, 0));
      this.lines.push(this._row(k, 4));
      this.lines.push([...this._col(k, 0, down), ...this._col((k + 3) % 4, 4, up)]);
      const a = this._col(k, 0, down);
      const b = this._col((k + 2) % 4, 4, up);
      this.lines.push([...a, ...this._between(a[a.length - 1], b[0]), ...b]);
    }
    for (let k = 0; k < 2; k++) {
      const m1 = this.node(k, 0, 2);
      const m2 = this.node(k + 2, 0, 2);
      this.lines.push([m1, ...this._between(m1, m2), m2]);
    }
  }

  private _build2(): void {
    this.grid = { x: 12, y: 5 };
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        this._add({ x: 6 + r, y: c }, 0, { x: r, y: c });
      }
    }
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        this._add({ x: 5 - r, y: 4 - c }, 1, { x: r, y: c });
      }
    }
    const down = [4, 3, 2, 1, 0];
    const up = [0, 1, 2, 3, 4];
    for (let k = 0; k < 2; k++) {
      this.lines.push(this._row(k, 0));
      this.lines.push(this._row(k, 4));
    }
    this.lines.push([...this._col(0, 0, down), ...this._col(1, 4, up)]);
    this.lines.push([...this._col(0, 4, down), ...this._col(1, 0, up)]);
    this._link(this.node(0, 0, 2), this.node(1, 0, 2));
  }

  private _link(i: number, j: number): void {
    if (!this.road[i].includes(j)) this.road[i].push(j);
    if (!this.road[j].includes(i)) this.road[j].push(i);
  }

  private _finish(): void {
    for (let li = 0; li < this.lines.length; li++) {
      const ln = this.lines[li];
      for (let k = 0; k < ln.length; k++) {
        const i = ln[k];
        this.rail[i] = true;
        this.lineOf[i].push([li, k]);
        if (k > 0) {
          const j = ln[k - 1];
          if (!this.railAdj[i].includes(j)) this.railAdj[i].push(j);
          if (!this.railAdj[j].includes(i)) this.railAdj[j].push(i);
          this._link(i, j);
        }
      }
    }
    for (let i = 0; i < this.pos.length; i++) {
      const a = this.army[i];
      if (a < 0) continue;
      const l = this.local[i];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const j = this.node(a, l.x + dx, l.y + dy);
        if (j >= 0) this._link(i, j);
      }
      if (this.camp[i]) {
        for (const [dx, dy] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ]) {
          const j2 = this.node(a, l.x + dx, l.y + dy);
          if (j2 >= 0) this._link(i, j2);
        }
      }
    }
  }

  count(): number {
    return this.pos.length;
  }

  armyNodes(a: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.pos.length; i++) {
      if (this.army[i] === a) out.push(i);
    }
    return out;
  }

  slotOk(i: number, code: number): boolean {
    if (this.camp[i]) return false;
    const r = this.local[i].x;
    if (code === FLAG) return this.hq[i];
    if (code === MINE) return r >= 4;
    if (code === BOMB) return r >= 1;
    return true;
  }

  randomLayout(a: number): Record<number, number> {
    const out: Record<number, number> = {};
    const free = this.armyNodes(a).filter((i) => !this.camp[i]);
    shuffle(free);
    const removeFree = (v: number) => {
      const idx = free.indexOf(v);
      if (idx >= 0) free.splice(idx, 1);
    };
    const hqs = free.filter((i) => this.hq[i]);
    const flag = hqs[randInt(hqs.length)];
    out[flag] = FLAG;
    removeFree(flag);

    const near = this.road[flag].filter((j) => free.includes(j) && this.local[j].x >= 4);
    let minesLeft = 3;
    if (near.length > 0) {
      const m0 = near[randInt(near.length)];
      out[m0] = MINE;
      removeFree(m0);
      minesLeft--;
    }
    const back = free.filter((i) => this.local[i].x >= 4);
    shuffle(back);
    for (let k = 0; k < minesLeft; k++) {
      out[back[k]] = MINE;
      removeFree(back[k]);
    }
    let bombs = 0;
    for (const i of [...free]) {
      if (bombs >= 2) break;
      if (this.local[i].x >= 1) {
        out[i] = BOMB;
        removeFree(i);
        bombs++;
      }
    }
    const rest: number[] = [];
    for (let code = 1; code < 10; code++) {
      for (let k = 0; k < COUNTS[code]; k++) rest.push(code);
    }
    shuffle(rest);
    for (let k = 0; k < free.length; k++) {
      out[free[k]] = rest[k];
    }
    return out;
  }

  movable(code: number, at: number): boolean {
    return code > 0 && code !== MINE && code !== FLAG && !this.hq[at];
  }

  destinations(
    occ: number[],
    from: number,
    code: number,
    isEnemy: (seat: number) => boolean,
  ): Record<number, number[]> {
    const out: Record<number, number[]> = {};
    if (!this.movable(code, from)) return out;
    const ok = (j: number): boolean => {
      const o = occ[j];
      if (o === -1) return true;
      return isEnemy(o) && !this.camp[j];
    };
    for (const j of this.road[from]) {
      if (ok(j)) out[j] = [from, j];
    }
    if (!this.rail[from]) return out;
    if (code === ENGINEER) {
      const seen = new Set<number>([from]);
      const queue: Array<[number, number[]]> = [[from, [from]]];
      while (queue.length > 0) {
        const [cur, curPath] = queue.shift()!;
        for (const jj of this.railAdj[cur]) {
          if (seen.has(jj)) continue;
          seen.add(jj);
          const path = [...curPath, jj];
          if (occ[jj] === -1) {
            out[jj] = path;
            queue.push([jj, path]);
          } else if (ok(jj)) {
            out[jj] = path;
          }
        }
      }
      return out;
    }
    for (const [li, k0] of this.lineOf[from]) {
      const ln = this.lines[li];
      for (const step of [-1, 1]) {
        let k = k0 + step;
        const path = [from];
        while (k >= 0 && k < ln.length) {
          const j = ln[k];
          path.push(j);
          if (occ[j] === -1) {
            if (!out[j] || out[j].length > path.length) out[j] = [...path];
          } else {
            if (ok(j) && (!out[j] || out[j].length > path.length)) out[j] = [...path];
            break;
          }
          k += step;
        }
      }
    }
    return out;
  }

  static fight(att: number, dfn: number): 'att' | 'def' | 'both' {
    if (dfn === FLAG) return 'att';
    if (att === BOMB || dfn === BOMB) return 'both';
    if (dfn === MINE) return att === ENGINEER ? 'att' : 'def';
    if (att < dfn) return 'att';
    if (att === dfn) return 'both';
    return 'def';
  }
}
