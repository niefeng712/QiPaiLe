import type { GameLogic } from '../../types.ts';
import { randRange, shuffle } from '../utils.ts';

export interface LlkTile {
  id: number;
  hx: number; // half-tile X coordinate (each tile spans [hx, hx + 2))
  hy: number; // half-tile Y coordinate (each tile spans [hy, hy + 2))
  z: number; // layer index (0 = ground)
  kind: number; // pattern index (-1 = removed)
}

export interface TrayTile {
  id: number; // original board tile id (for undo restoration)
  kind: number;
  fromHold?: boolean;
}

export type LlkMode = 'triple_chaos' | 'triple_tower' | 'triple_pyramid' | 'turtle' | 'classic_link';
export type LlkShift = 'none' | 'down' | 'inward';
export type LlkDifficulty = 'easy' | 'normal' | 'hard' | 'hell';
export const LLK_MJ_OFFSET = 100;

export type LlkTheme =
  | 'random'
  | 'mix_all'
  | 'all'
  | 'fruit_sweet'
  | 'animal_nature'
  | 'treasure_life'
  | 'mahjong';

const SIZES: Record<string, [number, number]> = {
  easy: [10, 6],
  normal: [12, 8],
  hard: [14, 8],
  hell: [16, 10],
};

const BOT_SPEED: Record<string, [number, number]> = {
  easy: [3.2, 5.4],
  normal: [2.0, 3.6],
  hard: [1.1, 2.1],
};

const MIX_ALL_POOL = [
  ...Array.from({ length: 48 }, (_, i) => i),
  ...Array.from({ length: 42 }, (_, i) => LLK_MJ_OFFSET + i),
];

const THEME_POOLS: Record<Exclude<LlkTheme, 'random'>, number[]> = {
  mix_all: MIX_ALL_POOL,
  all: MIX_ALL_POOL,
  fruit_sweet: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 30, 31, 32, 33, 34, 35, 22, 23, 28, 29, 42, 43, 44, 45, 46, 47],
  animal_nature: [14, 15, 16, 17, 18, 19, 20, 21, 36, 37, 38, 39, 40, 41, 24, 25, 27, 28, 0, 3, 6, 30, 31, 32, 42, 43, 44, 45, 46, 47],
  treasure_life: [22, 23, 24, 25, 26, 27, 28, 29, 42, 43, 44, 45, 46, 47, 8, 11, 12, 13, 0, 4, 7, 14, 15, 21, 33, 35, 37, 38, 40, 41],
  mahjong: Array.from({ length: 42 }, (_, i) => i),
};

const RANDOM_THEME_CANDIDATES: Exclude<LlkTheme, 'random' | 'all'>[] = [
  'mix_all',
  'mix_all',
  'mahjong',
  'fruit_sweet',
  'animal_nature',
  'treasure_life',
];

const DIFF_CONFIG: Record<
  LlkDifficulty,
  { tripleTotal: number; kinds: number; hints: number; shuffles: number; shiftOuts: number; undos: number }
> = {
  easy: { tripleTotal: 90, kinds: 12, hints: 4, shuffles: 3, shiftOuts: 3, undos: 4 },
  normal: { tripleTotal: 150, kinds: 18, hints: 3, shuffles: 3, shiftOuts: 2, undos: 3 },
  hard: { tripleTotal: 216, kinds: 24, hints: 2, shuffles: 2, shiftOuts: 2, undos: 2 },
  hell: { tripleTotal: 276, kinds: 30, hints: 2, shuffles: 2, shiftOuts: 1, undos: 1 },
};

export const LLK_MODE_NAMES: Record<LlkMode, string> = {
  triple_chaos: '七槽三消 · 乱序迷阵',
  triple_tower: '七槽三消 · 立体圣殿',
  triple_pyramid: '七槽三消 · 叠层金字塔',
  turtle: '立体龟背双消阵',
  classic_link: '经典平面连连看',
};

export function isTripleMode(mode: string): boolean {
  return mode === 'triple_chaos' || mode === 'triple_tower' || mode === 'triple_pyramid';
}

export function tilesMatch(a: number, b: number, theme: LlkTheme = 'all'): boolean {
  if (a < 0 || b < 0) return false;
  if (theme === 'mahjong') {
    if (a >= 34 && a <= 37 && b >= 34 && b <= 37) return true;
    if (a >= 38 && a <= 41 && b >= 38 && b <= 41) return true;
  }
  return a === b;
}

