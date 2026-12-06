import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { NN_RANK_TXT, nnRank, nnSuit } from '../shared/games/niuniu/NiuniuLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { type ChipFlight, drawFlyingChips, drawLacqueredSeatBox, drawStackedCasinoChips } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 5; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i)).replaceAll(`玩家${i + 1}`, nm(names, i));
  }
  return out;
}

const MODE_LABELS: Record<string, string> = {
  rob: '看牌抢庄',
  turn: '轮庄牛牛',
  tongbi: '通比牛牛',
};

const PHASE_LABELS: Record<string, string> = {
  rob: '抢庄中',
  counter_rob: '反抢庄中',
  bet: '看牌下注',
  show: '亮牌比牛',
  round_end: '本手结算',
  done: '整场结束',
};

export function niuniuStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const ev = fixNames(String(s.event ?? ''), names);
  const mh = Number(s.match_hand ?? 1);
  const mhs = Number(s.match_hands ?? 1);
  const prog = mhs > 1 ? `第${mh}/${mhs}手 ｜ ` : '';
  const cardCnt = Number(s.card_count ?? 5) === 3 ? 3 : 5;
  const modeTxt = `${cardCnt}张${MODE_LABELS[String(s.mode ?? 'rob')] ?? '牛牛'}`;
  const base = Number(s.base ?? 10);
  const dealer = Number(s.dealer ?? -1);
  const provDealer = Number(s.provisional_dealer ?? -1);
  const robMult = Number(s.rob_mult ?? 1);
  const bankerTxt =
    dealer >= 0
      ? ` ｜ 庄家 ${nm(names, dealer)}(×${robMult})`
      : provDealer >= 0
        ? ` ｜ 暂庄 ${nm(names, provDealer)}(×${robMult})`
        : '';
  const head = `${prog}${modeTxt} ｜ 底注 ${base}${bankerTxt}`;
  if (s.over) return `${head} ｜ 整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${head} ｜ 请点「继续下一手」 ｜ ${ev}`;
  const cur = Number(s.current_seat ?? -1);
  const phaseTxt = PHASE_LABELS[String(s.phase ?? 'rob')] ?? '';
  const me = (s.me as Record<string, unknown>) ?? {};
  const needMe = Boolean(me.can_rob || me.can_counter_rob || me.can_bet || me.can_show);
  const tip = needMe ? '请你操作' : cur >= 0 && cur !== seat ? `等待 ${nm(names, cur)}…` : phaseTxt;
  const mhName = String(s.my_hand ?? '');
  return `${head} ｜ ${tip}${mhName ? `（${mhName}）` : ''} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const NiuniuView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const myCardsBoxRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const animRef = useRef<{
    handSeen: number;
    dealMs: number;
    reveal: Record<number, number>;
    until: number;
  }>({ handSeen: -1, dealMs: -100000, reveal: {}, until: 0 });
  const chipTrackRef = useRef<{
    handSeen: number;
    bet: Record<number, number>;
    counterOut: Record<number, number>;
    seedSeq: number;
    flights: Array<{ seat: number; amount: number; startMs: number; duration: number; seed: number }>;
  }>({ handSeen: -1, bet: {}, counterOut: {}, seedSeq: 1, flights: [] });

  useEffect(() => {
    const now = performance.now();
    const mh = Number(state.match_hand ?? 1);
    const rd = Number(state.round ?? 0) * 100 + mh;
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];
    const targetCnt = Number(state.card_count ?? 5) === 3 ? 3 : 5;
    const dealSpanMs = Math.max(950, targetCnt * Math.max(ps.length, 2) * 35 + 340);

    let dropped = false;
    for (const p of ps) {
      const s = Number(p.seat);
      if (Number(p.bet ?? 0) < (chipTrackRef.current.bet[s] ?? 0)) {
        dropped = true;
        break;
      }
    }

    if (rd !== animRef.current.handSeen || dropped) {
      animRef.current.handSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.reveal = {};
      animRef.current.until = Math.max(animRef.current.until, now + dealSpanMs);
    }
    if (rd !== chipTrackRef.current.handSeen || dropped) {
      chipTrackRef.current.handSeen = rd;
      chipTrackRef.current.bet = {};
      chipTrackRef.current.counterOut = {};
    }

    for (const p of ps) {
      const key = Number(p.seat);
      const cards = (p.cards as number[]) ?? [];
      const shownOrEnd = Boolean(p.shown || state.over || state.sub_over);
      const revKey = key + (shownOrEnd ? 1000 : 0);
      if (cards.length > 0 && !(revKey in animRef.current.reveal)) {
        animRef.current.reveal[revKey] = now;
        if (shownOrEnd) {
          animRef.current.until = Math.max(animRef.current.until, now + 260 + targetCnt * 65);
        }
      }

      const betNow = Number(p.bet ?? 0);
      const prevBet = chipTrackRef.current.bet[key] ?? 0;
      if (betNow > prevBet) {
        chipTrackRef.current.flights.push({
          seat: key,
          amount: betNow - prevBet,
          startMs: now + (chipTrackRef.current.flights.length % 4) * 35,
          duration: 460,
          seed: chipTrackRef.current.seedSeq++,
        });
        animRef.current.until = Math.max(animRef.current.until, now + 780);
      }
      chipTrackRef.current.bet[key] = betNow;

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
  }, [state]);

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

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      myCardsBoxRef.current = null;
      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = ps.length;
      if (!n) return false;
      let mi = 0;
      for (let k = 0; k < n; k++) {
        if (Number(ps[k].seat) === mySeat) mi = k;
      }

      const targetCnt = Number(state.card_count ?? 5) === 3 ? 3 : 5;
      const padX = Math.max(14, Math.round(w * 0.018));
      const topY = 12;
      const oppBoxW = Math.max(154, Math.min(194, Math.round(w * 0.165)));
      const oppBoxH = 84;
      const oppSw = targetCnt === 3
        ? Math.max(40, Math.min(50, w * 0.044, h * 0.108))
        : Math.max(36, Math.min(44, w * 0.039, h * 0.098));
      const oppSh = oppSw * 1.4;
      const oppStep = Math.round(oppSw * (targetCnt === 3 ? 0.72 : 0.56));
      const oppBullGap = targetCnt === 3 ? 10 : 8;
      const oppCardsMaxW = (targetCnt - 1) * oppStep + oppSw + oppBullGap;
      const oppTotalW = oppBoxW + 8 + oppCardsMaxW;

      const meBoxW = Math.max(186, Math.min(216, Math.round(w * 0.195)));
      const meBoxH = 92;
      const meSw = Math.max(48, Math.min(68, w * 0.058, h * 0.125));
      const meSh = meSw * 1.4;
      const meStep = Math.round(meSw * (targetCnt === 3 ? 1.02 : 0.86));
      const meBullGap = 14;
      const meDockH = Math.max(meBoxH, meSh);
      const dockY = h - 98 - meDockH;

      const hasTopCenter = n === 2 || n === 4 || n === 6;
      const bandTop = hasTopCenter ? topY + oppBoxH + 22 : topY + 14;
      const bandBottom = Math.max(bandTop + oppBoxH * 2 + 12, dockY - 18);
      const availH = bandBottom - bandTop;
      const sideMargin = Math.round(Math.max(6, (availH - oppBoxH * 2) * 0.16));
      const midY = Math.round((bandTop + bandBottom - oppBoxH) / 2);
      const upperY = bandTop + sideMargin;
      const lowerY = bandBottom - oppBoxH - sideMargin;

      const cx = w / 2;
      const cy = Math.round((bandTop + bandBottom) / 2);
      const sidePad = n >= 3 ? padX + oppBoxW + 22 : padX + 20;
      const rx = Math.max(120, Math.min(w * 0.37, w / 2 - sidePad));
      const ry = Math.max(74, Math.min((bandBottom - bandTop) * 0.44 - 16, h * 0.34));

      // Realistic layered crimson casino poker table matching ZjhView
      drawRealisticTable(ctx, w, h, 'casino_crimson', { cx, cy, rx, ry });

      // Center table plaque
      const modeKey = String(state.mode ?? 'rob');
      const modeTxt = `${targetCnt}张${MODE_LABELS[modeKey] ?? '牛牛'}`;
      const phaseKey = String(state.phase ?? 'rob');
      const phaseTxt = PHASE_LABELS[phaseKey] ?? '';
      const baseVal = Number(state.base ?? 10);
      const potVal = Number(state.pot ?? 0);
      const dealerSeat = Number(state.dealer ?? -1);
      const provDealer = Number(state.provisional_dealer ?? -1);
      const robMult = Number(state.rob_mult ?? 1);

      ctx.save();
      roundRectPath(ctx, cx - 142, cy - 38, 284, 80, 14);
      ctx.fillStyle = 'rgba(18, 6, 12, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (potVal > 0) {
        drawStackedCasinoChips(ctx, cx - 98, cy + 4, potVal, { radius: 13 });
      }
      const plaqueTitle = potVal > 0 ? `总押注 ${potVal}` : `${modeTxt} · 底注 ${baseVal}`;
      drawText(ctx, plaqueTitle, potVal > 0 ? cx + 18 : cx, cy - 10, {
        size: 24,
        color: '#ffe066',
        align: 'center',
        bold: true,
      });
      const subPlaque =
        dealerSeat >= 0
          ? `${modeTxt} ｜ 庄家 ${nm(names, dealerSeat)} ×${robMult} ｜ ${phaseTxt}`
          : provDealer >= 0
            ? `${modeTxt} ｜ 暂庄 ${nm(names, provDealer)} ×${robMult} ｜ ${phaseTxt}`
            : `${modeTxt} ｜ ${phaseTxt} ｜ 底注 ${baseVal}`;
      drawText(ctx, subPlaque, potVal > 0 ? cx + 18 : cx, cy + 22, {
        size: 13.5,
        color: 'rgba(255,255,255,0.88)',
        align: 'center',
        maxWidth: potVal > 0 ? 216 : 262,
      });
      ctx.restore();

      const slotsForCount = (
        cnt: number,
      ): Array<'top' | 'left-mid' | 'right-mid' | 'left-lower' | 'left-upper' | 'right-upper' | 'right-lower'> => {
        if (cnt <= 2) return ['top'];
        if (cnt === 3) return ['left-mid', 'right-mid'];
        if (cnt === 4) return ['left-mid', 'top', 'right-mid'];
        if (cnt === 5) return ['left-lower', 'left-upper', 'right-upper', 'right-lower'];
        return ['left-lower', 'left-upper', 'top', 'right-upper', 'right-lower'];
      };
      const oppSlots = slotsForCount(n);

      const cur = Number(state.current_seat ?? -1);
      const handEnded = Boolean(state.over || state.sub_over);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];
      const seatOrigins: Record<number, { x: number; y: number }> = {};

      for (let k = 0; k < n; k++) {
        const p = ps[(mi + k) % n];
        const s = Number(p.seat);
        const isMe = k === 0;
        const sw = isMe ? meSw : oppSw;
        const sh = isMe ? meSh : oppSh;
        const step = isMe ? meStep : oppStep;
        const bullGap = isMe ? meBullGap : oppBullGap;
        const boxW = isMe ? meBoxW : oppBoxW;
        const boxH = isMe ? meBoxH : oppBoxH;

        const cards = (p.cards as number[]) ?? [];
        const cardsCount = Number(p.cards_count ?? cards.length);
        const splitAt = Number(p.bull_split_at ?? 0);
        const hasBullSplit =
          splitAt > 0 && cards.length === targetCnt && (isMe || phaseKey === 'show' || handEnded);
        const activeCardsW =
          cardsCount <= 0
            ? 0
            : (cardsCount - 1) * step + sw + (hasBullSplit ? bullGap : 0);

        let bx = 0;
        let by = 0;
        let x0 = 0;
        let cardY = 0;
        let seatSide: 'bottom' | 'top' | 'left' | 'right' = 'bottom';

        if (isMe) {
          const layoutCardsW = Math.max(activeCardsW, (targetCnt - 1) * step + sw);
          const totalW = boxW + 14 + layoutCardsW;
          bx = Math.round(cx - totalW / 2);
          by = Math.round(dockY + (meDockH - boxH) / 2);
          x0 = bx + boxW + 14;
          cardY = Math.round(dockY + (meDockH - sh) / 2);
        } else {
          const slot = oppSlots[k - 1] ?? 'top';
          if (slot === 'top') {
            seatSide = 'top';
            bx = Math.round(cx - oppTotalW / 2);
            by = topY;
            x0 = bx + boxW + 8;
            cardY = Math.round(by + (boxH - sh) / 2);
          } else if (slot.startsWith('left')) {
            seatSide = 'left';
            bx = padX;
            by = slot === 'left-mid' ? midY : slot === 'left-upper' ? upperY : lowerY;
            x0 = bx + boxW + 8;
            cardY = Math.round(by + (boxH - sh) / 2);
          } else {
            seatSide = 'right';
            bx = w - padX - boxW;
            by = slot === 'right-mid' ? midY : slot === 'right-upper' ? upperY : lowerY;
            x0 = bx - 8 - activeCardsW;
            cardY = Math.round(by + (boxH - sh) / 2);
          }
        }

        const isPendingMe =
          isMe &&
          !handEnded &&
          Boolean(
            (state.me as Record<string, unknown> | undefined)?.can_rob ||
              (state.me as Record<string, unknown> | undefined)?.can_counter_rob ||
              (state.me as Record<string, unknown> | undefined)?.can_bet ||
              (state.me as Record<string, unknown> | undefined)?.can_show,
          );
        const isActive = (s === cur || isPendingMe) && !handEnded;
        const isWin = handEnded && winners.includes(s);
        const isBanker = s === dealerSeat && dealerSeat >= 0;
        const isProv = s === provDealer && provDealer >= 0 && dealerSeat < 0;
        seatOrigins[s] = { x: bx + boxW / 2, y: by + boxH / 2 };

        ctx.save();
        drawLacqueredSeatBox(ctx, bx, by, boxW, boxH, {
          active: isActive,
          isSelf: isMe,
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
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}`, tx, by + 46, {
          size: 13.5,
          color: '#ffe066',
          bold: true,
          maxWidth: maxTw,
        });

        let tag = String(p.act ?? '');
        let tagColor = 'rgba(255,255,255,0.88)';
        if (handEnded) {
          const d = Number(p.delta ?? 0);
          tag = d > 0 ? `本手 +${d}` : d < 0 ? `本手 ${d}` : '本手平局';
          tagColor = d > 0 ? '#7cfc9a' : d < 0 ? '#ff9999' : '#ffe066';
        } else if ((s === dealerSeat && dealerSeat >= 0) || (s === provDealer && provDealer >= 0)) {
          tagColor = '#ffe066';
        }
        drawText(ctx, tag, tx, by + 69, {
          size: 12.5,
          color: tagColor,
          bold: handEnded,
          maxWidth: maxTw,
        });

        // Stacked chips placed cleanly on the felt for placed bets
        const betVal = Number(p.bet ?? 0);
        if (betVal > 0 && s !== dealerSeat) {
          let bpx = cx;
          let bpy = cy;
          if (seatSide === 'bottom') {
            bpx = cx - 12;
            bpy = Math.round(cy + ry - 18);
          } else if (seatSide === 'top') {
            bpx = cx - 12;
            bpy = Math.round(cy - ry + 18);
          } else if (seatSide === 'left') {
            bpx = (cardsCount > 0 ? x0 + activeCardsW : bx + boxW) + 22;
            bpy = by + boxH / 2;
          } else {
            bpx = (cardsCount > 0 ? x0 : bx) - 22;
            bpy = by + boxH / 2;
          }
          drawStackedCasinoChips(ctx, bpx, bpy + 1, betVal, { radius: 11, compact: true });
          drawText(
            ctx,
            String(betVal),
            seatSide === 'right' ? bpx - 15 : bpx + 15,
            bpy + 4,
            {
              size: 13.5,
              color: '#ffe066',
              bold: true,
              align: seatSide === 'right' ? 'right' : 'left',
            },
          );
        }

        // Draw preview or full poker cards
        if (cardsCount > 0) {
          if (isMe) {
            myCardsBoxRef.current = { x: x0, y: cardY, w: activeCardsW, h: sh };
          }
          const shownOrEnd = Boolean(p.shown || handEnded);
          const revKey = s + (shownOrEnd ? 1000 : 0);
          for (let j = 0; j < cardsCount; j++) {
            const extraGap = hasBullSplit && j >= splitAt ? bullGap : 0;
            const rx0 = x0 + j * step + extraGap;
            const ry0 = cardY;

            const flightBase = animRef.current.dealMs + (j * n + k) * 35;
            const de = easeOutCubic((now - flightBase) / 240);

            ctx.save();
            if (de < 1) {
              ctx.translate((cx - (rx0 + sw / 2)) * (1 - de), (cy - (ry0 + sh / 2)) * (1 - de));
            } else if (j < cards.length) {
              const fe = easeOutCubic((now - ((animRef.current.reveal[revKey] ?? -100000) + j * 65)) / 200);
              const sx = Math.max(fe, 0.04);
              if (sx < 1) {
                const cardCx = rx0 + sw / 2;
                ctx.translate(cardCx * (1 - sx), 0);
                ctx.scale(sx, 1);
              }
            }

            if (j < cards.length) {
              const c = Number(cards[j]);
              const rk = nnRank(c);
              const su = nnSuit(c) as SuitIndex;
              drawPokerCard(ctx, {
                x: rx0,
                y: ry0,
                w: sw,
                h: sh,
                rankLabel: NN_RANK_TXT[rk],
                rankNum: rk,
                suit: su,
                isRed: su === 1 || su === 3,
                highlight: isWin || (Number(p.category ?? 0) >= 10 && shownOrEnd),
              });
            } else {
              drawCardBack(ctx, rx0, ry0, sw, sh, 'crimson');
            }
            ctx.restore();
          }

          const hn = String(p.hand ?? '');
          const mult = Number(p.hand_mult ?? 1);
          const cat = Number(p.category ?? 0);
          if (hn && (shownOrEnd || isMe)) {
            const badgeText = mult > 1 ? `${hn} ×${mult}` : hn;
            const cardsCx = x0 + activeCardsW / 2;
            const hy = isMe ? cardY - 10 : cardY + sh + 16;
            const badgeColor = cat >= 11 ? '#ff9f43' : cat === 10 ? '#ffe066' : cat >= 1 ? '#7cfc9a' : '#e2e8f0';
            drawText(ctx, badgeText, cardsCx, hy, {
              size: isMe ? 15.5 : 14,
              color: badgeColor,
              align: 'center',
              bold: true,
            });
          }
        }
        ctx.restore();
      }
      const flights: ChipFlight[] = chipTrackRef.current.flights.map((f) => {
        const orig = seatOrigins[f.seat] ?? { x: cx, y: cy + 80 };
        return {
          fromX: orig.x,
          fromY: orig.y,
          toX: cx - 54,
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
    { minW: 980, minH: 580 },
  );

  const canClickShow = Boolean(
    !state.over &&
      !state.sub_over &&
      (state.me as Record<string, unknown> | undefined)?.can_show,
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !canClickShow) return;
    const box = myCardsBoxRef.current;
    if (!box) return;
    const { x: px, y: py } = toPoint(e);
    if (px >= box.x - 8 && px <= box.x + box.w + 8 && py >= box.y - 8 && py <= box.y + box.h + 8) {
      Net.sendAction({ type: 'show' });
    }
  };

  const actions = useMemo(() => {
    const out: Array<{ label: string; highlight?: boolean; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const mh = Number(state.match_hand ?? 1);
        const mhs = Number(state.match_hands ?? 12);
        out.push({
          label: `继续下一手（第${mh + 1}/${mhs}手）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }

    const me = state.me as Record<string, unknown> | undefined;
    if (!me || !Object.keys(me).length || state.over) return out;

    if (me.can_rob) {
      const robOpts = (me.rob_opts as number[]) ?? [0, 1, 2, 3];
      for (const m of robOpts) {
        out.push({
          label: m === 0 ? '不抢' : `抢庄 ×${m}`,
          highlight: m === 3,
          onClick: () => Net.sendAction({ type: 'rob', mult: m }),
        });
      }
      return out;
    }

    if (me.can_counter_rob) {
      const nextMult = Number(me.counter_next_mult ?? 4);
      const fee = Number(me.counter_fee ?? 20);
      out.push({
        label: '不反抢',
        highlight: false,
        onClick: () => Net.sendAction({ type: 'counter_rob', yes: false }),
      });
      out.push({
        label: `⚡ 反抢庄 ×${nextMult}（赔${fee}）`,
        highlight: true,
        onClick: () => Net.sendAction({ type: 'counter_rob', yes: true }),
      });
      return out;
    }

    if (me.can_bet) {
      const betOpts = (me.bet_opts as number[]) ?? [1, 2, 3, 5];
      const base = Number(state.base ?? 10);
      for (const m of betOpts) {
        out.push({
          label: `${m}倍 (${base * m})`,
          highlight: m === betOpts[betOpts.length - 1] && m > 1,
          onClick: () => Net.sendAction({ type: 'bet', mult: m }),
        });
      }
      return out;
    }

    if (me.can_show) {
      const mhName = String(state.my_hand ?? '');
      out.push({
        label: mhName ? `亮牌（${mhName}）` : '亮牌',
        highlight: true,
        onClick: () => Net.sendAction({ type: 'show' }),
      });
    }

    return out;
  }, [state, mySeat]);

  const myHandName = String(state.my_hand ?? '');
  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);
  const playerCount = ((state.players as Array<unknown>) ?? []).length;
  const hasTopCenterSeat = playerCount === 2 || playerCount === 4 || playerCount === 6;

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        className={`w-full h-full block ${canClickShow ? 'cursor-pointer' : ''}`}
      />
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
        {myHandName && !state.over && !state.sub_over && (
          <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 max-w-[168px] truncate px-2.5 py-1 rounded-lg bg-[#091830]/92 border border-[#ffe066]/45 text-[#ffe066] text-xs sm:text-sm font-bold shadow">
            当前牌型：{myHandName}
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
                    : 'min-w-[112px] h-12 px-5 text-lg'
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
