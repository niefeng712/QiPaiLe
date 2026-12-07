import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  cardRank,
  cardSuit,
  choosePattern,
  type DdzPattern,
  evaluate,
  followCandidates,
  leadOptions,
  rankText,
} from '../shared/games/doudizhu/DdzRules';
import type { RoomData } from '../shared/types';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawCenterResultBox, drawDealerCrownBadge, drawLacqueredSeatBox } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 3; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  return out;
}

export function doudizhuStatusText(
  s: Record<string, unknown>,
  seat: number,
  names: string[],
): string {
  const n = Number(s.n ?? 3);
  let ev = String(s.event ?? '');
  for (let i = n - 1; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const cur = Number(s.current_seat ?? -1);
  const ph = String(s.phase ?? '');
  const mine = cur === seat && seat >= 0;

  const ml = Number(s.match_len ?? 1);
  const mr = Number(s.match_round ?? 1);
  const prog = ml > 1 ? `第${mr}/${ml}盘 ｜ ` : '';

  if (s.over) {
    const scs = ((ml > 1 ? s.match_scores : s.scores) as number[]) ?? [];
    const my = seat >= 0 && seat < scs.length ? Number(scs[seat]) : 0;
    const res = my > 0 ? '你赢了整局！' : my < 0 ? '你输了整局。' : '整局平分。';
    const sign = my >= 0 ? `+${my}` : String(my);
    return `${prog}${res} 本场累计 ${sign} 分 ｜ ${ev}`;
  }
  if (s.sub_over) {
    const scs = (s.scores as number[]) ?? [];
    const ms = (s.match_scores as number[]) ?? scs;
    const my = seat >= 0 && seat < scs.length ? Number(scs[seat]) : 0;
    const tot = seat >= 0 && seat < ms.length ? Number(ms[seat]) : my;
    const sign = my >= 0 ? `+${my}` : String(my);
    const tsign = tot >= 0 ? `+${tot}` : String(tot);
    return `${prog}本盘 ${sign} 分（累计 ${tsign} 分）｜ 请点「继续下一盘」 ｜ ${ev}`;
  }
  if (ph === 'ming') {
    const w1 = mine ? '要不要明牌开始？明牌后大家都能看到你的牌，倍数×5' : `等待 ${nm(names, cur)} 选择是否明牌…`;
    return `${w1} ｜ ${ev}`;
  }
  if (ph === 'bid') {
    if (String(s.bid_mode ?? 'score') === 'rob') {
      const w2 = mine
        ? Number(s.rob_caller ?? -1) === -1
          ? '轮到你：叫地主？'
          : '轮到你：抢地主？'
        : `等待 ${nm(names, cur)}…`;
      return `${w2} ｜ 当前倍数 ×${Number(s.mult ?? 1)} ｜ ${ev}`;
    }
    const w3 = mine ? '轮到你叫地主' : `等待 ${nm(names, cur)} 叫地主…`;
    return `${w3} ｜ 当前最高：${Number(s.bid_best ?? 0)}分 ｜ ${ev}`;
  }
  if (ph === 'counter_rob') {
    const prov = Number(s.provisional_landlord ?? -1);
    const fee = Number(s.counter_fee ?? 3);
    const wCr = mine
      ? `轮到你表态反抢地主：赔${fee}分给 ${nm(names, prov)} 且倍数×4！`
      : `等待 ${nm(names, cur)} 选择是否反抢地主…`;
    return `${wCr} ｜ 当前倍数 ×${Number(s.mult ?? 1)} ｜ ${ev}`;
  }
  if (ph === 'lming') {
    const w4 = mine ? '你当地主了，要不要明牌？倍数×2' : '等待地主选择是否明牌…';
    return `${w4} ｜ ${ev}`;
  }
  if (ph === 'double') {
    const w5 = mine ? '选择是否加倍' : `等待 ${nm(names, cur)} 选择加倍…`;
    return `${w5} ｜ 你的倍数 ×${Number(s.my_mult ?? 1)} ｜ ${ev}`;
  }
  const lz = Number(s.laizi ?? 0) > 0 ? ` 癞子:${rankText(Number(s.laizi))}` : '';
  const tip = mine
    ? s.lead
      ? '轮到你出牌'
      : '轮到你：管上或不出'
    : `等待 ${nm(names, cur)} 出牌…`;
  return `${prog}地主:${nm(names, Number(s.landlord ?? -1))} 底分${Number(s.bid_best ?? 0)} 你的倍数×${Number(s.my_mult ?? 1)}${lz} ｜ ${tip} ｜ ${ev}`;
}

interface CardHit {
  c: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PokerViewProps {
  state: Record<string, unknown>;
  room: RoomData;
  mySeat: number;
  names: string[];
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const DoudizhuView: React.FC<PokerViewProps> = ({ state, room, mySeat, names }) => {
  const hand = useMemo(() => ((state.my_hand as number[]) ?? []), [state.my_hand]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const prevHandLenRef = useRef(0);
  const hitsRef = useRef<CardHit[]>([]);
  const hintRef = useRef<{ key: string; idx: number; list: number[][] }>({ key: '', idx: 0, list: [] });
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const animRef = useRef<{
    roundSeen: number;
    dealMs: number;
    tSig: string[];
    tFly: Record<number, number>;
    until: number;
  }>({ roundSeen: -1, dealMs: -100000, tSig: [], tFly: {}, until: 0 });

  useEffect(() => {
    const co = state.callout as { seq?: number; kind?: string; text?: string } | null | undefined;
    if (co && typeof co.seq === 'number' && co.seq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = co.seq;
      setCallout({ kind: String(co.kind ?? 'info'), text: String(co.text ?? '') });
      const tid = window.setTimeout(() => setCallout(null), 3200);
      return () => window.clearTimeout(tid);
    }
    if (!co) {
      setCallout(null);
    }
    return undefined;
  }, [state.callout]);

  useEffect(() => {
    const oldN = prevHandLenRef.current;
    prevHandLenRef.current = hand.length;
    if (hand.length !== oldN) {
      setSelected(new Set());
    } else {
      setSelected((prev) => {
        const next = new Set<number>();
        for (const c of prev) {
          if (hand.includes(c)) next.add(c);
        }
        return next;
      });
    }
    const now = performance.now();
    const tb = (state.table as Array<Record<string, unknown>>) ?? [];
    for (let i = 0; i < tb.length; i++) {
      const sig = JSON.stringify(tb[i]);
      if (animRef.current.tSig[i] !== sig) {
        animRef.current.tSig[i] = sig;
        if (String(tb[i]?.kind ?? '') === 'play') {
          animRef.current.tFly[i] = now;
          animRef.current.until = Math.max(animRef.current.until, now + 360);
        }
      }
    }
    const rd = Number(state.match_round ?? 1) * 100 + Number(state.round ?? 0);
    if (rd !== animRef.current.roundSeen || hand.length > oldN + 2) {
      animRef.current.roundSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 320 + hand.length * 22);
    }
  }, [state, hand]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, isSel = false) => {
    const lz = Number(state.laizi ?? 0);
    const rk = cardRank(c);
    const su = cardSuit(c) as SuitIndex;
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: rankText(rk),
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3 || rk === 17,
      isJoker: rk >= 16,
      jokerKind: rk === 17 ? 'big' : rk === 16 ? 'small' : undefined,
      isLaizi: lz > 0 && rk === lz,
      selected: isSel,
    });
  };

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'card_felt');
      const n = Number(state.n ?? 3);
      const me = mySeat >= 0 ? mySeat : 0;
      const counts = (state.counts as number[]) ?? [];
      const table = (state.table as Array<Record<string, unknown>>) ?? [];
      const cur = Number(state.current_seat ?? -1);
      const ch = Math.max(72, Math.min(h * 0.19, w * 0.115, 134));
      const cw = ch / 1.4;
      const sw = cw * 0.72;
      const sh = ch * 0.72;

      const scoreOf = (i: number) => Number(room.scores[String(i)] ?? 0);
      const roleOf = (s: number) => {
        const ll = Number(state.landlord ?? -1);
        if (ll >= 0) return s === ll ? '【地主】' : '【农民】';
        const prov = Number(state.provisional_landlord ?? -1);
        if (prov >= 0 && s === prov) return '【暂地主】';
        return '';
      };
      const badgesOf = (s: number) => {
        const parts: string[] = [];
        const shown = (state.shown as boolean[]) ?? [];
        if (shown[s]) parts.push('明牌');
        const doubles = (state.doubles as number[]) ?? [];
        if (doubles[s] === 2) parts.push('加倍');
        else if (doubles[s] === 4) parts.push('超级加倍');
        const says = (state.says as string[]) ?? [];
        if (says[s] && !parts.includes(says[s])) parts.push(says[s]);
        return parts.join(' ');
      };
      const visibleHand = (s: number): number[] => {
        const rev = (state.reveal as number[][]) ?? [];
        if (rev[s] && rev[s].length > 0) return rev[s];
        const op = (state.open as number[][]) ?? [];
        if (op[s]) return op[s];
        return [];
      };

      const drawRow = (cards: number[], ax: number, ay: number, rw: number, rh: number, maxw: number, fromRight: boolean) => {
        if (!cards.length) return;
        let step = rw * 0.70;
        if (cards.length > 1 && step * (cards.length - 1) + rw > maxw) {
          step = Math.max((maxw - rw) / (cards.length - 1), 10);
        }
        const tw = step * (cards.length - 1) + rw;
        const x = fromRight ? ax - tw : ax;
        for (let i = 0; i < cards.length; i++) {
          drawCard(ctx, x + i * step, ay, rw, rh, Number(cards[i]));
        }
      };

      const drawTableEntry = (entry: Record<string, unknown> | undefined, ax: number, ay: number, fromRight: boolean, rw: number, rh: number) => {
        if (!entry) return;
        const kind = String(entry.kind ?? '');
        if (kind === 'pass') {
          drawText(ctx, '不出', fromRight ? ax - 16 : ax, ay + rh * 0.55, {
            size: 28,
            color: '#ffe066',
            align: fromRight ? 'right' : 'left',
            bold: true,
          });
          return;
        }
        if (kind !== 'play') return;
        const cards = (entry.cards as number[]) ?? [];
        if (!cards.length) return;
        const maxw = w * 0.46;
        let step = rw * 0.70;
        if (cards.length > 1 && step * (cards.length - 1) + rw > maxw) {
          step = (maxw - rw) / (cards.length - 1);
        }
        const tw = step * (cards.length - 1) + rw;
        const x = fromRight ? ax - tw : ax;
        drawRow(cards, ax, ay, rw, rh, maxw, fromRight);
        if (entry.desc) {
          drawText(ctx, String(entry.desc), x, ay - 6, { size: 17, color: '#ffe066', bold: true });
        }
      };

      const flyOffset = (seat: number, dx: number, dy: number): [number, number] => {
        const e = easeOutCubic((now - (animRef.current.tFly[seat] ?? -100000)) / 280);
        return [dx * 170 * (1 - e), dy * 170 * (1 - e)];
      };

      // Bottom cards (地主底牌)
      const bottom = (state.bottom as number[]) ?? [];
      const bc = Number(state.bottom_count ?? 3);
      const lz = Number(state.laizi ?? 0);
      const bstep =
        n === 4
          ? bc <= 3
            ? sw * 0.85
            : bc <= 5
              ? sw * 0.52
              : sw * 0.4
          : bc <= 3
            ? sw + 8
            : sw * 0.62;
      const bw = bstep * (bc - 1) + sw;
      const lzW = n === 4 ? sw * 1.32 : sw * 1.5;
      const lzGap = n === 4 ? 10 : 18;
      const lzSpan = lz > 0 ? lzGap + lzW : 0;
      const topGap = 16;
      const centerMinX = 248;
      const centerMaxX = w - 248;
      const topBoxW =
        n === 4
          ? Math.max(198, Math.min(310, centerMaxX - centerMinX - (bw + lzSpan + topGap)))
          : 0;
      let bx = w / 2 - bw / 2;
      if (n === 4) {
        const idealTopW = Math.min(310, Math.max(198, (centerMaxX - centerMinX) * 0.5));
        const usedTopW = Math.min(topBoxW, idealTopW);
        const totalSpan = bw + lzSpan + topGap + usedTopW;
        bx = Math.max(centerMinX, Math.round((w - totalSpan) / 2));
      }
      const bx0Tray = bx - 8;
      ctx.save();
      roundRectPath(ctx, bx0Tray, 6, bw + 16, sh + 8, 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < bc; i++) {
        const rx = bx + i * bstep;
        if (i < bottom.length) {
          drawCard(ctx, rx, 10, sw, sh, Number(bottom[i]));
        } else {
          drawCardBack(ctx, rx, 10, sw, sh, 'blue');
        }
      }
      if (lz > 0) {
        const lx = bx + bw + lzGap;
        ctx.save();
        roundRectPath(ctx, lx, 10, lzW, sh, 7);
        const lg = ctx.createLinearGradient(lx, 10, lx, 10 + sh);
        lg.addColorStop(0, '#ffe885');
        lg.addColorStop(1, '#e6a817');
        ctx.fillStyle = lg;
        ctx.fill();
        ctx.strokeStyle = '#9c640c';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        drawText(ctx, '癞子', lx + lzW * 0.5, 10 + sh * 0.34, {
          size: Math.max(12, sw * 0.28),
          color: '#5c3300',
          align: 'center',
          bold: true,
        });
        drawText(ctx, rankText(lz), lx + lzW * 0.5, 10 + sh * 0.78, {
          size: Math.max(18, sw * 0.44),
          color: '#990000',
          align: 'center',
          bold: true,
        });
        ctx.restore();
      }

      const landlordSeat = Number(state.landlord ?? -1);
      const provLandlord = Number(state.provisional_landlord ?? -1);

      const drawPlayerBox = (s: number, px: number, py: number) => {
        const isActive = s === cur && !state.over && !state.sub_over;
        const isLandlord = s === landlordSeat && landlordSeat >= 0;
        const isProv = s === provLandlord && provLandlord >= 0 && landlordSeat < 0;
        ctx.save();
        drawLacqueredSeatBox(ctx, px, py, 224, 136, {
          active: isActive,
          isSelf: s === mySeat,
          isDealer: isLandlord,
          isProvisionalDealer: isProv,
          dealerLabel: isProv ? '⚔ 暂地主' : '👑 地主',
          radius: 12,
        });

        drawCartoonAvatar(ctx, px + 29, py + 28, 19, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
          badge: isLandlord ? '地主' : isProv ? '暂' : undefined,
        });

        drawText(ctx, nm(names, s) + roleOf(s), px + 56, py + 31, {
          size: 16.5,
          color: '#fff',
          bold: true,
          maxWidth: 160,
        });
        const cnt = Number(counts[s] ?? 0);
        drawCardBack(ctx, px + 12, py + 54, 34, 48, 'blue');
        drawText(ctx, `${cnt} 张`, px + 54, py + 86, {
          size: 24,
          color: cnt <= 2 ? '#ff6b6b' : '#ffffff',
          bold: true,
        });
        if (!state.over && !state.sub_over && cnt > 0 && cnt <= 2) {
          ctx.save();
          roundRectPath(ctx, px + 132, py + 54, 82, 26, 6);
          ctx.fillStyle = cnt === 1 ? '#b91c1c' : '#b45309';
          ctx.fill();
          ctx.strokeStyle = cnt === 1 ? '#fca5a5' : '#fde68a';
          ctx.lineWidth = 1;
          ctx.stroke();
          drawText(ctx, cnt === 1 ? '🚨 报单!' : '⚠️ 剩2张', px + 173, py + 72, {
            size: 13,
            color: '#ffffff',
            align: 'center',
            bold: true,
          });
          ctx.restore();
        }
        drawText(ctx, `总分 ${scoreOf(s)}  ${badgesOf(s)}`, px + 12, py + 124, {
          size: 15.5,
          color: 'rgba(255,255,255,0.9)',
          maxWidth: 202,
        });
        ctx.restore();
      };

      const right = (me + 1) % n;
      const left = (me + n - 1) % n;
      drawPlayerBox(left, 14, 14);
      drawPlayerBox(right, w - 238, 14);

      const midY = 162;
      if (left < table.length) {
        const [fx, fy] = flyOffset(left, -1, 0);
        drawTableEntry(table[left], 24 + fx, midY + fy, false, sw, sh);
      }
      if (right < table.length) {
        const [fx, fy] = flyOffset(right, 1, 0);
        drawTableEntry(table[right], w - 24 + fx, midY + fy, true, sw, sh);
      }
      const lh = visibleHand(left);
      if (lh.length) drawRow(lh, 24, midY + sh + 14, sw * 0.8, sh * 0.8, w * 0.42, false);
      const rh = visibleHand(right);
      if (rh.length) drawRow(rh, w - 24, midY + sh + 14, sw * 0.8, sh * 0.8, w * 0.42, true);

      if (n === 4) {
        const top = (me + 2) % 4;
        const tx = Math.round(bx + bw + lzSpan + topGap);
        const topW = Math.max(198, Math.min(310, centerMaxX - tx));
        const topY = 12;
        const topActive = top === cur && !state.over && !state.sub_over;
        const topLandlord = top === landlordSeat && landlordSeat >= 0;
        const topProv = top === provLandlord && provLandlord >= 0 && landlordSeat < 0;
        ctx.save();
        drawLacqueredSeatBox(ctx, tx, topY, topW, 62, {
          active: topActive,
          isSelf: top === mySeat,
          isDealer: topLandlord,
          isProvisionalDealer: topProv,
          dealerLabel: topProv ? '⚔ 暂地主' : '👑 地主',
          radius: 12,
        });
        drawCartoonAvatar(ctx, tx + 28, topY + 31, 18, avatarSeedForSeat(top, nm(names, top)), {
          active: topActive,
          badge: topLandlord ? '地主' : topProv ? '暂' : undefined,
        });
        drawText(ctx, nm(names, top) + roleOf(top), tx + 54, topY + 23, {
          size: 16.5,
          color: '#fff',
          bold: true,
          maxWidth: topW - 64,
        });
        const tcnt = Number(counts[top] ?? 0);
        const topAlert = !state.over && !state.sub_over && tcnt > 0 && tcnt <= 2 ? (tcnt === 1 ? ' 🚨报单' : ' ⚠️剩2张') : '';
        drawText(ctx, `${tcnt}张${topAlert}  总分${scoreOf(top)}  ${badgesOf(top)}`, tx + 54, topY + 47, {
          size: 15,
          color: tcnt <= 2 ? '#ff6b6b' : '#ffffff',
          maxWidth: topW - 64,
        });
        ctx.restore();

        const th = visibleHand(top);
        const topRowY = Math.max(sh + 22, topY + 68);
        if (th.length) drawRow(th, bx, topRowY, sw * 0.58, sh * 0.58, Math.max(180, tx + topW - bx), false);
        if (top < table.length) {
          const entry = table[top];
          const cards = (entry?.cards as number[]) ?? [];
          const tw = sw * 0.62 * Math.max(cards.length - 1, 0) + sw;
          const [fx, fy] = flyOffset(top, 0, -1);
          const topPlayY = topRowY + (th.length ? sh * 0.58 + 18 : 10);
          drawTableEntry(entry, (w - tw) / 2 + fx, topPlayY + fy, false, sw, sh);
        }
      }

      // My table cards
      const myTable = table[me];
      const myY = h - ch - 94 - sh - 22;
      if (myTable && String(myTable.kind ?? '') === 'play') {
        const mc = (myTable.cards as number[]) ?? [];
        const mw = Math.min(sw * 0.70 * Math.max(mc.length - 1, 0) + sw, w * 0.46);
        const [fx, fy] = flyOffset(me, 0, 1);
        drawTableEntry(myTable, (w - mw) / 2 + fx, myY + fy, false, sw, sh);
      } else if (myTable && String(myTable.kind ?? '') === 'pass') {
        drawText(ctx, '不出', w / 2, myY + sh * 0.6, {
          size: 30,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });
      }

      const myCount = me < counts.length ? Number(counts[me]) : hand.length;
      const myAlert = !state.over && !state.sub_over && myCount > 0 && myCount <= 2 ? (myCount === 1 ? ' 🚨报单' : ' ⚠️剩2张') : '';
      const meIsLandlord = me === landlordSeat && landlordSeat >= 0;
      const meIsProv = me === provLandlord && provLandlord >= 0 && landlordSeat < 0;
      const selfMaxW = Math.max(150, Math.round(w / 2 - 285));
      drawCartoonAvatar(ctx, 32, h - ch - 42, 16, avatarSeedForSeat(me, nm(names, me)), {
        active: cur === me && !state.over && !state.sub_over,
        isSelf: true,
        badge: meIsLandlord ? '地主' : meIsProv ? '暂' : undefined,
      });
      if (meIsLandlord || meIsProv) {
        drawDealerCrownBadge(ctx, 56, h - ch - 78, {
          label: meIsProv ? '⚔ 暂地主' : '👑 地主',
          provisional: meIsProv,
          align: 'left',
        });
      }
      drawText(ctx, `${nm(names, me)}${roleOf(me)}`, 56, h - ch - 44, {
        size: 16,
        color: cur === me ? '#ffe066' : '#ffffff',
        bold: true,
        maxWidth: selfMaxW,
      });
      drawText(ctx, `${myCount}张${myAlert}  总分${scoreOf(me)}  ${badgesOf(me)}`, 56, h - ch - 23, {
        size: 14.5,
        color: myCount <= 2 && !state.over && !state.sub_over ? '#ff8080' : '#d8e9de',
        bold: true,
        maxWidth: selfMaxW,
      });

      // Card counter (记牌器) placed neatly above the action bar level on right
      const played = (state.played as number[]) ?? [];
      if (state.counter_on && played.length >= 18 && Number(state.landlord ?? -1) >= 0) {
        const decks = Number(state.decks ?? 1);
        const mine: Record<number, number> = {};
        for (const c of hand) {
          const r = cardRank(Number(c));
          mine[r] = (mine[r] ?? 0) + 1;
        }
        const ranks = [17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3];
        const cw2 = Math.max(16, Math.min((w * 0.25) / 15, 24));
        const h2 = 48;
        const x0 = w - 12 - cw2 * 15;
        const y0 = h - ch - 138;
        ctx.save();
        drawLacqueredSeatBox(ctx, x0 - 6, y0 - 22, cw2 * 15 + 12, h2 + 26, { radius: 8 });
        drawText(ctx, '记牌器（未出且不在你手里）', x0, y0 - 5, {
          size: 11.5,
          color: '#ffe066',
        });
        for (let i = 0; i < 15; i++) {
          const r = ranks[i];
          const tot = r >= 16 ? decks : 4 * decks;
          const rest = Math.max(0, tot - Number(played[r] ?? 0) - (mine[r] ?? 0));
          const lab = r === 17 ? '大' : r === 16 ? '小' : rankText(r);
          const cx = x0 + i * cw2 + cw2 / 2;
          drawText(ctx, lab, cx, y0 + 15, { size: 12.5, color: 'rgba(255,255,255,0.85)', align: 'center' });
          drawText(ctx, String(rest), cx, y0 + 38, {
            size: 17,
            color: rest > 0 ? '#ffe066' : 'rgba(255,255,255,0.3)',
            align: 'center',
            bold: true,
          });
        }
        ctx.restore();
      }

      // My hand
      if (state.hand_hidden) {
        const hs = Math.min(cw * 0.78, (w - 28 - cw) / Math.max(myCount - 1, 1));
        const hx = (w - (hs * (myCount - 1) + cw)) / 2;
        for (let i = 0; i < myCount; i++) {
          drawCardBack(ctx, hx + i * hs, h - ch - 8, cw, ch, 'blue');
        }
        return now < animRef.current.until;
      }

      const cnt = hand.length;
      if (cnt > 0) {
        const spacing = Math.min(cw * 0.78, (w - 28 - cw) / Math.max(cnt - 1, 1));
        const total = spacing * (cnt - 1) + cw;
        const x0 = (w - total) / 2;
        const y0 = h - ch - 8;
        const hits: CardHit[] = [];
        for (let i = 0; i < cnt; i++) {
          const c = Number(hand[i]);
          const isSel = selected.has(c);
          const dealE = easeOutCubic((now - animRef.current.dealMs - i * 22) / 240);
          const dy = (1 - dealE) * 260;
          const x = x0 + i * spacing;
          const y = y0 - (isSel ? 20 : 0) + dy;
          drawCard(ctx, x, y, cw, ch, c, isSel);
          hits.push({ c, x, y: y0 - (isSel ? 20 : 0), w: cw, h: ch });
        }
        hitsRef.current = hits;
      }
      if (state.over || state.sub_over) {
        const sc = (state.scores as number[]) ?? [];
        const ms = (state.match_scores as number[]) ?? sc;
        const ml = Number(state.match_len ?? 1);
        const hw = (state.hand_winners as number[]) ?? (state.winners as number[]) ?? [];
        const landlordWon = landlordSeat >= 0 && hw.includes(landlordSeat);
        const springTag = state.spring ? ' · 春天!' : '';
        const resTitle = `${landlordWon ? '👑 地主获胜！' : '🌾 农民获胜！'}${springTag} · 倍数×${Number(state.mult ?? 1)}`;
        const rows = Array.from({ length: n }, (_, s) => {
          const d = Number(sc[s] ?? 0);
          const tot = Number(ms[s] ?? d);
          const dTxt = d > 0 ? `+${d}` : String(d);
          const totTxt = tot > 0 ? `+${tot}` : String(tot);
          const role = s === landlordSeat ? '地主' : '农民';
          return {
            text: `${hw.includes(s) ? '🏆 ' : ''}[${role}] ${nm(names, s)} ${dTxt}分${ml > 1 ? ` (累计${totTxt})` : ''}`,
            color: d > 0 ? '#ffe066' : d < 0 ? '#ff9e9e' : '#7dd3fc',
          };
        });
        const topLimit = n === 4 ? 148 : 96;
        const botLimit = state.sub_over ? Math.round(h * 0.58) - 56 : Math.round(h - ch - 26);
        const availH = Math.max(92, botLimit - topLimit);
        drawCenterResultBox(ctx, {
          cx: w / 2,
          cy: Math.round((topLimit + botLimit) / 2),
          maxW: Math.min(460, Math.max(320, w - 480)),
          maxH: availH,
          title: resTitle,
          rows,
          maxCols: n >= 4 ? 2 : 1,
        });
      }

      return now < animRef.current.until;
    },
    [state, room, mySeat, names, hand, selected],
    { minW: 960, minH: 560 },
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { x: px, y: py } = toPoint(e);
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const it = hits[i];
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
        setSelected((prev) => {
          const next = new Set(prev);
          if (next.has(it.c)) next.delete(it.c);
          else next.add(it.c);
          return next;
        });
        return;
      }
    }
  };

  const twoDecks = Number(state.decks ?? 1) === 2;
  const prevPattern = state.lead ? null : ((state.last_pattern as DdzPattern | null) ?? null);
  const lz = Number(state.laizi ?? 0);

  const playCards = useMemo(
    () => (cards: number[]) => {
      if (!cards.length) {
        Net.showToast('请先点选要出的牌');
        return;
      }
      if (!choosePattern(cards, lz, prevPattern, twoDecks)) {
        if (!evaluate(cards, lz, twoDecks).length) {
          Net.showToast('这不是有效的牌型');
        } else {
          Net.showToast('管不上上家的牌');
        }
        return;
      }
      Net.sendAction({ type: 'play', cards });
    },
    [lz, prevPattern, twoDecks],
  );

  const runHint = useMemo(
    () => () => {
      const hk = JSON.stringify(state.table ?? []) + ':' + hand.length;
      if (hintRef.current.key !== hk) {
        hintRef.current.key = hk;
        hintRef.current.idx = 0;
        hintRef.current.list = prevPattern
          ? followCandidates(hand, lz, prevPattern, twoDecks)
          : leadOptions(hand, lz, twoDecks);
      } else {
        hintRef.current.idx += 1;
      }
      if (!hintRef.current.list.length) {
        Net.showToast('没有能管上的牌，可以点「不出」');
        return;
      }
      const pick = hintRef.current.list[hintRef.current.idx % hintRef.current.list.length];
      setSelected(new Set(pick.map(Number)));
    },
    [state.table, hand, prevPattern, lz, twoDecks],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (state.over || mySeat < 0 || Number(state.current_seat ?? -1) !== mySeat) return;
      if (String(state.phase ?? '') !== 'play') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        playCards(hand.filter((c) => selected.has(Number(c))));
      } else if (e.key === 'p' || e.key === 'P') {
        if (!state.lead) {
          e.preventDefault();
          setSelected(new Set());
          Net.sendAction({ type: 'pass' });
        }
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        runHint();
      } else if (e.key === 'Escape') {
        setSelected(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.over, state.current_seat, state.phase, state.lead, mySeat, hand, selected, playCards, runHint]);

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (state.over || mySeat < 0 || Number(state.current_seat ?? -1) !== mySeat) return;
    if (String(state.phase ?? '') !== 'play') return;
    const picked = hand.filter((c) => selected.has(Number(c)));
    if (picked.length > 0) {
      playCards(picked);
      return;
    }
    const { x: px, y: py } = toPoint(e);
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const it = hits[i];
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
        playCards([it.c]);
        return;
      }
    }
    if (!state.lead) {
      setSelected(new Set());
      Net.sendAction({ type: 'pass' });
    }
  };

  const actions = useMemo(() => {
    const out: Array<{ label: string; disabled?: boolean; highlight?: boolean; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const mr = Number(state.match_round ?? 1);
        const ml = Number(state.match_len ?? 3);
        out.push({
          label: `继续下一盘（第${mr + 1}/${ml}盘）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }
    if (state.over || mySeat < 0 || Number(state.current_seat ?? -1) !== mySeat) return out;
    const ph = String(state.phase ?? '');
    if (ph === 'ming') {
      out.push({ label: '明牌开始 ×5', onClick: () => Net.sendAction({ type: 'ming', yes: true }) });
      out.push({ label: '不明牌', onClick: () => Net.sendAction({ type: 'ming', yes: false }) });
    } else if (ph === 'lming') {
      out.push({ label: '明牌 ×2', onClick: () => Net.sendAction({ type: 'ming', yes: true }) });
      out.push({ label: '不明牌', onClick: () => Net.sendAction({ type: 'ming', yes: false }) });
    } else if (ph === 'bid') {
      if (String(state.bid_mode ?? 'score') === 'rob') {
        if (Number(state.rob_caller ?? -1) === -1) {
          out.push({ label: '叫地主', onClick: () => Net.sendAction({ type: 'rob', yes: true }) });
          out.push({ label: '不叫', onClick: () => Net.sendAction({ type: 'rob', yes: false }) });
        } else {
          out.push({ label: '抢地主 ×2', onClick: () => Net.sendAction({ type: 'rob', yes: true }) });
          out.push({ label: '不抢', onClick: () => Net.sendAction({ type: 'rob', yes: false }) });
        }
      } else {
        const best = Number(state.bid_best ?? 0);
        out.push({ label: '不叫', onClick: () => Net.sendAction({ type: 'bid', score: 0 }) });
        for (let i = 1; i <= 3; i++) {
          const score = i;
          out.push({
            label: `${score}分`,
            disabled: score <= best,
            onClick: () => Net.sendAction({ type: 'bid', score }),
          });
        }
      }
    } else if (ph === 'counter_rob') {
      const fee = Number(state.counter_fee ?? 3);
      out.push({ label: '不反抢', onClick: () => Net.sendAction({ type: 'counter_rob', yes: false }) });
      out.push({
        label: `⚡ 反抢地主 ×4（赔${fee}分）`,
        highlight: true,
        onClick: () => Net.sendAction({ type: 'counter_rob', yes: true }),
      });
    } else if (ph === 'double') {
      out.push({ label: '不加倍', onClick: () => Net.sendAction({ type: 'double', x: 1 }) });
      out.push({ label: '加倍 ×2', onClick: () => Net.sendAction({ type: 'double', x: 2 }) });
      if (mySeat === Number(state.landlord ?? -1)) {
        out.push({ label: '超级加倍 ×4', onClick: () => Net.sendAction({ type: 'double', x: 4 }) });
      }
    } else if (ph === 'play') {
      out.push({
        label: '不出',
        disabled: Boolean(state.lead),
        onClick: () => {
          setSelected(new Set());
          Net.sendAction({ type: 'pass' });
        },
      });
      out.push({
        label: '重选',
        onClick: () => setSelected(new Set()),
      });
      out.push({
        label: '提示',
        onClick: runHint,
      });
      out.push({
        label: '出牌',
        onClick: () => playCards(hand.filter((c) => selected.has(Number(c)))),
      });
    }
    return out;
  }, [state, mySeat, hand, selected, playCards, runHint]);

  const dangerWarn = String(state.danger_warn ?? '');
  const showDanger =
    !state.over &&
    !state.sub_over &&
    String(state.phase ?? '') === 'play' &&
    mySeat >= 0 &&
    Number(state.current_seat ?? -1) === mySeat &&
    dangerWarn !== '';

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onContextMenu={onContextMenu}
        className="w-full h-full block cursor-pointer"
      />
      <ScaledOverlay viewport={viewport}>
        {callout && (
          <div
            className="absolute inset-x-0 flex justify-center pointer-events-none z-20"
            style={{ top: Number(state.n ?? 3) === 4 ? '14%' : '16%' }}
          >
            <div
              className={`px-5 py-2 rounded-xl font-extrabold text-base md:text-lg shadow-xl border ${
                callout.kind === 'bomb'
                  ? 'bg-red-950/95 border-[#ffe066] text-[#ffe066]'
                  : callout.kind === 'alert'
                  ? 'bg-amber-950/95 border-red-400 text-red-200'
                  : 'qpl-callout text-[#ffe066]'
              }`}
            >
              {fixNames(callout.text, names)}
            </div>
          </div>
        )}
        {showDanger && (
          <div
            className="absolute inset-x-0 flex justify-center pointer-events-none z-10"
            style={{ bottom: 'calc(min(19%, 134px) + 76px)' }}
          >
            <div className="max-w-[440px] px-4 py-1 rounded-lg bg-red-950/95 border border-red-400/75 text-red-100 text-xs md:text-sm font-bold shadow-lg truncate">
              {dangerWarn}
            </div>
          </div>
        )}
        {actions.length > 0 && (
          <div
            className="absolute inset-x-0 flex flex-wrap items-center justify-center gap-2.5 px-3 pointer-events-none"
            style={{ bottom: state.sub_over ? '42%' : 'calc(min(19%, 134px) + 26px)' }}
          >
            {actions.map((a, idx) => (
              <button
                key={idx}
                type="button"
                disabled={a.disabled}
                onClick={a.onClick}
                className={`pointer-events-auto ${
                  actions.length >= 4 ? 'min-w-[92px] h-11 px-4 text-base' : 'min-w-[112px] h-11 px-5 text-lg'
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