function buildChaosFormation(diff: LlkDifficulty): Array<{ hx: number; hy: number; z: number }> {
  const target = DIFF_CONFIG[diff].tripleTotal;
  const maxHx = diff === 'easy' ? 16 : diff === 'normal' ? 18 : 20;
  const maxHy = diff === 'easy' ? 10 : diff === 'normal' ? 10 : 12;
  const maxZCap = diff === 'easy' ? 5 : diff === 'normal' ? 7 : diff === 'hard' ? 10 : 12;

  const slots: Array<{ hx: number; hy: number; z: number }> = [];

  const dropTile = (hx: number, hy: number, zLimit = maxZCap): boolean => {
    const cx = Math.max(0, Math.min(maxHx, hx));
    const cy = Math.max(0, Math.min(maxHy, hy));
    let topZ = -1;
    for (const s of slots) {
      if (Math.abs(s.hx - cx) < 1.96 && Math.abs(s.hy - cy) < 1.96) {
        if (s.z > topZ) topZ = s.z;
      }
    }
    const nz = topZ + 1;
    if (nz > zLimit) return false;
    slots.push({ hx: cx, hy: cy, z: nz });
    return true;
  };

  // 1) Irregular sprawling base islands (non-uniform gaps & diagonal/half-tile stagger)
  const baseCoords: Array<[number, number]> = [];
  for (let hx = 0; hx <= maxHx; hx += 2) {
    for (let hy = 0; hy <= maxHy; hy += 2) {
      // Leave organic holes and asymmetric edges so it never looks like a clean rectangle/pyramid
      if (Math.random() < 0.78) {
        const jx = Math.random() < 0.3 ? (Math.random() < 0.5 ? 1 : -1) : 0;
        const jy = Math.random() < 0.3 ? (Math.random() < 0.5 ? 1 : -1) : 0;
        baseCoords.push([Math.max(0, Math.min(maxHx, hx + jx)), Math.max(0, Math.min(maxHy, hy + jy))]);
      }
    }
  }
  shuffle(baseCoords);
  const baseQuota = Math.min(baseCoords.length, Math.floor(target * 0.36));
  for (let i = 0; i < baseQuota && slots.length < target; i++) {
    dropTile(baseCoords[i][0], baseCoords[i][1], 1);
  }

  // 2) Random off-center asymmetric clusters & winding bridges with half-tile overlapping
  const numClusters = diff === 'easy' ? 4 : diff === 'normal' ? 6 : 8;
  const anchors: Array<[number, number]> = [];
  for (let c = 0; c < numClusters; c++) {
    anchors.push([
      Math.floor(Math.random() * (maxHx - 2)) + 1,
      Math.floor(Math.random() * (maxHy - 2)) + 1,
    ]);
  }

  let guard = 0;
  while (slots.length < target - (diff === 'easy' ? 0 : 18) && guard < 4000) {
    guard++;
    const [ax, ay] = anchors[Math.floor(Math.random() * anchors.length)];
    // Randomize staggered steps (-3..+3 in half-units) for messy interlocked overlap
    const dx = Math.floor(Math.random() * 7) - 3;
    const dy = Math.floor(Math.random() * 5) - 2;
    dropTile(ax + dx, ay + dy, maxZCap);
  }

  // 3) Asymmetric edge blind stacks (not symmetrical left/right!)
  const blindCount = diff === 'easy' ? 0 : diff === 'normal' ? 12 : diff === 'hard' ? 20 : 28;
  const blindSpots: Array<[number, number]> = [
    [0, Math.floor(Math.random() * Math.max(2, maxHy - 2))],
    [maxHx, Math.floor(Math.random() * Math.max(2, maxHy - 2))],
    [Math.floor(maxHx * 0.5) + (Math.random() < 0.5 ? -2 : 2), maxHy],
  ];
  let placedBlind = 0;
  let bGuard = 0;
  while (placedBlind < blindCount && slots.length < target && bGuard < 400) {
    bGuard++;
    const spot = blindSpots[bGuard % blindSpots.length];
    if (dropTile(spot[0], spot[1] + (placedBlind % 3) * 0.08, maxZCap + 4)) {
      placedBlind++;
    }
  }

  // 4) Fill any remainder across random scattered spots on board
  let fillGuard = 0;
  while (slots.length < target && fillGuard < 5000) {
    fillGuard++;
    const hx = Math.floor(Math.random() * (maxHx + 1));
    const hy = Math.floor(Math.random() * (maxHy + 1));
    dropTile(hx, hy, maxZCap + 2);
  }

  while (slots.length % 3 !== 0) slots.pop();

  // Normalize minHx / minHy to 0
  let minX = 999;
  let minY = 999;
  for (const s of slots) {
    if (s.hx < minX) minX = s.hx;
    if (s.hy < minY) minY = s.hy;
  }
  if (minX > 0 || minY > 0) {
    for (const s of slots) {
      s.hx -= minX;
      s.hy -= minY;
    }
  }
  return slots;
}

