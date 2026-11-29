import React, { useEffect, useMemo, useRef } from 'react';
import { Net } from '../net/NetClient';
import type { PokerViewProps } from './DoudizhuView';
import { drawText, useHiDpiCanvas } from './useCanvas';

const COLORS = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'];
const COLORS_LIGHT = ['#f49b91', '#f7df79', '#89c4eb', '#82e2aa'];
const COLORS_DARK = ['#b83225', '#c79e09', '#2374ab', '#21a658'];
const CNAMES = ['红', '黄', '蓝', '绿'];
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
  [2, 2],
  [4, 2],
  [2, 4],
  [4, 4],
];
const FINISH_SPOT: [number, number][] = [
  [6.6, 7.5],
  [7.5, 6.6],
  [8.4, 7.5],
  [7.5, 8.4],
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

function nm(n: string[], i: number): string {
  return i >= 0 && i < n.length ? n[i] : '?';
}

export function ludoStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const parts = w.map((v, i) => `${i + 1}.${nm(names, Number(v))}`);
    return '游戏结束！名次：' + parts.join('　');
  }
  const cur = Number(s.current_seat ?? -1);
  const me = seat >= 0 && seat < 4 ? `你是${CNAMES[seat]}方。` : '';
  const rolling = String(s.phase ?? '') === 'roll';
  let tip = '';
  if (cur === seat) {
    tip = rolling ? '轮到你，点「掷骰子」' : `点击发光的飞机，前进 ${Number(s.dice ?? 0)} 步`;
  } else {
    tip = `等待 ${nm(names, cur)}（${CNAMES[Math.max(0, Math.min(3, cur))]}方）${rolling ? '掷骰子' : '走棋'}…`;
  }
  return `${me}${tip}　｜　${String(s.event ?? '')}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

interface PlaneHit {
  seat: number;
  k: number;
  x: number;
  y: number;
  r: number;
}

export const LudoView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const prevPosRef = useRef<number[][]>([]);
  const hitsRef = useRef<PlaneHit[]>([]);
  const animRef = useRef<{
    lastEv: string;
    rollMs: number;
    pmove: Record<string, [number, number]>;
    until: number;
  }>({ lastEv: '', rollMs: -100000, pmove: {}, until: 0 });

  useEffect(() => {
    const now = performance.now();
    const ev = String(state.event ?? '');
    if (ev !== animRef.current.lastEv && ev.includes('掷出')) {
      animRef.current.rollMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 450);
    }
    animRef.current.lastEv = ev;

    const np = (state.pos as number[][]) ?? [];
    const op = prevPosRef.current;
    if (op.length === np.length) {
      for (let si = 0; si < np.length; si++) {
        for (let k = 0; k < 4; k++) {
          const a = Number(op[si]?.[k] ?? -1);
          const b = Number(np[si]?.[k] ?? -1);
          if (a !== b && b >= 0) {
            animRef.current.pmove[`${si},${k}`] = [a, now];
            animRef.current.until = Math.max(animRef.current.until, now + 320);
          }
        }
      }
    }
    prevPosRef.current = np.map((arr) => [...arr]);
  }, [state]);

  const panelCoords = useMemo(() => ({ x: 0, y: 0 }), []);
  void panelCoords;

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      let side = Math.min(h - 10, w - 300);
      if (side < 100) side = Math.max(Math.min(w, h) - 10, 100);
      const cell = side / 15;
      const ox = 10;
      const oy = Math.max((h - side) / 2, 0);
      const panelX = ox + side + 28;
      const panelY = oy;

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
        if (p <= 50) return cpos(TRACK[(seat * 13 + p) % 52]);
        if (p < 56) {
          return cpos([
            HOME_START[seat][0] + HOME_DIR[seat][0] * (p - 51),
            HOME_START[seat][1] + HOME_DIR[seat][1] * (p - 51),
          ]);
        }
        return [ox + FINISH_SPOT[seat][0] * cell, oy + FINISH_SPOT[seat][1] * cell];
      };

      // Board base
      ctx.fillStyle = '#fdf6e3';
      ctx.fillRect(ox, oy, 15 * cell, 15 * cell);

      // 4 Homes
      for (let s = 0; s < 4; s++) {
        const bx = ox + BASE_ORIGIN[s][0] * cell;
        const by = oy + BASE_ORIGIN[s][1] * cell;
        ctx.fillStyle = COLORS[s];
        ctx.fillRect(bx, by, 6 * cell, 6 * cell);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(bx + cell * 0.5, by + cell * 0.5, 5 * cell, 5 * cell);
        ctx.fillStyle = COLORS_LIGHT[s];
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(
            ox + (BASE_ORIGIN[s][0] + BASE_SLOTS[k][0]) * cell,
            oy + (BASE_ORIGIN[s][1] + BASE_SLOTS[k][1]) * cell,
            cell * 0.5,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }

      // Main track
      for (let i = 0; i < TRACK.length; i++) {
        const g = TRACK[i];
        ctx.fillStyle = i % 13 === 0 ? COLORS[i % 4] : COLORS_LIGHT[i % 4];
        ctx.fillRect(ox + g[0] * cell + 1, oy + g[1] * cell + 1, cell - 2, cell - 2);
      }

      // Home stretches
      for (let s = 0; s < 4; s++) {
        ctx.fillStyle = COLORS[s];
        for (let j = 0; j < 5; j++) {
          const hx = HOME_START[s][0] + HOME_DIR[s][0] * j;
          const hy = HOME_START[s][1] + HOME_DIR[s][1] * j;
          ctx.fillRect(ox + hx * cell + 1, oy + hy * cell + 1, cell - 2, cell - 2);
        }
      }

      // Center triangles
      const a: [number, number] = [ox + 6 * cell, oy + 6 * cell];
      const b: [number, number] = [ox + 9 * cell, oy + 6 * cell];
      const d: [number, number] = [ox + 9 * cell, oy + 9 * cell];
      const e: [number, number] = [ox + 6 * cell, oy + 9 * cell];
      const m: [number, number] = [ox + 7.5 * cell, oy + 7.5 * cell];
      const tri = (pts: [number, number][], col: string) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
      };
      tri([a, e, m], COLORS[0]);
      tri([a, b, m], COLORS[1]);
      tri([b, d, m], COLORS[2]);
      tri([e, d, m], COLORS[3]);

      // Planes
      const pos = (state.pos as number[][]) ?? [];
      const players = (state.players as number[]) ?? [];
      const cur = Number(state.current_seat ?? -1);
      const mv = (state.movable as number[]) ?? [];
      const myMove = cur === mySeat && String(state.phase ?? '') === 'move' && !state.over;

      const groups = new Map<string, Array<{ s: number; k: number; x: number; y: number }>>();
      for (const sv of players) {
        const s = Number(sv);
        for (let k = 0; k < 4; k++) {
          const p = Number(pos[s]?.[k] ?? -1);
          let [ptx, pty] = planePoint(s, k, p);
          const pm = animRef.current.pmove[`${s},${k}`];
          if (pm && now - pm[1] < 320) {
            const [ax, ay] = planePoint(s, k, pm[0]);
            const t = easeOutCubic((now - pm[1]) / 300);
            ptx = ax + (ptx - ax) * t;
            pty = ay + (pty - ay) * t;
          }
          const key = `${Math.round(ptx)},${Math.round(pty)}`;
          const arr = groups.get(key) ?? [];
          arr.push({ s, k, x: ptx, y: pty });
          groups.set(key, arr);
        }
      }

      for (const arr of groups.values()) {
        for (let j = 0; j < arr.length; j++) {
          const { s, k, x, y } = arr[j];
          let offX = 0;
          let offY = 0;
          let r = cell * 0.38;
          if (arr.length > 1) {
            const ang = (j * Math.PI * 2) / arr.length;
            offX = Math.cos(ang) * cell * 0.22;
            offY = Math.sin(ang) * cell * 0.22;
            r = cell * 0.3;
          }
          const cx = x + offX;
          const cy = y + offY;
          if (myMove && s === mySeat && mv.includes(k)) {
            ctx.beginPath();
            ctx.arc(cx, cy, r + cell * 0.14, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#111111';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = COLORS_DARK[s];
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.6)';
          ctx.lineWidth = 2;
          ctx.stroke();
          drawText(ctx, String(k + 1), cx, cy + 1, {
            size: Math.max(10, Math.round(r * 1.15)),
            color: '#ffffff',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
          hitsRef.current.push({ seat: s, k, x: cx, y: cy, r: r + cell * 0.2 });
        }
      }

      // Side Panel (dice + status)
      drawText(ctx, '骰子', panelX, panelY + 26, { size: 22, color: '#ffffff', bold: true });
      const drX = panelX;
      const drY = panelY + 40;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(drX, drY, 106, 106);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 3;
      ctx.strokeRect(drX, drY, 106, 106);

      let dice = Number(state.dice ?? 0);
      if (now - animRef.current.rollMs < 420) {
        dice = 1 + (Math.floor(now / 70) % 6);
      }
      if (dice > 0) {
        const dcx = drX + 53;
        const dcy = drY + 53;
        const q = 106 * 0.27;
        const pipPts: Record<number, [number, number][]> = {
          1: [[0, 0]],
          2: [[-1, -1], [1, 1]],
          3: [[-1, -1], [0, 0], [1, 1]],
          4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
          5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
          6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
        };
        const pts = pipPts[dice] ?? pipPts[6];
        ctx.fillStyle = dice === 1 || dice === 4 ? '#c0392b' : '#181818';
        for (const [px, py] of pts) {
          ctx.beginPath();
          ctx.arc(dcx + px * q, dcy + py * q, 106 * 0.095, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      let py = panelY + 275;
      for (const sv of players) {
        const s = Number(sv);
        let done = 0;
        for (let k = 0; k < 4; k++) {
          if (Number(pos[s]?.[k] ?? -1) === 56) done += 1;
        }
        ctx.beginPath();
        ctx.arc(panelX + 12, py - 6, 10, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[s];
        ctx.fill();
        const mark = s === mySeat ? '（你）' : '';
        drawText(ctx, `${nm(names, s)}${mark}  到达 ${done}/4`, panelX + 30, py, {
          size: 18,
          color: s === cur ? '#ffe066' : '#ffffff',
          bold: s === cur,
        });
        py += 34;
      }

      return now < animRef.current.until;
    },
    [state, mySeat, names],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || Number(state.current_seat ?? -1) !== mySeat || String(state.phase ?? '') !== 'move') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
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

  const canRoll =
    !state.over && Number(state.current_seat ?? -1) === mySeat && String(state.phase ?? '') === 'roll';

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />
      <button
        type="button"
        disabled={!canRoll}
        onClick={() => Net.sendAction({ type: 'roll' })}
        className="absolute right-6 top-44 w-44 h-14 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-2xl shadow-lg border border-white/15"
      >
        {state.over ? '游戏结束' : canRoll ? '掷骰子' : '等待中…'}
      </button>
    </div>
  );
};
