import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { GomokuLogic } from '../shared/games/gomoku/GomokuLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(n: string[], i: number): string {
  return i >= 0 && i < n.length ? n[i] : '?';
}

export function gomokuStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const bs = Number(s.black_seat ?? 0);
  const ws = Number(s.white_seat ?? 1);
  const ml = Number(s.match_len ?? 1);
  const mm = String(s.match_mode ?? 'total');
  const tw = Number(s.target_wins ?? 1);
  const sr = Number(s.sub_round ?? 1);
  const mw = (s.match_wins as Record<string, number>) ?? {};
  const fbTag = s.forbid ? '有禁手' : '无禁手';
  const scoreTxt =
    ml > 1
      ? mm === 'bo'
        ? `第${sr}盘/先赢${tw}盘(${Number(mw['0'] ?? 0)}:${Number(mw['1'] ?? 0)}) · `
        : `第${sr}/${ml}盘(${Number(mw['0'] ?? 0)}:${Number(mw['1'] ?? 0)}) · `
      : '';
  const head = `${scoreTxt}黑：${nm(names, bs)}　白：${nm(names, ws)}（${fbTag}）｜ `;
  if (s.over) {
    if (s.draw) return head + '整场平局！';
    const w = Number(((s.winners as number[]) ?? [0])[0]);
    if (w === seat) return head + '你赢了整局！';
    return head + `${nm(names, w)} 赢得整局！`;
  }
  if (s.sub_over) {
    if (s.draw) return head + '本盘平局！请点「继续下一盘」';
    const w = Number(s.hand_winner ?? ((s.winners as number[]) ?? [0])[0]);
    const res = w === seat ? '你赢了本盘！' : `${nm(names, w)} 赢了本盘！`;
    return `${head}${res}请点「继续下一盘」`;
  }
  const req = s.pending_req as { kind: 'undo' | 'draw'; from: number; to: number } | null;
  if (req) {
    const label = req.kind === 'undo' ? '悔棋' : '和棋';
    if (req.to === seat) return `${head}${nm(names, req.from)} 请求${label}，请点击「同意」或「拒绝」`;
    return `${head}等待 ${nm(names, req.to)} 回应${label}请求…`;
  }
  const cur = Number(s.current_seat ?? -1);
  const color = cur === bs ? '黑' : '白';
  const ev = String(s.event ?? '');
  if (cur === seat) return `${head}轮到你落子（${color}棋）${ev ? ' ｜ ' + ev : ''}`;
  return `${head}等待 ${nm(names, cur)} 落子（${color}棋）…`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const GomokuView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const animRef = useRef<{ lastKey: string; dropMs: number; until: number }>({
    lastKey: '',
    dropMs: -100000,
    until: 0,
  });
  const geomRef = useRef<{ ox: number; oy: number; cell: number; n: number }>({
    ox: 0,
    oy: 0,
    cell: 30,
    n: 15,
  });

  const bs = Number(state.black_seat ?? 0);
  const ws = Number(state.white_seat ?? 1);
  const isPlayer = mySeat === bs || mySeat === ws;
  const req = (state.pending_req as { kind: 'undo' | 'draw'; from: number; to: number } | null) ?? null;
  const myTurn = !state.over && !state.sub_over && !req && Number(state.current_seat ?? -1) === mySeat;
  const myIsBlack = mySeat === bs;
  const forbidOn = Boolean(state.forbid);

  const checkForbidAt = (x: number, y: number): string => {
    if (!forbidOn || !myIsBlack) return '';
    const logic = new GomokuLogic();
    logic.forbid = true;
    logic.board = [...((state.board as number[]) ?? [])];
    return logic.checkForbidden(x, y);
  };

  useEffect(() => {
    const lk = JSON.stringify(state.last ?? []);
    if (lk !== animRef.current.lastKey) {
      animRef.current.lastKey = lk;
      animRef.current.dropMs = performance.now();
      animRef.current.until = animRef.current.dropMs + 280;
    }
  }, [state]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const n = Number(state.size ?? 15);
      const compact = w < 740;
      const sideX = compact ? 0 : 232;
      const topH = compact ? 54 : 0;
      const availW = Math.max(120, w - sideX - 16);
      const availH = Math.max(120, h - topH - 22);
      const side = Math.max(Math.min(availW, availH) - 18, 60);
      const cell = side / n;
      const ox = sideX + 8 + (availW - side) / 2 + cell / 2;
      const oy = topH + 8 + (availH - side) / 2 + cell / 2;
      geomRef.current = { ox, oy, cell, n };
      drawRealisticTable(ctx, w, h, 'wood_desk');

      const mw = (state.match_wins as Record<string, number>) ?? {};
      const cur = Number(state.current_seat ?? -1);
      const moves = Number(state.moves ?? 0);

      // QQ Navy & Gold info panel
      if (compact) {
        ctx.save();
        roundRectPath(ctx, 6, 4, w - 12, 46, 10);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        drawCartoonAvatar(ctx, 25, 27, 13, avatarSeedForSeat(bs, nm(names, bs)), {
          active: cur === bs && !state.over && !state.sub_over,
          isSelf: bs === mySeat,
          ringColor: '#475569',
        });
        drawText(ctx, `${nm(names, bs)}(${Number(mw[String(bs)] ?? 0)})`, 43, 32, {
          size: 12.5,
          color: cur === bs ? '#ffe066' : '#ffffff',
          bold: cur === bs,
          maxWidth: (w - 150) / 2,
        });

        drawText(ctx, forbidOn ? '有禁手' : '无禁手', w / 2, 31, {
          size: 12,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });

        drawCartoonAvatar(ctx, w - 25, 27, 13, avatarSeedForSeat(ws, nm(names, ws)), {
          active: cur === ws && !state.over && !state.sub_over,
          isSelf: ws === mySeat,
          ringColor: '#f7f4ec',
        });
        drawText(ctx, `${nm(names, ws)}(${Number(mw[String(ws)] ?? 0)})`, w - 43, 32, {
          size: 12.5,
          color: cur === ws ? '#ffe066' : '#ffffff',
          bold: cur === ws,
          align: 'right',
          maxWidth: (w - 150) / 2,
        });
      } else {
        const pw = 220;
        const ph = 248;
        ctx.save();
        roundRectPath(ctx, 6, 6, pw, ph, 12);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        drawText(ctx, forbidOn ? 'QQ五子棋 · 有禁手' : 'QQ五子棋 · 无禁手', 16, 30, {
          size: 15,
          color: '#ffe066',
          bold: true,
          maxWidth: pw - 20,
        });
        drawText(ctx, forbidOn ? '黑棋禁三三 / 四四 / 长连' : '自由连五（含长连）', 16, 50, {
          size: 12,
          color: '#9dbfe9',
          maxWidth: pw - 20,
        });

        const cards = [
          { seat: bs, label: '黑方（先手）', isBlack: true, y: 66 },
          { seat: ws, label: '白方（后手）', isBlack: false, y: 134 },
        ];
        for (const c of cards) {
          const active = cur === c.seat && !state.over && !state.sub_over;
          ctx.save();
          roundRectPath(ctx, 12, c.y, pw - 12, 58, 9);
          ctx.fillStyle = active ? 'rgba(243, 182, 45, 0.14)' : 'rgba(19, 52, 102, 0.58)';
          ctx.fill();
          if (active) {
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();
          drawCartoonAvatar(ctx, 34, c.y + 29, 15.5, avatarSeedForSeat(c.seat, nm(names, c.seat)), {
            active,
            isSelf: c.seat === mySeat,
            ringColor: c.isBlack ? '#475569' : '#f7f4ec',
          });

          drawText(ctx, `${nm(names, c.seat)}${c.seat === mySeat ? '（你）' : ''}`, 56, c.y + 24, {
            size: 15,
            color: active ? '#ffe066' : '#ffffff',
            bold: active,
            maxWidth: 146,
          });
          drawText(ctx, `${c.label} · 胜 ${Number(mw[String(c.seat)] ?? 0)} 盘`, 56, c.y + 44, {
            size: 12,
            color: '#9dbfe9',
            maxWidth: 146,
          });
        }

        drawText(ctx, `当前手数：第 ${moves} 手`, 16, 218, {
          size: 13,
          color: '#d8e8ff',
        });
        drawText(ctx, '支持悔棋 · 求和 · 认输', 16, 238, {
          size: 12,
          color: '#8cb6ec',
        });
      }

      const bx = ox - cell / 2;
      const by = oy - cell / 2;
      const bw = cell * n;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(bx - 8, by - 6, bw + 24, bw + 24);
      ctx.fillStyle = '#7c4f24';
      ctx.fillRect(bx - 12, by - 12, bw + 24, bw + 24);
      ctx.strokeStyle = '#d4a656';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 12, by - 12, bw + 24, bw + 24);
      ctx.fillStyle = '#e3b870';
      ctx.fillRect(bx, by, bw, bw);

      // Board coordinates (A-O, 1-15)
      if (cell >= 18) {
        for (let i = 0; i < n; i++) {
          const ch = String.fromCharCode(65 + i);
          drawText(ctx, ch, ox + i * cell, by - 2, {
            size: Math.max(9, Math.round(cell * 0.28)),
            color: '#f7dfa8',
            align: 'center',
          });
          drawText(ctx, String(n - i), bx - 6, oy + i * cell + 3, {
            size: Math.max(9, Math.round(cell * 0.28)),
            color: '#f7dfa8',
            align: 'center',
          });
        }
      }

      ctx.strokeStyle = 'rgb(64, 43, 20)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        ctx.moveTo(ox, oy + i * cell);
        ctx.lineTo(ox + (n - 1) * cell, oy + i * cell);
        ctx.moveTo(ox + i * cell, oy);
        ctx.lineTo(ox + i * cell, oy + (n - 1) * cell);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgb(64, 43, 20)';
      for (const [px, py] of [
        [3, 3],
        [11, 3],
        [7, 7],
        [3, 11],
        [11, 11],
      ]) {
        ctx.beginPath();
        ctx.arc(ox + px * cell, oy + py * cell, cell * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }

      const b = (state.board as number[]) ?? [];
      const lm = (state.last as number[]) ?? [];
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const v = Number(b[y * n + x] ?? -1);
          if (v === -1) continue;
          const cx = ox + x * cell;
          const cy = oy + y * cell;
          let rr = cell * 0.43;
          if (lm.length === 2 && Number(lm[0]) === x && Number(lm[1]) === y) {
            rr *= 1 + 0.6 * (1 - easeOutCubic((now - animRef.current.dropMs) / 240));
          }
          ctx.beginPath();
          ctx.arc(cx + 2, cy + 2, rr, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fill();

          const grad = ctx.createRadialGradient(
            cx - rr * 0.3,
            cy - rr * 0.3,
            rr * 0.1,
            cx,
            cy,
            rr,
          );
          if (v === 0) {
            grad.addColorStop(0, '#555');
            grad.addColorStop(1, '#121212');
          } else {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(1, '#dcd8cf');
          }
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }

      // Hover preview stone / forbidden marker
      if (myTurn && hoverCell) {
        const [hx, hy] = hoverCell;
        if (hx >= 0 && hy >= 0 && hx < n && hy < n && Number(b[hy * n + hx]) === -1) {
          const cx = ox + hx * cell;
          const cy = oy + hy * cell;
          const fb = checkForbidAt(hx, hy);
          if (fb) {
            ctx.beginPath();
            ctx.arc(cx, cy, cell * 0.38, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(220, 38, 38, 0.25)';
            ctx.fill();
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2;
            ctx.stroke();
            drawText(ctx, '禁', cx, cy + 1, {
              size: Math.max(12, Math.round(cell * 0.44)),
              color: '#dc2626',
              align: 'center',
              baseline: 'middle',
              bold: true,
            });
          } else {
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
            ctx.fillStyle = myIsBlack ? '#151515' : '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      if (lm.length === 2) {
        ctx.beginPath();
        ctx.arc(ox + Number(lm[0]) * cell, oy + Number(lm[1]) * cell, cell * 0.12, 0, Math.PI * 2);
        ctx.fillStyle = '#e74c3c';
        ctx.fill();
      }

      const wl = (state.win_line as number[]) ?? [];
      if (wl.length === 4) {
        ctx.beginPath();
        ctx.moveTo(ox + Number(wl[0]) * cell, oy + Number(wl[1]) * cell);
        ctx.lineTo(ox + Number(wl[2]) * cell, oy + Number(wl[3]) * cell);
        ctx.strokeStyle = '#e74c3c';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.restore();
      return now < animRef.current.until;
    },
    [state, mySeat, names, hoverCell, myTurn, myIsBlack, forbidOn],
  );

  const cellFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { ox, oy, cell, n } = geomRef.current;
    const x = Math.round((px - ox) / cell);
    const y = Math.round((py - oy) / cell);
    if (x < 0 || y < 0 || x >= n || y >= n) return null;
    return [x, y];
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!myTurn) {
      if (hoverCell) setHoverCell(null);
      return;
    }
    const c = cellFromEvent(e);
    if (!c) {
      if (hoverCell) setHoverCell(null);
      return;
    }
    if (!hoverCell || hoverCell[0] !== c[0] || hoverCell[1] !== c[1]) {
      setHoverCell(c);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!myTurn) return;
    const c = cellFromEvent(e);
    if (!c) return;
    const [x, y] = c;
    const { n } = geomRef.current;
    const b = (state.board as number[]) ?? [];
    if (Number(b[y * n + x]) !== -1) return;
    const fb = checkForbidAt(x, y);
    if (fb) {
      Net.showToast(`黑棋${fb}，禁止在此落子！`);
      return;
    }
    Net.sendAction({ type: 'place', x, y });
  };

  const canPlayAct = isPlayer && !state.over && !state.sub_over && !req;
  const movesCount = Number(state.moves ?? 0);

  return (
    <div className="relative w-full h-full select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHoverCell(null)}
        className="w-full h-full block cursor-pointer"
      />

      {req && req.to === mySeat && !state.over && !state.sub_over && (
        <div className="absolute top-14 inset-x-0 flex justify-center pointer-events-none z-20 px-3">
          <div className="pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0a1f3e]/95 border border-[#ffe066] shadow-2xl">
            <span className="text-sm font-bold text-[#ffe066]">
              {nm(names, req.from)} 请求{req.kind === 'undo' ? '悔棋' : '和棋'}
            </span>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: `${req.kind}_resp`, accept: true })}
              className="px-3 py-1 rounded bg-[#f3b62d] hover:bg-[#ffc642] text-[#2b1a00] font-bold text-xs whitespace-nowrap cursor-pointer"
            >
              同意
            </button>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: `${req.kind}_resp`, accept: false })}
              className="px-3 py-1 rounded bg-[#1b4b8f] hover:bg-[#245eb0] text-white font-bold text-xs border border-[#4b80cb] whitespace-nowrap cursor-pointer"
            >
              拒绝
            </button>
          </div>
        </div>
      )}

      {canPlayAct && (
        <div className="absolute right-4 bottom-4 flex items-center gap-2">
          <button
            type="button"
            disabled={movesCount === 0}
            onClick={() => Net.sendAction({ type: 'undo_req' })}
            className="h-9 px-3.5 rounded-lg bg-[#1b4b8f] hover:bg-[#245eb0] disabled:opacity-40 text-white font-bold text-sm shadow-lg border border-[#4b80cb] whitespace-nowrap cursor-pointer"
          >
            悔棋
          </button>
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'draw_offer' })}
            className="h-9 px-3.5 rounded-lg bg-[#1b4b8f] hover:bg-[#245eb0] text-white font-bold text-sm shadow-lg border border-[#4b80cb] whitespace-nowrap cursor-pointer"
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

      {Boolean(state.sub_over) && mySeat >= 0 && (
        <div className="absolute inset-x-0 bottom-5 flex items-center justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'next_hand' })}
            className="pointer-events-auto min-w-[160px] h-11 px-6 rounded-lg bg-[#f3b62d] hover:bg-[#ffc642] text-[#2b1a00] font-bold text-base shadow-xl border border-[#ffe066] whitespace-nowrap cursor-pointer"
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
