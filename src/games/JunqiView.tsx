import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { FLAG, JqBoard, MINE, NAMES, SHORT } from '../shared/games/junqi/JqBoard';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

const COLORS = ['#e74c3c', '#f39c12', '#27ae60', '#2980b9'];

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 3; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  return out;
}

export function junqiStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const ev = fixNames(String(s.event ?? ''), names);
  const ph = String(s.phase ?? '');
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const res = w.length === 0 ? '和棋' : w.includes(seat) ? '我方获胜！' : '我方输了';
    return `${res} ｜ ${ev}`;
  }
  if (ph === 'deploy') {
    const rd = (s.ready as boolean[]) ?? [];
    const mine = seat >= 0 && seat < rd.length && rd[seat];
    return `${mine ? '布阵完成，等其他人…' : '布阵：点两个自己的棋子交换，或点「一键重排」，摆好点「布阵完成」'} ｜ ${ev}`;
  }
  const req = s.pending_req as { kind: 'draw'; from: number; to: number } | null;
  if (req) {
    if (req.to === seat) return `${nm(names, req.from)} 请求和棋，请点击「同意和棋」或「拒绝」`;
    return `等待 ${nm(names, req.to)} 回应和棋请求…`;
  }
  const cur = Number(s.current_seat ?? -1);
  const tip = cur === seat ? '轮到你走棋' : `等待 ${nm(names, cur)} 走棋…`;
  return `${tip} ｜ 第${Number(s.plies ?? 0) + 1}步 ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const JunqiView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const n = Number(state.n ?? 4);
  const board = useMemo(() => new JqBoard(n), [n]);
  const [sel, setSel] = useState(-1);
  const [dests, setDests] = useState<Record<number, number[]>>({});
  const layoutRef = useRef<{ pts: [number, number][]; pw: number; ph: number }>({
    pts: [],
    pw: 26,
    ph: 18,
  });
  const animRef = useRef<{ lastKey: string; moveMs: number; until: number }>({
    lastKey: '',
    moveMs: -100000,
    until: 0,
  });

  const me = mySeat >= 0 && mySeat < n ? mySeat : 0;
  const req = (state.pending_req as { kind: 'draw'; from: number; to: number } | null) ?? null;
  const myTurn = !state.over && !req && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;

  const calcDestsFor = (nodeIdx: number): Record<number, number[]> => {
    const occ = (state.occ as number[]) ?? [];
    const codes = (state.code as number[]) ?? [];
    const alive = (state.alive as boolean[]) ?? [];
    return board.destinations(
      occ,
      nodeIdx,
      Number(codes[nodeIdx] ?? 0),
      (o: number) => o >= 0 && mySeat >= 0 && o % 2 !== mySeat % 2 && Boolean(alive[o]),
    );
  };

  useEffect(() => {
    const lp = (state.last_path as number[]) ?? [];
    const lk = JSON.stringify(lp);
    if (lk !== animRef.current.lastKey) {
      animRef.current.lastKey = lk;
      animRef.current.moveMs = performance.now();
      animRef.current.until = animRef.current.moveMs + 110 * lp.length + 60;
    }
    const occ = (state.occ as number[]) ?? [];
    if (sel >= 0 && Number(occ[sel]) !== mySeat) {
      setSel(-1);
      setDests({});
      return;
    }
    if (sel >= 0 && String(state.phase ?? '') === 'play' && myTurn) {
      setDests(calcDestsFor(sel));
    } else if (String(state.phase ?? '') === 'play') {
      setSel(-1);
      setDests({});
    } else {
      setDests({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, mySeat, myTurn]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const raw = board.pos.map((p) => {
        let qx = p.x;
        let qy = p.y;
        if (n === 4) {
          const rot = (4 - me) % 4;
          for (let k = 0; k < rot; k++) {
            const nx = 16 - qy;
            const ny = qx;
            qx = nx;
            qy = ny;
          }
        } else if (me === 1) {
          qx = 11 - qx;
          qy = 4 - qy;
        }
        return [qx, qy] as [number, number];
      });

      const compact = w < 720;
      const topBarH = compact ? 60 : 0;
      const offX = compact ? 8 : 240;
      const offY = compact ? topBarH + 4 : 6;
      const availW = Math.max(120, w - offX - 8);
      const availH = Math.max(120, h - offY - 8);
      let cw = 30;
      let pw = 26;
      let ph = 18;
      let pts: [number, number][] = [];
      let boardLeft = offX;
      let boardTop = offY;
      let boardW = availW;
      let boardH = availH;

      if (n === 4) {
        cw = Math.min(availW, availH) / 17;
        const side = 17 * cw;
        boardLeft = offX + (availW - side) / 2;
        boardTop = offY + (availH - side) / 2;
        boardW = side;
        boardH = side;
        const ox = boardLeft + cw / 2;
        const oy = boardTop + cw / 2;
        pts = raw.map(([qx, qy]) => [ox + qy * cw, oy + qx * cw]);
        pw = cw * 0.94;
        ph = cw * 0.66;
      } else {
        const gap = 1.2;
        cw = Math.min(availW / 5 / 1.6, availH / (12 + gap));
        const colw = cw * 1.6;
        const totalW = 5 * colw;
        const totalH = (12 + gap) * cw;
        boardLeft = offX + (availW - totalW) / 2;
        boardTop = offY + (availH - totalH) / 2;
        boardW = totalW;
        boardH = totalH;
        const ox = boardLeft + colw / 2;
        const oy = boardTop + cw / 2;
        pts = raw.map(([qx, qy]) => [ox + qy * colw, oy + qx * cw + (qx >= 6 ? gap * cw : 0)]);
        pw = colw * 0.86;
        ph = cw * 0.72;
      }
      layoutRef.current = { pts, pw, ph };
      drawRealisticTable(ctx, w, h, 'wood_desk');

      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(boardLeft - 2, boardTop - 1, boardW + 12, boardH + 12);
      ctx.fillStyle = '#d9c39a';
      ctx.fillRect(boardLeft - 6, boardTop - 6, boardW + 12, boardH + 12);
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 2;
      ctx.strokeRect(boardLeft - 6, boardTop - 6, boardW + 12, boardH + 12);

      const roadCol = 'rgb(89, 64, 31)';
      for (let i = 0; i < board.count(); i++) {
        for (const j of board.road[i]) {
          if (j <= i) continue;
          const isRail = board.railAdj[i].includes(j);
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.strokeStyle = isRail ? '#262626' : roadCol;
          ctx.lineWidth = isRail ? Math.max(cw * 0.16, 3) : 1.5;
          ctx.stroke();
        }
      }

      for (let i = 0; i < board.count(); i++) {
        const [px, py] = pts[i];
        if (board.camp[i]) {
          ctx.beginPath();
          ctx.arc(px, py, ph * 0.72, 0, Math.PI * 2);
          ctx.fillStyle = '#f2e6c9';
          ctx.fill();
          ctx.strokeStyle = roadCol;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (board.hq[i]) {
          ctx.fillStyle = '#f2e6c9';
          ctx.fillRect(px - pw * 0.58, py - ph * 0.58, pw * 1.16, ph * 1.16);
          ctx.strokeStyle = roadCol;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px - pw * 0.58, py - ph * 0.58, pw * 1.16, ph * 1.16);
        } else {
          ctx.fillStyle = '#f2e6c9';
          ctx.fillRect(px - pw * 0.3, py - ph * 0.3, pw * 0.6, ph * 0.6);
        }
      }

      const lp = (state.last_path as number[]) ?? [];
      if (lp.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(cw * 0.12, 2);
        ctx.beginPath();
        for (let k = 0; k < lp.length; k++) {
          const [px, py] = pts[Number(lp[k])];
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      const piecePos = (i: number): [number, number] => {
        const base = pts[i];
        if (lp.length < 2 || Number(lp[lp.length - 1]) !== i) return base;
        const t = (now - animRef.current.moveMs) / 110;
        if (t >= lp.length - 1 || t < 0) return base;
        const k = Math.floor(t);
        const a = pts[Number(lp[k])];
        const b = pts[Number(lp[k + 1])];
        const e = easeOutCubic(t - k);
        return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      };

      const occ = (state.occ as number[]) ?? [];
      const codes = (state.code as number[]) ?? [];
      const fs = Math.max(9, Math.round(ph * (n === 4 ? 0.62 : 0.56)));

      for (let i = 0; i < occ.length; i++) {
        const o = Number(occ[i]);
        if (o < 0) continue;
        const [ppx, ppy] = piecePos(i);
        const rx = ppx - pw / 2;
        const ry = ppy - ph / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(rx + 1.5, ry + 2, pw, ph);
        ctx.fillStyle = COLORS[o];
        ctx.fillRect(rx, ry, pw, ph);
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, pw, ph);
        const c = Number(codes[i] ?? 0);
        if (c > 0) {
          const txt = n === 4 ? SHORT[c] : NAMES[c];
          drawText(ctx, txt, ppx, ppy + 1, {
            size: fs,
            color: '#ffffff',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
        if (i === sel) {
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 3;
          ctx.strokeRect(rx - 2, ry - 2, pw + 4, ph + 4);
        }
      }

      const lf = (state.last_fight as Record<string, unknown>) ?? {};
      if (lf.at !== undefined) {
        const at = Number(lf.at);
        ctx.beginPath();
        ctx.arc(pts[at][0], pts[at][1], ph * 0.9, 0, Math.PI * 2);
        ctx.strokeStyle = '#ff3b30';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (const dk of Object.keys(dests)) {
        const d = Number(dk);
        ctx.beginPath();
        ctx.arc(pts[d][0], pts[d][1], ph * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pts[d][0], pts[d][1], ph * 0.34, 0, Math.PI * 2);
        ctx.strokeStyle = '#181818';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // QQ Navy & Gold player panel
      const alive = (state.alive as boolean[]) ?? [];
      const rd = (state.ready as boolean[]) ?? [];
      const cur = Number(state.current_seat ?? -1);
      const modeMap: Record<string, string> = {
        dark: '暗棋',
        team: '暗棋（可见队友）',
        open: '明棋',
      };
      const modeTitle = (n === 4 ? '四国军棋 · ' : '两国军棋 · ') + (modeMap[String(state.view ?? 'dark')] ?? '');

      if (compact) {
        ctx.save();
        roundRectPath(ctx, 4, 4, w - 8, 54, 10);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        const slotW = Math.max(76, (w - 16) / Math.max(n, 1));
        for (let s = 0; s < n; s++) {
          const sx = 8 + s * slotW;
          const isCur = s === cur;
          const isOut = s < alive.length && !alive[s];
          drawCartoonAvatar(ctx, sx + 14, 31, 12, avatarSeedForSeat(s, nm(names, s)), {
            active: isCur && !state.over && String(state.phase ?? '') === 'play',
            isSelf: s === mySeat,
            ringColor: COLORS[s],
            dimmed: isOut,
          });
          drawText(ctx, `${nm(names, s)}`, sx + 30, 22, {
            size: 12,
            color: isCur ? '#ffe066' : '#ffffff',
            bold: isCur,
            maxWidth: slotW - 34,
          });
          let stt = '';
          if (isOut) stt = '出局';
          else if (String(state.phase ?? '') === 'deploy') stt = rd[s] ? '已布阵' : '布阵中';
          else if (n === 4) stt = mySeat >= 0 && s % 2 === mySeat % 2 ? '我方' : '对方';
          drawText(ctx, stt, sx + 30, 42, {
            size: 11,
            color: '#9dbfe9',
            maxWidth: slotW - 34,
          });
        }
      } else {
        const panelW = 226;
        const panelH = 72 + n * 52;
        ctx.save();
        roundRectPath(ctx, 6, 6, panelW, panelH, 12);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        drawText(ctx, modeTitle, 14, 28, {
          size: 15,
          color: '#ffe066',
          bold: true,
          maxWidth: panelW - 16,
        });
        let py = 46;
        for (let s = 0; s < n; s++) {
          const isCur = s === cur && !state.over && String(state.phase ?? '') === 'play';
          const isOut = s < alive.length && !alive[s];
          ctx.save();
          roundRectPath(ctx, 12, py, panelW - 12, 44, 8);
          ctx.fillStyle = isCur ? 'rgba(243, 182, 45, 0.14)' : 'rgba(19, 52, 102, 0.55)';
          ctx.fill();
          if (isCur) {
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();

          drawCartoonAvatar(ctx, 31, py + 22, 14.5, avatarSeedForSeat(s, nm(names, s)), {
            active: isCur,
            isSelf: s === mySeat,
            ringColor: COLORS[s],
            dimmed: isOut,
          });
          const tag = n === 4 ? (mySeat >= 0 && s % 2 === mySeat % 2 ? '我方' : '对方') : '';
          let stt = '';
          if (isOut) stt = '出局';
          else if (String(state.phase ?? '') === 'deploy') stt = rd[s] ? '已布阵' : '布阵中';
          drawText(ctx, `${nm(names, s)}${s === mySeat ? '（你）' : ''}`, 52, py + 21, {
            size: 14,
            color: isCur ? '#ffe066' : '#ffffff',
            bold: isCur,
            maxWidth: 158,
          });
          drawText(ctx, `${tag}${tag && stt ? ' · ' : ''}${stt}`, 52, py + 37, {
            size: 11,
            color: '#9dbfe9',
            maxWidth: 158,
          });
          py += 52;
        }
        drawText(ctx, '粗线=铁路 · 圆=行营 · 方=大本营', 14, py + 12, {
          size: 12,
          color: '#9dbfe9',
          maxWidth: panelW - 16,
        });
      }

      return now < animRef.current.until;
    },
    [state, board, n, me, mySeat, names, sel, dests],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || mySeat < 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { pts, pw, ph } = layoutRef.current;
    let i = -1;
    let bd = Math.max(pw, ph) * 0.6;
    for (let k = 0; k < pts.length; k++) {
      const d = Math.hypot(px - pts[k][0], py - pts[k][1]);
      if (d < bd) {
        bd = d;
        i = k;
      }
    }
    if (i < 0) return;

    const occ = (state.occ as number[]) ?? [];
    const phState = String(state.phase ?? '');
    if (phState === 'deploy') {
      const rd = (state.ready as boolean[]) ?? [];
      if (mySeat >= rd.length || rd[mySeat]) return;
      if (Number(occ[i]) !== mySeat) {
        setSel(-1);
      } else if (sel >= 0 && sel !== i) {
        Net.sendAction({ type: 'swap', a: sel, b: i });
        setSel(-1);
      } else {
        setSel(i);
      }
      return;
    }

    if (!myTurn) return;
    if (sel >= 0 && i in dests) {
      Net.sendAction({ type: 'move', from: sel, to: i });
      setSel(-1);
      setDests({});
      return;
    }
    if (Number(occ[i]) === mySeat) {
      const nextDests = calcDestsFor(i);
      setSel(i);
      setDests(nextDests);
      if (Object.keys(nextDests).length === 0) {
        const c = Number(((state.code as number[]) ?? [])[i] ?? 0);
        if (c === MINE || c === FLAG) Net.showToast('地雷和军旗不能移动');
        else if (board.hq[i]) Net.showToast('大本营里的棋子不能再动');
        else Net.showToast('这个棋子现在走不了');
      }
    } else {
      setSel(-1);
      setDests({});
    }
  };

  const ph = String(state.phase ?? '');
  const rd = (state.ready as boolean[]) ?? [];
  const alive = (state.alive as boolean[]) ?? [];
  const showReady = ph === 'deploy' && mySeat >= 0 && mySeat < rd.length && !rd[mySeat];
  const showPlayActs = ph === 'play' && !state.over && mySeat >= 0 && mySeat < alive.length && alive[mySeat];

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />

      {req && req.to === mySeat && !state.over && (
        <div className="absolute top-14 inset-x-0 flex justify-center pointer-events-none z-20 px-3">
          <div className="pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0a1f3e]/95 border border-[#ffe066] shadow-2xl">
            <span className="text-sm font-bold text-[#ffe066]">{nm(names, req.from)} 请求和棋</span>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'draw_resp', accept: true })}
              className="px-3 py-1 rounded bg-[#f3b62d] hover:bg-[#ffc642] text-[#2b1a00] font-bold text-xs whitespace-nowrap cursor-pointer"
            >
              同意和棋
            </button>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'draw_resp', accept: false })}
              className="px-3 py-1 rounded bg-[#1b4b8f] hover:bg-[#245eb0] text-white font-bold text-xs border border-[#4b80cb] whitespace-nowrap cursor-pointer"
            >
              拒绝
            </button>
          </div>
        </div>
      )}

      {showReady && (
        <div className="absolute left-3 bottom-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSel(-1);
              Net.sendAction({ type: 'shuffle_deploy' });
            }}
            className="h-11 px-4 rounded-lg bg-[#1b4b8f] hover:bg-[#245eb0] text-white font-bold text-sm shadow-lg border border-[#4b80cb] whitespace-nowrap cursor-pointer"
          >
            一键重排
          </button>
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'ready' })}
            className="h-11 px-5 rounded-lg bg-[#f3b62d] hover:bg-[#ffc642] text-[#2b1a00] font-bold text-base shadow-lg border border-[#ffe066] whitespace-nowrap cursor-pointer"
          >
            布阵完成
          </button>
        </div>
      )}

      {showPlayActs && (
        <div className="absolute left-3 bottom-4 flex items-center gap-2">
          <button
            type="button"
            disabled={Boolean(req)}
            onClick={() => Net.sendAction({ type: 'draw_offer' })}
            className="h-9 px-3.5 rounded-lg bg-[#1b4b8f] hover:bg-[#245eb0] disabled:opacity-40 text-white font-bold text-sm shadow-lg border border-[#4b80cb] whitespace-nowrap cursor-pointer"
          >
            求和
          </button>
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'resign' })}
            className="h-9 px-3.5 rounded-lg bg-[#9c2b2b] hover:bg-[#b83636] text-white font-bold text-sm shadow-lg border border-[#e07070]/40 whitespace-nowrap cursor-pointer"
          >
            认输
          </button>
        </div>
      )}
    </div>
  );
};
