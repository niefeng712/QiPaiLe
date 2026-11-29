import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { TX_RANK_TXT, txRank, txSuit } from '../shared/games/texas/TexasLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

const STREETS = ['翻牌前', '翻牌', '转牌', '河牌', '比牌'];

export function texasStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const stIdx = Math.max(0, Math.min(4, Number(s.street ?? 0)));
  const street = STREETS[stIdx];
  const bl = (s.blinds as number[]) ?? [10, 20];
  const mh = Number(s.match_hand ?? 1);
  const mhs = Number(s.match_hands ?? 1);
  const prog = mhs > 1 ? `第${mh}/${mhs}手 ｜ ` : '';
  const head = `${prog}${street} ｜ 盲注 ${Number(bl[0] ?? 10)}/${Number(bl[1] ?? 20)} ｜ 底池 ${Number(s.pot ?? 0)}`;
  if (s.over) return `${head} ｜ 整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${head} ｜ 请点「继续下一手」 ｜ ${ev}`;
  const cur = Number(s.current_seat ?? -1);
  let tip = cur === seat ? '轮到你' : `等待 ${nm(names, cur)}…`;
  const mhName = String(s.my_hand ?? '');
  if (mhName) tip += `（你现在是${mhName}）`;
  return `${head} ｜ ${tip} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 5; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i)).replaceAll(`玩家${i + 1}`, nm(names, i));
  }
  return out;
}

export const TexasView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const animRef = useRef<{
    boardLen: number;
    boardMs: Record<number, number>;
    roundSeen: number;
    dealMs: number;
    until: number;
  }>({ boardLen: 0, boardMs: {}, roundSeen: -1, dealMs: -100000, until: 0 });

  useEffect(() => {
    const co = state.callout as { seq?: number; kind?: string; text?: string } | null | undefined;
    if (co && typeof co.seq === 'number' && co.seq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = co.seq;
      setCallout({ kind: String(co.kind ?? 'info'), text: fixNames(String(co.text ?? ''), names) });
      const tid = window.setTimeout(() => setCallout(null), 3200);
      return () => window.clearTimeout(tid);
    }
    if (!co) setCallout(null);
    return undefined;
  }, [state.callout, names]);

  useEffect(() => {
    const now = performance.now();
    const nb = ((state.board as number[]) ?? []).length;
    let ob = animRef.current.boardLen;
    if (nb < ob) ob = 0;
    for (let i = ob; i < nb; i++) {
      animRef.current.boardMs[i] = now + (i - ob) * 120;
      animRef.current.until = Math.max(animRef.current.until, now + 260 + (nb - ob) * 120);
    }
    animRef.current.boardLen = nb;
    const rd = Number(state.match_hand ?? 1) * 100 + Number(state.round ?? 0);
    if (rd !== animRef.current.roundSeen) {
      animRef.current.roundSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 900);
    }
  }, [state]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, hl = false) => {
    const rk = txRank(c);
    const su = txSuit(c) as SuitIndex;
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: TX_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3,
      highlight: hl,
    });
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const cx = w / 2;
      const cy = (h - 76) / 2;
      const rx = w * 0.37;
      const ry = (h - 76) * 0.31;

      // Emerald oval poker table with mahogany rail
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(40, rx), Math.max(40, ry), 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1b7a46';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#8a5a2b';
      ctx.stroke();
      ctx.restore();

      const cw = Math.max(46, Math.min(w / 13.5, h * 0.145, 84));
      const ch = cw * 1.4;
      const board = (state.board as number[]) ?? [];
      let best: number[] = [];
      for (const r0 of (state.results as Array<Record<string, unknown>>) ?? []) {
        if (Number(r0.seat) === mySeat) {
          best = (r0.best as number[]) ?? [];
        }
      }

      const gapB = Math.max(6, Math.min(10, cw * 0.12));
      const bx0 = cx - (5 * cw + 4 * gapB) / 2;
      for (let i = 0; i < 5; i++) {
        const x = bx0 + i * (cw + gapB);
        const y = cy - ch / 2 - 14;
        if (i < board.length) {
          const fe = easeOutCubic((now - (animRef.current.boardMs[i] ?? -100000)) / 220);
          const sx = Math.max(fe, 0.04);
          ctx.save();
          if (sx < 1) {
            const cardCx = x + cw / 2;
            ctx.translate(cardCx * (1 - sx), 0);
            ctx.scale(sx, 1);
          }
          const c = Number(board[i]);
          drawCard(ctx, x, y, cw, ch, c, best.includes(c));
          ctx.restore();
        } else {
          ctx.save();
          roundRectPath(ctx, x, y, cw, ch, 6);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      drawText(ctx, `底池 ${Number(state.pot ?? 0)}`, cx, cy + ch / 2 + 22, {
        size: 24,
        color: '#ffe066',
        align: 'center',
        bold: true,
      });

      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = ps.length;
      if (!n) return false;
      let mi = 0;
      for (let k = 0; k < n; k++) {
        if (Number(ps[k].seat) === mySeat) mi = k;
      }
      const cur = Number(state.current_seat ?? -1);
      const dealer = Number(state.dealer ?? -1);
      const handEnded = Boolean(state.over || state.sub_over);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];

      for (let k = 0; k < n; k++) {
        const p = ps[(mi + k) % n];
        const s = Number(p.seat);
        const a = Math.PI / 2 + (Math.PI * 2 * k) / n;
        const sw = Math.min(cw * (s === mySeat ? 0.94 : 0.68), s === mySeat ? 78 : 54);
        const sh = sw * 1.4;
        const sideBySide = k === 0 || Math.sin(a) < -0.55;
        const cardsW = 2 * sw + 8;

        let px = cx + Math.cos(a) * (rx + 12);
        let py = cy + Math.sin(a) * (ry + 10);
        let boxX = px - 95;
        let boxY = py - 46;
        let cardX0 = px - sw - 4;
        let cardY = boxY + 92 + 6;

        if (k === 0) {
          const dockH = Math.max(92, sh);
          const dockY = h - 72 - dockH;
          const totalW = 190 + 12 + cardsW;
          boxX = cx - totalW / 2;
          boxY = dockY + (dockH - 92) / 2;
          cardX0 = boxX + 190 + 12;
          cardY = dockY + (dockH - sh) / 2;
          px = cx;
          py = boxY + 46;
        } else if (sideBySide) {
          const totalW = 190 + 10 + cardsW;
          boxX = Math.max(12, Math.min(w - totalW - 12, px - totalW / 2));
          boxY = Math.max(10, py - 46);
          cardX0 = boxX + 190 + 10;
          cardY = boxY + (92 - sh) / 2;
        } else {
          boxX = Math.max(12, Math.min(w - 202, boxX));
          boxY = Math.max(10, Math.min(h - 190, boxY));
          cardX0 = boxX + (190 - cardsW) / 2;
          cardY = boxY + 92 + 6;
        }

        let bg = 'rgba(0,0,0,0.55)';
        if (s === cur) bg = 'rgba(217, 166, 26, 0.85)';
        else if (winners.includes(s) && handEnded) bg = 'rgba(26, 153, 51, 0.85)';

        ctx.save();
        ctx.fillStyle = bg;
        ctx.fillRect(boxX, boxY, 190, 92);
        ctx.strokeStyle = s === cur ? '#ffe066' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = s === cur ? 2 : 1;
        ctx.strokeRect(boxX, boxY, 190, 92);

        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), boxX + 8, boxY + 22, {
          size: 16,
          color: '#ffffff',
          bold: true,
          maxWidth: 152,
        });
        if (s === dealer) {
          ctx.beginPath();
          ctx.arc(boxX + 174, boxY + 15, 11, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          drawText(ctx, '庄', boxX + 174, boxY + 16, {
            size: 13,
            color: '#111111',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}`, boxX + 8, boxY + 46, {
          size: 16,
          color: '#ffe066',
          maxWidth: 174,
        });
        const act = p.folded ? '弃牌' : String(p.act ?? '');
        drawText(ctx, act, boxX + 8, boxY + 70, {
          size: 15,
          color: 'rgba(255,255,255,0.88)',
          maxWidth: 174,
        });

        const bet = Number(p.bet ?? 0);
        if (bet > 0) {
          const seatCx = boxX + 95;
          const seatCy = boxY + 46;
          const bpx = seatCx + (cx - seatCx) * (k === 0 ? 0.34 : 0.44);
          const bpy = seatCy + (cy - seatCy) * (k === 0 ? 0.34 : 0.44);
          ctx.beginPath();
          ctx.arc(bpx, bpy, 12, 0, Math.PI * 2);
          ctx.fillStyle = '#e74c3c';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          drawText(ctx, String(bet), bpx + 16, bpy + 5, { size: 15, color: '#ffffff', bold: true });
        }

        if (!p.folded) {
          const cards = (p.cards as number[]) ?? [];
          for (let j = 0; j < 2; j++) {
            const x2 = cardX0 + j * (sw + 8);
            const fe = easeOutCubic((now - (animRef.current.dealMs + k * 60 + j * 120)) / 220);
            const sx = Math.max(fe, 0.04);
            ctx.save();
            if (sx < 1) {
              const cardCx = x2 + sw / 2;
              ctx.translate(cardCx * (1 - sx), 0);
              ctx.scale(sx, 1);
            }
            if (j < cards.length) {
              const c = Number(cards[j]);
              drawCard(ctx, x2, cardY, sw, sh, c, best.includes(c) && s === mySeat);
            } else {
              drawCardBack(ctx, x2, cardY, sw, sh, 'blue');
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      if (state.over || state.sub_over) {
        let ly = cy + ch / 2 + 50;
        for (const r3 of (state.results as Array<Record<string, unknown>>) ?? []) {
          if (r3.hand) {
            const wonTxt = Number(r3.won ?? 0) > 0 ? `，赢 ${Number(r3.won)}` : '';
            drawText(ctx, `${nm(names, Number(r3.seat))}：${String(r3.hand)}${wonTxt}`, cx, ly, {
              size: 17,
              color: '#ffffff',
              align: 'center',
              bold: true,
            });
            ly += 22;
          }
        }
      }
      return now < animRef.current.until;
    },
    [state, mySeat, names],
  );

  const actions = useMemo(() => {
    const out: Array<{ label: string; highlight?: boolean; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const mh = Number(state.match_hand ?? 1);
        const mhs = Number(state.match_hands ?? 5);
        out.push({
          label: `继续下一手（第${mh + 1}/${mhs}手）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }
    const me = state.me as Record<string, unknown> | undefined;
    if (!me || !Object.keys(me).length || state.over || Number(state.current_seat ?? -1) !== mySeat) return out;
    const tc = Number(me.to_call ?? 0);
    const mx = Number(me.max_to ?? 0);
    const mn = Number(me.min_to ?? 0);
    out.push({ label: '弃牌', onClick: () => Net.sendAction({ type: 'fold' }) });
    if (tc === 0) {
      out.push({ label: '过牌', onClick: () => Net.sendAction({ type: 'check' }) });
    } else {
      out.push({
        label: `跟注 ${Math.min(tc, mx - Number(me.bet ?? 0))}`,
        onClick: () => Net.sendAction({ type: 'call' }),
      });
    }
    if (mn < mx) {
      out.push({ label: `加注到 ${mn}`, onClick: () => Net.sendAction({ type: 'raise', to: mn }) });
      const potTo = Number(state.cur_bet ?? 0) + Number(state.pot ?? 0) + tc;
      if (potTo > mn && potTo < mx) {
        out.push({ label: `加到底池 ${potTo}`, onClick: () => Net.sendAction({ type: 'raise', to: potTo }) });
      }
    }
    out.push({ label: `全下 ${mx}`, onClick: () => Net.sendAction({ type: 'allin' }) });
    return out;
  }, [state, mySeat]);

  const myHandName = String(state.my_hand ?? '');
  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {callout && (
        <div className="pointer-events-none absolute top-3 inset-x-0 flex justify-center z-20 px-4">
          <div
            className={`px-4 py-1.5 rounded-full font-bold text-sm shadow-lg border backdrop-blur-sm ${
              callout.kind === 'danger'
                ? 'bg-red-900/90 text-red-100 border-red-400'
                : callout.kind === 'bomb'
                  ? 'bg-amber-900/90 text-[#ffe066] border-[#ffe066]'
                  : 'bg-black/80 text-[#ffe066] border-[#d9a521]/60'
            }`}
          >
            {callout.text}
          </div>
        </div>
      )}
      {myHandName && !state.over && !state.sub_over && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-10 px-3 py-1 rounded-lg bg-black/75 border border-[#d9a521]/50 text-[#ffe066] text-xs sm:text-sm font-bold shadow">
          当前牌型：{myHandName}
        </div>
      )}
      {ruleHint && !state.over && !state.sub_over && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[68px] flex justify-center px-3 z-10">
          <div className="px-3 py-1 rounded-lg bg-black/75 border border-white/15 text-[#ffe066] text-xs font-medium shadow">
            💡 {ruleHint}
          </div>
        </div>
      )}
      {actions.length > 0 && (
        <div className="absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-3 pointer-events-none">
          {actions.map((a, idx) => (
            <button
              key={idx}
              type="button"
              onClick={a.onClick}
              className={`pointer-events-auto min-w-[116px] h-12 px-5 rounded-xl font-bold text-lg shadow-lg border whitespace-nowrap cursor-pointer ${
                a.highlight
                  ? 'bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] border-[#ffe066]'
                  : 'bg-[#2b7a4f] hover:bg-[#35935f] text-white border-white/15'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