function buildTripleFormation(
  mode: 'triple_chaos' | 'triple_tower' | 'triple_pyramid',
  diff: LlkDifficulty,
): Array<{ hx: number; hy: number; z: number }> {
  if (mode === 'triple_chaos') {
    return buildChaosFormation(diff);
  }

  const slots: Array<{ hx: number; hy: number; z: number }> = [];
  const addRect = (x0: number, y0: number, cols: number, rows: number, z: number) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        slots.push({ hx: x0 + c * 2, hy: y0 + r * 2, z });
      }
    }
  };
  const addSideDecks = (leftHx: number, rightHx: number, baseHy: number, countEach: number) => {
    for (let i = 0; i < countEach; i++) {
      slots.push({ hx: leftHx, hy: baseHy + i * 0.08, z: i });
      slots.push({ hx: rightHx, hy: baseHy + i * 0.08, z: i });
    }
  };

  if (mode === 'triple_tower') {
    if (diff === 'easy') {
      // 90 tiles: 7x5 + 5x5 + 4x4 + 3x3 + 5 top = 90
      addRect(0, 0, 7, 5, 0); // 35
      addRect(2, 0, 5, 5, 1); // 25
      addRect(3, 1, 4, 4, 2); // 16
      addRect(4, 2, 3, 3, 3); // 9
      addRect(5, 3, 2, 2, 4); // 4
      slots.push({ hx: 6, hy: 4, z: 5 }); // +1 = 90
    } else if (diff === 'normal') {
      // 150 tiles: 114 center + 18*2 side decks
      addRect(3.2, 0, 7, 6, 0); // 42
      addRect(4.2, 1, 6, 5, 1); // 30
      addRect(5.2, 1, 5, 4, 2); // 20
      addRect(6.2, 2, 4, 4, 3); // 16
      addRect(7.2, 3, 3, 2, 4); // 6
      addSideDecks(0, 18.4, 4.4, 18); // +36 = 150
    } else if (diff === 'hard') {
      // 216 tiles: 168 center + 24*2 side decks
      addRect(3.2, 0, 8, 6, 0); // 48
      addRect(4.2, 0, 7, 6, 1); // 42
      addRect(5.2, 1, 6, 5, 2); // 30
      addRect(6.2, 2, 5, 4, 3); // 20
      addRect(7.2, 2, 4, 4, 4); // 16
      addRect(8.2, 3, 3, 3, 5); // 9
      addRect(9.2, 4, 3, 1, 6); // 3
      addSideDecks(0, 20.4, 4.4, 24); // +48 = 216
    } else {
      // hell: 276 tiles: 216 center + 30*2 side decks
      addRect(3.2, 0, 9, 6, 0); // 54
      addRect(4.2, 0, 8, 6, 1); // 48
      addRect(5.2, 1, 7, 5, 2); // 35
      addRect(6.2, 1, 6, 5, 3); // 30
      addRect(7.2, 2, 5, 4, 4); // 20
      addRect(8.2, 2, 4, 4, 5); // 16
      addRect(9.2, 3, 3, 3, 6); // 9
      addRect(9.2, 4, 2, 2, 7); // 4
      addSideDecks(0, 22.4, 4.4, 30); // +60 = 276
    }
  } else {
    // triple_pyramid
    if (diff === 'easy') {
      // 90 tiles
      addRect(0, 0, 7, 6, 0); // 42
      addRect(1, 1, 6, 4, 1); // 24
      addRect(2, 2, 4, 4, 2); // 16
      addRect(4, 3, 2, 3, 3); // 6
      addRect(5, 4, 1, 2, 4); // 2 -> 90
    } else if (diff === 'normal') {
      // 150 tiles
      addRect(0, 0, 8, 6, 0); // 48
      addRect(1, 1, 7, 5, 1); // 35
      addRect(2, 1, 6, 5, 2); // 30
      addRect(3, 2, 5, 4, 3); // 20
      addRect(4, 3, 4, 3, 4); // 12
      addRect(4, 4, 3, 1, 5); // 3
      slots.push({ hx: 0, hy: 0, z: 2 }, { hx: 14, hy: 0, z: 2 }); // +2 = 150
    } else if (diff === 'hard') {
      // 216 tiles
      addRect(0, 0, 9, 6, 0); // 54
      addRect(1, 0, 8, 6, 1); // 48
      addRect(2, 1, 7, 5, 2); // 35
      addRect(3, 1, 6, 5, 3); // 30
      addRect(4, 2, 5, 4, 4); // 20
      addRect(5, 3, 4, 4, 5); // 16
      addRect(6, 4, 3, 3, 6); // 9
      slots.push({ hx: 0, hy: 0, z: 2 }, { hx: 16, hy: 0, z: 2 }, { hx: 0, hy: 10, z: 2 }, { hx: 16, hy: 10, z: 2 }); // +4 = 216
    } else {
      // hell: 276 tiles
      addRect(0, 0, 9, 7, 0); // 63
      addRect(1, 1, 8, 6, 1); // 48
      addRect(2, 1, 7, 6, 2); // 42
      addRect(3, 2, 6, 6, 3); // 36
      addRect(3, 2, 6, 5, 4); // 30
      addRect(4, 3, 5, 4, 5); // 20
      addRect(5, 3, 4, 4, 6); // 16
      addRect(6, 4, 4, 3, 7); // 12
      addRect(7, 5, 3, 3, 8); // 9 -> 276
    }
  }

  while (slots.length % 3 !== 0) slots.pop();
  return slots;
}

function buildTurtleFormation(): Array<{ hx: number; hy: number; z: number }> {
  const slots: Array<{ hx: number; hy: number; z: number }> = [];
  const addRect = (x0: number, y0: number, cols: number, rows: number, z: number) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        slots.push({ hx: x0 + c * 2, hy: y0 + r * 2, z });
      }
    }
  };
  const rowWidths = [12, 8, 10, 12, 12, 10, 8, 12];
  for (let r = 0; r < rowWidths.length; r++) {
    const w = rowWidths[r];
    const startHx = 2 + (12 - w);
    for (let c = 0; c < w; c++) {
      slots.push({ hx: startHx + c * 2, hy: r * 2, z: 0 });
    }
  }
  slots.push({ hx: 0, hy: 7, z: 0 });
  slots.push({ hx: 26, hy: 7, z: 0 });
  slots.push({ hx: 28, hy: 7, z: 0 });
  addRect(8, 2, 6, 6, 1);
  addRect(10, 4, 4, 4, 2);
  addRect(12, 6, 2, 2, 3);
  slots.push({ hx: 13, hy: 7, z: 4 });
  return slots;
}

