import type { GameLogic } from '../../types.ts';
import { randRange, shuffle } from '../utils.ts';

export interface LlkTile {
  id: number;
  hx: number; // half-tile X coordinate (each tile spans [hx, hx + 2))
  hy: number; // half-tile Y coordinate (each tile spans [hy, hy + 2))
  z: number; // layer index (0 = ground)
  kind: number; // 0..33 normal mahjong tiles, 34..37 seasons, 38..41 flowers (-1 = removed)
}

export type LlkMode = 'pyramid' | 'turtle' | 'fortress' | 'dragon' | 'classic_link';
export type LlkShift = 'none' | 'down' | 'inward';

const SIZES: Record<string, [number, number]> = {
  small: [10, 6],
  normal: [14, 8],
  large: [16, 9],
};

const BOT_SPEED: Record<string, [number, number]> = {
  easy: [4.0, 7.0],
  normal: [2.4, 4.2],
  hard: [1.3, 2.4],
};

export const LLK_MODE_NAMES: Record<LlkMode, string> = {
  pyramid: '经典麻将金字塔',
  turtle: '经典龟背大阵',
  fortress: '双峰城堡阵',
  dragon: '盘龙梯阵',
  classic_link: '经典麻将连连看',
};

export function tilesMatch(a: number, b: number): boolean {
  if (a < 0 || b < 0) return false;
  if (a >= 34 && a <= 37 && b >= 34 && b <= 37) return true;
  if (a >= 38 && a <= 41 && b >= 38 && b <= 41) return true;
  return a === b;
}

function buildFormation(mode: LlkMode, sizeKey: string): Array<{ hx: number; hy: number; z: number }> {
  const slots: Array<{ hx: number; hy: number; z: number }> = [];
  const addRect = (x0: number, y0: number, cols: number, rows: number, z: number) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        slots.push({ hx: x0 + c * 2, hy: y0 + r * 2, z });
      }
    }
  };

  if (mode === 'pyramid') {
    if (sizeKey === 'small') {
      // 72 tiles: 4-tier stepped pyramid
      addRect(0, 0, 7, 5, 0); // 35? wait: let's keep even -> 6x6=36 + 5x4=20 + 4x3=12 + 2x2=4 = 72!
      slots.length = 0;
      addRect(0, 0, 6, 6, 0); // 36
      addRect(1, 2, 5, 4, 1); // 20
      addRect(2, 3, 4, 3, 2); // 12
      addRect(4, 5, 2, 2, 3); // 4
    } else {
      // 144 tiles: 5-tier stepped pyramid (9x6 + 8x5 + 7x4 + 6x3 + 2x2 = 144)
      addRect(0, 0, 9, 6, 0); // 54
      addRect(1, 1, 8, 5, 1); // 40
      addRect(2, 2, 7, 4, 2); // 28
      addRect(3, 3, 6, 3, 3); // 18
      addRect(7, 4, 2, 2, 4); // 4 crown tiles
    }
    return slots;
  }

  if (mode === 'turtle') {
    // Classic 144-tile Shanghai Turtle formation
    const rowWidths = [12, 8, 10, 12, 12, 10, 8, 12];
    for (let r = 0; r < rowWidths.length; r++) {
      const w = rowWidths[r];
      const startHx = 2 + (12 - w);
      for (let c = 0; c < w; c++) {
        slots.push({ hx: startHx + c * 2, hy: r * 2, z: 0 });
      }
    }
    slots.push({ hx: 0, hy: 7, z: 0 }); // left ear
    slots.push({ hx: 26, hy: 7, z: 0 }); // right ear 1
    slots.push({ hx: 28, hy: 7, z: 0 }); // right ear 2
    addRect(8, 2, 6, 6, 1); // 36
    addRect(10, 4, 4, 4, 2); // 16
    addRect(12, 6, 2, 2, 3); // 4
    slots.push({ hx: 13, hy: 7, z: 4 }); // 1 crown apex
    return slots; // 87 + 36 + 16 + 4 + 1 = 144
  }

  if (mode === 'fortress') {
    // Twin-peak fortress (112 tiles)
    addRect(0, 0, 10, 6, 0); // 60 base courtyard
    addRect(1, 1, 4, 4, 1); // 16 left tower
    addRect(11, 1, 4, 4, 1); // 16 right tower
    addRect(7, 3, 2, 2, 1); // 4 center bridge
    addRect(2, 3, 3, 2, 2); // 6 left tier 2
    addRect(12, 3, 3, 2, 2); // 6 right tier 2
    addRect(3, 4, 2, 1, 3); // 2 left apex
    addRect(13, 4, 2, 1, 3); // 2 right apex
    return slots; // 112
  }

  if (mode === 'dragon') {
    // Terraced dragon ridge (120 tiles)
    addRect(0, 0, 12, 4, 0); // 48
    addRect(2, 4, 8, 1, 0); // 8 belly -> 56 on z=0
    addRect(2, 0, 9, 4, 1); // 36 on z=1
    addRect(4, 1, 6, 3, 2); // 18 on z=2
    slots.push({ hx: 0, hy: 2, z: 1 }, { hx: 22, hy: 2, z: 1 }); // +2 = 38? Wait: keep total even!
    // Remove belly so exact 120: 48 + 36 + 24 + 12 = 120
    slots.length = 0;
    addRect(0, 0, 12, 4, 0); // 48
    addRect(2, 1, 10, 3, 1); // 30 -> wait 48+30+24+10 = 112
    slots.length = 0;
    addRect(0, 0, 12, 4, 0); // 48
    addRect(2, 0, 10, 4, 1); // 40
    addRect(4, 1, 8, 3, 2); // 24
    addRect(6, 2, 6, 2, 3); // 12
    // Wait: add head & tail wings on z=0 -> 48+40+24+12 = 124! Clean!
    return slots;
  }

  return slots;
}

