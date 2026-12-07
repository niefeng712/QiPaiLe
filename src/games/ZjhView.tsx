import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { ZJH_RANK_TXT, zjhRank, zjhSuit } from '../shared/games/zhajinhua/ZjhLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { type ChipFlight, drawCenterResultBox, drawFlyingChips, drawLacqueredSeatBox, drawStackedCasinoChips } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable, getOvalTableGeom } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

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
  const dealer = Number(s.dealer ?? -1);
  const provDealer = Number(s.provisional_dealer ?? -1);
  const robMult = Number(s.rob_mult ?? 1);
  const bankerTxt =
    dealer >= 0
      ? ` ｜ 庄家 ${nm(names, dealer)}${robMult > 1 ? `(×${robMult})` : ''}`
      : provDealer >= 0
        ? ` ｜ 暂庄 ${nm(names, provDealer)}(×${robMult})`
        : '';
  const head = `${prog}底注 ${Number(s.base ?? 10)} ｜ 当前注 ${Number(s.stake ?? 10)} ｜ 底池 ${Number(s.pot ?? 0)}${bankerTxt}`;
  if (s.over) return `${head} ｜ 整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${head} ｜ 请点「继续下一手」 ｜ ${ev}`;
  const ph = String(s.phase ?? 'play');
  const cur = Number(s.current_seat ?? -1);
  const tip = cur === seat ? '轮到你' : `等待 ${nm(names, cur)}…`;
  if (ph === 'rob') return `${head} ｜ 抢庄阶段 ｜ ${tip} ｜ ${ev}`;
  if (ph === 'counter_rob') return `${head} ｜ 反抢庄中 ｜ ${tip} ｜ ${ev}`;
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
    handSeen: number;
    dealMs: number;
    reveal: Record<number, number>;
    until: number;
  }>({ handSeen: -1, dealMs: -100000, reveal: {}, until: 0 });
  const chipTrackRef = useRef<{
    handSeen: number;
    paid: Record<number, number>;
    counterOut: Record<number, number>;
    seedSeq: number;
    flights: Array<{ seat: number; amount: number; startMs: number; duration: number; seed: number }>;
  }>({ handSeen: -1, paid: {}, counterOut: {}, seedSeq: 1, flights: [] });

  useEffect(() => {
    const now = performance.now();
    const mh = Number(state.match_hand ?? 1);
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];

    let dropped = false;
    for (const p of ps) {
      const s = Number(p.seat);
      if (Number(p.paid ?? 0) < (chipTrackRef.current.paid[s] ?? 0)) {
        dropped = true;
        break;
      }
    }
    if (mh !== animRef.current.handSeen || dropped) {
      animRef.current.handSeen = mh;
      animRef.current.dealMs = now;
      animRef.current.reveal = {};
      animRef.current.until = Math.max(animRef.current.until, now + 1200);
    }
    if (mh !== chipTrackRef.current.handSeen || dropped) {
      chipTrackRef.current.handSeen = mh;
      chipTrackRef.current.paid = {};
      chipTrackRef.current.counterOut = {};
    }

    for (const p of ps) {
      const key = Number(p.seat);
      const cards = (p.cards as number[]) ?? [];
      if (cards.length > 0 && !(key in animRef.current.reveal)) {
        animRef.current.reveal[key] = now;
        animRef.current.until = Math.max(animRef.current.until, now + 520);
      }

      const paidNow = Number(p.paid ?? 0);
      const prevPaid = chipTrackRef.current.paid[key] ?? 0;
      if (paidNow > prevPaid) {
        chipTrackRef.current.flights.push({
          seat: key,
          amount: paidNow - prevPaid,
          startMs: now + (chipTrackRef.current.flights.length % 4) * 35,
          duration: 460,
          seed: chipTrackRef.current.seedSeq++,
        });
        animRef.current.until = Math.max(animRef.current.until, now + 780);
      }
      chipTrackRef.current.paid[key] = paidNow;

      const cDelta = Number(p.counter_delta ?? 0);
      const cout = cDelta < 0 ? -cDelta : 0;
      const prevCout = chipTrackRef.current.counterOut[key] ?? 0;
      if (cout > prevCout) {
        chipTrackRef.current.flights.push({
          seat: key,
          amount: cout - prevCout,
          startMs: now,
          duration: 480,
          seed: chipTrackRef.current.seedSeq++,
        });
        animRef.current.until = Math.max(animRef.current.until, now + 780);
      }
      chipTrackRef.current.counterOut[key] = cout;
    }

    chipTrackRef.current.flights = chipTrackRef.current.flights.filter((f) => now - f.startMs < 950);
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

  const { canvasRef, viewport } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = ps.length;
      if (!n) return false;
      let mi = 0;
      for (let k = 0; k < n; k++) {
        if (Number(ps[k].seat) === mySeat) mi = k;
      }

      const g = getOvalTableGeom(w, h);
      const { cx, cy, rx, ry, padX, topY, oppBoxW, oppBoxH, meBoxW, meBoxH, meSw, meSh, meDockH, dockY, midY, upperY, lowerY } = g;
      const oppSw = Math.max(36, Math.min(48, w * 0.041, h * 0.105));
      const oppSh = oppSw * 1.4;
      const oppGap = 4;
      const oppCardsW = 3 * oppSw + 2 * oppGap;
      const oppTotalW = oppBoxW + 8 + oppCardsW;
      const meGap = 6;
      const meCardsW = 3 * meSw + 2 * meGap;

      // Realistic layered crimson casino poker table (unified large oval across all player counts)
      drawRealisticTable(ctx, w, h, 'casino_crimson', { cx, cy, rx, ry });

      const cur = Number(state.current_seat ?? -1);
      const dealerSeat = Number(state.dealer ?? -1);
      const provDealer = Number(state.provisional_dealer ?? -1);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];
      const over = Boolean(state.over || state.sub_over);

      const potVal = Number(state.pot ?? 0);
      if (!over) {
        ctx.save();
        roundRectPath(ctx, cx - 134, cy - 36, 268, 76, 14);
        ctx.fillStyle = 'rgba(18, 6, 12, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (potVal > 0) {
          drawStackedCasinoChips(ctx, cx - 92, cy + 4, potVal, { radius: 14 });
        }
        drawText(ctx, `底池 ${potVal}`, potVal > 0 ? cx + 18 : cx, cy - 8, {
          size: 27,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });
        drawText(ctx, `当前注 ${Number(state.stake ?? 10)}（看牌后翻倍）`, potVal > 0 ? cx + 18 : cx, cy + 22, {
          size: 14,
          color: '#bae6fd',
          align: 'center',
          bold: true,
        });
        ctx.restore();
      } else {
        const sideSpan = n >= 3 ? padX + oppTotalW + 24 : 72;
        const maxResW = Math.min(470, Math.max(280, w - sideSpan * 2));
        const maxResH = Math.max(96, (ry - 20) * 2);
        const dealerPart = dealerSeat >= 0 ? ` · 庄 ${nm(names, dealerSeat)}` : '';
        const resTitle = `${state.over ? '整场结算' : '本手结算'} · 底池 ${potVal}${dealerPart}`;
        const rows = ps.map((p) => {
          const s = Number(p.seat);
          const d = Number(p.delta ?? 0);
          const hn = String(p.hand ?? '');
          const isWin = winners.includes(s);
          const prefix = isWin ? '🏆' : s === dealerSeat ? '👑' : '';
          const tag = p.folded ? (hn ? `${hn}·弃` : '弃牌') : hn || '亮牌';
          const dTxt = d > 0 ? `+${d}` : String(d);
          return {
            text: `${prefix}${nm(names, s)}(${tag}) ${dTxt}`,
            color: isWin ? '#ffe066' : d > 0 ? '#7cfc9a' : d < 0 ? '#ff9e9e' : '#7dd3fc',
          };
        });
        drawCenterResultBox(ctx, {
          cx,
          cy,
          maxW: maxResW,
          maxH: maxResH,
          title: resTitle,
          rows,
        });
      }

      const slotsForCount = (cnt: number): Array<'top' | 'left-mid' | 'right-mid' | 'left-lower' | 'left-upper' | 'right-upper' | 'right-lower'> => {
        if (cnt <= 2) return ['top'];
        if (cnt === 3) return ['left-mid', 'right-mid'];
        if (cnt === 4) return ['left-mid', 'top', 'right-mid'];
        if (cnt === 5) return ['left-lower', 'left-upper', 'right-upper', 'right-lower'];
        return ['left-lower', 'left-upper', 'top', 'right-upper', 'right-lower'];
      };
      const oppSlots = slotsForCount(n);

      const seatOrigins: Record<number, { x: number; y: number }> = {};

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

        const isActive = s === cur && !over;
        const isWin = over && winners.includes(s);
        const isBanker = s === dealerSeat && dealerSeat >= 0;
        const isProv = s === provDealer && provDealer >= 0 && dealerSeat < 0;
        seatOrigins[s] = { x: bx + boxW / 2, y: by + boxH / 2 };

        ctx.save();
        drawLacqueredSeatBox(ctx, bx, by, boxW, boxH, {
          active: isActive,
          isSelf: isMe,
          dimmed: Boolean(p.folded),
          isDealer: isBanker,
          isProvisionalDealer: isProv,
          radius: 12,
        });
        if (isWin) {
          roundRectPath(ctx, bx, by, boxW, boxH, 12);
          ctx.strokeStyle = '#7cfc9a';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const avR = isMe ? 23 : 20;
        const avCx = bx + 12 + avR;
        const avCy = by + boxH / 2;
        drawCartoonAvatar(ctx, avCx, avCy, avR, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
          isSelf: isMe,
          winner: isWin,
          dimmed: Boolean(p.folded),
          badge: isBanker ? '庄' : isProv ? '暂' : undefined,
        });

        const tx = avCx + avR + 10;
        const maxTw = Math.max(40, bx + boxW - tx - 8);
        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), tx, by + 23, {
          size: 14,
          color: '#ffffff',
          bold: true,
          maxWidth: maxTw,
        });
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)} 已下${Number(p.paid ?? 0)}`, tx, by + 46, {
          size: 13,
          color: '#ffe066',
          bold: true,
          maxWidth: maxTw,
        });
        let tag = String(p.act ?? '');
        if (!p.folded && !over) {
          tag = (p.seen ? '已看牌 ' : '闷牌 ') + tag;
        }
        drawText(ctx, tag, tx, by + 69, {
          size: 12.5,
          color: 'rgba(255,255,255,0.88)',
          maxWidth: maxTw,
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
      const flights: ChipFlight[] = chipTrackRef.current.flights.map((f) => {
        const orig = seatOrigins[f.seat] ?? { x: cx, y: cy + 80 };
        return {
          fromX: orig.x,
          fromY: orig.y,
          toX: cx - 64,
          toY: cy + 4,
          amount: f.amount,
          startMs: f.startMs,
          duration: f.duration,
          seed: f.seed,
        };
      });
      const chipsFlying = drawFlyingChips(ctx, flights, now);
      return chipsFlying || now < animRef.current.until;
    },
    [state, mySeat, names],
    { minW: 960, minH: 560 },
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
    const ph = String(state.phase ?? 'play');
    const mine = Number(state.current_seat ?? -1) === mySeat;
    if (ph === 'rob' || ph === 'counter_rob') {
      if (!me.seen) {
        out.push({ label: '看牌', onClick: () => Net.sendAction({ type: 'look' }) });
      }
      if (me.can_rob) {
        const robOpts = (me.rob_opts as number[]) ?? [0, 1, 2, 3];
        for (const m of robOpts) {
          out.push({
            label: m === 0 ? '不抢' : `抢庄 ×${m}`,
            highlight: m === 3,
            onClick: () => Net.sendAction({ type: 'rob', mult: m }),
          });
        }
      } else if (me.can_counter_rob) {
        const nextMult = Number(me.counter_next_mult ?? 4);
        const fee = Number(me.counter_fee ?? 20);
        out.push({ label: '不反抢', onClick: () => Net.sendAction({ type: 'counter_rob', yes: false }) });
        out.push({
          label: `⚡ 反抢庄 ×${nextMult}（赔${fee}）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'counter_rob', yes: true }),
        });
      }
      return out;
    }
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
  const playerCount = ((state.players as Array<unknown>) ?? []).length;
  const hasTopCenterSeat = playerCount === 2 || playerCount === 4 || playerCount === 6;

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <ScaledOverlay viewport={viewport}>
        {callout && (
          <div
            className={
              hasTopCenterSeat
                ? 'pointer-events-none absolute top-3 right-3 z-20 max-w-[330px]'
                : 'pointer-events-none absolute top-3 inset-x-0 flex justify-center z-20 px-4'
            }
          >
            <div
              className={`px-4 py-1.5 rounded-xl font-bold text-sm shadow-lg border ${
                callout.kind === 'danger'
                  ? 'bg-red-950/95 text-red-100 border-red-400'
                  : 'qpl-callout text-[#ffe066]'
              }`}
            >
              {callout.text}
            </div>
          </div>
        )}
        {ruleHint && !state.over && !state.sub_over && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[62px] flex justify-center px-3 z-10">
            <div className="px-3.5 py-1 rounded-lg bg-[#091830]/92 border border-[#ffe066]/35 text-[#ffe066] text-xs font-medium shadow">
              💡 {ruleHint}
            </div>
          </div>
        )}
        {actions.length > 0 && (
          <div className="absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-2.5 pointer-events-none">
            {actions.map((a, idx) => (
              <button
                key={idx}
                type="button"
                onClick={a.onClick}
                className={`pointer-events-auto whitespace-nowrap cursor-pointer tabular-nums rounded-xl font-bold ${
                  actions.length >= 4
                    ? 'min-w-[96px] h-11 px-4 text-base'
                    : 'min-w-[116px] h-12 px-5 text-lg'
                } ${
                  a.highlight ? 'qpl-btn-gold' : 'qpl-btn-emerald'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </ScaledOverlay>
    </div>
  );
};
