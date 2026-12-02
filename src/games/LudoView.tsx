import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  FINISH,
  HOME_START_POS,
  LAST_MAIN,
  SHORTCUT_END,
  SHORTCUT_START,
  type LudoMoveTrace,
} from '../shared/games/ludo/LudoLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawLacqueredSeatBox } from './casinoChipCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { ScaledOverlay, drawText, useScaledHiDpiCanvas } from './useCanvas';

const COLORS = ['#e53935', '#f5b400', '#1e88e5', '#2ca84c'];
const COLORS_LIGHT = ['#ff8a80', '#ffe57f', '#82b1ff', '#80e27e'];
const COLORS_PALE = ['#fde4e2', '#fff6d6', '#e1f0ff', '#e2f7e7'];
const COLORS_DARK = ['#9e1b18', '#b57c00', '#0d539c', '#186b2d'];
const CNAMES = ['红方', '黄方', '蓝方', '绿方'];

const HOME_START: [number, number][] = [
  [1, 7],
  [7, 1],
  [13, 7],
  [7, 13],
];
const HOME_DIR: [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const BASE_ORIGIN: [number, number][] = [
  [0, 0],
  [9, 0],
  [9, 9],
  [0, 9],
];
const BASE_SLOTS: [number, number][] = [
  [1.75, 1.75],
  [4.25, 1.75],
  [1.75, 4.25],
  [4.25, 4.25],
];
// Apron launch pad (pos === 0) outside each corner base, 90-degree rotationally symmetric
const APRON_SPOT: [number, number][] = [
  [0.62, 5.42],
  [9.58, 0.62],
  [14.38, 9.58],
  [5.42, 14.38],
];
const APRON_ANGLE = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI * 0.25];

const FINISH_SPOT: [number, number][] = [
  [6.55, 7.5],
  [7.5, 6.55],
  [8.45, 7.5],
  [7.5, 8.45],
];

function buildTrack(): [number, number][] {
  const t: [number, number][] = [];
  for (let x = 1; x <= 5; x++) t.push([x, 6]);
  for (let y = 5; y >= 0; y--) t.push([6, y]);
  t.push([7, 0], [8, 0]);
  for (let y = 1; y <= 5; y++) t.push([8, y]);
  for (let x = 9; x <= 14; x++) t.push([x, 6]);
  t.push([14, 7], [14, 8]);
  for (let x = 13; x >= 9; x--) t.push([x, 8]);
  for (let y = 9; y <= 14; y++) t.push([8, y]);
  t.push([7, 14], [6, 14]);
  for (let y = 13; y >= 9; y--) t.push([6, y]);
  for (let x = 5; x >= 0; x--) t.push([x, 8]);
  t.push([0, 7], [0, 6]);
  return t;
}

const TRACK = buildTrack();

function tileColorIdx(trackIdx: number): number {
  return (trackIdx + 2) % 4;
}

function nm(n: string[], i: number): string {
  return i >= 0 && i < n.length ? n[i] : `座位${i + 1}`;
}