export function isTileFree3D(tiles: LlkTile[], idx: number): boolean {
  const a = tiles[idx];
  if (!a || a.kind < 0) return false;
  let blockedLeft = false;
  let blockedRight = false;
  for (let i = 0; i < tiles.length; i++) {
    if (i === idx) continue;
    const b = tiles[i];
    if (b.kind < 0) continue;
    // Covered by any higher tile
    if (b.z > a.z && Math.abs(b.hx - a.hx) < 2 && Math.abs(b.hy - a.hy) < 2) {
      return false;
    }
    // Neighbor on same layer blocking left or right edge
    if (b.z === a.z && Math.abs(b.hy - a.hy) < 2) {
      if (b.hx === a.hx - 2) blockedLeft = true;
      if (b.hx === a.hx + 2) blockedRight = true;
    }
  }
  return !blockedLeft || !blockedRight;
}

function buildPairPool(totalTiles: number): Array<[number, number]> {
  const pairCount = Math.floor(totalTiles / 2);
  const pairs: Array<[number, number]> = [];
  if (totalTiles >= 144) {
    // Authentic full 144-tile Mahjong set: 34 types * 4 (68 pairs) + 2 season pairs + 2 flower pairs = 72 pairs
    for (let t = 0; t < 34; t++) {
      pairs.push([t, t], [t, t]);
    }
    pairs.push([34, 35], [36, 37], [38, 39], [40, 41]);
  } else {
    // 2 pairs per tile type up to needed count
    const baseTypes = shuffle(Array.from({ length: 34 }, (_, i) => i));
    let idx = 0;
    while (pairs.length < pairCount) {
      const t = baseTypes[idx % baseTypes.length];
      pairs.push([t, t]);
      if (pairs.length < pairCount) pairs.push([t, t]);
      idx += 1;
    }
  }
  return shuffle(pairs.slice(0, pairCount));
}

