import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { BJ_RANK_TXT, bjRank, bjSuit } from '../shared/games/blackjack/BjLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar, drawDealerAvatar } from './avatarCanvas';
import { type ChipFlight, drawCenterResultBox, drawDealerCrownBadge, drawFlyingChips, drawLacqueredSeatBox, drawStackedCasinoChips } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable, getBlackjackTableGeom } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function bjStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 5; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const mh = Number(s.match_hand ?? 1);
  const mhs = Number(s.match_hands ?? 1);
  const prog = mhs > 1 ? `第${mh}/${mhs}手 ｜ ` : '';
  if (s.over) return `${prog}整场结束 ｜ ${ev}`;
  if (s.sub_over) return `${prog}请点「继续下一手」 ｜ ${ev}`;
  const ph = String(s.phase ?? '');
  const cur = Number(s.current_seat ?? -1);
  if (ph === 'bet') {
    const me = (s.me as Record<string, unknown>) ?? {};
    return `${prog}${me.bet_opts ? '请选择下注金额' : '等其他人下注…'} ｜ ${ev}`;
  }
  const tip = cur === seat ? '轮到你：要牌还是停牌？' : `等待 ${nm(names, cur)}…`;
  return `${prog}${tip} ｜ ${ev}`;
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

export const BjView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const animRef = useRef<{ seen: Record<string, number>; cardMs: Record<string, number>; until: number }>({
    seen: {},
    cardMs: {},
    until: 0,
  });
  const chipTrackRef = useRef<{
    handSeen: number;
    bets: Record<number, number>;
    seedSeq: number;
    flights: Array<{ seat: number; amount: number; startMs: number; duration: number; seed: number }>;
  }>({ handSeen: -1, bets: {}, seedSeq: 1, flights: [] });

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
    let order = 0;
    const d = (state.dealer as number[]) ?? [];
    for (let i = 0; i < d.length; i++) {
      const key = `d:${i}`;
      if (animRef.current.seen[key] !== Number(d[i])) {
        animRef.current.seen[key] = Number(d[i]);
        animRef.current.cardMs[key] = now + order * 110;
        order += 1;
      }
    }
    const ps = (state.players as Array<Record<string, unknown>>) ?? [];
    const mh = Number(state.match_hand ?? 1);
    const betSumOf = (pObj: Record<string, unknown>) => {
      const hs = (pObj.hands as Array<Record<string, unknown>>) ?? [];
      if (hs.length > 0) return hs.reduce((acc, hObj) => acc + Number(hObj.bet ?? 0), 0);
      return pObj.has_bet ? Number(pObj.bet ?? 0) : 0;
    };
    let dropped = false;
    for (const p of ps) {
      const s = Number(p.seat);
      if (betSumOf(p) < (chipTrackRef.current.bets[s] ?? 0)) {
        dropped = true;
        break;
      }
    }
    if (mh !== chipTrackRef.current.handSeen || dropped) {
      chipTrackRef.current.handSeen = mh;
      chipTrackRef.current.bets = {};
    }

    for (const p of ps) {
      const seatKey = Number(p.seat);
      const hs = (p.hands as Array<Record<string, unknown>>) ?? [];
      for (let hk = 0; hk < hs.length; hk++) {
        const cards = (hs[hk].cards as number[]) ?? [];
        for (let i = 0; i < cards.length; i++) {
          const key2 = `${seatKey}:${hk}:${i}`;
          if (animRef.current.seen[key2] !== Number(cards[i])) {
            animRef.current.seen[key2] = Number(cards[i]);
            animRef.current.cardMs[key2] = now + order * 110;
            order += 1;
          }
        }
      }
      const bNow = betSumOf(p);
      const prevB = chipTrackRef.current.bets[seatKey] ?? 0;
      if (bNow > prevB) {
        chipTrackRef.current.flights.push({
          seat: seatKey,
          amount: bNow - prevB,
          startMs: now,
          duration: 440,
          seed: chipTrackRef.current.seedSeq++,
        });
        animRef.current.until = Math.max(animRef.current.until, now + 760);
      }
      chipTrackRef.current.bets[seatKey] = bNow;
    }
    chipTrackRef.current.flights = chipTrackRef.current.flights.filter((f) => now - f.startMs < 920);
    if (order > 0) {
      animRef.current.until = Math.max(animRef.current.until, now + 260 + order * 110);
    }
  }, [state]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number) => {
    if (c < 0) {
      drawCardBack(ctx, x, y, w, h, 'blue');
      return;
    }
    const rk = bjRank(c);
    const su = bjSuit(c) as SuitIndex;
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: BJ_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3,
    });
  };

  const { canvasRef, viewport } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      drawRealisticTable(ctx, w, h, 'blackjack');
      const g = getBlackjackTableGeom(w, h);

      const cw = g.dealerCardW;
      const ch = g.dealerCardH;
      const d = (state.dealer as number[]) ?? [];
      const dStep = cw * 0.78;
      const dx = g.cx - (Math.max(d.length - 1, 0) * dStep + cw) / 2;

      // Dealer header with cartoon croupier avatar and prominent crown plaque
      const dt = Number(state.dealer_total ?? 0);
      const dealerEnded = Boolean(state.over || state.sub_over);
      const dealerMood: 'normal' | 'happy' | 'sad' = dt > 21 ? 'sad' : dealerEnded && dt >= 20 ? 'happy' : 'normal';
      drawDealerAvatar(ctx, g.cx - 46, 24, 17, { active: !dealerEnded && Number(state.current_seat ?? -1) < 0, mood: dealerMood });
      drawDealerCrownBadge(ctx, g.cx - 20, 13, { label: '👑 庄家', align: 'left' });

      // Decorative card shoe beside dealer on wider tables
      if (w >= 560) {
        const shoeW = Math.max(40, Math.round(cw * 0.72));
        const shoeH = Math.max(54, Math.round(ch * 0.74));
        const shoeX = Math.min(w - shoeW - 22, g.cx + Math.max(150, cw * 2.4));
        const shoeY = g.dealerY + 4;
        ctx.save();
        roundRectPath(ctx, shoeX - 6, shoeY - 6, shoeW + 12, shoeH + 12, 8);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        drawCardBack(ctx, shoeX + 2, shoeY + 2, shoeW, shoeH, 'blue');
        drawCardBack(ctx, shoeX, shoeY, shoeW, shoeH, 'blue');
        ctx.restore();
      }

      const drawFlipped = (key: string, x: number, y: number, rw: number, rh: number, c: number) => {
        const fe = easeOutCubic((now - (animRef.current.cardMs[key] ?? -100000)) / 220);
        const sx = Math.max(fe, 0.04);
        ctx.save();
        if (sx < 1) {
          const cx = x + rw / 2;
          ctx.translate(cx * (1 - sx), 0);
          ctx.scale(sx, 1);
        }
        drawCard(ctx, x, y, rw, rh, c);
        ctx.restore();
      };

      for (let i = 0; i < d.length; i++) {
        drawFlipped(`d:${i}`, dx + i * dStep, g.dealerY, cw, ch, Number(d[i]));
      }
      if (d.length > 0) {
        let txt = dealerEnded ? `${dt} 点` : `明牌 ${dt} 点`;
        if (dt > 21) txt = `${dt} 点 爆牌`;
        const pillW = Math.max(96, txt.length * 14 + 28);
        const pillY = g.dealerY + ch + 7;
        ctx.save();
        roundRectPath(ctx, g.cx - pillW / 2, pillY, pillW, 25, 8);
        const pg = ctx.createLinearGradient(0, pillY, 0, pillY + 25);
        if (dt > 21) {
          pg.addColorStop(0, 'rgba(153, 27, 27, 0.94)');
          pg.addColorStop(1, 'rgba(92, 14, 14, 0.96)');
        } else {
          pg.addColorStop(0, 'rgba(16, 40, 74, 0.92)');
          pg.addColorStop(1, 'rgba(8, 22, 44, 0.95)');
        }
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.strokeStyle = dt > 21 ? '#fca5a5' : 'rgba(255, 224, 102, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        drawText(ctx, txt, g.cx, pillY + 13.5, {
          size: 13.5,
          color: dt > 21 ? '#fecaca' : '#ffe066',
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
        ctx.restore();
      }

      const ps = (state.players as Array<Record<string, unknown>>) ?? [];
      const n = Math.max(ps.length, 1);
      const seatGap = n >= 4 ? Math.max(12, Math.round(w * 0.015)) : 18;
      const bw = Math.min((w - 32 - seatGap * (n - 1)) / n, 280);
      const x0 = (w - (bw + seatGap) * n + seatGap) / 2;
      const cur = Number(state.current_seat ?? -1);
      const availCardH = Math.max(88, g.cardZoneBottom - g.cardZoneTop);
      const seatTargets: Record<number, { fromX: number; fromY: number; toX: number; toY: number }> = {};
      let minHandsTopY = g.cardZoneBottom - 80;

      for (let k = 0; k < ps.length; k++) {
        const p = ps[k];
        const s = Number(p.seat);
        const bx = x0 + k * (bw + seatGap);
        const seatCx = bx + bw / 2;
        const norm = n > 1 ? (2 * k) / (n - 1) - 1 : 0;
        const curveDip = n >= 3 ? Math.round((1 - norm * norm) * Math.min(14, h * 0.02)) : 0;

        const hs = (p.hands as Array<Record<string, unknown>>) ?? [];
        const isTurn = s === cur && !dealerEnded;
        const anyWon = hs.some((hObj) => {
          const r = String(hObj.result ?? '');
          return r === '赢' || r === '黑杰克';
        });
        const allLost = hs.length > 0 && hs.every((hObj) => {
          const r = String(hObj.result ?? '');
          return r === '输' || r === '爆牌';
        });

        // 1) Felt Betting Circle + Cards Zone (strictly bounded above rail)
        const zoneTop = g.cardZoneTop + Math.round(curveDip * 0.5);
        if (!hs.length) {
          const spotY = Math.round((zoneTop + g.cardZoneBottom) / 2);
          ctx.save();
          ctx.beginPath();
          ctx.arc(seatCx, spotY - 10, 27, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
          ctx.fill();
          ctx.strokeStyle = p.has_bet ? '#ffe066' : 'rgba(232, 189, 88, 0.52)';
          ctx.lineWidth = p.has_bet ? 2.4 : 1.6;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(seatCx, spotY - 10, 22, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 224, 102, 0.24)';
          ctx.lineWidth = 1;
          ctx.stroke();
          if (p.has_bet) {
            drawStackedCasinoChips(ctx, seatCx, spotY - 7, Number(p.bet ?? 0), { radius: 15 });
            drawText(ctx, `已下注 ${Number(p.bet ?? 0)}`, seatCx, spotY + 29, {
              size: 13.5,
              color: '#ffe066',
              align: 'center',
              bold: true,
            });
          } else {
            drawText(ctx, 'BET', seatCx, spotY - 9, {
              size: 12,
              color: 'rgba(255, 224, 128, 0.58)',
              align: 'center',
              baseline: 'middle',
              bold: true,
            });
            drawText(ctx, '下注中…', seatCx, spotY + 29, {
              size: 13.5,
              color: 'rgba(255,255,255,0.8)',
              align: 'center',
            });
          }
          ctx.restore();
        } else {
          const cols = hs.length >= 2 ? 2 : 1;
          const rows = Math.ceil(hs.length / cols);
          const colPad = 6;
          const colW = (bw - 8 - (cols - 1) * colPad) / cols;
          const rowH = Math.max(70, (availCardH - curveDip * 0.5) / rows);
          const scw =
            hs.length === 1
              ? Math.max(38, Math.min(cw * 0.94, (availCardH - 36) / 1.4, (colW - 12) / 1.9))
              : Math.max(26, Math.min(cw * 0.72, (colW - 8) / 1.85, (rowH - 24) / 1.4));
          const sch = scw * 1.4;
          const handsBlockH = rows * (sch + 24);
          const handsStartY = Math.max(zoneTop, g.cardZoneBottom - handsBlockH);
          minHandsTopY = Math.min(minHandsTopY, handsStartY);

          for (let hk = 0; hk < hs.length; hk++) {
            const col = hk % cols;
            const row = Math.floor(hk / cols);
            const hx0 = bx + 4 + col * (colW + colPad);
            const hy0 = handsStartY + row * (sch + 24);
            const hObj = hs[hk];
            const cards = (hObj.cards as number[]) ?? [];
            const pStep = cards.length > 1 ? Math.min(scw * 0.72, (colW - 8 - scw) / (cards.length - 1)) : 0;
            const rowCardsW = scw + Math.max(0, cards.length - 1) * pStep;
            const cardsX = hx0 + Math.max(2, (colW - rowCardsW) / 2);

            if (hObj.active) {
              ctx.save();
              roundRectPath(ctx, hx0, hy0 - 3, colW, sch + 24, 8);
              ctx.fillStyle = 'rgba(255, 224, 102, 0.14)';
              ctx.fill();
              ctx.strokeStyle = '#ffe066';
              ctx.lineWidth = 1.8;
              ctx.stroke();
              ctx.restore();
            }

            for (let i = 0; i < cards.length; i++) {
              drawFlipped(`${s}:${hk}:${i}`, cardsX + i * pStep, hy0, scw, sch, Number(cards[i]));
            }
            const soft = hObj.soft && Number(hObj.total ?? 0) < 21 ? '软' : '';
            let tt = `${soft}${Number(hObj.total ?? 0)}点 · ${Number(hObj.bet ?? 0)}`;
            if (hObj.doubled) tt += '×2';
            const res = String(hObj.result ?? '');
            if (res) tt += ' ' + res;
            let colTxt = '#ffffff';
            if (res === '赢' || res === '黑杰克') colTxt = '#7cfc9a';
            else if (res === '输' || res === '爆牌') colTxt = '#ff8a80';
            else if (res === '投降') colTxt = '#ffd54f';

            drawText(ctx, tt, hx0 + colW / 2, hy0 + sch + 14, {
              size: hs.length >= 2 ? 11.5 : 13.5,
              color: colTxt,
              align: 'center',
              maxWidth: colW - 4,
              bold: true,
            });
          }
        }

        // 2) Compact Rail-Mounted Player Seat Plaque with Cartoon Character Avatar
        const railY = g.railTop + Math.round(curveDip * 0.25);
        const railH = g.railHeight;
        ctx.save();
        drawLacqueredSeatBox(ctx, bx, railY, bw, railH, {
          active: isTurn,
          isSelf: s === mySeat,
          dimmed: allLost && dealerEnded,
          radius: 11,
        });
        if (anyWon && dealerEnded) {
          roundRectPath(ctx, bx, railY, bw, railH, 11);
          ctx.strokeStyle = '#7cfc9a';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const avR = Math.min(20, (railH - 12) / 2);
        const avCx = bx + 10 + avR;
        const avCy = railY + railH / 2;
        drawCartoonAvatar(ctx, avCx, avCy, avR, avatarSeedForSeat(s, nm(names, s)), {
          active: isTurn,
          isSelf: s === mySeat,
          winner: anyWon && dealerEnded,
          dimmed: allLost && dealerEnded,
          badge: s === mySeat ? '你' : undefined,
        });

        const tx = avCx + avR + 10;
        const maxTw = Math.max(40, bx + bw - tx - 8);
        drawText(ctx, nm(names, s), tx, railY + Math.round(railH * 0.36), {
          size: 14,
          color: '#ffffff',
          bold: true,
          maxWidth: maxTw,
        });
        drawText(ctx, `筹码 ${Number(p.chips ?? 0)}`, tx, railY + Math.round(railH * 0.74), {
          size: 13.5,
          color: '#ffe066',
          bold: true,
          maxWidth: maxTw,
        });
        seatTargets[s] = {
          fromX: seatCx,
          fromY: railY + railH / 2,
          toX: seatCx,
          toY: Math.round((zoneTop + g.cardZoneBottom) / 2) - 7,
        };
        ctx.restore();
      }
      if (dealerEnded && ps.length > 0) {
        const resTopY = g.dealerY + ch + 38;
        const availH = Math.max(76, minHandsTopY - 8 - resTopY);
        const rows = ps.map((p) => {
          const s = Number(p.seat);
          const hs = (p.hands as Array<Record<string, unknown>>) ?? [];
          const net = hs.reduce((sum, hObj) => sum + (Number(hObj.payout ?? 0) - Number(hObj.bet ?? 0)), 0);
          const resList = hs.map((hObj) => String(hObj.result ?? '')).filter(Boolean);
          const resTxt = resList.length > 0 ? resList.join('/') : '结算';
          const netTxt = net > 0 ? `+${net}` : String(net);
          return {
            text: `${net > 0 ? '🏆 ' : ''}${nm(names, s)}(${resTxt}) ${netTxt}`,
            color: net > 0 ? '#ffe066' : net < 0 ? '#ff9e9e' : '#7dd3fc',
          };
        });
        const dealerStatus = dt > 21 ? `${dt}点爆牌` : `${dt}点`;
        drawCenterResultBox(ctx, {
          cx: g.cx,
          topY: resTopY,
          maxW: Math.min(540, w - 48),
          maxH: availH,
          title: `${state.over ? '整场结算' : '本手结算'} · 庄家 ${dealerStatus}`,
          rows,
          maxCols: 3,
        });
      }

      const flights: ChipFlight[] = chipTrackRef.current.flights.map((f) => {
        const tgt = seatTargets[f.seat] ?? { fromX: g.cx, fromY: g.railTop + 20, toX: g.cx, toY: g.cardZoneBottom - 36 };
        return {
          fromX: tgt.fromX,
          fromY: tgt.fromY,
          toX: tgt.toX,
          toY: tgt.toY,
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
    { minW: 920, minH: 540 },
  );

  const actions = useMemo(() => {
    const out: Array<{ label: string; highlight?: boolean; disabled?: boolean; title?: string; onClick: () => void }> = [];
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
    if (!me || !Object.keys(me).length || state.over) return out;
    if (Array.isArray(me.bet_opts)) {
      for (const b of me.bet_opts as number[]) {
        const amt = Number(b);
        out.push({ label: `下注 ${amt}`, onClick: () => Net.sendAction({ type: 'bet', amount: amt }) });
      }
    } else {
      if (me.can_hit ?? true) out.push({ label: '要牌', onClick: () => Net.sendAction({ type: 'hit' }) });
      out.push({ label: '停牌', onClick: () => Net.sendAction({ type: 'stand' }) });
      if (me.can_double) out.push({ label: '加倍', onClick: () => Net.sendAction({ type: 'double' }) });
      out.push({
        label: '分牌',
        highlight: Boolean(me.can_split),
        disabled: !me.can_split,
        title: me.can_split
          ? '将两张相同点数牌拆成两手'
          : me.split_by_rank
            ? '仅限头两张牌面相同（如8+8/Q+Q）且筹码足够时分牌'
            : '头两张点数相同（含10/J/Q/K）且筹码足够时可分牌',
        onClick: () => Net.sendAction({ type: 'split' }),
      });
      if (me.can_surrender) {
        out.push({ label: '投降', onClick: () => Net.sendAction({ type: 'surrender' }) });
      }
    }
    return out;
  }, [state, mySeat]);

  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <ScaledOverlay viewport={viewport}>
        {callout && (
          <div className="pointer-events-none absolute top-3 right-3 z-20 max-w-[320px]">
            <div
              className={`px-3.5 py-1.5 rounded-xl font-bold text-sm shadow-lg border ${
                callout.kind === 'danger'
                  ? 'bg-red-950/95 text-red-100 border-red-400'
                  : callout.kind === 'bomb'
                    ? 'qpl-callout text-[#ffe066]'
                    : 'qpl-callout text-[#ffe066]'
              }`}
            >
              {callout.text}
            </div>
          </div>
        )}
        {ruleHint && !state.over && !state.sub_over && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[62px] flex justify-center px-3 z-10">
            <div className="px-3.5 py-0.5 rounded-lg bg-[#091830]/92 border border-[#ffe066]/35 text-[#ffe066] text-xs font-medium shadow-md">
              💡 {ruleHint}
            </div>
          </div>
        )}
        {actions.length > 0 && (
          <div className="absolute inset-x-0 bottom-2.5 flex flex-wrap items-center justify-center gap-2.5 px-3 pointer-events-none">
            {actions.map((a, idx) => (
              <button
                key={idx}
                type="button"
                disabled={a.disabled}
                title={a.title}
                onClick={a.onClick}
                className={`pointer-events-auto ${
                  actions.length >= 4 ? 'min-w-[88px] h-11 px-4 text-base' : 'min-w-[104px] h-11 px-5 text-lg'
                } rounded-xl font-bold tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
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