/** For triple-7 stacker: uncovered means no active higher-layer tile overlaps footprint. */
export function isTileUncoveredTriple(tiles: LlkTile[], idx: number): boolean {
  const a = tiles[idx];
  if (!a || a.kind < 0) return false;
  for (let i = 0; i < tiles.length; i++) {
    if (i === idx) continue;
    const b = tiles[i];
    if (b.kind < 0) continue;
    if (b.z > a.z && Math.abs(b.hx - a.hx) < 1.98 && Math.abs(b.hy - a.hy) < 1.98) {
      return false;
    }
  }
  return true;
}

/** For Mahjong-style turtle pair-match: uncovered top AND open left or right edge. */
export function isTileFree3D(tiles: LlkTile[], idx: number): boolean {
  const a = tiles[idx];
  if (!a || a.kind < 0) return false;
  let blockedLeft = false;
  let blockedRight = false;
  for (let i = 0; i < tiles.length; i++) {
    if (i === idx) continue;
    const b = tiles[i];
    if (b.kind < 0) continue;
    if (b.z > a.z && Math.abs(b.hx - a.hx) < 2 && Math.abs(b.hy - a.hy) < 2) {
      return false;
    }
    if (b.z === a.z && Math.abs(b.hy - a.hy) < 2) {
      if (b.hx === a.hx - 2) blockedLeft = true;
      if (b.hx === a.hx + 2) blockedRight = true;
    }
  }
  return !blockedLeft || !blockedRight;
}

function poolForTheme(theme: LlkTheme): number[] {
  if (theme === 'random') return THEME_POOLS.mix_all;
  return THEME_POOLS[theme] ?? THEME_POOLS.mix_all;
}

function buildTriplePool(totalTiles: number, theme: LlkTheme, kindLimit: number): number[][] {
  const numTriples = Math.floor(totalTiles / 3);
  const pool = shuffle([...poolForTheme(theme)]);
  const activeKinds = pool.slice(0, Math.min(pool.length, Math.max(3, kindLimit)));
  const triples: number[][] = [];
  for (let i = 0; i < numTriples; i++) {
    const k = activeKinds[i % activeKinds.length];
    triples.push([k, k, k]);
  }
  return shuffle(triples);
}

function buildSolvableTripleStack(
  slots: Array<{ hx: number; hy: number; z: number }>,
  theme: LlkTheme,
  diff: LlkDifficulty,
): LlkTile[] {
  const n = slots.length;
  const cfg = DIFF_CONFIG[diff];
  const triples = buildTriplePool(n, theme, cfg.kinds);
  const tiles: LlkTile[] = slots.map((s, id) => ({
    id,
    hx: s.hx,
    hy: s.hy,
    z: s.z,
    kind: 0,
  }));

  for (let guard = 0; guard < 24; guard++) {
    for (const t of tiles) t.kind = 0;
    const assigned = new Array(n).fill(-1);
    let ok = true;
    for (const [k0, k1, k2] of triples) {
      const open: number[] = [];
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].kind >= 0 && isTileUncoveredTriple(tiles, i)) {
          open.push(i);
        }
      }
      if (open.length < 3) {
        ok = false;
        break;
      }
      // Always peel higher layers first with controlled spread so final remaining tiles are flat & solvable
      const jitter = open.length <= 12 ? 0.25 : diff === 'easy' ? 1.0 : 2.6;
      open.sort((a, b) => tiles[b].z - tiles[a].z + (Math.random() - 0.5) * jitter);
      const spreadCap = open.length <= 9 ? Math.min(open.length, 4) : diff === 'easy' ? Math.min(open.length, 6) : Math.min(open.length, 14);
      const p0 = open[Math.floor(Math.random() * spreadCap)];
      const rem1 = open.filter((idx) => idx !== p0);
      const cap1 = Math.min(rem1.length, spreadCap);
      const p1 = rem1[Math.floor(Math.random() * cap1)];
      const rem2 = rem1.filter((idx) => idx !== p1);
      const cap2 = Math.min(rem2.length, spreadCap);
      const p2 = rem2[Math.floor(Math.random() * cap2)];
      assigned[p0] = k0;
      assigned[p1] = k1;
      assigned[p2] = k2;
      tiles[p0].kind = -1;
      tiles[p1].kind = -1;
      tiles[p2].kind = -1;
    }
    if (ok) {
      for (let i = 0; i < n; i++) tiles[i].kind = assigned[i];
      return tiles;
    }
  }

  const flat = shuffle(triples.flat());
  for (let i = 0; i < n; i++) tiles[i].kind = flat[i] ?? 0;
  return tiles;
}

function buildPairPool(totalTiles: number, theme: LlkTheme, kindLimit: number): Array<[number, number]> {
  const pairCount = Math.floor(totalTiles / 2);
  const pairs: Array<[number, number]> = [];
  if (theme === 'mahjong' && totalTiles >= 144) {
    for (let t = 0; t < 34; t++) pairs.push([t, t], [t, t]);
    pairs.push([34, 35], [36, 37], [38, 39], [40, 41]);
  } else {
    const baseTypes = shuffle([...poolForTheme(theme)]).slice(0, Math.max(4, kindLimit));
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

function tryBuildSolvablePairStack(
  slots: Array<{ hx: number; hy: number; z: number }>,
  theme: LlkTheme,
  kindLimit: number,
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
    const active = existingKinds.filter((x) => x >= 0);
    const used = new Array(active.length).fill(false);
    for (let i = 0; i < active.length; i++) {
      if (used[i]) continue;
      for (let j = i + 1; j < active.length; j++) {
        if (!used[j] && tilesMatch(active[i], active[j], theme)) {
          used[i] = true;
          used[j] = true;
          pairs.push([active[i], active[j]]);
          break;
        }
      }
    }
    shuffle(pairs);
  } else {
    pairs = buildPairPool(n, theme, kindLimit);
  }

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
      for (let i = 0; i < n; i++) tiles[i].kind = assigned[i];
      return { tiles, solvable: true };
    }
  }

  const flatKinds = shuffle(pairs.flat());
  for (let i = 0; i < n; i++) tiles[i].kind = flatKinds[i] ?? 0;
  return { tiles, solvable: false };
}