export function ludoStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const parts = w.map((v, i) => `${i + 1}.${nm(names, Number(v))}`);
    return '游戏结束！名次：' + parts.join('　');
  }
  const cur = Number(s.current_seat ?? -1);
  const me = seat >= 0 && seat < 4 ? `你是${CNAMES[seat]}。` : '';
  const rolling = String(s.phase ?? '') === 'roll';
  let tip = '';
  if (cur === seat) {
    tip = rolling ? '轮到你，请点击「掷骰子」' : `点击高亮飞机前进 ${Number(s.dice ?? 0)} 步`;
  } else {
    tip = `等待 ${nm(names, cur)}（${CNAMES[Math.max(0, Math.min(3, cur))]}）${rolling ? '掷骰子' : '选择飞机'}…`;
  }
  return `${me}${tip}　｜　${String(s.event ?? '')}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawJetPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  seat: number,
  label: string,
  opts: {
    highlight?: boolean;
    pulse?: number;
    stackedCount?: number;
    flyingScale?: number;
    hover?: boolean;
  } = {},
): void {
  const sc = (opts.flyingScale ?? 1) * (opts.hover ? 1.12 : 1);
  const sr = r * sc;

  ctx.save();
  ctx.translate(x, y);

  if (opts.highlight) {
    const pulse = opts.pulse ?? 0;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, sr * (1.28 + pulse * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 235, 59, ${0.42 - pulse * 0.15})`;
    ctx.fill();
    ctx.strokeStyle = '#fff59d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  // Drop shadow on board
  ctx.save();
  ctx.translate(0, sr * 0.24);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.moveTo(sr * 0.95, 0);
  ctx.lineTo(sr * 0.12, sr * 0.22);
  ctx.lineTo(-sr * 0.22, sr * 0.88);
  ctx.lineTo(-sr * 0.45, sr * 0.82);
  ctx.lineTo(-sr * 0.3, sr * 0.18);
  ctx.lineTo(-sr * 0.78, sr * 0.42);
  ctx.lineTo(-sr * 0.9, sr * 0.34);
  ctx.lineTo(-sr * 0.68, 0);
  ctx.lineTo(-sr * 0.9, -sr * 0.34);
  ctx.lineTo(-sr * 0.78, -sr * 0.42);
  ctx.lineTo(-sr * 0.3, -sr * 0.18);
  ctx.lineTo(-sr * 0.45, -sr * 0.82);
  ctx.lineTo(-sr * 0.22, -sr * 0.88);
  ctx.lineTo(sr * 0.12, -sr * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Main jet body rotated along travel vector (nose faces +X)
  ctx.save();
  ctx.rotate(angle);

  // Outer white stroke halo for crispness
  ctx.beginPath();
  ctx.moveTo(sr * 0.98, 0);
  ctx.quadraticCurveTo(sr * 0.56, sr * 0.22, sr * 0.16, sr * 0.22);
  ctx.lineTo(-sr * 0.18, sr * 0.92);
  ctx.lineTo(-sr * 0.46, sr * 0.85);
  ctx.lineTo(-sr * 0.3, sr * 0.18);
  ctx.lineTo(-sr * 0.75, sr * 0.44);
  ctx.lineTo(-sr * 0.92, sr * 0.36);
  ctx.lineTo(-sr * 0.72, 0);
  ctx.lineTo(-sr * 0.92, -sr * 0.36);
  ctx.lineTo(-sr * 0.75, -sr * 0.44);
  ctx.lineTo(-sr * 0.3, -sr * 0.18);
  ctx.lineTo(-sr * 0.46, -sr * 0.85);
  ctx.lineTo(-sr * 0.18, -sr * 0.92);
  ctx.lineTo(sr * 0.16, -sr * 0.22);
  ctx.quadraticCurveTo(sr * 0.56, -sr * 0.22, sr * 0.98, 0);
  ctx.closePath();

  const wingGrad = ctx.createLinearGradient(0, -sr, 0, sr);
  wingGrad.addColorStop(0, COLORS_LIGHT[seat]);
  wingGrad.addColorStop(0.5, COLORS[seat]);
  wingGrad.addColorStop(1, COLORS_DARK[seat]);
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.6, sr * 0.1);
  ctx.stroke();

  // Cockpit canopy glass
  ctx.fillStyle = 'rgba(235, 250, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(sr * 0.38, 0, sr * 0.24, sr * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS_DARK[seat];
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.restore();

  // Center badge (1..4 or stack count)
  if (label) {
    const br = Math.max(6.5, sr * 0.34);
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = COLORS_DARK[seat];
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawText(ctx, label, 0, 0.5, {
      size: Math.max(9, Math.round(br * 1.35)),
      color: COLORS_DARK[seat],
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
  }

  // Stack count pill when multiple own planes stacked on same square
  if ((opts.stackedCount ?? 1) > 1) {
    const bx = sr * 0.65;
    const by = -sr * 0.65;
    const tagR = Math.max(8, sr * 0.34);
    ctx.beginPath();
    ctx.arc(bx, by, tagR, 0, Math.PI * 2);
    ctx.fillStyle = '#1f2937';
    ctx.fill();
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    drawText(ctx, `×${opts.stackedCount}`, bx, by + 0.5, {
      size: Math.max(9, Math.round(tagR * 1.15)),
      color: '#ffe066',
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
  }

  ctx.restore();
}

interface PlaneHit {
  seat: number;
  k: number;
  x: number;
  y: number;
  r: number;
}

export const LudoView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const hitsRef = useRef<PlaneHit[]>([]);
  const [hoverPlane, setHoverPlane] = useState<number>(-1);
  const animRef = useRef<{
    lastEv: string;
    lastMoveSeq: number;
    rollMs: number;
    activeTrace: LudoMoveTrace | null;
    traceStartMs: number;
    until: number;
  }>({ lastEv: '', lastMoveSeq: 0, rollMs: -100000, activeTrace: null, traceStartMs: -100000, until: 0 });

  useEffect(() => {
    const now = performance.now();
    const ev = String(state.event ?? '');
    if (ev !== animRef.current.lastEv && ev.includes('掷出')) {
      animRef.current.rollMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 480);
    }
    animRef.current.lastEv = ev;

    const lm = state.last_move as LudoMoveTrace | null | undefined;
    if (lm && typeof lm.seq === 'number' && lm.seq > animRef.current.lastMoveSeq) {
      animRef.current.lastMoveSeq = lm.seq;
      animRef.current.activeTrace = lm;
      animRef.current.traceStartMs = now;
      const segs = Math.max(1, (lm.waypoints?.length ?? 2) - 1);
      animRef.current.until = Math.max(animRef.current.until, now + segs * 300 + 220);
    }
  }, [state]);

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'wood_desk');
      const compact = w < 720;
      const sidePanelW = compact ? 0 : Math.min(285, Math.max(220, w * 0.27));
      const topReserve = compact ? 0 : 8;
      const bottomReserve = compact ? 132 : 8;

      const availW = w - sidePanelW - 24;
      const availH = h - topReserve - bottomReserve;
      const side = Math.max(160, Math.min(availW, availH));
      const pad = Math.max(10, side * 0.032);
      const inner = side - pad * 2;
      const cell = inner / 15;
      const ox = compact ? (w - side) / 2 + pad : Math.max(12, (availW - side) / 2) + pad;
      const oy = Math.max(6, (h - bottomReserve - side) / 2) + pad;

      const boardX = ox - pad;
      const boardY = oy - pad;

      const cpos = (g: [number, number]): [number, number] => [
        ox + (g[0] + 0.5) * cell,
        oy + (g[1] + 0.5) * cell,
      ];

      const planePoint = (seat: number, k: number, p: number): [number, number] => {
        if (p < 0) {
          return [
            ox + (BASE_ORIGIN[seat][0] + BASE_SLOTS[k][0]) * cell,
            oy + (BASE_ORIGIN[seat][1] + BASE_SLOTS[k][1]) * cell,
          ];
        }
        if (p === 0) {
          return [ox + APRON_SPOT[seat][0] * cell, oy + APRON_SPOT[seat][1] * cell];
        }
        if (p <= LAST_MAIN) {
          return cpos(TRACK[(seat * 13 + p - 1) % 52]);
        }
        if (p < FINISH) {
          const step = p - HOME_START_POS;
          return cpos([
            HOME_START[seat][0] + HOME_DIR[seat][0] * step,
            HOME_START[seat][1] + HOME_DIR[seat][1] * step,
          ]);
        }
        return [ox + FINISH_SPOT[seat][0] * cell, oy + FINISH_SPOT[seat][1] * cell];
      };

      const planeAngle = (seat: number, p: number): number => {
        if (p < 0 || p === 0) return APRON_ANGLE[seat];
        if (p === FINISH) return Math.atan2(HOME_DIR[seat][1], HOME_DIR[seat][0]);
        if (p >= HOME_START_POS) return Math.atan2(HOME_DIR[seat][1], HOME_DIR[seat][0]);
        const idx = (seat * 13 + p - 1) % 52;
        const nextIdx = (idx + 1) % 52;
        const [x1, y1] = TRACK[idx];
        const [x2, y2] = TRACK[nextIdx];
        return Math.atan2(y2 - y1, x2 - x1);
      };

      // Outer QQ Game board wooden/slate bevel frame
      ctx.save();
      roundRectPath(ctx, boardX - 4, boardY - 4, side + 8, side + 8, Math.max(14, pad * 1.1));
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();

      roundRectPath(ctx, boardX, boardY, side, side, Math.max(12, pad));
      const frameGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + side);
      frameGrad.addColorStop(0, '#eef7fd');
      frameGrad.addColorStop(1, '#cde3f3');
      ctx.fillStyle = frameGrad;
      ctx.fill();
      ctx.strokeStyle = '#3877a8';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Inner cream playing surface
      roundRectPath(ctx, ox - 2, oy - 2, inner + 4, inner + 4, Math.max(8, cell * 0.35));
      ctx.fillStyle = '#fcfaf0';
      ctx.fill();
      ctx.strokeStyle = '#b9cfe0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // 4 Corner Hangars (基地停机坪)
      for (let s = 0; s < 4; s++) {
        const bx = ox + BASE_ORIGIN[s][0] * cell;
        const by = oy + BASE_ORIGIN[s][1] * cell;
        const bSize = 6 * cell;

        ctx.save();
        roundRectPath(ctx, bx + 2, by + 2, bSize - 4, bSize - 4, cell * 0.55);
        const hGrad = ctx.createLinearGradient(bx, by, bx, by + bSize);
        hGrad.addColorStop(0, COLORS_LIGHT[s]);
        hGrad.addColorStop(0.3, COLORS[s]);
        hGrad.addColorStop(1, COLORS_DARK[s]);
        ctx.fillStyle = hGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Inner white deck
        const deckPad = cell * 0.52;
        roundRectPath(ctx, bx + deckPad, by + deckPad, bSize - deckPad * 2, bSize - deckPad * 2, cell * 0.42);
        ctx.fillStyle = '#fffef9';
        ctx.fill();
        ctx.strokeStyle = COLORS_DARK[s];
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Subtle cross grid on deck
        ctx.strokeStyle = COLORS_PALE[s];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx + bSize / 2, by + deckPad + 6);
        ctx.lineTo(bx + bSize / 2, by + bSize - deckPad - 6);
        ctx.moveTo(bx + deckPad + 6, by + bSize / 2);
        ctx.lineTo(bx + bSize - deckPad - 6, by + bSize / 2);
        ctx.stroke();

        // 4 Hangar circular pads
        for (let k = 0; k < 4; k++) {
          const sx = ox + (BASE_ORIGIN[s][0] + BASE_SLOTS[k][0]) * cell;
          const sy = oy + (BASE_ORIGIN[s][1] + BASE_SLOTS[k][1]) * cell;
          const pr = cell * 0.64;
          ctx.beginPath();
          ctx.arc(sx, sy, pr, 0, Math.PI * 2);
          ctx.fillStyle = COLORS_PALE[s];
          ctx.fill();
          ctx.strokeStyle = COLORS[s];
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, pr * 0.72, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // Launch Apron (起飞台 pos=0)
        const [ax, ay] = [ox + APRON_SPOT[s][0] * cell, oy + APRON_SPOT[s][1] * cell];
        ctx.beginPath();
        ctx.arc(ax, ay, cell * 0.46, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[s];
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Mini launch chevron inside apron
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(APRON_ANGLE[s]);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.moveTo(cell * 0.24, 0);
        ctx.lineTo(-cell * 0.14, cell * 0.18);
        ctx.lineTo(-cell * 0.04, 0);
        ctx.lineTo(-cell * 0.14, -cell * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.restore();
      }

      // Dashed Cross-Board Flight Shortcuts (虚线超级航线)
      const shortcuts: Array<{ seat: number; fromIdx: number; toIdx: number }> = [
        { seat: 0, fromIdx: 18, toIdx: 30 },
        { seat: 1, fromIdx: 31, toIdx: 43 },
        { seat: 2, fromIdx: 44, toIdx: 4 },
        { seat: 3, fromIdx: 5, toIdx: 17 },
      ];
      for (const sc of shortcuts) {
        const [x1, y1] = cpos(TRACK[sc.fromIdx]);
        const [x2, y2] = cpos(TRACK[sc.toIdx]);
        ctx.save();
        ctx.strokeStyle = COLORS[sc.seat];
        ctx.lineWidth = Math.max(2.5, cell * 0.11);
        ctx.setLineDash([cell * 0.18, cell * 0.14]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Arrow head near destination
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const mx = x1 + (x2 - x1) * 0.5;
        const my = y1 + (y2 - y1) * 0.5;
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.fillStyle = COLORS[sc.seat];
        ctx.beginPath();
        ctx.moveTo(cell * 0.2, 0);
        ctx.lineTo(-cell * 0.12, cell * 0.15);
        ctx.lineTo(-cell * 0.12, -cell * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 52 Main Track Tiles (glossy QQ rounded stepping tiles)
      const shortcutStarts = new Set([18, 31, 44, 5]);
      const homeEntrances = new Set([50, 11, 24, 37]);
      for (let i = 0; i < TRACK.length; i++) {
        const g = TRACK[i];
        const colIdx = tileColorIdx(i);
        const tx = ox + g[0] * cell + 2;
        const ty = oy + g[1] * cell + 2;
        const ts = cell - 4;
        const rad = Math.max(4, cell * 0.24);

        ctx.save();
        roundRectPath(ctx, tx, ty + 1.5, ts, ts, rad);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fill();

        roundRectPath(ctx, tx, ty, ts, ts, rad);
        const tg = ctx.createLinearGradient(tx, ty, tx, ty + ts);
        tg.addColorStop(0, COLORS_LIGHT[colIdx]);
        tg.addColorStop(0.28, COLORS[colIdx]);
        tg.addColorStop(1, COLORS_DARK[colIdx]);
        ctx.fillStyle = tg;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Inner glossy rim
        if (ts > 16) {
          roundRectPath(ctx, tx + 2, ty + 2, ts - 4, ts * 0.42, Math.max(2, rad - 1));
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fill();
        }

        // Markings on shortcut launch or home-stretch entry
        if (shortcutStarts.has(i)) {
          const cx = tx + ts / 2;
          const cy = ty + ts / 2;
          const nextSeat = (colIdx + 2) % 4;
          const dirX = HOME_DIR[nextSeat][0] * -1; // arrow points across opponent home stretch? Wait: shortcut goes perpendicular!
          void dirX;
          // Draw bright jet-wing emblem
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.24, 0, Math.PI * 2);
          ctx.fill();
          drawText(ctx, '✈', cx, cy + 0.5, {
            size: Math.max(9, Math.round(ts * 0.42)),
            color: COLORS_DARK[colIdx],
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        } else if (homeEntrances.has(i)) {
          const cx = tx + ts / 2;
          const cy = ty + ts / 2;
          const [dx, dy] = HOME_DIR[colIdx];
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(Math.atan2(dy, dx));
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.beginPath();
          ctx.moveTo(ts * 0.26, 0);
          ctx.lineTo(-ts * 0.14, ts * 0.22);
          ctx.lineTo(-ts * 0.06, 0);
          ctx.lineTo(-ts * 0.14, -ts * 0.22);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 4 Home Stretches (5 colored stepping stones each)
      for (let s = 0; s < 4; s++) {
        for (let j = 0; j < 5; j++) {
          const hx = HOME_START[s][0] + HOME_DIR[s][0] * j;
          const hy = HOME_START[s][1] + HOME_DIR[s][1] * j;
          const tx = ox + hx * cell + 2.5;
          const ty = oy + hy * cell + 2.5;
          const ts = cell - 5;

          ctx.save();
          roundRectPath(ctx, tx, ty, ts, ts, ts * 0.5);
          ctx.fillStyle = COLORS_PALE[s];
          ctx.fill();
          ctx.strokeStyle = COLORS[s];
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Colored dot inside
          ctx.beginPath();
          ctx.arc(tx + ts / 2, ty + ts / 2, ts * 0.3, 0, Math.PI * 2);
          ctx.fillStyle = COLORS[s];
          ctx.fill();
          ctx.restore();
        }
      }

      // Center 4-Triangle Target Zone (终点大本营)
      const a: [number, number] = [ox + 6 * cell, oy + 6 * cell];
      const b: [number, number] = [ox + 9 * cell, oy + 6 * cell];
      const d: [number, number] = [ox + 9 * cell, oy + 9 * cell];
      const e: [number, number] = [ox + 6 * cell, oy + 9 * cell];
      const m: [number, number] = [ox + 7.5 * cell, oy + 7.5 * cell];
      const tri = (pts: [number, number][], sIdx: number) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.closePath();
        ctx.fillStyle = COLORS[sIdx];
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      };
      tri([a, e, m], 0);
      tri([a, b, m], 1);
      tri([b, d, m], 2);
      tri([e, d, m], 3);

      // Center star medallion
      ctx.save();
      ctx.beginPath();
      ctx.arc(m[0], m[1], cell * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9d6';
      ctx.fill();
      ctx.strokeStyle = '#d49a1a';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawText(ctx, '终', m[0], m[1] + 0.5, {
        size: Math.max(10, Math.round(cell * 0.45)),
        color: '#b83225',
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
      ctx.restore();

      // Compute active animated plane override if trace is playing
      const trace = animRef.current.activeTrace;
      let animKey = '';
      let animX = 0;
      let animY = 0;
      let animAngle = 0;
      let animScale = 1;
      if (trace && trace.waypoints && trace.waypoints.length >= 2) {
        const segDur = 260;
        const totalDur = (trace.waypoints.length - 1) * segDur;
        const elapsed = now - animRef.current.traceStartMs;
        if (elapsed >= 0 && elapsed < totalDur) {
          const seg = Math.min(trace.waypoints.length - 2, Math.floor(elapsed / segDur));
          const segT = easeOutCubic((elapsed - seg * segDur) / segDur);
          const pA = trace.waypoints[seg];
          const pB = trace.waypoints[seg + 1];
          const [ax, ay] = planePoint(trace.seat, trace.plane, pA);
          const [bx, by] = planePoint(trace.seat, trace.plane, pB);
          animKey = `${trace.seat},${trace.plane}`;
          animX = ax + (bx - ax) * segT;
          animY = ay + (by - ay) * segT;
          animAngle = Math.hypot(bx - ax, by - ay) > 2 ? Math.atan2(by - ay, bx - ax) : planeAngle(trace.seat, pB);
          const isShortcutSeg = pA === SHORTCUT_START && pB === SHORTCUT_END;
          animScale = isShortcutSeg
            ? 1 + 0.45 * Math.sin(segT * Math.PI)
            : 1 + 0.22 * Math.sin(segT * Math.PI);
        }
      }

      // Group planes by coordinates to handle stacking / crowding cleanly
      const pos = (state.pos as number[][]) ?? [];
      const players = (state.players as number[]) ?? [];
      const cur = Number(state.current_seat ?? -1);
      const mv = (state.movable as number[]) ?? [];
      const myMove = cur === mySeat && String(state.phase ?? '') === 'move' && !state.over;
      const pulse = 0.5 + 0.5 * Math.sin(now / 190);

      const groups = new Map<
        string,
        Array<{ s: number; k: number; p: number; x: number; y: number; ang: number; scale: number }>
      >();

      for (const sv of players) {
        const s = Number(sv);
        for (let k = 0; k < 4; k++) {
          const p = Number(pos[s]?.[k] ?? -1);
          const keyId = `${s},${k}`;
          if (keyId === animKey) {
            const gKey = `anim:${keyId}`;
            groups.set(gKey, [{ s, k, p, x: animX, y: animY, ang: animAngle, scale: animScale }]);
            continue;
          }
          const [ptx, pty] = planePoint(s, k, p);
          const ang = planeAngle(s, p);
          const coordKey = p === FINISH ? `fin:${s}` : `${Math.round(ptx)},${Math.round(pty)}`;
          const arr = groups.get(coordKey) ?? [];
          arr.push({ s, k, p, x: ptx, y: pty, ang, scale: 1 });
          groups.set(coordKey, arr);
        }
      }

      // Draw non-movable / stacked base planes first, movable planes on top
      const drawOrder: Array<{
        item: { s: number; k: number; p: number; x: number; y: number; ang: number; scale: number };
        cx: number;
        cy: number;
        r: number;
        stackCount: number;
        isMovable: boolean;
      }> = [];

      for (const arr of groups.values()) {
        // Group same-seat planes at same track cell as stacked
        const isTrackStack = arr.length > 1 && arr[0].p >= 1 && arr[0].p <= LAST_MAIN && arr.every((z) => z.s === arr[0].s);
        if (isTrackStack) {
          const movableMatch = arr.find((z) => myMove && z.s === mySeat && mv.includes(z.k)) ?? arr[0];
          const r = cell * 0.44;
          drawOrder.push({
            item: movableMatch,
            cx: movableMatch.x,
            cy: movableMatch.y,
            r,
            stackCount: arr.length,
            isMovable: myMove && movableMatch.s === mySeat && mv.includes(movableMatch.k),
          });
          // Register hits for all planes in stack so clicking hits the movable one cleanly
          for (const z of arr) {
            hitsRef.current.push({ seat: z.s, k: z.k, x: movableMatch.x, y: movableMatch.y, r: r * 1.25 });
          }
          continue;
        }

        for (let j = 0; j < arr.length; j++) {
          const it = arr[j];
          let offX = 0;
          let offY = 0;
          let r = it.p === FINISH ? cell * 0.25 : cell * 0.42;
          if (arr.length > 1) {
            const ang = (j * Math.PI * 2) / arr.length;
            const spread = it.p === FINISH ? cell * 0.24 : cell * 0.2;
            offX = Math.cos(ang) * spread;
            offY = Math.sin(ang) * spread;
            r = it.p === FINISH ? cell * 0.22 : cell * 0.34;
          }
          const cx = it.x + offX;
          const cy = it.y + offY;
          const isMov = myMove && it.s === mySeat && mv.includes(it.k);
          drawOrder.push({ item: it, cx, cy, r, stackCount: 1, isMovable: isMov });
          hitsRef.current.push({ seat: it.s, k: it.k, x: cx, y: cy, r: r * 1.3 });
        }
      }

      drawOrder.sort((u, v) => Number(u.isMovable) - Number(v.isMovable));
      for (const d of drawOrder) {
        const label = d.item.p === FINISH ? '' : String(d.item.k + 1);
        const isHover = d.isMovable && d.item.k === hoverPlane;
        drawJetPlane(ctx, d.cx, d.cy, d.r, d.item.ang, d.item.s, label, {
          highlight: d.isMovable,
          pulse,
          stackedCount: d.stackCount,
          flyingScale: d.item.scale,
          hover: isHover,
        });
      }

      // QQ-style Player Cards & Dice Panel
      const panelX = compact ? 10 : ox + inner + pad + 18;
      const panelW = compact ? w - 20 : Math.max(200, w - panelX - 12);
      const panelY = compact ? boardY + side + 8 : boardY;

      if (!compact) {
        // Player Status Cards
        let cardY = panelY;
        const cardH = Math.min(68, Math.max(42, (Math.min(side, h - 246) - 160) / Math.max(players.length, 2)));
        for (const sv of players) {
          const s = Number(sv);
          const isTurn = s === cur && !state.over;
          ctx.save();
          drawLacqueredSeatBox(ctx, panelX, cardY, panelW, cardH, {
            active: isTurn,
            isSelf: s === mySeat,
            radius: 12,
          });

          // Left color-ringed cartoon avatar
          let finCount = 0;
          for (let k = 0; k < 4; k++) {
            if (Number(pos[s]?.[k] ?? -1) === FINISH) finCount += 1;
          }
          drawCartoonAvatar(
            ctx,
            panelX + 27,
            cardY + cardH / 2,
            Math.min(18, cardH * 0.34),
            avatarSeedForSeat(s, nm(names, s)),
            {
              active: isTurn,
              isSelf: s === mySeat,
              ringColor: COLORS[s],
              winner: finCount === 4,
            },
          );

          const mark = s === mySeat ? ' (你)' : '';
          drawText(ctx, `${nm(names, s)}${mark}`, panelX + 54, cardY + cardH * 0.35, {
            size: 16,
            color: isTurn ? '#ffe066' : '#ffffff',
            bold: true,
            maxWidth: panelW - 66,
          });

          // 4 mini plane progress pips
          for (let k = 0; k < 4; k++) {
            const p = Number(pos[s]?.[k] ?? -1);
            const px = panelX + 58 + k * 20;
            const py = cardY + cardH * 0.72;
            ctx.beginPath();
            ctx.arc(px, py, 6, 0, Math.PI * 2);
            ctx.fillStyle = p === FINISH ? '#ffe066' : p >= 0 ? COLORS_LIGHT[s] : 'rgba(255,255,255,0.18)';
            ctx.fill();
            ctx.strokeStyle = p === FINISH ? '#b57c00' : COLORS[s];
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          drawText(ctx, `${finCount}/4`, panelX + panelW - 14, cardY + cardH * 0.73, {
            size: 13,
            color: finCount === 4 ? '#ffe066' : 'rgba(255,255,255,0.8)',
            align: 'right',
            bold: true,
          });
          ctx.restore();
          cardY += cardH + 8;
        }

        // Dice Tray Box
        const trayY = cardY + 6;
        const trayH = Math.min(144, Math.max(112, h - trayY - 82));
        const diceSize = Math.min(92, Math.max(58, trayH - 46));
        const diceX = panelX + (panelW - diceSize) / 2;
        const diceY = trayY + 24 + Math.max(0, (trayH - 28 - diceSize) / 2);

        ctx.save();
        drawLacqueredSeatBox(ctx, panelX, trayY, panelW, trayH, {
          active: canRoll,
          radius: 14,
        });

        const rollingAnim = now - animRef.current.rollMs < 420;
        let dice = Number(state.dice ?? 0);
        if (rollingAnim) {
          dice = 1 + (Math.floor(now / 65) % 6);
        }

        drawText(ctx, dice > 0 ? `当前点数：${dice}` : '请掷骰子', panelX + panelW / 2, trayY + 15, {
          size: 14,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });

        // 3D Ivory Die
        ctx.save();
        if (rollingAnim) {
          const cx = diceX + diceSize / 2;
          const cy = diceY + diceSize / 2;
          ctx.translate(cx, cy);
          ctx.rotate(Math.sin(now / 45) * 0.22);
          ctx.translate(-cx, -cy);
        }
        roundRectPath(ctx, diceX + 2, diceY + 5, diceSize, diceSize, 18);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fill();

        roundRectPath(ctx, diceX, diceY, diceSize, diceSize, 18);
        const dg = ctx.createRadialGradient(
          diceX + diceSize * 0.28,
          diceY + diceSize * 0.26,
          diceSize * 0.08,
          diceX + diceSize * 0.5,
          diceY + diceSize * 0.5,
          diceSize * 0.78,
        );
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.65, '#f1f3f5');
        dg.addColorStop(1, '#cfd5de');
        ctx.fillStyle = dg;
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Top glossy highlight bevel
        roundRectPath(ctx, diceX + 3, diceY + 3, diceSize - 6, diceSize - 6, 15);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (dice > 0) {
          const dcx = diceX + diceSize / 2;
          const dcy = diceY + diceSize / 2;
          const q = diceSize * 0.26;
          const pipPts: Record<number, [number, number][]> = {
            1: [[0, 0]],
            2: [[-1, -1], [1, 1]],
            3: [[-1, -1], [0, 0], [1, 1]],
            4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
            5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
            6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
          };
          const pts = pipPts[dice] ?? pipPts[6];
          const pipCol = dice === 1 || dice === 4 ? '#d32f2f' : '#1e293b';
          const pipR = dice === 1 ? diceSize * 0.145 : diceSize * 0.095;
          for (const [px, py] of pts) {
            const ppx = dcx + px * q;
            const ppy = dcy + py * q;
            ctx.beginPath();
            ctx.arc(ppx, ppy + 0.9, pipR, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(ppx, ppy, pipR, 0, Math.PI * 2);
            ctx.fillStyle = pipCol;
            ctx.fill();
          }
        } else {
          drawText(ctx, '?', diceX + diceSize / 2, diceY + diceSize / 2 + 2, {
            size: 38,
            color: '#94a3b8',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
        ctx.restore();
        ctx.restore();
      } else {
        // Compact bottom mini bar on narrow screens
        const dice = now - animRef.current.rollMs < 420 ? 1 + (Math.floor(now / 65) % 6) : Number(state.dice ?? 0);
        const barY = panelY;
        const activeSeat = cur >= 0 && cur < 4 ? cur : Math.max(0, mySeat);
        ctx.save();
        drawLacqueredSeatBox(ctx, panelX, barY, panelW, 56, {
          active: !state.over && activeSeat === mySeat,
          isSelf: activeSeat === mySeat,
          radius: 12,
        });
        drawCartoonAvatar(ctx, panelX + 26, barY + 28, 16, avatarSeedForSeat(activeSeat, nm(names, activeSeat)), {
          active: !state.over,
          isSelf: activeSeat === mySeat,
          ringColor: COLORS[activeSeat],
        });
        drawText(ctx, `${nm(names, activeSeat)} · 点数: ${dice > 0 ? dice : '-'}`, panelX + 52, barY + 34, {
          size: 16,
          color: '#ffe066',
          bold: true,
          maxWidth: panelW - 64,
        });
        ctx.restore();
      }

      return now < animRef.current.until || myMove;
    },
    [state, mySeat, names, hoverPlane],
    { minW: 580, minH: 520 },
  );

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || Number(state.current_seat ?? -1) !== mySeat || String(state.phase ?? '') !== 'move') {
      if (hoverPlane !== -1) setHoverPlane(-1);
      return;
    }
    const { x: px, y: py } = toPoint(e);
    const mv = (state.movable as number[]) ?? [];
    let found = -1;
    for (const h of hitsRef.current) {
      if (h.seat === mySeat && mv.includes(h.k)) {
        if (Math.hypot(px - h.x, py - h.y) <= h.r) {
          found = h.k;
          break;
        }
      }
    }
    if (found !== hoverPlane) setHoverPlane(found);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (state.over || Number(state.current_seat ?? -1) !== mySeat || String(state.phase ?? '') !== 'move') return;
    const { x: px, y: py } = toPoint(e);
    const mv = (state.movable as number[]) ?? [];
    for (const h of hitsRef.current) {
      if (h.seat === mySeat && mv.includes(h.k)) {
        const d = Math.hypot(px - h.x, py - h.y);
        if (d <= h.r) {
          Net.sendAction({ type: 'move', plane: h.k });
          return;
        }
      }
    }
  };

  const isMyTurn = !state.over && Number(state.current_seat ?? -1) === mySeat;
  const canRoll = isMyTurn && String(state.phase ?? '') === 'roll';
  const mustMove = isMyTurn && String(state.phase ?? '') === 'move';

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        className="w-full h-full block cursor-pointer"
      />
      <ScaledOverlay viewport={viewport}>
        <div className="pointer-events-auto absolute right-4 bottom-4 flex flex-col items-end gap-2">
          {mustMove && (
            <div className="qpl-callout px-3.5 py-2 rounded-xl text-[#ffe066] font-bold text-sm">
              请点击棋盘上发光的飞机
            </div>
          )}
          <button
            type="button"
            disabled={!canRoll}
            onClick={() => Net.sendAction({ type: 'roll' })}
            className="qpl-btn-gold min-w-[180px] h-14 px-6 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-black text-2xl cursor-pointer tabular-nums"
          >
            {state.over ? '游戏结束' : canRoll ? '🎲 掷骰子' : mustMove ? '请选择飞机' : '等待对手…'}
          </button>
        </div>
      </ScaledOverlay>
    </div>
  );
};
