import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { cells, depth, minDepth, reachable, zone } from '../shared/games/checkers/CcRules';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawLacqueredSeatBox } from './casinoChipCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { ScaledOverlay, drawText, useScaledHiDpiCanvas } from './useCanvas';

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
  const modeTag = s.far ? '飞棋' : '传统';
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
  const me = mh >= 0 ? `你是${CNAMES[mh]}(${modeTag})。` : `(${modeTag})`;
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
  const [hoverDest, setHoverDest] = useState(-1);
  const posRef = useRef<{ pts: [number, number][]; r: number }>({ pts: [], r: 10 });
  const animRef = useRef<{ lastKey: string; moveMs: number; until: number }>({
    lastKey: '',
    moveMs: -100000,
    until: 0,
  });

  const order = (state.order as number[]) ?? [];
  const finished = (state.finished as number[]) ?? [];
  const resigned = (state.resigned as number[]) ?? [];
  const myTurn = !state.over && !state.sub_over && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;
  const canResign =
    !state.over &&
    !state.sub_over &&
    mySeat >= 0 &&
    order.includes(mySeat) &&
    !finished.includes(mySeat) &&
    !resigned.includes(mySeat);

  let hasAnyMove = true;
  if (myTurn) {
    const occ = (state.occ as number[]) ?? [];
    const tp = (homeOf(state, mySeat) + 3) % 6;
    const md = minDepth(Number(state.pieces ?? 10));
    hasAnyMove = false;
    for (let i = 0; i < occ.length; i++) {
      if (Number(occ[i]) !== mySeat) continue;
      const dMap = reachable(occ, i, Boolean(state.far));
      if (depth(i, tp) >= md) {
        for (const k of Object.keys(dMap)) {
          if (depth(Number(k), tp) >= md) {
            hasAnyMove = true;
            break;
          }
        }
      } else if (Object.keys(dMap).length > 0) {
        hasAnyMove = true;
      }
      if (hasAnyMove) break;
    }
  }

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
      setHoverDest(-1);
    }
  }, [state, mySeat, myTurn, sel]);

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      let mine = homeOf(state, mySeat);
      if (mine < 0) {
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

      const compact = w < 720;
      const topBarH = compact ? 58 : 0;
      const bottomReserve = compact ? 44 : 0;
      const areaX = compact ? 6 : 242;
      const areaY = compact ? topBarH + 4 : 6;
      const areaW = Math.max(120, w - areaX - 8);
      const areaH = Math.max(120, h - areaY - 8 - bottomReserve);
      const spanX = hiX - loX;
      const spanY = hiY - loY;
      const sc = Math.min((areaW - 24) / spanX, (areaH - 24) / spanY);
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

      drawRealisticTable(ctx, w, h, 'wood_desk');

      const usedPts = new Set<number>();
      for (const s of order) {
        usedPts.add(homeOf(state, Number(s)));
      }

      // Physical beveled walnut/birch platter resting on the desk
      ctx.save();
      const platterR = Math.min(areaW, areaH) * 0.488;
      ctx.beginPath();
      ctx.arc(centerX + 3, centerY + 6, platterR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fill();

      const rimGrad = ctx.createRadialGradient(
        centerX - platterR * 0.25,
        centerY - platterR * 0.25,
        platterR * 0.2,
        centerX,
        centerY,
        platterR,
      );
      rimGrad.addColorStop(0, '#4f331c');
      rimGrad.addColorStop(0.84, '#362111');
      rimGrad.addColorStop(1, '#24140a');
      ctx.beginPath();
      ctx.arc(centerX, centerY, platterR, 0, Math.PI * 2);
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, platterR * 0.94, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 240, 195, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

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

      // Sunken peg holes with inner shadow
      for (const [px, py] of pts) {
        const hr = r * 0.54;
        const hg = ctx.createRadialGradient(px, py - hr * 0.18, hr * 0.1, px, py, hr);
        hg.addColorStop(0, 'rgba(0,0,0,0.58)');
        hg.addColorStop(0.75, 'rgba(0,0,0,0.34)');
        hg.addColorStop(1, 'rgba(255,235,190,0.16)');
        ctx.beginPath();
        ctx.arc(px, py, hr, 0, Math.PI * 2);
        ctx.fillStyle = hg;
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

      // Hover path preview (shows symmetric fly-jump / multi-hop route in bright gold)
      if (hoverDest >= 0 && dests[hoverDest] && dests[hoverDest].length >= 2) {
        const hp = dests[hoverDest];
        ctx.save();
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = Math.max(r * 0.26, 2.5);
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        for (let k = 0; k < hp.length; k++) {
          const [px, py] = pts[Number(hp[k])];
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        for (let k = 1; k < hp.length - 1; k++) {
          const [px, py] = pts[Number(hp[k])];
          ctx.beginPath();
          ctx.arc(px, py, r * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = '#ffe066';
          ctx.fill();
        }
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
        const mr = r * 0.92;
        ctx.beginPath();
        ctx.arc(ppx + 1.5, ppy + 2.5, mr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fill();

        const mg = ctx.createRadialGradient(ppx - mr * 0.3, ppy - mr * 0.34, mr * 0.12, ppx, ppy, mr);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.28, col);
        mg.addColorStop(0.84, col);
        mg.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
        ctx.beginPath();
        ctx.arc(ppx, ppy, mr, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.fillStyle = mg;
        ctx.fill();

        // Caustic bottom glint inside glass marble
        ctx.beginPath();
        ctx.arc(ppx + mr * 0.2, ppy + mr * 0.36, mr * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ppx - mr * 0.32, ppy - mr * 0.32, mr * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.fill();

        if (i === sel) {
          ctx.beginPath();
          ctx.arc(pts[i][0], pts[i][1], r * 1.1, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      // Reachable destinations
      for (const dk of Object.keys(dests)) {
        const d = Number(dk);
        const [dx, dy] = pts[d];
        const isHover = d === hoverDest;
        ctx.beginPath();
        ctx.arc(dx, dy, r * (isHover ? 0.62 : 0.45), 0, Math.PI * 2);
        ctx.fillStyle = isHover ? '#ffe066' : 'rgba(255,255,255,0.92)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, dy, r * (isHover ? 0.78 : 0.6), 0, Math.PI * 2);
        ctx.strokeStyle = isHover ? '#ffffff' : '#181818';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // QQ Navy & Gold player panel
      const prog = (state.progress as Record<string, number>) ?? {};
      const cur = Number(state.current_seat ?? -1);
      const pieces = Number(state.pieces ?? 10);
      const tw = Number(state.target_wins ?? 1);
      const mw = (state.match_wins as Record<string, number>) ?? {};

      if (compact) {
        drawLacqueredSeatBox(ctx, 4, 4, w - 8, 52, { radius: 10 });
        drawText(ctx, state.far ? '飞棋' : '传统', 12, 34, {
          size: 13,
          color: '#ffe066',
          bold: true,
        });
        const slotW = Math.max(54, (w - 64) / Math.max(order.length, 1));
        order.forEach((sv, idx) => {
          const s = Number(sv);
          const hs = homeOf(state, s);
          const sx = 58 + idx * slotW;
          drawCartoonAvatar(ctx, sx + 12, 30, 11.5, avatarSeedForSeat(s, nm(names, s)), {
            active: s === cur && !state.over && !state.sub_over,
            isSelf: s === mySeat,
            ringColor: COLORS[hs >= 0 ? hs : 0],
            dimmed: resigned.includes(s),
          });
          drawText(ctx, `${nm(names, s)}`, sx + 28, 25, {
            size: 12,
            color: s === cur ? '#ffe066' : '#ffffff',
            bold: s === cur,
            maxWidth: slotW - 32,
          });
          drawText(ctx, `${Number(prog[String(s)] ?? 0)}/${pieces}`, sx + 28, 43, {
            size: 11,
            color: 'rgba(216,232,255,0.85)',
            maxWidth: slotW - 32,
          });
        });
      } else {
        const panelW = 228;
        const panelH = 66 + order.length * 52;
        drawLacqueredSeatBox(ctx, 6, 6, panelW, panelH, { radius: 12 });
        drawText(ctx, state.far ? '飞棋玩法 · 隔空飞跳' : '传统玩法 · 相邻格跳', 16, 29, {
          size: 15,
          color: '#ffe066',
          bold: true,
          maxWidth: panelW - 20,
        });
        drawText(ctx, `每方 ${pieces} 颗棋子`, 16, 48, {
          size: 12,
          color: '#9dbfe9',
          maxWidth: panelW - 20,
        });
        let py = 64;
        for (const sv of order) {
          const s = Number(sv);
          const hs = homeOf(state, s);
          const isCur = s === cur;
          const isRes = resigned.includes(s);
          const finIdx = finished.indexOf(s);
          const pCount = Number(prog[String(s)] ?? 0);

          drawLacqueredSeatBox(ctx, 12, py, panelW - 12, 44, {
            active: isCur,
            isSelf: s === mySeat,
            dimmed: isRes,
            radius: 8,
          });

          drawCartoonAvatar(ctx, 31, py + 22, 14.5, avatarSeedForSeat(s, nm(names, s)), {
            active: isCur && !state.over && !state.sub_over,
            isSelf: s === mySeat,
            ringColor: COLORS[hs >= 0 ? hs : 0],
            dimmed: isRes,
            winner: finIdx === 0,
          });

          let title = `${nm(names, s)}${s === mySeat ? '（你）' : ''}`;
          if (isRes) title += ' [认输]';
          else if (finIdx >= 0) title += ` [第${finIdx + 1}名]`;
          drawText(ctx, title, 51, py + 21, {
            size: 13.5,
            color: isCur ? '#ffe066' : '#ffffff',
            bold: isCur,
            maxWidth: 116,
          });

          const rightTxt = tw > 1 ? `${pCount}/${pieces} (${Number(mw[String(s)] ?? 0)}胜)` : `${pCount}/${pieces}`;
          drawText(ctx, rightTxt, panelW - 8, py + 21, {
            size: 12,
            color: '#d8e8ff',
            align: 'right',
          });

          // Mini progress bar
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(42, py + 31, panelW - 52, 5);
          ctx.fillStyle = COLORS[hs >= 0 ? hs : 0];
          ctx.fillRect(42, py + 31, ((panelW - 52) * Math.min(pieces, pCount)) / Math.max(pieces, 1), 5);

          py += 52;
        }
      }

      return now < animRef.current.until;
    },
    [state, mySeat, names, sel, dests, hoverDest, order, finished, resigned],
    { minW: 540, minH: 480 },
  );

  const hitCell = (e: React.PointerEvent<HTMLCanvasElement>): number => {
    const { x: px, y: py } = toPoint(e);
    const { pts, r } = posRef.current;
    let best = -1;
    let bd = r * 1.15;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(px - pts[i][0], py - pts[i][1]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!myTurn || sel < 0) {
      if (hoverDest !== -1) setHoverDest(-1);
      return;
    }
    const best = hitCell(e);
    if (best >= 0 && best in dests) {
      if (hoverDest !== best) setHoverDest(best);
    } else if (hoverDest !== -1) {
      setHoverDest(-1);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!myTurn) return;
    const best = hitCell(e);
    if (best < 0) return;

    const occ = (state.occ as number[]) ?? [];
    if (sel >= 0 && best in dests) {
      Net.sendAction({ type: 'move', from: sel, to: best });
      setSel(-1);
      setDests({});
      setHoverDest(-1);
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
      setHoverDest(-1);
      if (Object.keys(dMap).length === 0) {
        Net.showToast('这颗棋子现在走不了');
      }
    } else {
      setSel(-1);
      setDests({});
      setHoverDest(-1);
    }
  };

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHoverDest(-1)}
        className="w-full h-full block cursor-pointer"
      />
      <ScaledOverlay viewport={viewport}>
        {(myTurn && !hasAnyMove) || canResign ? (
          <div className="pointer-events-auto absolute right-4 bottom-4 flex items-center gap-2">
            {myTurn && !hasAnyMove && (
              <button
                type="button"
                onClick={() => Net.sendAction({ type: 'pass' })}
                className="qpl-btn-gold h-10 px-4 rounded-xl font-bold text-sm whitespace-nowrap cursor-pointer"
              >
                无棋跳过
              </button>
            )}
            {canResign && (
              <button
                type="button"
                onClick={() => Net.sendAction({ type: 'resign' })}
                className="qpl-btn-navy h-10 px-4 rounded-xl font-bold text-sm whitespace-nowrap cursor-pointer"
              >
                认输
              </button>
            )}
          </div>
        ) : null}
        {Boolean(state.sub_over) && mySeat >= 0 && (
          <div className="absolute inset-x-0 bottom-5 flex items-center justify-center pointer-events-none">
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'next_hand' })}
              className="qpl-btn-gold pointer-events-auto min-w-[160px] h-11 px-6 rounded-xl font-bold text-base whitespace-nowrap cursor-pointer tabular-nums"
            >
              {String(state.match_mode ?? 'total') === 'bo'
                ? `继续第 ${Number(state.sub_round ?? 1) + 1} 盘（先赢${Number(state.target_wins ?? 2)}盘胜）`
                : `继续下一盘（第 ${Number(state.sub_round ?? 1) + 1}/${Number(state.match_len ?? 5)} 盘）`}
            </button>
          </div>
        )}
      </ScaledOverlay>
    </div>
  );
};