interface UndoEntry {
  board?: number[];
  tiles?: Array<{ hx: number; hy: number; z: number; kind: number }>;
  tray?: TrayTile[];
  holding?: TrayTile[];
  score: number;
  combo: number;
}

export class LlkLogic implements GameLogic {
  rules: Record<string, unknown> = {};
  mode: LlkMode = 'triple_chaos';
  diff: LlkDifficulty = 'hard';
  theme: Exclude<LlkTheme, 'random'> = 'mix_all';
  themePref: LlkTheme = 'random';
  shift: LlkShift = 'none';
  W = 14;
  H = 8;
  players: number[] = [];
  boards: Record<number, number[]> = {};
  stacks: Record<number, LlkTile[]> = {};
  trays: Record<number, TrayTile[]> = {};
  holdings: Record<number, TrayTile[]> = {};
  failed: number[] = [];
  scores: Record<number, number> = {};
  combos: Record<number, number> = {};
  lastElimMs: Record<number, number> = {};
  hints: Record<number, number> = {};
  shuffles: Record<number, number> = {};
  shiftOuts: Record<number, number> = {};
  undosLeft: Record<number, number> = {};
  undos: Record<number, UndoEntry[]> = {};
  last: Record<number, number[]> = {};
  lastMatched: Record<number, Array<{ id: number; hx: number; hy: number; z: number; kind: number }>> = {};
  done: number[] = [];
  timeLeft = 360;
  elapsed = 0;
  over = false;
  winnersList: number[] = [];
  event = '';
  botCd: Record<number, number> = {};
  botSpeed: [number, number] = [2.0, 3.6];
  private syncAccum = 0;
  hintPair: Record<number, number[]> = {};