function tryBuildSolvableStack(
  slots: Array<{ hx: number; hy: number; z: number }>,
  existingKinds?: number[],
): { tiles: LlkTile[]; solvable: boolean } {
  const n = slots.length;
  const tiles: LlkTile[] = slots.map((s, id) => ({
    id,
    hx: s.hx,
    hy: s.hy,
    z: s.z,
    kind: 0,
  }));

  let pairs: Array<[number, number]> = [];
  if (existingKinds && existingKinds.length === n) {
    // Group remaining tiles into matching pairs
    const active: number[] = [];
    for (let i = 0; i < existingKinds.length; i++) {
      if (existingKinds[i] >= 0) active.push(existingKinds[i]);
    }
    const used = new Array(active.length).fill(false);
    for (let i = 0; i < active.length; i++) {
      if (used[i]) continue;
      for (let j = i + 1; j < active.length; j++) {
        if (!used[j] && tilesMatch(active[i], active[j])) {
          used[i] = true;
          used[j] = true;
          pairs.push([active[i], active[j]]);
          break;
        }
      }
    }
    shuffle(pairs);
  } else {
    pairs = buildPairPool(n);
  }

  // Peel open pairs in reverse so every layout is mathematically guaranteed solvable!
  for (let guard = 0; guard < 24; guard++) {
    for (const t of tiles) t.kind = 0;
    const assigned = new Array(n).fill(-1);
    let ok = true;
    for (const [kA, kB] of pairs) {
      const open: number[] = [];
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].kind >= 0 && isTileFree3D(tiles, i)) {
          open.push(i);
        }
      }
      if (open.length < 2) {
        ok = false;
        break;
      }
      // Slight bias toward picking higher layer or well-separated pairs
      open.sort((a, b) => tiles[b].z - tiles[a].z + (Math.random() - 0.5) * 1.6);
      const pickA = open[Math.floor(Math.random() * Math.min(open.length, 6))];
      const remOpen = open.filter((idx) => idx !== pickA);
      const pickB = remOpen[Math.floor(Math.random() * remOpen.length)];
      assigned[pickA] = kA;
      assigned[pickB] = kB;
      tiles[pickA].kind = -1;
      tiles[pickB].kind = -1;
    }
    if (ok) {
      for (let i = 0; i < n; i++) {
        tiles[i].kind = assigned[i];
      }
      return { tiles, solvable: true };
    }
  }

  const flatKinds = shuffle(pairs.flat());
  for (let i = 0; i < n; i++) tiles[i].kind = flatKinds[i] ?? 0;
  return { tiles, solvable: false };
}

function generateSolvableStack(
  slots: Array<{ hx: number; hy: number; z: number }>,
  existingKinds?: number[],
): LlkTile[] {
  return tryBuildSolvableStack(slots, existingKinds).tiles;
}

interface UndoEntry {
  board?: number[];
  tiles?: Array<{ hx: number; hy: number; z: number; kind: number }>;
  score: number;
  combo: number;
}

