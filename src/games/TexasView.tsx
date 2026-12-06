import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { TX_RANK_TXT, txRank, txSuit } from '../shared/games/texas/TexasLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { type ChipFlight, drawFlyingChips, drawLacqueredSeatBox, drawStackedCasinoChips } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

const STREETS = ['翻牌前', '翻牌', '转牌', '河牌', '比牌'];

export function texasStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const ph = String(s.phase ?? 'play');
  const stIdx = Math.max(0, Math.min(4, Number(s.street ?? 0)));
  const street = ph === 'rob' ? '抢庄阶段' : ph === 'counter_rob' ? '反抢庄中' : STREETS[stIdx];
  const bl = (s.blinds as number[]) ?? [10, 20];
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
  const head = `${prog}${street} ｜ 盲注 ${Number(bl[0] ?? 10)}/${Number(bl[1] ?? 20)} ｜ 底池 ${Number(s.pot ?? 0)}${bankerTxt}`;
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
  const myCardsBoxRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const animRef = useRef<{
    boardLen: number;
    boardMs: Record<number, number>;
    handSeen: number;
    dealMs: number;
    reveal: Record<number, number>;
    until: number;
  }>({ boardLen: 0, boardMs: {}, handSeen: -1, dealMs: -100000, reveal: {}, until: 0 });
  const chipTrackRef = useRef<{
    handSeen: number;
    total: Record<number, number>;
    counterOut: Record<number, number>;
    seedSeq: number;
    flights: Array<{ seat: number; amount: number; startMs: number; duration: number; seed: number }>;
  }>({ handSeen: -1, total: {}, counterOut: {}, seedSeq: 1, flights: [] });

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
    const mh = Number(state.match_hand ?? 1);
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];
    let dropped = false;
    for (const p of ps) {
      const s = Number(p.seat);
      if (Number(p.total ?? 0) < (chipTrackRef.current.total[s] ?? 0)) {
        dropped = true;
        break;
      }
    }
    if (mh !== animRef.current.handSeen || dropped) {
      animRef.current.handSeen = mh;
      animRef.current.dealMs = now;
      animRef.current.reveal = {};
      animRef.current.until = Math.max(animRef.current.until, now + 900);
    }
    if (mh !== chipTrackRef.current.handSeen || dropped) {
      chipTrackRef.current.handSeen = mh;
      chipTrackRef.current.total = {};
      chipTrackRef.current.counterOut = {};
    }
    for (const p of ps) {
      const key = Number(p.seat);
      const cards = (p.cards as number[]) ?? [];
      if (cards.length > 0 && !(key in animRef.current.reveal)) {
        animRef.current.reveal[key] = now;
        animRef.current.until = Math.max(animRef.current.until, now + 450);
      }

      const totNow = Number(p.total ?? 0);
      const prevTot = chipTrackRef.current.total[key] ?? 0;
      if (totNow > prevTot) {
        chipTrackRef.current.flights.push({
          seat: key,
          amount: totNow - prevTot,
          startMs: now + (chipTrackRef.current.flights.length % 4) * 35,
          duration: 460,
          seed: chipTrackRef.current.seedSeq++,
        });
        animRef.current.until = Math.max(animRef.current.until, now + 780);
      }
      chipTrackRef.current.total[key] = totNow;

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

      const padX = Math.max(14, Math.round(w * 0.02));
      const topY = 12;
      const oppBoxW = Math.max(158, Math.min(204, Math.round(w * 0.172)));
      const oppBoxH = 84;
      const oppSw = Math.max(40, Math.min(52, w * 0.044, h * 0.11));
      const oppSh = oppSw * 1.4;
      const oppGap = 6;
      const oppCardsW = 2 * oppSw + oppGap;
      const oppTotalW = oppBoxW + 8 + oppCardsW;

      const meBoxW = Math.max(186, Math.min(218, Math.round(w * 0.195)));
      const meBoxH = 92;
      const meSw = Math.max(48, Math.min(74, w * 0.062, h * 0.132));
      const meSh = meSw * 1.4;
      const meGap = 8;
      const meCardsW = 2 * meSw + meGap;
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

      // Realistic layered casino emerald poker table
      drawRealisticTable(ctx, w, h, 'casino_green', { cx, cy, rx, ry });

      const sideSeatSpan = n >= 3 ? oppTotalW + padX + 46 : 40;
      const maxBoardW = Math.max(200, Math.min(w - sideSeatSpan * 2, rx * 1.72));
      const cw = Math.max(38, Math.min(w / 14, h * 0.135, 80, (maxBoardW - 36) / 5));
      const ch = cw * 1.4;
      const board = (state.board as number[]) ?? [];
      let best: number[] = [];
      for (const r0 of (state.results as Array<Record<string, unknown>>) ?? []) {
        if (Number(r0.seat) === mySeat) {
          best = (r0.best as number[]) ?? [];
        }
      }

      const gapB = Math.max(5, Math.min(10, cw * 0.11));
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
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 224, 130, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          roundRectPath(ctx, x + 3, y + 3, cw - 6, ch - 6, 4);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      const potVal = Number(state.pot ?? 0);
      ctx.save();
      roundRectPath(ctx, cx - 96, cy + ch / 2 + 2, 192, 32, 10);
      ctx.fillStyle = 'rgba(8, 22, 42, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (potVal > 0) {
        drawStackedCasinoChips(ctx, cx - 64, cy + ch / 2 + 19, potVal, { radius: 11, compact: true });
      }
      drawText(ctx, `底池 ${potVal}`, potVal > 0 ? cx + 12 : cx, cy + ch / 2 + 19, {
        size: 19,
        color: '#ffe066',
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
      ctx.restore();

      const slotsForCount = (cnt: number): Array<'top' | 'left-mid' | 'right-mid' | 'left-lower' | 'left-upper' | 'right-upper' | 'right-lower'> => {
        if (cnt <= 2) return ['top'];
        if (cnt === 3) return ['left-mid', 'right-mid'];
        if (cnt === 4) return ['left-mid', 'top', 'right-mid'];
        if (cnt === 5) return ['left-lower', 'left-upper', 'right-upper', 'right-lower'];
        return ['left-lower', 'left-upper', 'top', 'right-upper', 'right-lower'];
      };
      const oppSlots = slotsForCount(n);

      const cur = Number(state.current_seat ?? -1);
      const dealer = Number(state.dealer ?? -1);
      const provDealer = Number(state.provisional_dealer ?? -1);
      const handEnded = Boolean(state.over || state.sub_over);
      const winners = ((state.over ? state.winners : state.hand_winners ?? state.winners) as number[]) ?? [];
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

        let boxX = 0;
        let boxY = 0;
        let cardX0 = 0;
        let cardY = 0;
        let seatSide: 'bottom' | 'top' | 'left' | 'right' = 'bottom';

        if (isMe) {
          const totalW = boxW + 12 + cardsW;
          boxX = Math.round(cx - totalW / 2);
          boxY = Math.round(dockY + (meDockH - boxH) / 2);
          cardX0 = boxX + boxW + 12;
          cardY = Math.round(dockY + (meDockH - sh) / 2);
        } else {
          const slot = oppSlots[k - 1] ?? 'top';
          if (slot === 'top') {
            seatSide = 'top';
            boxX = Math.round(cx - oppTotalW / 2);
            boxY = topY;
            cardX0 = boxX + boxW + 8;
            cardY = Math.round(boxY + (boxH - sh) / 2);
          } else if (slot.startsWith('left')) {
            seatSide = 'left';
            boxX = padX;
            boxY = slot === 'left-mid' ? midY : slot === 'left-upper' ? upperY : lowerY;
            cardX0 = boxX + boxW + 8;
            cardY = Math.round(boxY + (boxH - sh) / 2);
          } else {
            seatSide = 'right';
            boxX = w - padX - boxW;
            boxY = slot === 'right-mid' ? midY : slot === 'right-upper' ? upperY : lowerY;
            cardX0 = boxX - 8 - cardsW;
            cardY = Math.round(boxY + (boxH - sh) / 2);
          }
        }

        const isActive = s === cur && !handEnded;
        const isWin = winners.includes(s) && handEnded;
        const isBanker = s === dealer && dealer >= 0;
        const isProv = s === provDealer && provDealer >= 0 && dealer < 0;
        seatOrigins[s] = { x: boxX + boxW / 2, y: boxY + boxH / 2 };

        ctx.save();
        drawLacqueredSeatBox(ctx, boxX, boxY, boxW, boxH, {
          active: isActive,
          isSelf: isMe,
          dimmed: Boolean(p.folded),
          isDealer: isBanker,
          isProvisionalDealer: isProv,
          radius: 12,
        });
        if (isWin) {
          roundRectPath(ctx, boxX, boxY, boxW, boxH, 12);
          ctx.strokeStyle = '#7cfc9a';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const avR = isMe ? 23 : 20;
        const avCx = boxX + 12 + avR;
        const avCy = boxY + boxH / 2;
        drawCartoonAvatar(ctx, avCx, avCy, avR, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
          isSelf: isMe,
          winner: isWin,
          dimmed: Boolean(p.folded),
          badge: isBanker ? '庄' : isProv ? '暂' : undefined,
        });

        const tx = avCx + avR + 10;
        const maxTw = Math.max(40, boxX + boxW - tx - 8);
        drawText(ctx, nm(names, s) + (s === mySeat ? '（你）' : ''), tx, boxY + 23, {
          size: 14,
          color: '#ffffff',
          bold: true,
          maxWidth: maxTw,
        });
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}`, tx, boxY + 46, {
          size: 14,
          color: '#ffe066',
          bold: true,
          maxWidth: maxTw,
        });
        const blindMode = Boolean(state.blind_mode);
        let act = p.folded ? '弃牌' : String(p.act ?? '');
        if (!p.folded && !handEnded && blindMode) {
          const blindTag = p.peeked ? '已看牌' : '闷牌';
          act = act ? `${blindTag} · ${act}` : blindTag;
        }
        drawText(ctx, act, tx, boxY + 69, {
          size: 12.5,
          color: !p.folded && !handEnded && blindMode && !p.peeked ? '#9ef0bf' : 'rgba(255,255,255,0.86)',
          maxWidth: maxTw,
        });

        const bet = Number(p.bet ?? 0);
        if (bet > 0) {
          let bpx = cx;
          let bpy = cy;
          if (seatSide === 'bottom') {
            bpx = Math.max(cx - rx + 42, Math.round(boxX + 36));
            bpy = Math.round(cy + ry - 18);
          } else if (seatSide === 'top') {
            bpx = cx - 18;
            bpy = Math.round(cy - ry + 16);
          } else if (seatSide === 'left') {
            bpx = cardX0 + cardsW + 20;
            bpy = boxY + boxH / 2;
          } else {
            bpx = cardX0 - 20;
            bpy = boxY + boxH / 2;
          }
          drawStackedCasinoChips(ctx, bpx, bpy + 1, bet, { radius: 11, compact: true });
          drawText(
            ctx,
            String(bet),
            seatSide === 'right' ? bpx - 15 : bpx + 15,
            bpy + 4,
            {
              size: 14,
              color: '#ffe066',
              bold: true,
              align: seatSide === 'right' ? 'right' : 'left',
            },
          );
        }

        if (!p.folded) {
          const cards = (p.cards as number[]) ?? [];
          if (isMe) {
            myCardsBoxRef.current = { x: cardX0, y: cardY, w: cardsW, h: sh };
          }
          for (let j = 0; j < 2; j++) {
            const x2 = cardX0 + j * (sw + gap);
            const de = easeOutCubic((now - (animRef.current.dealMs + k * 60 + j * 120)) / 220);
            const rev = j < cards.length ? easeOutCubic((now - ((animRef.current.reveal[s] ?? -100000) + j * 90)) / 200) : 1;
            const sx = Math.max(de < 1 ? de : rev, 0.04);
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
          if (isMe && blindMode && !p.peeked && !handEnded) {
            drawText(ctx, '闷牌中（点此看牌）', cardX0 + cardsW / 2, cardY - 8, {
              size: 13,
              color: '#ffe066',
              align: 'center',
              bold: true,
            });
          }
        }
        ctx.restore();
      }

      if (state.over || state.sub_over) {
        const resLines = ((state.results as Array<Record<string, unknown>>) ?? []).filter((r3) => Boolean(r3.hand));
        const startY = cy + ch / 2 + 44;
        if (resLines.length <= 3) {
          let ly = startY;
          for (const r3 of resLines) {
            const wonTxt = Number(r3.won ?? 0) > 0 ? `，赢 ${Number(r3.won)}` : '';
            drawText(ctx, `${nm(names, Number(r3.seat))}：${String(r3.hand)}${wonTxt}`, cx, ly, {
              size: 16,
              color: '#ffffff',
              align: 'center',
              bold: true,
              maxWidth: maxBoardW,
            });
            ly += 20;
          }
        } else {
          const colOffset = Math.min(130, maxBoardW * 0.28);
          for (let i = 0; i < resLines.length; i++) {
            const r3 = resLines[i];
            const wonTxt = Number(r3.won ?? 0) > 0 ? ` 赢${Number(r3.won)}` : '';
            const col = i % 2 === 0 ? cx - colOffset : cx + colOffset;
            const rowY = startY + Math.floor(i / 2) * 20;
            drawText(ctx, `${nm(names, Number(r3.seat))}:${String(r3.hand)}${wonTxt}`, col, rowY, {
              size: 14,
              color: '#ffffff',
              align: 'center',
              bold: true,
              maxWidth: colOffset * 1.9,
            });
          }
        }
      }
      const flights: ChipFlight[] = chipTrackRef.current.flights.map((f) => {
        const orig = seatOrigins[f.seat] ?? { x: cx, y: cy + 80 };
        return {
          fromX: orig.x,
          fromY: orig.y,
          toX: cx - 44,
          toY: cy + ch / 2 + 19,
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
    const canPeek = Boolean(state.can_peek);
    if (canPeek && !state.over) {
      out.push({ label: '看牌', highlight: true, onClick: () => Net.sendAction({ type: 'peek' }) });
    }
    const me = state.me as Record<string, unknown> | undefined;
    if (!me || !Object.keys(me).length || state.over || Number(state.current_seat ?? -1) !== mySeat) return out;
    if (me.can_rob) {
      const robOpts = (me.rob_opts as number[]) ?? [0, 1, 2];
      for (const m of robOpts) {
        out.push({
          label: m === 0 ? '不抢' : `抢庄 ×${m}`,
          highlight: m === 2,
          onClick: () => Net.sendAction({ type: 'rob', mult: m }),
        });
      }
      return out;
    }
    if (me.can_counter_rob) {
      const nextMult = Number(me.counter_next_mult ?? 3);
      const fee = Number(me.counter_fee ?? 40);
      out.push({ label: '不反抢', onClick: () => Net.sendAction({ type: 'counter_rob', yes: false }) });
      out.push({
        label: `⚡ 反抢庄 ×${nextMult}（赔${fee}）`,
        highlight: true,
        onClick: () => Net.sendAction({ type: 'counter_rob', yes: true }),
      });
      return out;
    }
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
  const blindHint = Boolean(state.blind_mode) && !Boolean(state.my_peeked) && mySeat >= 0 && Boolean(state.can_peek);
  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !state.can_peek) return;
    const box = myCardsBoxRef.current;
    if (!box) return;
    const { x: px, y: py } = toPoint(e);
    if (px >= box.x - 6 && px <= box.x + box.w + 6 && py >= box.y - 6 && py <= box.y + box.h + 6) {
      Net.sendAction({ type: 'peek' });
    }
  };

  const playerCount = ((state.players as Array<unknown>) ?? []).length;
  const hasTopCenterSeat = playerCount === 2 || playerCount === 4 || playerCount === 6;

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        className={`w-full h-full block ${state.can_peek ? 'cursor-pointer' : ''}`}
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
        {(myHandName || blindHint) && !state.over && !state.sub_over && (
          <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 max-w-[168px] truncate px-2.5 py-1 rounded-lg bg-[#091830]/92 border border-[#ffe066]/45 text-[#ffe066] text-xs sm:text-sm font-bold shadow">
            {myHandName ? `当前牌型：${myHandName}` : '闷牌中（点击「看牌」翻开底牌）'}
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
