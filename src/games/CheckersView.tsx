import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { cells, depth, minDepth, reachable, zone } from '../shared/games/checkers/CcRules';
import type { PokerViewProps } from './DoudizhuView';
import { drawText, useHiDpiCanvas } from './useCanvas';

const COLORS = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6', '#e67e22'];
const COLORS_TINT = [
  'rgba(231, 76, 60, 0.22)',
  'rgba(241, 196, 15, 0.22)',
  'rgba(46, 204, 113, 0.22)',
  'rgba(52, 152, 219, 0.22)',
  'rgba(155, 89, 182, 0.22)',
  'rgba(230, 126, 34, 0.22)',
];
const COLORS_DIM = [
  'rgba(231, 76, 60, 0.08)',
  'rgba(241, 196, 15, 0.08)',
  'rgba(46, 204, 113, 0.08)',
  'rgba(52, 152, 219, 0.08)',
  'rgba(155, 89, 182, 0.08)',
  'rgba(230, 126, 34, 0.08)',
];
const CNAMES = ['红方', '黄方', '绿方', '蓝方', '紫方', '橙方'];

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

function homeOf(s: Record<string, unknown>, seat: number): number {
  const h = (s.home as Record<string, number>) ?? {};
  const v = h[String(seat)];
  return v !== undefined ? Number(v) : -1;
}

