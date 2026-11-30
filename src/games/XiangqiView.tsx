import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { legalFrom, pieceName } from '../shared/games/xiangqi/XqRules';
import type { PokerViewProps } from './DoudizhuView';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(n: string[], i: number): string {
  return i >= 0 && i < n.length ? n[i] : '?';
}

export function xiangqiStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const rs = Number(s.red_seat ?? 0);
  const bs = Number(s.black_seat ?? 1);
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
  const head = `${scoreTxt}红：${nm(names, rs)} 黑：${nm(names, bs)} ｜ `;
  const ev = String(s.event ?? '');
  if (s.over) {
    if (s.draw) return head + '整场和棋 ｜ ' + ev;
    const w = (s.winners as number[]) ?? [];
    let res = w.length > 0 && Number(w[0]) === seat ? '你赢了整局！' : '整局结束。';
    if (seat !== rs && seat !== bs) res = '';
    return head + res + ' ｜ ' + ev;
  }
  if (s.sub_over) {
    if (s.draw) return head + '本盘和棋 ｜ 请点「继续下一盘」 ｜ ' + ev;
    const hw = Number(s.hand_winner ?? -1);
    let res = hw === seat ? '本盘你赢了！' : hw >= 0 ? `本盘${nm(names, hw)}获胜` : '本盘结束';
    if (seat !== rs && seat !== bs) res = '';
    return `${head}${res} ｜ 请点「继续下一盘」 ｜ ${ev}`;
  }
  const cur = Number(s.current_seat ?? -1);
  let tip = cur === seat ? '轮到你走棋' : `等待 ${nm(names, cur)} 走棋…`;
  if (s.check && cur === seat) tip = '你被将军了！' + tip;
  return `${head}${tip} ｜ 第${Math.floor(Number(s.plies ?? 0) / 2) + 1}回合 ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const XiangqiView: React.FC<PokerViewProps> = ({ state, mySeat }) => {
  const [sel, setSel] = useState(-1);
  const [dests, setDests] = useState<number[]>([]);
  const animRef = useRef<{ lastKey: string; moveMs: number; until: number }>({
    lastKey: '',
    moveMs: -100000,
    until: 0,
  });
  const geomRef = useRef<{ ox: number; oy: number; c: number; flip: boolean }>({
    ox: 0,
    oy: 0,
    c: 50,
    flip: false,
  });

  const mySide = () => {
    if (mySeat === Number(state.red_seat ?? -9)) return 1;
    if (mySeat === Number(state.black_seat ?? -9)) return -1;
    return 0;
  };

  useEffect(() => {
    const lk = JSON.stringify(state.last ?? []);
    if (lk !== animRef.current.lastKey) {
      animRef.current.lastKey = lk;
      animRef.current.moveMs = performance.now();
      animRef.current.until = animRef.current.moveMs + 280;
    }
    setSel(-1);
    setDests([]);
  }, [state]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const c = Math.max(20, Math.min((w - 280) / 9, (h - 10) / 10));
      const ox = (w - 9 * c) / 2 + c / 2;
      const oy = (h - 10 * c) / 2 + c / 2;
      const flip = mySide() < 0;
      geomRef.current = { ox, oy, c, flip };

      const pt = (i: number): [number, number] => {
        let x = i % 9;
        let y = Math.floor(i / 9);
        if (flip) {
          x = 8 - x;
          y = 9 - y;
        }
        return [ox + x * c, oy + y * c];
      };

      // Board
      const bx = ox - c * 0.6;
      const by = oy - c * 0.6;
      const bw = c * 9.2;
      const bh = c * 10.2;
      ctx.fillStyle = '#e3b870';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 4;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.strokeStyle = 'rgb(76, 46, 18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let y = 0; y < 10; y++) {
        ctx.moveTo(ox, oy + y * c);
        ctx.lineTo(ox + 8 * c, oy + y * c);
      }
      for (let x = 0; x < 9; x++) {
        if (x === 0 || x === 8) {
          ctx.moveTo(ox + x * c, oy);
          ctx.lineTo(ox + x * c, oy + 9 * c);
        } else {
          ctx.moveTo(ox + x * c, oy);
          ctx.lineTo(ox + x * c, oy + 4 * c);
          ctx.moveTo(ox + x * c, oy + 5 * c);
          ctx.lineTo(ox + x * c, oy + 9 * c);
        }
      }
      for (const py of [0, 7]) {
        ctx.moveTo(ox + 3 * c, oy + py * c);
        ctx.lineTo(ox + 5 * c, oy + (py + 2) * c);
        ctx.moveTo(ox + 5 * c, oy + py * c);
        ctx.lineTo(ox + 3 * c, oy + (py + 2) * c);
      }
      ctx.stroke();

      const rf = Math.round(c * 0.42);
      drawText(ctx, '楚 河', ox + 2.1 * c, oy + 4.5 * c + 2, {
        size: rf,
        color: 'rgb(76, 46, 18)',
        align: 'center',
        baseline: 'middle',
      });
      drawText(ctx, '汉 界', ox + 5.9 * c, oy + 4.5 * c + 2, {
        size: rf,
        color: 'rgb(76, 46, 18)',
        align: 'center',
        baseline: 'middle',
      });

      const last = (state.last as number[]) ?? [];
      ctx.strokeStyle = 'rgba(26, 128, 255, 0.8)';
      ctx.lineWidth = 2.5;
      for (const i of last) {
        const [lx, ly] = pt(Number(i));
        ctx.strokeRect(lx - c * 0.48, ly - c * 0.48, c * 0.96, c * 0.96);
      }

      const b = (state.board as number[]) ?? [];
      const fs = Math.round(c * 0.5);
      for (let i = 0; i < b.length; i++) {
        const v = Number(b[i]);
        if (v === 0) continue;
        let [px, py] = pt(i);
        if (last.length === 2 && Number(last[1]) === i) {
          const [ax, ay] = pt(Number(last[0]));
          const t = easeOutCubic((now - animRef.current.moveMs) / 240);
          px = ax + (px - ax) * t;
          py = ay + (py - ay) * t;
        }
        const r = c * 0.44;
        ctx.beginPath();
        ctx.arc(px + 2, py + 3, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = '#f7e7c4';
        ctx.fill();

        const col = v > 0 ? '#c0392b' : '#1f1f1f';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.86, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.stroke();

        drawText(ctx, pieceName(v), px, py + 1, {
          size: fs,
          color: col,
          align: 'center',
          baseline: 'middle',
          bold: true,
        });

        if (i === sel) {
          ctx.beginPath();
          ctx.arc(px, py, r + 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#2ecc71';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        if (Math.abs(v) === 1 && state.check && (v > 0) === (Number(state.side ?? 1) > 0)) {
          ctx.beginPath();
          ctx.arc(px, py, r + 4, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff3b30';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }

      for (const d of dests) {
        const [dx, dy] = pt(d);
        if (Number(b[d]) !== 0) {
          ctx.beginPath();
          ctx.arc(dx, dy, c * 0.48, 0, Math.PI * 2);
          ctx.strokeStyle = '#2ecc71';
          ctx.lineWidth = 4;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(dx, dy, c * 0.13, 0, Math.PI * 2);
          ctx.fillStyle = '#2ecc71';
          ctx.fill();
        }
      }

      // Captured pieces
      const cap = (state.captured as Record<string, number[]>) ?? {};
      let cy = 30;
      for (const key of ['1', '-1']) {
        const arr = cap[key] ?? [];
        drawText(ctx, key === '1' ? '红方吃掉：' : '黑方吃掉：', 10, cy, { size: 17, color: '#ffffff' });
        const txt = arr.map((p) => pieceName(Number(p))).join('');
        drawText(ctx, txt, 10, cy + 26, {
          size: 19,
          color: '#ffe066',
          maxWidth: Math.max(80, ox - 36),
        });
        cy += 70;
      }

      return now < animRef.current.until;
    },
    [state, sel, dests],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || state.sub_over || Number(state.current_seat ?? -1) !== mySeat) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { ox, oy, c, flip } = geomRef.current;
    let x = Math.round((px - ox) / c);
    let y = Math.round((py - oy) / c);
    if (x < 0 || x > 8 || y < 0 || y > 9) return;
    if (flip) {
      x = 8 - x;
      y = 9 - y;
    }
    const i = y * 9 + x;
    const sg = mySide();
    const b = (state.board as number[]) ?? [];
    if (sel >= 0 && dests.includes(i)) {
      Net.sendAction({ type: 'move', from: sel, to: i });
      setSel(-1);
      setDests([]);
      return;
    }
    const v = Number(b[i]);
    if (v !== 0 && (v > 0) === (sg > 0)) {
      const nextDests = legalFrom([...b], sg, i);
      setSel(i);
      setDests(nextDests);
      if (!nextDests.length) {
        Net.showToast('这颗棋子现在走不了');
      }
    } else {
      setSel(-1);
      setDests([]);
    }
  };

  const canResign = mySide() !== 0 && !state.over && !state.sub_over;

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
      {canResign && (
        <button
          type="button"
          onClick={() => Net.sendAction({ type: 'resign' })}
          className="absolute right-6 bottom-5 w-28 h-12 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] text-white font-bold text-lg shadow-lg border border-white/15 cursor-pointer"
        >
          认输
        </button>
      )}
    </div>
  );
};
