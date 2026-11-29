export type Cube = [number, number, number];

export const DIRS: Cube[] = [
  [1, -1, 0],
  [1, 0, -1],
  [0, 1, -1],
  [-1, 1, 0],
  [-1, 0, 1],
  [0, -1, 1],
];

export const AXIS: Array<[number, number]> = [
  [0, 1],
  [2, -1],
  [1, 1],
  [0, -1],
  [2, 1],
  [1, -1],
];

let _cells: Cube[] = [];
const _index = new Map<string, number>();
let _nbr: number[][] = [];
let _point: number[] = [];

function keyOf(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function build(): void {
  if (_cells.length > 0) return;
  for (let x = -8; x <= 8; x++) {
    for (let y = -8; y <= 8; y++) {
      const z = -x - y;
      if (z < -8 || z > 8) continue;
      const a = x >= -4 && y >= -4 && z >= -4;
      const b = x <= 4 && y <= 4 && z <= 4;
      if (a || b) {
        _index.set(keyOf(x, y, z), _cells.length);
        _cells.push([x, y, z]);
      }
    }
  }
  for (const c of _cells) {
    const row: number[] = [];
    for (const d of DIRS) {
      const k = keyOf(c[0] + d[0], c[1] + d[1], c[2] + d[2]);
      row.push(_index.get(k) ?? -1);
    }
    _nbr.push(row);
    let p = -1;
    for (let k = 0; k < 6; k++) {
      if (c[AXIS[k][0]] * AXIS[k][1] >= 5) p = k;
    }
    _point.push(p);
  }
}

export function cells(): Cube[] {
  build();
  return _cells;
}

export function count(): number {
  build();
  return _cells.length;
}

export function cell(i: number): Cube {
  build();
  return _cells[i];
}

export function nbr(i: number, d: number): number {
  build();
  return _nbr[i][d];
}

export function pointOf(i: number): number {
  build();
  return _point[i];
}

export function depth(i: number, p: number): number {
  build();
  return _cells[i][AXIS[p][0]] * AXIS[p][1];
}

export function minDepth(pieces: number): number {
  return pieces === 6 ? 6 : 5;
}

export function zone(p: number, pieces: number): number[] {
  build();
  const out: number[] = [];
  const md = minDepth(pieces);
  for (let i = 0; i < _cells.length; i++) {
    if (depth(i, p) >= md) out.push(i);
  }
  return out;
}

export function lateral(i: number, p: number): number {
  build();
  const c = _cells[i];
  const k = AXIS[p][0];
  const a = c[(k + 1) % 3];
  const b = c[(k + 2) % 3];
  return Math.abs(a - b);
}

function emptyAt(occ: number[], i: number, from: number): boolean {
  return i === from || occ[i] === -1;
}

function jump(occ: number[], cur: number, d: number, far: boolean, from: number): number {
  let k = 0;
  let c = cur;
  while (true) {
    c = _nbr[c][d];
    k++;
    if (c < 0) return -1;
    if (!emptyAt(occ, c, from)) break;
    if (!far) return -1;
  }
  let land = c;
  for (let j = 0; j < k; j++) {
    land = _nbr[land][d];
    if (land < 0) return -1;
    if (!emptyAt(occ, land, from)) return -1;
  }
  return land;
}

export function reachable(occ: number[], from: number, far: boolean): Record<number, number[]> {
  build();
  const out: Record<number, number[]> = {};
  for (let d = 0; d < 6; d++) {
    const n = _nbr[from][d];
    if (n >= 0 && occ[n] === -1) out[n] = [from, n];
  }
  const seen = new Set<number>([from]);
  const queue: Array<[number, number[]]> = [[from, [from]]];
  while (queue.length > 0) {
    const [cur, path] = queue.shift()!;
    for (let d = 0; d < 6; d++) {
      const land = jump(occ, cur, d, far, from);
      if (land < 0 || seen.has(land)) continue;
      seen.add(land);
      const np = [...path, land];
      out[land] = np;
      queue.push([land, np]);
    }
  }
  return out;
}
