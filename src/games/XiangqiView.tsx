import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { legalFrom, pieceName } from '../shared/games/xiangqi/XqRules';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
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
  const req = s.pending_req as { kind: 'undo' | 'draw'; from: number; to: number } | null;
  if (req) {
    const label = req.kind === 'undo' ? '悔棋' : '和棋';
    if (req.to === seat) return `${head}${nm(names, req.from)} 请求${label}，请点「同意」或「拒绝」`;
    return `${head}等待 ${nm(names, req.to)} 回应${label}请求…`;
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

export const XiangqiView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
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

  const rs = Number(state.red_seat ?? 0);
  const bs = Number(state.black_seat ?? 1);
  const req = (state.pending_req as { kind: 'undo' | 'draw'; from: number; to: number } | null) ?? null;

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
      const compact = w < 740;
      const sideW = compact ? 0 : 238;
      const topH = compact ? 54 : 0;
      const availW = Math.max(120, w - sideW - 14);
      const availH = Math.max(120, h - topH - 12);
      const c = Math.max(20, Math.min(availW / 9.6, availH / 10.6));
      const ox = sideW + 6 + (availW - 9 * c) / 2 + c / 2;
      const oy = topH + 4 + (availH - 10 * c) / 2 + c / 2;
      const flip = mySide() < 0;
      geomRef.current = { ox, oy, c, flip };
      drawRealisticTable(ctx, w, h, 'wood_desk');

      const mw = (state.match_wins as Record<string, number>) ?? {};
      const cur = Number(state.current_seat ?? -1);
      const cap = (state.captured as Record<string, number[]>) ?? {};

      // QQ Navy & Gold player & capture panel
      if (compact) {
        ctx.save();
        roundRectPath(ctx, 6, 4, w - 12, 46, 10);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        drawCartoonAvatar(ctx, 25, 27, 13, avatarSeedForSeat(rs, nm(names, rs)), {
          active: cur === rs && !state.over && !state.sub_over,
          isSelf: rs === mySeat,
          ringColor: '#ef4444',
        });
        drawText(ctx, `红:${nm(names, rs)} (${Number(mw[String(rs)] ?? 0)})`, 43, 24, {
          size: 12.5,
          color: cur === rs ? '#ffe066' : '#ff998a',
          bold: cur === rs,
          maxWidth: (w - 110) / 2,
        });
        drawCartoonAvatar(ctx, w - 25, 27, 13, avatarSeedForSeat(bs, nm(names, bs)), {
          active: cur === bs && !state.over && !state.sub_over,
          isSelf: bs === mySeat,
          ringColor: '#475569',
        });
        drawText(ctx, `黑:${nm(names, bs)} (${Number(mw[String(bs)] ?? 0)})`, w - 43, 24, {
          size: 12.5,
          color: cur === bs ? '#ffe066' : '#d8e8ff',
          bold: cur === bs,
          align: 'right',
          maxWidth: (w - 110) / 2,
        });
        drawText(
          ctx,
          state.check ? '将军！' : `第 ${Math.floor(Number(state.plies ?? 0) / 2) + 1} 回合`,
          w / 2,
          42,
          {
            size: 11,
            color: state.check ? '#ff6b6b' : '#9dbfe9',
            align: 'center',
            bold: Boolean(state.check),
          },
        );
      } else {
        const pw = 226;
        const ph = 310;
        ctx.save();
        roundRectPath(ctx, 6, 6, pw, ph, 12);
        ctx.fillStyle = 'rgba(10, 31, 62, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#2c5997';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        drawText(ctx, 'QQ中国象棋', 16, 30, {
          size: 16,
          color: '#ffe066',
          bold: true,
        });
        drawText(
          ctx,
          `第 ${Math.floor(Number(state.plies ?? 0) / 2) + 1} 回合${state.check ? ' · 将军！' : ''}`,
          pw - 4,
          30,
          {
            size: 12,
            color: state.check ? '#ff7b72' : '#9dbfe9',
            align: 'right',
            bold: Boolean(state.check),
          },
        );

        const cards = [
          { seat: rs, label: '红方（先手）', col: '#ef4444', key: '1', capTitle: '红方吃子：', y: 48 },
          { seat: bs, label: '黑方（后手）', col: '#334155', key: '-1', capTitle: '黑方吃子：', y: 174 },
        ];
        for (const card of cards) {
          const active = cur === card.seat && !state.over && !state.sub_over;
          ctx.save();
          roundRectPath(ctx, 12, card.y, pw - 12, 114, 9);
          ctx.fillStyle = active ? 'rgba(243, 182, 45, 0.14)' : 'rgba(19, 52, 102, 0.58)';
          ctx.fill();
          if (active) {
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();
          drawCartoonAvatar(ctx, 34, card.y + 27, 15.5, avatarSeedForSeat(card.seat, nm(names, card.seat)), {
            active,
            isSelf: card.seat === mySeat,
            ringColor: card.col,
          });

          drawText(ctx, `${nm(names, card.seat)}${card.seat === mySeat ? '（你）' : ''}`, 56, card.y + 23, {
            size: 14,
            color: active ? '#ffe066' : '#ffffff',
            bold: active,
            maxWidth: 158,
          });
          drawText(ctx, `${card.label} · 胜 ${Number(mw[String(card.seat)] ?? 0)} 盘`, 56, card.y + 42, {
            size: 12,
            color: '#9dbfe9',
            maxWidth: 158,
          });
          const arr = cap[card.key] ?? [];
          drawText(ctx, card.capTitle, 18, card.y + 66, {
            size: 12,
            color: '#9dbfe9',
          });
          const txt = arr.length ? arr.map((p) => pieceName(Number(p))).join(' ') : '暂无';
          drawText(ctx, txt, 18, card.y + 90, {
            size: 15,
            color: arr.length ? '#ffe066' : 'rgba(157,191,233,0.55)',
            maxWidth: pw - 26,
          });
        }
      }

      const pt = (i: number): [number, number] => {
        let x = i % 9;
        let y = Math.floor(i / 9);
        if (flip) {
          x = 8 - x;
          y = 9 - y;
        }
        return [ox + x * c, oy + y * c];
      };

      // Board sitting cleanly on wood desk with drop shadow
      const bx = ox - c * 0.6;
      const by = oy - c * 0.6;
      const bw = c * 9.2;
      const bh = c * 10.2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(bx + 4, by + 6, bw, bh);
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
      ctx.strokeStyle = 'rgba(26, 128, 255, 0.85)';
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

      return now < animRef.current.until;
    },
    [state, mySeat, names, sel, dests, rs, bs],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || state.sub_over || req || Number(state.current_seat ?? -1) !== mySeat) return;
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

  const canAct = mySide() !== 0 && !state.over && !state.sub_over && !req;
  const plies = Number(state.plies ?? 0);

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />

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

      {canAct && (
        <div className="absolute right-4 bottom-4 flex items-center gap-2">
          <button
            type="button"
            disabled={plies === 0}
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
    </div>
  );
};