export function checkersStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const ml = Number(s.match_len ?? 1);
  const mm = String(s.match_mode ?? 'total');
  const tw = Number(s.target_wins ?? 1);
  const sr = Number(s.sub_round ?? 1);
  const prog =
    ml > 1
      ? mm === 'bo'
        ? `第${sr}盘(先赢${tw}盘胜) ｜ `
        : `第${sr}/${ml}盘 ｜ `
      : '';
  if (s.over) {
    const rk = (s.ranking as number[]) ?? [];
    const parts = rk.map((v, i) => `${i + 1}.${nm(names, Number(v))}`);
    return `${prog}整场结束！名次：${parts.join(' ')} ｜ ${ev}`;
  }
  if (s.sub_over) {
    const hw = Number(s.hand_winner ?? -1);
    const wtxt = hw >= 0 ? `本盘 ${nm(names, hw)} 第1名！` : '本盘结束！';
    return `${prog}${wtxt} 请点「继续下一盘」 ｜ ${ev}`;
  }
  const cur = Number(s.current_seat ?? -1);
  const mh = homeOf(s, seat);
  const ch = homeOf(s, cur);
  const me = mh >= 0 ? `你是${CNAMES[mh]}。` : '';
  const curColor = ch >= 0 ? CNAMES[ch] : '?';
  const tip = cur === seat ? '轮到你：点自己的棋子，再点要去的位置' : `等待 ${nm(names, cur)}（${curColor}）走棋…`;
  return `${prog}${me}${tip} ｜ 第${Number(s.rounds ?? 0) + 1}轮 ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const CheckersView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [sel, setSel] = useState(-1);
  const [dests, setDests] = useState<Record<number, number[]>>({});
  const posRef = useRef<{ pts: [number, number][]; r: number }>({ pts: [], r: 10 });
  const animRef = useRef<{ lastKey: string; moveMs: number; until: number }>({
    lastKey: '',
    moveMs: -100000,
    until: 0,
  });

  const myTurn = !state.over && !state.sub_over && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;

  useEffect(() => {
    const lp = (state.last_path as number[]) ?? [];
    const lk = JSON.stringify(lp);
    if (lk !== animRef.current.lastKey) {
      animRef.current.lastKey = lk;
      animRef.current.moveMs = performance.now();
      animRef.current.until = animRef.current.moveMs + 150 * lp.length + 60;
    }
    const occ = (state.occ as number[]) ?? [];
    if (sel >= 0 && (Number(occ[sel]) !== mySeat || !myTurn)) {
      setSel(-1);
      setDests({});
    }
  }, [state, mySeat, myTurn, sel]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      let mine = homeOf(state, mySeat);
      if (mine < 0) {
        const order = (state.order as number[]) ?? [];
        mine = order.length > 0 ? homeOf(state, Number(order[0])) : 0;
      }
      const raw = cells().map(
        (c): [number, number] => [Math.sqrt(3) * (c[0] + c[2] / 2), 1.5 * c[2]],
      );
      const tip = zone(mine, 10);
      let tvx = 0;
      let tvy = 0;
      for (const i of tip) {
        tvx += raw[i][0];
        tvy += raw[i][1];
      }
      const rotAngle = Math.PI / 2 - Math.atan2(tvy, tvx);
      const cosA = Math.cos(rotAngle);
      const sinA = Math.sin(rotAngle);

      let loX = 1e9;
      let loY = 1e9;
      let hiX = -1e9;
      let hiY = -1e9;
      const rot: [number, number][] = [];
      for (const [rx, ry] of raw) {
        const wx = rx * cosA - ry * sinA;
        const wy = rx * sinA + ry * cosA;
        rot.push([wx, wy]);
        if (wx < loX) loX = wx;
        if (wy < loY) loY = wy;
        if (wx > hiX) hiX = wx;
        if (wy > hiY) hiY = wy;
      }
      const areaX = 240;
      const areaY = 4;
      const areaW = Math.max(120, w - 250);
      const areaH = Math.max(120, h - 8);
      const spanX = hiX - loX;
      const spanY = hiY - loY;
      const sc = Math.min((areaW - 30) / spanX, (areaH - 30) / spanY);
      const centerX = areaX + areaW / 2;
      const centerY = areaY + areaH / 2;
      const midX = (loX + hiX) / 2;
      const midY = (loY + hiY) / 2;
      const pts: [number, number][] = rot.map(([wx, wy]) => [
        centerX + (wx - midX) * sc,
        centerY + (wy - midY) * sc,
      ]);
      const r = sc * 0.42;
      posRef.current = { pts, r };

      const order = (state.order as number[]) ?? [];
      const usedPts = new Set<number>();
      for (const s of order) {
        usedPts.add(homeOf(state, Number(s)));
      }

      // 6 corner zones
      for (let p = 0; p < 6; p++) {
        const zn = zone(p, 10);
        ctx.fillStyle =
          usedPts.has(p) || usedPts.has((p + 3) % 6) ? COLORS_TINT[p] : COLORS_DIM[p];
        for (const i of zn) {
          ctx.beginPath();
          ctx.arc(pts[i][0], pts[i][1], r * 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Holes
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (const [px, py] of pts) {
        ctx.beginPath();
        ctx.arc(px, py, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // Last path
      const lp = (state.last_path as number[]) ?? [];
      if (lp.length >= 2) {
        const lh = homeOf(state, Number(state.last_seat ?? 0));
        const lc = COLORS[lh >= 0 ? lh : 0];
        ctx.save();
        ctx.strokeStyle = lc;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = Math.max(r * 0.25, 2);
        ctx.beginPath();
        for (let k = 0; k < lp.length; k++) {
          const [px, py] = pts[Number(lp[k])];
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pts[Number(lp[0])][0], pts[Number(lp[0])][1], r * 0.75, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Pieces
      const occ = (state.occ as number[]) ?? [];
      const piecePos = (i: number): [number, number] => {
        const base = pts[i];
        if (lp.length < 2 || Number(lp[lp.length - 1]) !== i) return base;
        const t = (now - animRef.current.moveMs) / 150;
        if (t >= lp.length - 1 || t < 0) return base;
        const k = Math.floor(t);
        const a = pts[Number(lp[k])];
        const b = pts[Number(lp[k + 1])];
        const e = easeOutCubic(t - k);
        return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      };

      for (let i = 0; i < occ.length; i++) {
        const v = Number(occ[i]);
        if (v < 0) continue;
        const hv = homeOf(state, v);
        const col = hv >= 0 ? COLORS[hv] : '#888888';
        const [ppx, ppy] = piecePos(i);
        ctx.beginPath();
        ctx.arc(ppx + 1.5, ppy + 2, r * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ppx, ppy, r * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ppx - r * 0.28, ppy - r * 0.28, r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fill();

        if (i === sel) {
          ctx.beginPath();
          ctx.arc(pts[i][0], pts[i][1], r * 1.05, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      // Reachable destinations
      for (const dk of Object.keys(dests)) {
        const d = Number(dk);
        const [dx, dy] = pts[d];
        ctx.beginPath();
        ctx.arc(dx, dy, r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, dy, r * 0.6, 0, Math.PI * 2);
        ctx.strokeStyle = '#181818';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Left info panel
      const prog = (state.progress as Record<string, number>) ?? {};
      const cur = Number(state.current_seat ?? -1);
      const fin = (state.finished as number[]) ?? [];
      const pieces = Number(state.pieces ?? 10);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(6, 6, 226, 46 + order.length * 44);
      drawText(ctx, `${state.far ? '隔空跳' : '相邻跳'} · ${pieces}颗棋子`, 16, 32, {
        size: 17,
        color: 'rgba(255,255,255,0.85)',
        maxWidth: 205,
      });
      const tw = Number(state.target_wins ?? 1);
      const mw = (state.match_wins as Record<string, number>) ?? {};
      let py = 72;
      for (const sv of order) {
        const s = Number(sv);
        const hs = homeOf(state, s);
        ctx.beginPath();
        ctx.arc(26, py - 6, 10, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[hs >= 0 ? hs : 0];
        ctx.fill();
        let txt = `${nm(names, s)}${s === mySeat ? '（你）' : ''} ${Number(prog[String(s)] ?? 0)}/${pieces}`;
        if (tw > 1) txt += ` [${Number(mw[String(s)] ?? 0)}/${tw}胜]`;
        const finIdx = fin.indexOf(s);
        if (finIdx >= 0) txt += ` 第${finIdx + 1}名`;
        drawText(ctx, txt, 44, py, {
          size: 16,
          color: s === cur ? '#ffe066' : '#ffffff',
          bold: s === cur,
          maxWidth: 182,
        });
        py += 44;
      }

      return now < animRef.current.until;
    },
    [state, mySeat, names, sel, dests],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!myTurn) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { pts, r } = posRef.current;
    let best = -1;
    let bd = r * 1.1;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(px - pts[i][0], py - pts[i][1]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return;

    const occ = (state.occ as number[]) ?? [];
    if (sel >= 0 && best in dests) {
      Net.sendAction({ type: 'move', from: sel, to: best });
      setSel(-1);
      setDests({});
      return;
    }
    if (Number(occ[best]) === mySeat) {
      const dMap = reachable(occ, best, Boolean(state.far));
      const tp = (homeOf(state, mySeat) + 3) % 6;
      const md = minDepth(Number(state.pieces ?? 10));
      if (depth(best, tp) >= md) {
        for (const k of Object.keys(dMap)) {
          if (depth(Number(k), tp) < md) delete dMap[Number(k)];
        }
      }
      setSel(best);
      setDests(dMap);
      if (Object.keys(dMap).length === 0) {
        Net.showToast('这颗棋子现在走不了');
      }
    } else {
      setSel(-1);
      setDests({});
    }
  };

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />
      {Boolean(state.sub_over) && mySeat >= 0 && (
        <div className="absolute inset-x-0 bottom-5 flex items-center justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'next_hand' })}
            className="pointer-events-auto min-w-[160px] h-12 px-6 rounded-xl bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] font-bold text-lg shadow-xl border border-[#ffe066] whitespace-nowrap cursor-pointer"
          >
            {String(state.match_mode ?? 'total') === 'bo'
              ? `继续第 ${Number(state.sub_round ?? 1) + 1} 盘（先赢${Number(state.target_wins ?? 2)}盘胜）`
              : `继续下一盘（第 ${Number(state.sub_round ?? 1) + 1}/${Number(state.match_len ?? 5)} 盘）`}
          </button>
        </div>
      )}
    </div>
  );
};