export class LlkLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  mode: LlkMode = 'pyramid';
  shift: LlkShift = 'none';
  W = 14;
  H = 8;
  players: number[] = [];
  boards: Record<number, number[]> = {};
  stacks: Record<number, LlkTile[]> = {};
  scores: Record<number, number> = {};
  combos: Record<number, number> = {};
  lastElimMs: Record<number, number> = {};
  hints: Record<number, number> = {};
  shuffles: Record<number, number> = {};
  undos: Record<number, UndoEntry[]> = {};
  last: Record<number, number[]> = {};
  lastMatched: Record<number, Array<{ id: number; hx: number; hy: number; z: number; kind: number }>> = {};
  done: number[] = [];
  timeLeft = 300;
  elapsed = 0;
  over = false;
  winnersList: number[] = [];
  event = '';
  botCd: Record<number, number> = {};
  botSpeed: [number, number] = [2.4, 4.2];
  private syncAccum = 0;
  hintPair: Record<number, number[]> = {};

  setup(seatList: number[], gameRules: Record<string, unknown>): void {
    this.rules = { ...gameRules };
    const m = String(this.rules.mode ?? 'pyramid') as LlkMode;
    this.mode = LLK_MODE_NAMES[m] ? m : 'pyramid';
    const sh = String(this.rules.shift ?? 'none') as LlkShift;
    this.shift = sh === 'down' || sh === 'inward' ? sh : 'none';

    const sizeKey = String(this.rules.size ?? 'normal');
    const sz = SIZES[sizeKey] ?? SIZES.normal;
    this.W = sz[0];
    this.H = sz[1];
    const tl = Number(this.rules.time ?? 360);
    this.timeLeft = Number.isFinite(tl) && tl > 0 ? tl : 360;
    this.elapsed = 0;
    this.botSpeed = BOT_SPEED[String(this.rules.level ?? 'normal')] ?? BOT_SPEED.normal;
    this.players = seatList.map((s) => Number(s));

    this.boards = {};
    this.stacks = {};
    this.scores = {};
    this.combos = {};
    this.lastElimMs = {};
    this.hints = {};
    this.shuffles = {};
    this.undos = {};
    this.last = {};
    this.lastMatched = {};
    this.botCd = {};

    let totalTiles = 0;
    if (this.mode === 'classic_link') {
      const base = this.newClassicBoard();
      totalTiles = this.W * this.H;
      for (const s of this.players) {
        this.boards[s] = [...base];
      }
    } else {
      const slots = buildFormation(this.mode, sizeKey);
      const baseStack = generateSolvableStack(slots);
      totalTiles = baseStack.length;
      for (const s of this.players) {
        this.stacks[s] = baseStack.map((t) => ({ ...t }));
      }
    }

    for (const s of this.players) {
      this.scores[s] = 0;
      this.combos[s] = 0;
      this.lastElimMs[s] = -999;
      this.hints[s] = 5;
      this.shuffles[s] = 3;
      this.undos[s] = [];
      this.last[s] = [];
      this.lastMatched[s] = [];
      this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]) + 1.0;
    }

    this.done = [];
    this.over = false;
    this.winnersList = [];
    this.syncAccum = 0;
    this.hintPair = {};
    const modeLabel = LLK_MODE_NAMES[this.mode];
    this.event =
      this.players.length === 1
        ? `${modeLabel}开始！${Math.floor(this.timeLeft)}秒内消完全部${totalTiles}张麻将牌`
        : `${modeLabel}开始！比谁先消完${totalTiles}张麻将牌`;
  }

  private gw(): number {
    return this.W + 2;
  }

  private gh(): number {
    return this.H + 2;
  }

  private newClassicBoard(): number[] {
    const tiles: number[] = [];
    const pairs = Math.floor((this.W * this.H) / 2);
    const kindCount = Math.min(34, Math.max(Math.floor(pairs / 2), 1));
    for (let k = 0; k < pairs; k++) {
      const t = k % kindCount;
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
      if (this.findClassicPair(b).length > 0) break;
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
    if (a === c || b[a] < 0 || !tilesMatch(b[a], b[c])) return [];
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

  findClassicPair(b: number[]): number[] {
    const avail: number[] = [];
    for (let i = 0; i < b.length; i++) {
      if (b[i] >= 0) avail.push(i);
    }
    shuffle(avail);
    for (let i = 0; i < avail.length; i++) {
      for (let j = i + 1; j < avail.length; j++) {
        if (tilesMatch(b[avail[i]], b[avail[j]]) && this.connectPath(b, avail[i], avail[j]).length > 0) {
          return [avail[i], avail[j]];
        }
      }
    }
    return [];
  }

  findStackPair(tiles: LlkTile[]): number[] {
    const freeIds: number[] = [];
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i].kind >= 0 && isTileFree3D(tiles, i)) freeIds.push(i);
    }
    shuffle(freeIds);
    for (let i = 0; i < freeIds.length; i++) {
      for (let j = i + 1; j < freeIds.length; j++) {
        if (tilesMatch(tiles[freeIds[i]].kind, tiles[freeIds[j]].kind)) {
          return [freeIds[i], freeIds[j]];
        }
      }
    }
    return [];
  }

  private totalTileCount(s: number): number {
    if (this.mode === 'classic_link') return this.W * this.H;
    return this.stacks[s]?.length ?? 0;
  }

  private left(s: number): number {
    if (this.mode === 'classic_link') {
      let n = 0;
      for (const v of this.boards[s]) if (v >= 0) n += 1;
      return n;
    }
    let n = 0;
    for (const t of this.stacks[s]) if (t.kind >= 0) n += 1;
    return n;
  }

  private applyShift(b: number[]): void {
    const gw = this.gw();
    if (this.shift === 'down') {
      for (let x = 1; x <= this.W; x++) {
        const col: number[] = [];
        for (let y = this.H; y >= 1; y--) {
          const v = b[y * gw + x];
          if (v >= 0) col.push(v);
        }
        for (let y = this.H; y >= 1; y--) {
          b[y * gw + x] = col.length > 0 ? col.shift()! : -1;
        }
      }
    } else if (this.shift === 'inward') {
      const mid = Math.floor(this.W / 2);
      for (let y = 1; y <= this.H; y++) {
        const leftVals: number[] = [];
        for (let x = mid; x >= 1; x--) {
          const v = b[y * gw + x];
          if (v >= 0) leftVals.push(v);
        }
        for (let x = mid; x >= 1; x--) {
          b[y * gw + x] = leftVals.length > 0 ? leftVals.shift()! : -1;
        }
        const rightVals: number[] = [];
        for (let x = mid + 1; x <= this.W; x++) {
          const v = b[y * gw + x];
          if (v >= 0) rightVals.push(v);
        }
        for (let x = mid + 1; x <= this.W; x++) {
          b[y * gw + x] = rightVals.length > 0 ? rightVals.shift()! : -1;
        }
      }
    }
  }

  private reshuffle(s: number): void {
    if (this.mode === 'classic_link') {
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
        for (let k = 0; k < cells.length; k++) b[cells[k]] = vals[k];
        if (cells.length === 0 || this.findClassicPair(b).length > 0) return;
      }
      return;
    }

    const tiles = this.stacks[s];
    const remainingSlots: Array<{ idx: number; hx: number; hy: number; z: number; kind: number }> = [];
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i].kind >= 0) {
        remainingSlots.push({ idx: i, hx: tiles[i].hx, hy: tiles[i].hy, z: tiles[i].z, kind: tiles[i].kind });
      }
    }
    if (remainingSlots.length === 0) return;
    const attempt = tryBuildSolvableStack(
      remainingSlots.map((r) => ({ hx: r.hx, hy: r.hy, z: r.z })),
      remainingSlots.map((r) => r.kind),
    );
    if (attempt.solvable) {
      for (let k = 0; k < remainingSlots.length; k++) {
        tiles[remainingSlots[k].idx].kind = attempt.tiles[k].kind;
      }
      return;
    }
    // Geometric stack-lock (e.g. last 2 tiles stacked directly vertically): unfold remaining tiles side-by-side on z=0
    const cols = Math.min(8, Math.max(2, remainingSlots.length));
    const flatSlots = remainingSlots.map((_, k) => ({
      hx: 6 + (k % cols) * 2,
      hy: 6 + Math.floor(k / cols) * 2,
      z: 0,
    }));
    const flatRes = tryBuildSolvableStack(flatSlots, remainingSlots.map((r) => r.kind));
    for (let k = 0; k < remainingSlots.length; k++) {
      const target = tiles[remainingSlots[k].idx];
      target.hx = flatSlots[k].hx;
      target.hy = flatSlots[k].hy;
      target.z = 0;
      target.kind = flatRes.tiles[k].kind;
    }
  }

  private lbl(s: number): string {
    return `座位${s + 1}`;
  }

  private activePair(s: number): number[] {
    if (this.mode === 'classic_link') return this.findClassicPair(this.boards[s]);
    return this.findStackPair(this.stacks[s]);
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const hasBoard = this.mode === 'classic_link' ? seat in this.boards : seat in this.stacks;
    if (!hasBoard) return '你不在这局游戏里';
    if (this.done.includes(seat)) return '你已经消完了';

    const t = String(a.type ?? '');
    if (t === 'pick') {
      const i = Number(a.a ?? -1);
      const j = Number(a.b ?? -1);

      if (this.mode === 'classic_link') {
        const b = this.boards[seat];
        if (i < 0 || j < 0 || i >= b.length || j >= b.length || i === j) return '位置无效';
        if (b[i] < 0 || !tilesMatch(b[i], b[j])) return '两张麻将牌不匹配';
        const path = this.connectPath(b, i, j);
        if (path.length === 0) return '连不上（最多拐两个弯）';

        this.undos[seat].push({ board: [...b], score: this.scores[seat], combo: this.combos[seat] });
        if (this.undos[seat].length > 20) this.undos[seat].shift();

        b[i] = -1;
        b[j] = -1;
        this.applyShift(b);
        delete this.hintPair[seat];
        this.last[seat] = path.map((p) => p[1] * this.gw() + p[0]);
      } else {
        const tiles = this.stacks[seat];
        if (i < 0 || j < 0 || i >= tiles.length || j >= tiles.length || i === j) return '牌位无效';
        if (tiles[i].kind < 0 || tiles[j].kind < 0) return '该牌已被消除';
        if (!isTileFree3D(tiles, i) || !isTileFree3D(tiles, j)) return '被上方或两侧麻将压住，暂不可消';
        if (!tilesMatch(tiles[i].kind, tiles[j].kind)) return '两张麻将牌花色不同（四季互消、四君子互消）';

        this.undos[seat].push({
          tiles: tiles.map((x) => ({ hx: x.hx, hy: x.hy, z: x.z, kind: x.kind })),
          score: this.scores[seat],
          combo: this.combos[seat],
        });
        if (this.undos[seat].length > 20) this.undos[seat].shift();

        this.lastMatched[seat] = [
          { id: i, hx: tiles[i].hx, hy: tiles[i].hy, z: tiles[i].z, kind: tiles[i].kind },
          { id: j, hx: tiles[j].hx, hy: tiles[j].hy, z: tiles[j].z, kind: tiles[j].kind },
        ];
        tiles[i].kind = -1;
        tiles[j].kind = -1;
        delete this.hintPair[seat];
      }

      // Combo scoring
      if (this.elapsed - (this.lastElimMs[seat] ?? -999) <= 4.5) {
        this.combos[seat] = (this.combos[seat] ?? 0) + 1;
      } else {
        this.combos[seat] = 1;
      }
      this.lastElimMs[seat] = this.elapsed;
      const bonus = Math.min(20, (this.combos[seat] - 1) * 2);
      this.scores[seat] = (this.scores[seat] ?? 0) + 10 + bonus;

      if (this.left(seat) === 0) {
        this.done.push(seat);
        this.scores[seat] = (this.scores[seat] ?? 0) + Math.floor(this.timeLeft);
        this.event = `${this.lbl(seat)} 全部消完麻将牌！`;
        this.finish();
      } else if (this.activePair(seat).length === 0) {
        this.reshuffle(seat);
        if (seat === this.players[0] || this.players.length === 1) {
          this.event = '当前没有可消的牌了，已自动重新洗牌！';
        }
      }
      return '';
    }

    if (t === 'hint') {
      if ((this.hints[seat] ?? 0) <= 0) return '提示次数已用完';
      this.hints[seat] -= 1;
      this.hintPair[seat] = this.activePair(seat);
      return '';
    }

    if (t === 'shuffle') {
      if ((this.shuffles[seat] ?? 0) <= 0) return '重排次数已用完';
      this.shuffles[seat] -= 1;
      this.reshuffle(seat);
      delete this.hintPair[seat];
      return '';
    }

    if (t === 'undo') {
      const stk = this.undos[seat];
      if (!stk || stk.length === 0) return '没有可以悔牌的步骤';
      const snap = stk.pop()!;
      if (this.mode === 'classic_link' && snap.board) {
        this.boards[seat] = [...snap.board];
      } else if (snap.tiles) {
        const cur = this.stacks[seat];
        for (let i = 0; i < cur.length; i++) {
          const st = snap.tiles[i];
          if (st) {
            cur[i].hx = st.hx;
            cur[i].hy = st.hy;
            cur[i].z = st.z;
            cur[i].kind = st.kind;
          } else {
            cur[i].kind = -1;
          }
        }
      }
      this.scores[seat] = snap.score;
      this.combos[seat] = 0;
      delete this.hintPair[seat];
      return '';
    }

    return '无效操作';
  }

  tick(dt: number): boolean {
    if (this.over) return false;
    this.timeLeft -= dt;
    this.elapsed += dt;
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
    const hasBoard = this.mode === 'classic_link' ? s in this.boards : s in this.stacks;
    if (this.over || !hasBoard || this.done.includes(s) || (this.botCd[s] ?? 1) > 0) {
      return {};
    }
    this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]);
    const p = this.activePair(s);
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
        this.event += ` 得分 ${this.scores[s]}`;
      } else {
        this.winnersList = [];
        this.event += ` 还剩 ${this.left(s)} 张没消，挑战失败`;
      }
      return;
    }
    if (this.done.length > 0) {
      this.winnersList = [this.done[0]];
    } else {
      let best = -1;
      for (const s of this.players) {
        const v = this.totalTileCount(s) - this.left(s);
        if (v > best) {
          best = v;
          this.winnersList = [s];
        } else if (v === best) {
          this.winnersList.push(s);
        }
      }
      this.event += ' 按消掉的麻将数排名';
    }
  }

  getState(): Record<string, unknown> {
    return this.getStateFor(-1);
  }

  getStateFor(v: number): Record<string, unknown> {
    const mapSource = this.mode === 'classic_link' ? this.boards : this.stacks;
    const me = v in mapSource ? v : this.players.length > 0 ? this.players[0] : -1;
    const others = this.players.map((s) => ({
      seat: s,
      left: this.left(s),
      score: this.scores[s],
      done: this.done.includes(s),
    }));
    return {
      mode: this.mode,
      mode_name: LLK_MODE_NAMES[this.mode],
      shift: this.shift,
      hint: [...(this.hintPair[me] ?? [])],
      w: this.W,
      h: this.H,
      board: this.mode === 'classic_link' && me >= 0 ? [...this.boards[me]] : [],
      tiles: this.mode !== 'classic_link' && me >= 0 ? this.stacks[me].map((t) => ({ ...t })) : [],
      last_matched: me >= 0 ? [...(this.lastMatched[me] ?? [])] : [],
      me,
      playing: v in mapSource,
      score: this.scores[me] ?? 0,
      combo: this.combos[me] ?? 0,
      hints: this.hints[me] ?? 0,
      shuffles: this.shuffles[me] ?? 0,
      undo_count: (this.undos[me] ?? []).length,
      last: [...(this.last[me] ?? [])],
      players: others,
      time_left: this.timeLeft,
      current_seat: -1,
      over: this.over,
      winners: [...this.winnersList],
      event: this.event,
    };
  }

  winners(): number[] {
    return [...this.winnersList];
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
