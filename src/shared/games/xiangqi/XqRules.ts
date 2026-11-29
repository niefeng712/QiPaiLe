import { randInt } from '../utils.ts';

export const RED_CH = ['', '帅', '仕', '相', '马', '车', '炮', '兵'];
export const BLK_CH = ['', '将', '士', '象', '马', '车', '炮', '卒'];
export const VAL = [0, 20000, 200, 200, 400, 900, 450, 100];
export const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export const DIAG = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
export const KNIGHT = [
  [1, 2, 0, 1],
  [-1, 2, 0, 1],
  [1, -2, 0, -1],
  [-1, -2, 0, -1],
  [2, 1, 1, 0],
  [2, -1, 1, 0],
  [-2, 1, -1, 0],
  [-2, -1, -1, 0],
] as const;

export function initial(): number[] {
  const b = Array(90).fill(0);
  const back = [5, 4, 3, 2, 1, 2, 3, 4, 5];
  for (let x = 0; x < 9; x++) {
    b[x] = -back[x];
    b[81 + x] = back[x];
  }
  b[19] = -6;
  b[25] = -6;
  b[64] = 6;
  b[70] = 6;
  for (const x of [0, 2, 4, 6, 8]) {
    b[27 + x] = -7;
    b[54 + x] = 7;
  }
  return b;
}

export function pieceName(p: number): string {
  if (p > 0) return RED_CH[p] ?? '';
  if (p < 0) return BLK_CH[-p] ?? '';
  return '';
}

function own(b: number[], i: number, sg: number): boolean {
  const p = b[i];
  return p !== 0 && p > 0 === sg > 0;
}

function palace(x: number, y: number, sg: number): boolean {
  if (x < 3 || x > 5) return false;
  return sg > 0 ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
}

function addMove(b: number[], i: number, x: number, y: number, sg: number, out: Array<[number, number]>): void {
  if (x < 0 || x > 8 || y < 0 || y > 9) return;
  const j = y * 9 + x;
  if (!own(b, j, sg)) out.push([i, j]);
}

export function genPiece(b: number[], i: number, sg: number, out: Array<[number, number]>): void {
  const t = Math.abs(b[i]);
  const x = i % 9;
  const y = Math.floor(i / 9);
  switch (t) {
    case 1: {
      for (const [dx, dy] of ORTHO) {
        const nx = x + dx;
        const ny = y + dy;
        if (palace(nx, ny, sg) && !own(b, ny * 9 + nx, sg)) {
          out.push([i, ny * 9 + nx]);
        }
      }
      const dy = sg > 0 ? -1 : 1;
      let ny2 = y + dy;
      while (ny2 >= 0 && ny2 <= 9) {
        const q = b[ny2 * 9 + x];
        if (q !== 0) {
          if (q === -sg) out.push([i, ny2 * 9 + x]);
          break;
        }
        ny2 += dy;
      }
      break;
    }
    case 2: {
      for (const [dx, dy] of DIAG) {
        const nx = x + dx;
        const ny = y + dy;
        if (palace(nx, ny, sg) && !own(b, ny * 9 + nx, sg)) {
          out.push([i, ny * 9 + nx]);
        }
      }
      break;
    }
    case 3: {
      for (const [dx, dy] of DIAG) {
        const nx = x + 2 * dx;
        const ny = y + 2 * dy;
        if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
        if ((sg > 0 && ny < 5) || (sg < 0 && ny > 4)) continue;
        if (b[(y + dy) * 9 + x + dx] !== 0) continue;
        addMove(b, i, nx, ny, sg, out);
      }
      break;
    }
    case 4: {
      for (const [dx, dy, lx, ly] of KNIGHT) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
        if (b[(y + ly) * 9 + x + lx] !== 0) continue;
        addMove(b, i, nx, ny, sg, out);
      }
      break;
    }
    case 5: {
      for (const [dx, dy] of ORTHO) {
        let nx = x + dx;
        let ny = y + dy;
        while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
          const j = ny * 9 + nx;
          const q = b[j];
          if (q === 0) {
            out.push([i, j]);
          } else {
            if (q > 0 !== sg > 0) out.push([i, j]);
            break;
          }
          nx += dx;
          ny += dy;
        }
      }
      break;
    }
    case 6: {
      for (const [dx, dy] of ORTHO) {
        let nx = x + dx;
        let ny = y + dy;
        let screen = false;
        while (nx >= 0 && nx <= 8 && ny >= 0 && ny <= 9) {
          const j = ny * 9 + nx;
          const q = b[j];
          if (!screen) {
            if (q === 0) out.push([i, j]);
            else screen = true;
          } else if (q !== 0) {
            if (q > 0 !== sg > 0) out.push([i, j]);
            break;
          }
          nx += dx;
          ny += dy;
        }
      }
      break;
    }
    case 7: {
      const fy = sg > 0 ? -1 : 1;
      addMove(b, i, x, y + fy, sg, out);
      const crossed = sg > 0 ? y <= 4 : y >= 5;
      if (crossed) {
        addMove(b, i, x - 1, y, sg, out);
        addMove(b, i, x + 1, y, sg, out);
      }
      break;
    }
  }
}

export function pseudo(b: number[], sg: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < 90; i++) {
    const p = b[i];
    if (p !== 0 && p > 0 === sg > 0) genPiece(b, i, sg, out);
  }
  return out;
}

export function kingPos(b: number[], sg: number): number {
  for (let i = 0; i < 90; i++) {
    if (b[i] === sg) return i;
  }
  return -1;
}