  setup(seatList: number[], gameRules: Record<string, unknown>): void {
    this.rules = { ...gameRules };
    const m = String(this.rules.mode ?? 'triple_chaos') as LlkMode;
    this.mode = LLK_MODE_NAMES[m] ? m : 'triple_chaos';

    const df = String(this.rules.difficulty ?? 'hard') as LlkDifficulty;
    this.diff = df === 'easy' || df === 'normal' || df === 'hard' || df === 'hell' ? df : 'hard';

    const th = String(this.rules.theme ?? 'random') as LlkTheme;
    const validTheme =
      th === 'random' ||
      th === 'mix_all' ||
      th === 'all' ||
      th === 'fruit_sweet' ||
      th === 'animal_nature' ||
      th === 'treasure_life' ||
      th === 'mahjong'
        ? th
        : 'random';
    this.themePref = validTheme;
    this.theme =
      validTheme === 'random'
        ? RANDOM_THEME_CANDIDATES[Math.floor(Math.random() * RANDOM_THEME_CANDIDATES.length)]
        : validTheme;

    const sh = String(this.rules.shift ?? 'none') as LlkShift;
    this.shift = sh === 'down' || sh === 'inward' ? sh : 'none';

    const sz = SIZES[this.diff] ?? SIZES.hard;
    this.W = sz[0];
    this.H = sz[1];
    const tl = Number(this.rules.time ?? 420);
    this.timeLeft = Number.isFinite(tl) && tl > 0 ? tl : 420;
    this.elapsed = 0;
    this.botSpeed = BOT_SPEED[String(this.rules.level ?? 'normal')] ?? BOT_SPEED.normal;
    this.players = seatList.map((s) => Number(s));

    this.boards = {};
    this.stacks = {};
    this.trays = {};
    this.holdings = {};
    this.failed = [];
    this.scores = {};
    this.combos = {};
    this.lastElimMs = {};
    this.hints = {};
    this.shuffles = {};
    this.shiftOuts = {};
    this.undosLeft = {};
    this.undos = {};
    this.last = {};
    this.lastMatched = {};
    this.botCd = {};

    const cfg = DIFF_CONFIG[this.diff];
    let totalTiles = 0;
    if (this.mode === 'classic_link') {
      const base = this.newClassicBoard();
      totalTiles = this.W * this.H;
      for (const s of this.players) this.boards[s] = [...base];
    } else if (isTripleMode(this.mode)) {
      const slots = buildTripleFormation(
        this.mode as 'triple_chaos' | 'triple_tower' | 'triple_pyramid',
        this.diff,
      );
      const baseStack = buildSolvableTripleStack(slots, this.theme, this.diff);
      totalTiles = baseStack.length;
      for (const s of this.players) {
        this.stacks[s] = baseStack.map((t) => ({ ...t }));
        this.trays[s] = [];
        this.holdings[s] = [];
      }
    } else {
      const slots = buildTurtleFormation();
      const baseStack = tryBuildSolvablePairStack(slots, this.theme, cfg.kinds).tiles;
      totalTiles = baseStack.length;
      for (const s of this.players) this.stacks[s] = baseStack.map((t) => ({ ...t }));
    }

    for (const s of this.players) {
      this.scores[s] = 0;
      this.combos[s] = 0;
      this.lastElimMs[s] = -999;
      this.hints[s] = cfg.hints;
      this.shuffles[s] = cfg.shuffles;
      this.shiftOuts[s] = cfg.shiftOuts;
      this.undosLeft[s] = cfg.undos;
      this.undos[s] = [];
      this.last[s] = [];
      this.lastMatched[s] = [];
      this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]) + 0.8;
    }

    this.done = [];
    this.over = false;
    this.winnersList = [];
    this.syncAccum = 0;
    this.hintPair = {};
    const modeLabel = LLK_MODE_NAMES[this.mode];
    const diffLabel =
      this.diff === 'easy' ? '轻松' : this.diff === 'normal' ? '普通' : this.diff === 'hard' ? '高难' : '地狱极难';
    this.event = isTripleMode(this.mode)
      ? `${modeLabel}（${diffLabel}·${totalTiles}张）：点击顶层图案放入下方7个槽位，凑齐3个相同自动消除！`
      : `${modeLabel}（${diffLabel}·${totalTiles}张）：${this.players.length === 1 ? '限时消完全部图案' : '比谁先消完'}`;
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
    const kindLimit = DIFF_CONFIG[this.diff].kinds;
    const pool = shuffle([...poolForTheme(this.theme)]).slice(0, Math.max(4, kindLimit));
    for (let k = 0; k < pairs; k++) {
      const t = pool[k % pool.length];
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
    if (a === c || b[a] < 0 || !tilesMatch(b[a], b[c], this.theme)) return [];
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
        if (tilesMatch(b[avail[i]], b[avail[j]], this.theme) && this.connectPath(b, avail[i], avail[j]).length > 0) {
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
        if (tilesMatch(tiles[freeIds[i]].kind, tiles[freeIds[j]].kind, this.theme)) {
          return [freeIds[i], freeIds[j]];
        }
      }
    }
    return [];
  }

  findTripleHint(s: number): number[] {
    const tiles = this.stacks[s] ?? [];
    const tray = this.trays[s] ?? [];
    const open = new Map<number, number[]>();
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i].kind >= 0 && isTileUncoveredTriple(tiles, i)) {
        const arr = open.get(tiles[i].kind) ?? [];
        arr.push(i);
        open.set(tiles[i].kind, arr);
      }
    }
    const trayCounts = new Map<number, number>();
    for (const item of tray) trayCounts.set(item.kind, (trayCounts.get(item.kind) ?? 0) + 1);

    // 1. Finish a pair already in tray
    for (const [k, cnt] of trayCounts.entries()) {
      const ids = open.get(k);
      if (cnt >= 2 && ids && ids.length >= 1) return [ids[0]];
    }
    // 2. Finish a single already in tray using 2 open tiles
    for (const [k, cnt] of trayCounts.entries()) {
      const ids = open.get(k);
      if (cnt === 1 && ids && ids.length >= 2) return [ids[0], ids[1]];
    }
    // 3. Complete triple directly from 3 open tiles
    for (const ids of open.values()) {
      if (ids.length >= 3) return [ids[0], ids[1], ids[2]];
    }
    // 4. Pair from open tiles
    for (const ids of open.values()) {
      if (ids.length >= 2) return [ids[0], ids[1]];
    }
    // 5. Fallback: highest z open tile
    let bestId = -1;
    let bestZ = -1;
    for (const ids of open.values()) {
      for (const id of ids) {
        if (tiles[id].z > bestZ) {
          bestZ = tiles[id].z;
          bestId = id;
        }
      }
    }
    return bestId >= 0 ? [bestId] : [];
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
    for (const t of this.stacks[s] ?? []) if (t.kind >= 0) n += 1;
    if (isTripleMode(this.mode)) {
      n += (this.trays[s]?.length ?? 0) + (this.holdings[s]?.length ?? 0);
    }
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

    if (isTripleMode(this.mode)) {
      const kinds = shuffle(remainingSlots.map((r) => r.kind));
      for (let k = 0; k < remainingSlots.length; k++) {
        tiles[remainingSlots[k].idx].kind = kinds[k];
      }
      return;
    }

    const attempt = tryBuildSolvablePairStack(
      remainingSlots.map((r) => ({ hx: r.hx, hy: r.hy, z: r.z })),
      this.theme,
      DIFF_CONFIG[this.diff].kinds,
      remainingSlots.map((r) => r.kind),
    );
    if (attempt.solvable) {
      for (let k = 0; k < remainingSlots.length; k++) {
        tiles[remainingSlots[k].idx].kind = attempt.tiles[k].kind;
      }
      return;
    }
    const cols = Math.min(8, Math.max(2, remainingSlots.length));
    const flatSlots = remainingSlots.map((_, k) => ({
      hx: 6 + (k % cols) * 2,
      hy: 6 + Math.floor(k / cols) * 2,
      z: 0,
    }));
    const flatRes = tryBuildSolvablePairStack(
      flatSlots,
      this.theme,
      DIFF_CONFIG[this.diff].kinds,
      remainingSlots.map((r) => r.kind),
    );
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
    if (isTripleMode(this.mode)) return this.findTripleHint(s);
    return this.findStackPair(this.stacks[s]);
  }

  private insertTrayAndMatch(seat: number, item: TrayTile): void {
    const tray = this.trays[seat];
    let insertAt = tray.length;
    for (let k = tray.length - 1; k >= 0; k--) {
      if (tray[k].kind === item.kind) {
        insertAt = k + 1;
        break;
      }
    }
    tray.splice(insertAt, 0, item);

    // Check triple elimination
    const matchIdx: number[] = [];
    for (let k = 0; k < tray.length; k++) {
      if (tray[k].kind === item.kind) matchIdx.push(k);
    }
    if (matchIdx.length >= 3) {
      const drop = matchIdx.slice(0, 3).sort((a, b) => b - a);
      for (const idx of drop) tray.splice(idx, 1);

      if (this.elapsed - (this.lastElimMs[seat] ?? -999) <= 5.5) {
        this.combos[seat] = (this.combos[seat] ?? 0) + 1;
      } else {
        this.combos[seat] = 1;
      }
      this.lastElimMs[seat] = this.elapsed;
      const bonus = Math.min(30, (this.combos[seat] - 1) * 3);
      this.scores[seat] = (this.scores[seat] ?? 0) + 15 + bonus;

      if (this.left(seat) === 0) {
        this.done.push(seat);
        this.scores[seat] = (this.scores[seat] ?? 0) + Math.floor(this.timeLeft);
        this.event = `${this.lbl(seat)} 全部消完所有图案！`;
        this.finish();
      }
      return;
    }

    if (tray.length >= 7) {
      const canShift = (this.shiftOuts[seat] ?? 0) > 0;
      const canUndo = (this.undosLeft[seat] ?? 0) > 0 && (this.undos[seat]?.length ?? 0) > 0;
      if (!canShift && !canUndo) {
        this.failed.push(seat);
        if (this.players.length === 1) {
          this.event = '7个槽位已满，且没有救场道具了，挑战失败！';
          this.finish();
        } else {
          this.event = `${this.lbl(seat)} 槽位爆满淘汰！`;
          if (this.done.length + this.failed.length >= this.players.length) {
            this.finish();
          }
        }
      } else if (this.players.length === 1) {
        this.event = '⚠️ 7个槽位已满！请点击「移出3张」或「撤回一步」救场';
      }
    }
  }

  apply(seat: number, a: Record<string, unknown>): string {
    if (this.over) return '本局已结束';
    const hasBoard = this.mode === 'classic_link' ? seat in this.boards : seat in this.stacks;
    if (!hasBoard) return '你不在这局游戏里';
    if (this.done.includes(seat)) return '你已经消完了';
    if (this.failed.includes(seat)) return '你的槽位已爆满';

    const t = String(a.type ?? '');

    if (t === 'pick_triple' && isTripleMode(this.mode)) {
      const tray = this.trays[seat];
      if (tray.length >= 7) return '下方7个槽位已满！请先用「移出3张」或「撤回」救场';
      const id = Number(a.id ?? -1);
      const tiles = this.stacks[seat];
      if (id < 0 || id >= tiles.length || tiles[id].kind < 0) return '该图案已被拿走';
      if (!isTileUncoveredTriple(tiles, id)) return '被上方图案压住了，请先清除上层图案';

      this.undos[seat].push({
        tiles: tiles.map((x) => ({ hx: x.hx, hy: x.hy, z: x.z, kind: x.kind })),
        tray: tray.map((x) => ({ ...x })),
        holding: (this.holdings[seat] ?? []).map((x) => ({ ...x })),
        score: this.scores[seat],
        combo: this.combos[seat],
      });
      if (this.undos[seat].length > 20) this.undos[seat].shift();

      const pickedKind = tiles[id].kind;
      this.lastMatched[seat] = [{ id, hx: tiles[id].hx, hy: tiles[id].hy, z: tiles[id].z, kind: pickedKind }];
      tiles[id].kind = -1;
      delete this.hintPair[seat];

      this.insertTrayAndMatch(seat, { id, kind: pickedKind });
      return '';
    }

    if (t === 'pick_hold' && isTripleMode(this.mode)) {
      const tray = this.trays[seat];
      if (tray.length >= 7) return '下方7个槽位已满！请先用「移出3张」或「撤回」救场';
      const idx = Number(a.index ?? -1);
      const hold = this.holdings[seat] ?? [];
      if (idx < 0 || idx >= hold.length) return '暂存区没有这个图案';

      this.undos[seat].push({
        tiles: this.stacks[seat].map((x) => ({ hx: x.hx, hy: x.hy, z: x.z, kind: x.kind })),
        tray: tray.map((x) => ({ ...x })),
        holding: hold.map((x) => ({ ...x })),
        score: this.scores[seat],
        combo: this.combos[seat],
      });
      if (this.undos[seat].length > 20) this.undos[seat].shift();

      const [picked] = hold.splice(idx, 1);
      delete this.hintPair[seat];
      this.insertTrayAndMatch(seat, picked);
      return '';
    }

    if (t === 'shift_out' && isTripleMode(this.mode)) {
      if ((this.shiftOuts[seat] ?? 0) <= 0) return '「移出3张」次数已用完';
      const tray = this.trays[seat];
      if (tray.length === 0) return '槽位里还没有图案';
      this.shiftOuts[seat] -= 1;
      const moved = tray.splice(0, Math.min(3, tray.length));
      this.holdings[seat].push(...moved.map((x) => ({ ...x, fromHold: true })));
      this.undos[seat] = []; // clear undo history across prop mutation so prop count stays fair
      delete this.hintPair[seat];
      return '';
    }

    if (t === 'give_up' && isTripleMode(this.mode)) {
      this.failed.push(seat);
      if (this.players.length === 1) {
        this.event = '已结束本轮挑战';
        this.finish();
      } else if (this.done.length + this.failed.length >= this.players.length) {
        this.finish();
      }
      return '';
    }

    if (t === 'pick' && !isTripleMode(this.mode)) {
      const i = Number(a.a ?? -1);
      const j = Number(a.b ?? -1);

      if (this.mode === 'classic_link') {
        const b = this.boards[seat];
        if (i < 0 || j < 0 || i >= b.length || j >= b.length || i === j) return '位置无效';
        if (b[i] < 0 || !tilesMatch(b[i], b[j], this.theme)) return '两个图案不同';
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
        if (tiles[i].kind < 0 || tiles[j].kind < 0) return '该图案已被消除';
        if (!isTileFree3D(tiles, i) || !isTileFree3D(tiles, j)) return '被上方或两侧压住，暂不可消';
        if (!tilesMatch(tiles[i].kind, tiles[j].kind, this.theme)) return '两个图案不相同';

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
        this.event = `${this.lbl(seat)} 全部消完所有图案！`;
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
      if ((this.shuffles[seat] ?? 0) <= 0) return '洗牌次数已用完';
      this.shuffles[seat] -= 1;
      this.reshuffle(seat);
      this.undos[seat] = [];
      delete this.hintPair[seat];
      return '';
    }

    if (t === 'undo') {
      if ((this.undosLeft[seat] ?? 0) <= 0) return '撤回次数已用完';
      const stk = this.undos[seat];
      if (!stk || stk.length === 0) return '没有可以撤回的步骤';
      this.undosLeft[seat] -= 1;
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
        if (snap.tray) this.trays[seat] = snap.tray.map((x) => ({ ...x }));
        if (snap.holding) this.holdings[seat] = snap.holding.map((x) => ({ ...x }));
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
    if (this.over || !hasBoard || this.done.includes(s) || this.failed.includes(s) || (this.botCd[s] ?? 1) > 0) {
      return {};
    }
    this.botCd[s] = randRange(this.botSpeed[0], this.botSpeed[1]);

    if (isTripleMode(this.mode)) {
      const tray = this.trays[s] ?? [];
      if (tray.length >= 7) {
        return (this.shiftOuts[s] ?? 0) > 0 ? { type: 'shift_out' } : { type: 'give_up' };
      }
      const hold = this.holdings[s] ?? [];
      const trayCounts = new Map<number, number>();
      for (const item of tray) trayCounts.set(item.kind, (trayCounts.get(item.kind) ?? 0) + 1);

      // Prefer completing from holding shelf first
      for (let i = 0; i < hold.length; i++) {
        if ((trayCounts.get(hold[i].kind) ?? 0) >= 2) return { type: 'pick_hold', index: i };
      }
      const hintIds = this.findTripleHint(s);
      if (hintIds.length > 0) return { type: 'pick_triple', id: hintIds[0] };
      if (hold.length > 0) return { type: 'pick_hold', index: 0 };
      return {};
    }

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
        this.event += ` 还剩 ${this.left(s)} 张图案，挑战未完成`;
      }
      return;
    }
    if (this.done.length > 0) {
      this.winnersList = [this.done[0]];
    } else {
      let best = -1;
      for (const s of this.players) {
        if (this.failed.includes(s)) continue;
        const v = this.totalTileCount(s) - this.left(s);
        if (v > best) {
          best = v;
          this.winnersList = [s];
        } else if (v === best) {
          this.winnersList.push(s);
        }
      }
      this.event += ' 按消除图案数排名';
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
      failed: this.failed.includes(s),
    }));
    return {
      mode: this.mode,
      mode_name: LLK_MODE_NAMES[this.mode],
      difficulty: this.diff,
      theme: this.theme,
      theme_mode: this.themePref,
      shift: this.shift,
      hint: [...(this.hintPair[me] ?? [])],
      w: this.W,
      h: this.H,
      board: this.mode === 'classic_link' && me >= 0 ? [...this.boards[me]] : [],
      tiles: this.mode !== 'classic_link' && me >= 0 ? this.stacks[me].map((t) => ({ ...t })) : [],
      tray: isTripleMode(this.mode) && me >= 0 ? [...(this.trays[me] ?? [])] : [],
      holding: isTripleMode(this.mode) && me >= 0 ? [...(this.holdings[me] ?? [])] : [],
      last_matched: me >= 0 ? [...(this.lastMatched[me] ?? [])] : [],
      me,
      playing: v in mapSource && !this.failed.includes(v),
      score: this.scores[me] ?? 0,
      combo: this.combos[me] ?? 0,
      hints: this.hints[me] ?? 0,
      shuffles: this.shuffles[me] ?? 0,
      shift_outs: this.shiftOuts[me] ?? 0,
      undo_count: Math.min(this.undosLeft[me] ?? 0, (this.undos[me] ?? []).length),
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
