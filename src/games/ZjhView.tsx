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
      const cx = w / 2;
      const cy = (h - 76) / 2;
      const rx = w * 0.37;
      const ry = (h - 76) * 0.31;

      // Crimson casino felt oval
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(40, rx), Math.max(40, ry), 0, 0, Math.PI * 2);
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

      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = ps.length;
      if (!n) return false;
      let mi = 0;
      for (let k = 0; k < n; k++) {
        if (Number(ps[k].seat) === mySeat) mi = k;
      }
      const cur = Number(state.current_seat ?? -1);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];
      const over = Boolean(state.over || state.sub_over);
      const cw = Math.max(44, Math.min(w / 14, h * 0.135, 76));

      for (let k = 0; k < n; k++) {
        const p = ps[(mi + k) % n];
        const s = Number(p.seat);
        const a = Math.PI / 2 + (Math.PI * 2 * k) / n;
        const sw = Math.min(cw * (s === mySeat ? 0.94 : 0.68), s === mySeat ? 70 : 52);
        const sh = sw * 1.4;
        const gap = s === mySeat ? 6 : 4;
        const cardsW = 3 * sw + 2 * gap;
        const sideBySide = k === 0 || Math.sin(a) < -0.55;

        const px = cx + Math.cos(a) * (rx + 12);
        const py = cy + Math.sin(a) * (ry + 10);
        let bx = px - 95;
        let by = py - 46;
        let x0 = px - cardsW / 2;
        let cardY = by + 92 + 6;

        if (k === 0) {
          const dockH = Math.max(92, sh);
          const dockY = h - 72 - dockH;
          const totalW = 190 + 12 + cardsW;
          bx = cx - totalW / 2;
          by = dockY + (dockH - 92) / 2;
          x0 = bx + 190 + 12;
          cardY = dockY + (dockH - sh) / 2;
        } else if (sideBySide) {
          const totalW = 190 + 10 + cardsW;
          bx = Math.max(12, Math.min(w - totalW - 12, px - totalW / 2));
          by = Math.max(10, py - 46);
          x0 = bx + 190 + 10;
          cardY = by + (92 - sh) / 2;
        } else {
          bx = Math.max(12, Math.min(w - 202, bx));
          by = Math.max(10, Math.min(h - 190, by));
          x0 = bx + (190 - cardsW) / 2;
          cardY = by + 92 + 6;
        }

        let bg = 'rgba(0,0,0,0.55)';
        if (s === cur) bg = 'rgba(217, 166, 26, 0.85)';
        else if (over && winners.includes(s)) bg = 'rgba(26, 153, 51, 0.85)';
        else if (p.folded) bg = 'rgba(50, 50, 50, 0.78)';

        ctx.save();
        ctx.fillStyle = bg;
        ctx.fillRect(bx, by, 190, 92);
        ctx.strokeStyle = s === cur ? '#ffe066' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = s === cur ? 2 : 1;
        ctx.strokeRect(bx, by, 190, 92);

        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), bx + 8, by + 22, {
          size: 16,
          color: '#ffffff',
          bold: true,
          maxWidth: 152,
        });
        if (s === Number(state.dealer ?? -1)) {
          ctx.beginPath();
          ctx.arc(bx + 174, by + 15, 11, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          drawText(ctx, '庄', bx + 174, by + 16, {
            size: 13,
            color: '#111111',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}  已下 ${Number(p.paid ?? 0)}`, bx + 8, by + 46, {
          size: 15,
          color: '#ffe066',
          maxWidth: 174,
        });
        let tag = String(p.act ?? '');
        if (!p.folded && !over) {
          tag = (p.seen ? '已看牌 ' : '闷牌 ') + tag;
        }
        drawText(ctx, tag, bx + 8, by + 72, {
          size: 14,
          color: 'rgba(255,255,255,0.88)',
          maxWidth: 174,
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
          const hy = k === 0 ? cardY - 8 : cardY + sh + 16;
          drawText(ctx, hn, cardsCx, hy, { size: 16, color: '#ffe066', align: 'center', bold: true });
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
