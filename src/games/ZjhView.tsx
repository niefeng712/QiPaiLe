import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { ZJH_RANK_TXT, zjhRank, zjhSuit } from '../shared/games/zhajinhua/ZjhLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawCardBack, drawPokerCard, type SuitIndex } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function zjhStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const mh = Number(s.match_hand ?? 1);
  const mhs = Number(s.match_hands ?? 1);
  const prog = mhs > 1 ? `第${mh}/${mhs}手 ｜ ` : '';
  const head = `${prog}底注 ${Number(s.base ?? 10)} ｜ 当前注 ${Number(s.stake ?? 10)} ｜ 底池 ${Number(s.pot ?? 0)}`;
  if (s.over) return `${head} ｜ 整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${head} ｜ 请点「继续下一手」 ｜ ${ev}`;
  const cur = Number(s.current_seat ?? -1);
  const tip = cur === seat ? '轮到你' : `等待 ${nm(names, cur)}…`;
  return `${head} ｜ 第${Number(s.zjh_round ?? s.round ?? 1)}/${Number(s.max_rounds ?? 10)}轮 ｜ ${tip} ｜ ${ev}`;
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

export const ZjhView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [picking, setPicking] = useState(false);
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const animRef = useRef<{
    roundSeen: number;
    dealMs: number;
    reveal: Record<number, number>;
    until: number;
  }>({ roundSeen: -1, dealMs: -100000, reveal: {}, until: 0 });

  useEffect(() => {
    const now = performance.now();
    const rd = Number(state.match_hand ?? 1) * 100 + Number(state.round ?? 0);
    if (rd !== animRef.current.roundSeen) {
      animRef.current.roundSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.reveal = {};
      animRef.current.until = Math.max(animRef.current.until, now + 1200);
    }
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];
    for (const p of ps) {
      const key = Number(p.seat);
      const cards = (p.cards as number[]) ?? [];
      if (cards.length > 0 && !(key in animRef.current.reveal)) {
        animRef.current.reveal[key] = now;
        animRef.current.until = Math.max(animRef.current.until, now + 520);
      }
    }
    if (Number(state.current_seat ?? -1) !== mySeat) {
      setPicking(false);
    }
  }, [state, mySeat]);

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

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = ps.length;
      if (!n) return false;
      let mi = 0;
      for (let k = 0; k < n; k++) {
        if (Number(ps[k].seat) === mySeat) mi = k;
      }

      const padX = Math.max(14, Math.round(w * 0.02));
      const topY = 12;
      const oppBoxW = Math.max(142, Math.min(184, Math.round(w * 0.155)));
      const oppBoxH = 84;
      const oppSw = Math.max(36, Math.min(50, w * 0.042, h * 0.105));
      const oppSh = oppSw * 1.4;
      const oppGap = 4;
      const oppCardsW = 3 * oppSw + 2 * oppGap;
      const oppTotalW = oppBoxW + 8 + oppCardsW;

      const meBoxW = Math.max(168, Math.min(196, Math.round(w * 0.18)));
      const meBoxH = 92;
      const meSw = Math.max(46, Math.min(68, w * 0.058, h * 0.128));
      const meSh = meSw * 1.4;
      const meGap = 6;
      const meCardsW = 3 * meSw + 2 * meGap;
      const meDockH = Math.max(meBoxH, meSh);
      const dockY = h - 74 - meDockH;

      const hasTopCenter = n === 2 || n === 4 || n === 6;
      const bandTop = hasTopCenter ? topY + oppBoxH + 14 : topY + 10;
      const bandBottom = Math.max(bandTop + oppBoxH * 2 + 12, dockY - 14);
      const availH = bandBottom - bandTop;
      const sideMargin = Math.round(Math.max(6, (availH - oppBoxH * 2) * 0.16));
      const midY = Math.round((bandTop + bandBottom - oppBoxH) / 2);
      const upperY = bandTop + sideMargin;
      const lowerY = bandBottom - oppBoxH - sideMargin;

      const cx = w / 2;
      const cy = Math.round((bandTop + bandBottom) / 2);
      const rx = Math.max(120, Math.min(w * 0.42, w / 2 - padX - oppBoxW * 0.55));
      const ry = Math.max(84, (bandBottom - bandTop) * 0.46);

      // Crimson casino felt oval
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#7a1f2b';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#d4a640';
      ctx.stroke();
      ctx.restore();

      drawText(ctx, `底池 ${Number(state.pot ?? 0)}`, cx, cy - 8, {
        size: 30,
        color: '#ffe066',
        align: 'center',
        bold: true,
      });
      drawText(ctx, `当前注 ${Number(state.stake ?? 10)}（看牌后翻倍）`, cx, cy + 26, {
        size: 17,
        color: 'rgba(255,255,255,0.88)',
        align: 'center',
      });

      const slotsForCount = (cnt: number): Array<'top' | 'left-mid' | 'right-mid' | 'left-lower' | 'left-upper' | 'right-upper' | 'right-lower'> => {
        if (cnt <= 2) return ['top'];
        if (cnt === 3) return ['left-mid', 'right-mid'];
        if (cnt === 4) return ['left-mid', 'top', 'right-mid'];
        if (cnt === 5) return ['left-lower', 'left-upper', 'right-upper', 'right-lower'];
        return ['left-lower', 'left-upper', 'top', 'right-upper', 'right-lower'];
      };
      const oppSlots = slotsForCount(n);

      const cur = Number(state.current_seat ?? -1);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];
      const over = Boolean(state.over || state.sub_over);

      for (let k = 0; k < n; k++) {
        const p = ps[(mi + k) % n];
        const s = Number(p.seat);
        const isMe = k === 0;
        const sw = isMe ? meSw : oppSw;
        const sh = isMe ? meSh : oppSh;
        const gap = isMe ? meGap : oppGap;
        const boxW = isMe ? meBoxW : oppBoxW;
        const boxH = isMe ? meBoxH : oppBoxH;
        const cardsW = isMe ? meCardsW : oppCardsW;

        let bx = 0;
        let by = 0;
        let x0 = 0;
        let cardY = 0;

        if (isMe) {
          const totalW = boxW + 12 + cardsW;
          bx = Math.round(cx - totalW / 2);
          by = Math.round(dockY + (meDockH - boxH) / 2);
          x0 = bx + boxW + 12;
          cardY = Math.round(dockY + (meDockH - sh) / 2);
        } else {
          const slot = oppSlots[k - 1] ?? 'top';
          if (slot === 'top') {
            bx = Math.round(cx - oppTotalW / 2);
            by = topY;
            x0 = bx + boxW + 8;
            cardY = Math.round(by + (boxH - sh) / 2);
          } else if (slot.startsWith('left')) {
            bx = padX;
            by = slot === 'left-mid' ? midY : slot === 'left-upper' ? upperY : lowerY;
            x0 = bx + boxW + 8;
            cardY = Math.round(by + (boxH - sh) / 2);
          } else {
            bx = w - padX - boxW;
            by = slot === 'right-mid' ? midY : slot === 'right-upper' ? upperY : lowerY;
            x0 = bx - 8 - cardsW;
            cardY = Math.round(by + (boxH - sh) / 2);
          }
        }

        let bg = 'rgba(0,0,0,0.55)';
        if (s === cur) bg = 'rgba(217, 166, 26, 0.85)';
        else if (over && winners.includes(s)) bg = 'rgba(26, 153, 51, 0.85)';
        else if (p.folded) bg = 'rgba(50, 50, 50, 0.78)';

        ctx.save();
        ctx.fillStyle = bg;
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = s === cur ? '#ffe066' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = s === cur ? 2 : 1;
        ctx.strokeRect(bx, by, boxW, boxH);

        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), bx + 8, by + 21, {
          size: 15,
          color: '#ffffff',
          bold: true,
          maxWidth: boxW - 36,
        });
        if (s === Number(state.dealer ?? -1)) {
          ctx.beginPath();
          ctx.arc(bx + boxW - 15, by + 15, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          drawText(ctx, '庄', bx + boxW - 15, by + 16, {
            size: 12,
            color: '#111111',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}  已下 ${Number(p.paid ?? 0)}`, bx + 8, by + 44, {
          size: 14,
          color: '#ffe066',
          maxWidth: boxW - 16,
        });
        let tag = String(p.act ?? '');
        if (!p.folded && !over) {
          tag = (p.seen ? '已看牌 ' : '闷牌 ') + tag;
        }
        drawText(ctx, tag, bx + 8, by + 68, {
          size: 13,
          color: 'rgba(255,255,255,0.88)',
          maxWidth: boxW - 16,
        });
        ctx.restore();

        const cards = (p.cards as number[]) ?? [];

        for (let j = 0; j < 3; j++) {
          const rx0 = x0 + j * (sw + gap);
          const ry0 = cardY;
          const de = easeOutCubic((now - animRef.current.dealMs - (j * n + k) * 45) / 260);
          ctx.save();
          if (de < 1) {
            ctx.translate((cx - (rx0 + sw / 2)) * (1 - de), (cy - (ry0 + sh / 2)) * (1 - de));
          } else if (j < cards.length) {
            const fe = easeOutCubic((now - ((animRef.current.reveal[s] ?? -100000) + j * 90)) / 220);
            const sx = Math.max(fe, 0.04);
            if (sx < 1) {
              const cardCx = rx0 + sw / 2;
              ctx.translate(cardCx * (1 - sx), 0);
              ctx.scale(sx, 1);
            }
          }
          if (j < cards.length) {
            const c = Number(cards[j]);
            const rk = zjhRank(c);
            const su = zjhSuit(c) as SuitIndex;
            drawPokerCard(ctx, {
              x: rx0,
              y: ry0,
              w: sw,
              h: sh,
              rankLabel: ZJH_RANK_TXT[rk],
              rankNum: rk,
              suit: su,
              isRed: su === 1 || su === 3,
            });
          } else {
            drawCardBack(ctx, rx0, ry0, sw, sh, 'crimson');
          }
          ctx.restore();
        }
        const hn = String(p.hand ?? '');
        if (hn) {
          const cardsCx = x0 + cardsW / 2;
          const hy = isMe ? cardY - 8 : cardY + sh + 15;
          drawText(ctx, hn, cardsCx, hy, { size: 15, color: '#ffe066', align: 'center', bold: true });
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
    if (!me || !Object.keys(me).length || me.folded || state.over) return out;
    const mine = Number(state.current_seat ?? -1) === mySeat;
    if (picking && mine) {
      const targets = (me.targets as number[]) ?? [];
      for (const t of targets) {
        const seat = Number(t);
        out.push({
          label: `和 ${nm(names, seat)} 比`,
          onClick: () => {
            setPicking(false);
            Net.sendAction({ type: 'compare', target: seat });
          },
        });
      }
      out.push({ label: '取消', onClick: () => setPicking(false) });
    } else {
      if (!me.seen) {
        out.push({ label: '看牌', onClick: () => Net.sendAction({ type: 'look' }) });
      }
      if (mine) {
        if (me.need_allin) {
          out.push({ label: '孤注一掷', onClick: () => Net.sendAction({ type: 'allin' }) });
        } else {
          out.push({ label: `跟注 ${Number(me.cost ?? 0)}`, onClick: () => Net.sendAction({ type: 'call' }) });
          if (me.can_raise) {
            out.push({
              label: `加注 ${Number(me.raise_cost ?? 0)}`,
              onClick: () => Net.sendAction({ type: 'raise' }),
            });
          }
          if (me.can_compare) {
            out.push({ label: '比牌', onClick: () => setPicking(true) });
          }
        }
      }
      out.push({
        label: '弃牌',
        onClick: () => {
          setPicking(false);
          Net.sendAction({ type: 'fold' });
        },
      });
    }
    return out;
  }, [state, mySeat, picking, names]);

  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  return (
    <div className="relative w-full h-full select-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {callout && (
        <div className="pointer-events-none absolute top-3 inset-x-0 flex justify-center z-20 px-4">
          <div
            className={`px-4 py-1.5 rounded-full font-bold text-sm shadow-lg border backdrop-blur-sm ${
              callout.kind === 'bomb'
                ? 'bg-amber-900/90 text-[#ffe066] border-[#ffe066]'
                : callout.kind === 'danger'
                  ? 'bg-red-900/90 text-red-100 border-red-400'
                  : 'bg-black/80 text-[#ffe066] border-[#d9a521]/60'
            }`}
          >
            {callout.text}
          </div>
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
