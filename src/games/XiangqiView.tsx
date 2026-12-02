import React, { useEffect, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { legalFrom, pieceName } from '../shared/games/xiangqi/XqRules';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawLacqueredSeatBox } from './casinoChipCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { ScaledOverlay, drawText, useScaledHiDpiCanvas } from './useCanvas';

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

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      const compact = w < 740;
      const sideW = compact ? 0 : 238;
      const topH = compact ? 54 : 0;
      const bottomReserve = compact ? 44 : 0;
      const availW = Math.max(120, w - sideW - 14);
      const availH = Math.max(120, h - topH - 12 - bottomReserve);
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
        drawLacqueredSeatBox(ctx, 6, 4, w - 12, 46, { radius: 10 });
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
        drawLacqueredSeatBox(ctx, 6, 6, pw, ph, { radius: 12 });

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
          drawLacqueredSeatBox(ctx, 12, card.y, pw - 12, 114, {
            active,
            isSelf: card.seat === mySeat,
            radius: 9,
          });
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

      // Carved camphor wood Xiangqi board resting on desk
      const bx = ox - c * 0.65;
      const by = oy - c * 0.65;
      const bw = c * 9.3;
      const bh = c * 10.3;
      ctx.save();
      roundRectPath(ctx, bx + 4, by + 7, bw, bh, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fill();

      roundRectPath(ctx, bx - 6, by - 6, bw + 12, bh + 12, 10);
      const frameG = ctx.createLinearGradient(bx, by, bx, by + bh);
      frameG.addColorStop(0, '#8e5a2b');
      frameG.addColorStop(1, '#583414');
      ctx.fillStyle = frameG;
      ctx.fill();
      ctx.strokeStyle = 'rgba(235, 188, 108, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      roundRectPath(ctx, bx, by, bw, bh, 5);
      const woodG = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      woodG.addColorStop(0, '#ecc177');
      woodG.addColorStop(0.5, '#e2b261');
      woodG.addColorStop(1, '#d39c4a');
      ctx.fillStyle = woodG;
      ctx.fill();
      ctx.strokeStyle = '#6c421b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle double outer grid border
      ctx.strokeStyle = 'rgba(76, 46, 18, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(ox - 4, oy - 4, 8 * c + 8, 9 * c + 8);
      ctx.restore();

      ctx.strokeStyle = 'rgb(72, 42, 16)';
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
      // Traditional cannon & soldier star crosshairs
      const markPts: Array<[number, number]> = [
        [1, 2], [7, 2], [1, 7], [7, 7],
        [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
        [0, 6], [2, 6], [4, 6], [6, 6], [8, 6],
      ];
      const gap = c * 0.09;
      const arm = c * 0.16;
      for (const [mx, my] of markPts) {
        const cxm = ox + mx * c;
        const cym = oy + my * c;
        if (mx > 0) {
          ctx.moveTo(cxm - gap, cym - gap - arm);
          ctx.lineTo(cxm - gap, cym - gap);
          ctx.lineTo(cxm - gap - arm, cym - gap);
          ctx.moveTo(cxm - gap, cym + gap + arm);
          ctx.lineTo(cxm - gap, cym + gap);
          ctx.lineTo(cxm - gap - arm, cym + gap);
        }
        if (mx < 8) {
          ctx.moveTo(cxm + gap, cym - gap - arm);
          ctx.lineTo(cxm + gap, cym - gap);
          ctx.lineTo(cxm + gap + arm, cym - gap);
          ctx.moveTo(cxm + gap, cym + gap + arm);
          ctx.lineTo(cxm + gap, cym + gap);
          ctx.lineTo(cxm + gap + arm, cym + gap);
        }
      }
      ctx.stroke();

      const rf = Math.round(c * 0.42);
      drawText(ctx, '楚 河', ox + 2.1 * c, oy + 4.5 * c + 2, {
        size: rf,
        color: 'rgba(72, 42, 16, 0.88)',
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
      drawText(ctx, '汉 界', ox + 5.9 * c, oy + 4.5 * c + 2, {
        size: rf,
        color: 'rgba(72, 42, 16, 0.88)',
        align: 'center',
        baseline: 'middle',
        bold: true,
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
        // 3D turned boxwood Xiangqi piece
        ctx.save();
        ctx.beginPath();
        ctx.arc(px + 1.5, py + 4.5, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fill();

        // Lower cylinder edge thickness
        ctx.beginPath();
        ctx.arc(px, py + 3.2, r, 0, Math.PI * 2);
        ctx.fillStyle = '#b18345';
        ctx.fill();
        ctx.strokeStyle = 'rgba(68, 42, 16, 0.72)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Warm wooden dome radial face
        const faceG = ctx.createRadialGradient(px - r * 0.3, py - r * 0.32, r * 0.08, px, py, r);
        faceG.addColorStop(0, '#fff8e4');
        faceG.addColorStop(0.68, '#f0d49f');
        faceG.addColorStop(1, '#cfa462');
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = faceG;
        ctx.fill();
        ctx.strokeStyle = '#9c6e34';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Top specular rim arc
        ctx.beginPath();
        ctx.arc(px, py, r * 0.92, Math.PI * 1.1, Math.PI * 1.85);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        const col = v > 0 ? '#b91c1c' : '#18181b';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.81, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Subtle etched highlight below glyph
        drawText(ctx, pieceName(v), px, py + 2, {
          size: fs,
          color: 'rgba(255,255,255,0.45)',
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
        drawText(ctx, pieceName(v), px, py + 1, {
          size: fs,
          color: col,
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
        ctx.restore();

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
    { minW: 520, minH: 460 },
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || state.sub_over || req || Number(state.current_seat ?? -1) !== mySeat) return;
    const { x: px, y: py } = toPoint(e);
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
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas ref={canvasRef} onPointerDown={onPointerDown} className="w-full h-full block cursor-pointer" />

      <ScaledOverlay viewport={viewport}>
        {req && req.to === mySeat && !state.over && !state.sub_over && (
          <div className="absolute top-14 inset-x-0 flex justify-center pointer-events-none z-20 px-3">
            <div className="qpl-modal pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl">
              <span className="text-sm font-bold text-[#ffe066]">
                {nm(names, req.from)} 请求{req.kind === 'undo' ? '悔棋' : '和棋'}
              </span>
              <button
                type="button"
                onClick={() => Net.sendAction({ type: `${req.kind}_resp`, accept: true })}
                className="qpl-btn-gold px-3 py-1 rounded-lg font-bold text-xs whitespace-nowrap cursor-pointer"
              >
                同意
              </button>
              <button
                type="button"
                onClick={() => Net.sendAction({ type: `${req.kind}_resp`, accept: false })}
                className="qpl-btn-navy px-3 py-1 rounded-lg font-bold text-xs whitespace-nowrap cursor-pointer"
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
              className="qpl-btn-gold pointer-events-auto min-w-[160px] h-11 px-6 rounded-xl font-bold text-base whitespace-nowrap cursor-pointer tabular-nums"
            >
              {String(state.match_mode ?? 'total') === 'bo'
                ? `继续第 ${Number(state.sub_round ?? 1) + 1} 盘（先赢${Number(state.target_wins ?? 2)}盘胜）`
                : `继续下一盘（第 ${Number(state.sub_round ?? 1) + 1}/${Number(state.match_len ?? 5)} 盘）`}
            </button>
          </div>
        )}

        {canAct && (
          <div className="pointer-events-auto absolute right-4 bottom-4 flex items-center gap-2">
            <button
              type="button"
              disabled={plies === 0}
              onClick={() => Net.sendAction({ type: 'undo_req' })}
              className="qpl-btn-navy h-9 px-3.5 rounded-lg disabled:opacity-40 font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              悔棋
            </button>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'draw_offer' })}
              className="qpl-btn-navy h-9 px-3.5 rounded-lg font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              求和
            </button>
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'resign' })}
              className="qpl-btn-crimson h-9 px-3.5 rounded-lg font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              认输
            </button>
          </div>
        )}
      </ScaledOverlay>
    </div>
  );
};
