import React, { useEffect, useRef } from 'react';
import { Net } from '../net/NetClient';
import type { PokerViewProps } from './DoudizhuView';
import { useHiDpiCanvas } from './useCanvas';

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
  const scoreTxt =
    ml > 1
      ? mm === 'bo'
        ? `第${sr}盘/先赢${tw}盘(${Number(mw['0'] ?? 0)}:${Number(mw['1'] ?? 0)}) · `
        : `第${sr}/${ml}盘(${Number(mw['0'] ?? 0)}:${Number(mw['1'] ?? 0)}) · `
      : '';
  const head = `${scoreTxt}黑：${nm(names, bs)}　白：${nm(names, ws)}　　`;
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
  const cur = Number(s.current_seat ?? -1);
  const color = cur === bs ? '黑' : '白';
  if (cur === seat) return head + `轮到你落子（${color}棋）`;
  return head + `等待 ${nm(names, cur)} 落子（${color}棋）…`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const GomokuView: React.FC<PokerViewProps> = ({ state, mySeat }) => {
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
      const side = Math.max(Math.min(w, h) - 20, 50);
      const cell = side / n;
      const ox = (w - side) / 2 + cell / 2;
      const oy = (h - side) / 2 + cell / 2;
      geomRef.current = { ox, oy, cell, n };

      const bx = ox - cell / 2;
      const by = oy - cell / 2;
      const bw = cell * n;
      ctx.save();
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(bx - 8, by - 8, bw + 16, bw + 16);
      ctx.fillStyle = '#e3b870';
      ctx.fillRect(bx, by, bw, bw);

      ctx.strokeStyle = 'rgb(64, 43, 20)';
      ctx.lineWidth = 1.5;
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
        ctx.arc(ox + px * cell, oy + py * cell, cell * 0.1, 0, Math.PI * 2);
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
    [state],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || state.sub_over || Number(state.current_seat ?? -1) !== mySeat) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { ox, oy, cell, n } = geomRef.current;
    const x = Math.round((px - ox) / cell);
    const y = Math.round((py - oy) / cell);
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const b = (state.board as number[]) ?? [];
    if (Number(b[y * n + x]) !== -1) return;
    Net.sendAction({ type: 'place', x, y });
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