export function attacked(b: number[], k: number, by: number): boolean {
  const kx = k % 9;
  const ky = Math.floor(k / 9);
  for (const [dx, dy] of ORTHO) {
    let x = kx + dx;
    let y = ky + dy;
    let seen = 0;
    while (x >= 0 && x <= 8 && y >= 0 && y <= 9) {
      const q = b[y * 9 + x];
      if (q !== 0) {
        if (seen === 0) {
          if (q === 5 * by) return true;
          if (q === by && dx === 0) return true;
          seen = 1;
        } else {
          if (q === 6 * by) return true;
          break;
        }
      }
      x += dx;
      y += dy;
    }
  }
  for (const [dx, dy, lx, ly] of KNIGHT) {
    const nx = kx - dx;
    const ny = ky - dy;
    if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
    if (b[ny * 9 + nx] !== 4 * by) continue;
    if (b[(ny + ly) * 9 + nx + lx] === 0) return true;
  }
  const py = by > 0 ? ky + 1 : ky - 1;
  if (py >= 0 && py <= 9 && b[py * 9 + kx] === 7 * by) return true;
  const crossed = by > 0 ? ky <= 4 : ky >= 5;
  if (crossed) {
    for (const dx of [-1, 1]) {
      const sx = kx + dx;
      if (sx >= 0 && sx <= 8 && b[ky * 9 + sx] === 7 * by) return true;
    }
  }
  return false;
}

export function inCheck(b: number[], sg: number): boolean {
  const k = kingPos(b, sg);
  if (k < 0) return true;
  return attacked(b, k, -sg);
}

export function legal(b: number[], sg: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const m of pseudo(b, sg)) {
    const [f, t] = m;
    const cap = b[t];
    b[t] = b[f];
    b[f] = 0;
    if (!inCheck(b, sg)) out.push(m);
    b[f] = b[t];
    b[t] = cap;
  }
  return out;
}

export function legalFrom(b: number[], sg: number, from: number): number[] {
  const out: number[] = [];
  for (const m of legal(b, sg)) {
    if (m[0] === from) out.push(m[1]);
  }
  return out;
}

export function evaluate(b: number[]): number {
  let s = 0;
  for (let i = 0; i < 90; i++) {
    const p = b[i];
    if (p === 0) continue;
    const t = Math.abs(p);
    let v = VAL[t];
    const x = i % 9;
    const y = Math.floor(i / 9);
    if (t === 7) {
      const adv = p > 0 ? 9 - y : y;
      if (adv >= 5) v += 70 + (10 - Math.abs(x - 4) * 8);
      v += adv * 6;
    } else if (t === 4 || t === 6) {
      v -= Math.abs(x - 4) * 6;
      const adv2 = p > 0 ? 9 - y : y;
      v += Math.min(adv2, 6) * 4;
    } else if (t === 5) {
      v += 10 - Math.abs(x - 4) * 2;
    }
    s += p > 0 ? v : -v;
  }
  return s;
}

function ordered(b: number[], sg: number): Array<[number, number]> {
  const ms = pseudo(b, sg);
  const caps: Array<[number, [number, number]]> = [];
  const quiet: Array<[number, number]> = [];
  for (const m of ms) {
    const q = b[m[1]];
    if (q !== 0) {
      caps.push([VAL[Math.abs(q)] * 10 - VAL[Math.abs(b[m[0]])], m]);
    } else {
      quiet.push(m);
    }
  }
  caps.sort((a, c) => c[0] - a[0]);
  return [...caps.map((c) => c[1]), ...quiet];
}

interface SearchState {
  nodes: number;
  budget: number;
}

function negamax(
  b: number[],
  sg: number,
  depth: number,
  alpha: number,
  beta: number,
  st: SearchState,
): number {
  st.nodes++;
  if (depth <= 0 || st.nodes > st.budget) {
    const ek = kingPos(b, -sg);
    if (ek < 0 || attacked(b, ek, sg)) return 50000;
    return sg * evaluate(b);
  }
  let best = -100000;
  for (const [f, t] of ordered(b, sg)) {
    const cap = b[t];
    if (Math.abs(cap) === 1) return 50000 + depth;
    b[t] = b[f];
    b[f] = 0;
    const v = -negamax(b, -sg, depth - 1, -beta, -alpha, st);
    b[f] = b[t];
    b[t] = cap;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export function bestMove(
  b: number[],
  sg: number,
  maxDepth: number,
  nodeBudget: number,
): [number, number] | null {
  const moves = legal(b, sg);
  if (moves.length === 0) return null;
  const work = [...b];
  let chosen = moves[randInt(moves.length)];
  const st: SearchState = { nodes: 0, budget: nodeBudget };
  for (let depth = 1; depth <= maxDepth; depth++) {
    let bestV = -1000000;
    let bestM = moves[0];
    let complete = true;
    for (const m of moves) {
      const [f, t] = m;
      const cap = work[t];
      work[t] = work[f];
      work[f] = 0;
      const v = -negamax(work, -sg, depth - 1, -1000000, 1000000, st) + randInt(7);
      work[f] = work[t];
      work[t] = cap;
      if (v > bestV) {
        bestV = v;
        bestM = m;
      }
      if (st.nodes > st.budget) {
        complete = false;
        break;
      }
    }
    if (complete || depth === 1) chosen = bestM;
    if (!complete) break;
  }
  return chosen;
}
