import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { LLK_KINDS } from '../shared/games/lianliankan/LlkLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawText, useHiDpiCanvas } from './useCanvas';

const TILE_COLS = ['#e74c3c', '#e67e22', '#27ae60', '#2980b9', '#8e44ad', '#16a085', '#c0392b'];

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function llkStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 3; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const res = w.includes(seat) ? '你赢了！' : '没有赢';
    return `${res} ｜ ${ev}`;
  }
  return `点两张一样的牌，能用不超过两个拐弯的线连起来就消掉 ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const LlkView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [sel, setSel] = useState(-1);
  const prevBoardRef = useRef<number[]>([]);
  const prevLastRef = useRef<string>('');
  const animRef = useRef<{
    recvMs: number;
    flash: number[];
    flashMs: number;
    ghost: Array<[number, number]>;
  }>({ recvMs: performance.now(), flash: [], flashMs: -100000, ghost: [] });
  const layoutRef = useRef<{ ox: number; oy: number; t: number; gw: number; gh: number }>({
    ox: 0,
    oy: 0,
    t: 40,
    gw: 16,
    gh: 10,
  });

  useEffect(() => {
    const now = performance.now();
    animRef.current.recvMs = now;
    const lst = (state.last as number[]) ?? [];
    const lstStr = JSON.stringify(lst);
    const oldBoard = prevBoardRef.current;
    if (lst.length > 0 && lstStr !== prevLastRef.current) {
      prevLastRef.current = lstStr;
      animRef.current.flash = lst;
      animRef.current.flashMs = now;
      const g: Array<[number, number]> = [];
      for (const cell of [Number(lst[0]), Number(lst[lst.length - 1])]) {
        if (cell >= 0 && cell < oldBoard.length && Number(oldBoard[cell]) >= 0) {
          g.push([cell, Number(oldBoard[cell])]);
        }
      }
      animRef.current.ghost = g;
    }
    const board = (state.board as number[]) ?? [];
    prevBoardRef.current = [...board];
    if (sel >= 0 && (sel >= board.length || Number(board[sel]) < 0)) {
      setSel(-1);
    }
  }, [state, sel]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const gw = Number(state.w ?? 14) + 2;
      const gh = Number(state.h ?? 8) + 2;
      const t = Math.min((w - 220) / gw, h / gh);
      const ox = (w - 210 - gw * t) / 2;
      const oy = (h - gh * t) / 2;
      layoutRef.current = { ox, oy, t, gw, gh };

      const b = (state.board as number[]) ?? [];
      const hint = (state.hint as number[]) ?? [];
      const fs = Math.max(10, Math.round(t * 0.56));

      for (let i = 0; i < b.length; i++) {
        const k = Number(b[i]);
        if (k < 0) continue;
        const px = ox + (i % gw) * t + 1;
        const py = oy + Math.floor(i / gw) * t + 1;
        const tw = t - 2;
        const th = t - 2;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(px + 2, py + 3, tw, th);
        ctx.fillStyle = '#fdf6e3';
        ctx.fillRect(px, py, tw, th);
        const col = TILE_COLS[k % TILE_COLS.length];
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, tw, th);
        drawText(ctx, LLK_KINDS[k % LLK_KINDS.length], px + tw / 2, py + th / 2 + 1, {
          size: fs,
          color: col,
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
        if (i === sel) {
          ctx.fillStyle = 'rgba(255, 217, 51, 0.45)';
          ctx.fillRect(px, py, tw, th);
          ctx.strokeStyle = '#ffcc00';
          ctx.lineWidth = 3;
          ctx.strokeRect(px, py, tw, th);
        } else if (hint.includes(i)) {
          ctx.fillStyle = 'rgba(51, 230, 102, 0.35)';
          ctx.fillRect(px, py, tw, th);
        }
      }

      if (animRef.current.flash.length > 0 && now - animRef.current.flashMs < 450) {
        ctx.save();
        ctx.strokeStyle = '#ff3b30';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let k2 = 0; k2 < animRef.current.flash.length; k2++) {
          const idx = Number(animRef.current.flash[k2]);
          const lx = ox + ((idx % gw) + 0.5) * t;
          const ly = oy + (Math.floor(idx / gw) + 0.5) * t;
          if (k2 === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.restore();
      }

      const ge = easeOutCubic((now - animRef.current.flashMs) / 300);
      if (ge < 1) {
        for (const [gi, kind] of animRef.current.ghost) {
          const gx = ox + (gi % gw) * t + 1;
          const gy = oy + Math.floor(gi / gw) * t + 1;
          const gw0 = t - 2;
          const sc = 1 - ge;
          ctx.save();
          ctx.translate(gx + gw0 / 2, gy + gw0 / 2);
          ctx.scale(sc, sc);
          ctx.globalAlpha = 1 - ge;
          ctx.fillStyle = '#fff299';
          ctx.fillRect(-gw0 / 2, -gw0 / 2, gw0, gw0);
          drawText(ctx, LLK_KINDS[kind % LLK_KINDS.length], 0, 1, {
            size: fs,
            color: '#c0392b',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
          ctx.restore();
        }
      }

      // Side panel
      const px = w - 200;
      const players = (state.players as Array<Record<string, unknown>>) ?? [];
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(px, 6, 194, 120 + players.length * 30);
      const baseTime = Number(state.time_left ?? 0);
      const tNow = state.over ? baseTime : Math.max(0, baseTime - (now - animRef.current.recvMs) / 1000);
      const mins = Math.floor(tNow / 60);
      const secs = Math.floor(tNow % 60);
      drawText(ctx, `剩余 ${mins}:${String(secs).padStart(2, '0')}`, px + 12, 38, {
        size: 24,
        color: tNow <= 30 ? '#ff6b6b' : '#ffffff',
        bold: true,
      });
      drawText(ctx, `得分 ${Number(state.score ?? 0)}`, px + 12, 72, {
        size: 20,
        color: '#ffe066',
        bold: true,
      });
      let py = 108;
      for (const p of players) {
        const s = Number(p.seat);
        const txt = p.done
          ? `${nm(names, s)} 已消完`
          : `${nm(names, s)}${s === mySeat ? '（你）' : ''} 剩${Number(p.left ?? 0)}张`;
        drawText(ctx, txt, px + 12, py, { size: 16, color: '#ffffff', maxWidth: 175 });
        py += 30;
      }

      return !state.over;
    },
    [state, mySeat, names, sel],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || !state.playing) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { ox, oy, t, gw, gh } = layoutRef.current;
    const x = Math.floor((px - ox) / t);
    const y = Math.floor((py - oy) / t);
    if (x < 0 || y < 0 || x >= gw || y >= gh) return;
    const i = y * gw + x;
    const b = (state.board as number[]) ?? [];
    if (Number(b[i]) < 0) {
      setSel(-1);
    } else if (sel < 0 || sel === i) {
      setSel(sel === i ? -1 : i);
    } else if (Number(b[sel]) === Number(b[i])) {
      Net.sendAction({ type: 'pick', a: sel, b: i });
      setSel(-1);
    } else {
      setSel(i);
    }
  };

  const playing = Boolean(state.playing) && !state.over;
  const hints = Number(state.hints ?? 0);
  const shuffles = Number(state.shuffles ?? 0);

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />
      <div className="absolute right-4 bottom-4 flex flex-col gap-2.5">
        <button
          type="button"
          disabled={!playing || hints <= 0}
          onClick={() => Net.sendAction({ type: 'hint' })}
          className="w-44 h-12 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-lg shadow-lg border border-white/15"
        >
          {`提示（${hints}）`}
        </button>
        <button
          type="button"
          disabled={!playing || shuffles <= 0}
          onClick={() => Net.sendAction({ type: 'shuffle' })}
          className="w-44 h-12 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-lg shadow-lg border border-white/15"
        >
          {`重排（${shuffles}）`}
        </button>
      </div>
    </div>
  );
};
