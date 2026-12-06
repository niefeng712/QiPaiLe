import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  NUMS,
  SUIT_CH,
  countsOf,
  isPureOneSuit,
  isWinWild,
  suggestDiscard,
  suggestExchange,
  suggestQue,
  tname,
  tsuit,
  type HonorSeqMode,
} from '../shared/games/mahjong/MjRules';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawDealerCrownBadge, drawLacqueredSeatBox } from './casinoChipCanvas';
import { drawMahjongBack, drawMahjongTile } from './mahjongTileCanvas';
import { roundRectPath } from './pokerCardCanvas';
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

export function mahjongStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const ev = fixNames(String(s.event ?? ''), names);
  const cur = Number(s.current_seat ?? -1);
  const ph = String(s.phase ?? '');
  const mine = cur === seat && seat >= 0;
  const ml = Number(s.match_len ?? 1);
  const mr = Number(s.match_round ?? 1);
  const lz = Number(s.lian_zhuang ?? 0);
  let head = String(s.mode_name ?? '麻将');
  if (ml > 1) head += `（第${mr}/${ml}盘）`;
  if (lz > 0) head += ` 连庄×${lz}`;
  if (s.over) {
    const sc = (ml > 1 ? (s.match_scores as number[]) : (s.scores as number[])) ?? [0, 0, 0, 0];
    const d = seat >= 0 && seat < sc.length ? Number(sc[seat]) : 0;
    const sign = d >= 0 ? `+${d}` : String(d);
    return `${head} ｜ 整圈结束，本场你 ${sign} 分 ｜ ${ev}`;
  }
  if (s.sub_over) {
    const sc = (s.scores as number[]) ?? [0, 0, 0, 0];
    const ms = (s.match_scores as number[]) ?? sc;
    const d = seat >= 0 && seat < sc.length ? Number(sc[seat]) : 0;
    const m = seat >= 0 && seat < ms.length ? Number(ms[seat]) : d;
    const sign = d >= 0 ? `+${d}` : String(d);
    const msign = m >= 0 ? `+${m}` : String(m);
    return `${head} ｜ 本盘你 ${sign} 分（本场 ${msign}）｜ 请点「继续下一盘」 ｜ ${ev}`;
  }
  let tip = '';
  if (ph === 'exchange') {
    tip = mine ? '换三张：选3张同一花色的牌换出去' : `等待 ${nm(names, cur)} 选换三张…`;
  } else if (ph === 'dingque') {
    tip = mine ? '定缺：选一门不要的花色（这门牌要全部打掉才能胡）' : `等待 ${nm(names, cur)} 定缺…`;
  } else if (ph === 'turn') {
    if (mine) {
      const opts = (s.opts as Record<string, unknown>) ?? {};
      tip = opts.hu ? '可以胡了！点「胡！」' : '轮到你出牌';
    } else {
      tip = `等待 ${nm(names, cur)} 出牌…`;
    }
  } else if (ph === 'claim') {
    if (mine) {
      const what = String(s.claim_kind ?? '') === 'rob' ? '补杠' : '打出';
      tip = `${nm(names, Number(s.claim_from ?? -1))} ${what}了 ${tname(Number(s.claim_tile ?? -1))}，你要吗？`;
    } else {
      tip = '等待其他玩家操作…';
    }
  }
  const ting = (s.ting as number[]) ?? [];
  if (ting.length > 0) {
    tip += ' ｜ 听：' + ting.map((t) => tname(Number(t))).join('、');
  }
  return `${head} ｜ ${tip} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

interface TileHit {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface MeldItem {
  k: string;
  tiles: number[];
}

export const MahjongView: React.FC<PokerViewProps> = ({ state, room, mySeat, names }) => {
  const hand = useMemo(() => ((state.my_hand as number[]) ?? []), [state.my_hand]);
  const drawn = Number(state.drawn ?? -1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const hitsRef = useRef<TileHit[]>([]);
  const animRef = useRef<{
    drawnPrev: number;
    drawnMs: number;
    lastDisc: number;
    discMs: number;
    until: number;
  }>({ drawnPrev: -1, drawnMs: -100000, lastDisc: -1, discMs: -100000, until: 0 });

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
    if (drawn >= 0 && drawn !== animRef.current.drawnPrev) {
      animRef.current.drawnMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 280);
    }
    animRef.current.drawnPrev = drawn;

    const ld = (state.last_discard as Record<string, unknown>) ?? {};
    const lt = Number(ld.tile ?? -1);
    if (lt !== animRef.current.lastDisc) {
      animRef.current.lastDisc = lt;
      animRef.current.discMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 320);
    }

    const all = drawn >= 0 ? [...hand, drawn] : [...hand];
    setSelected((prev) => {
      if (String(state.phase ?? '') !== 'exchange' && prev.size > 1) return new Set();
      const next = new Set<number>();
      for (const id of prev) {
        if (all.includes(id)) next.add(id);
      }
      return next;
    });
  }, [state, hand, drawn]);

  const me = mySeat >= 0 ? mySeat : 0;
  const allHand = useMemo(() => (drawn >= 0 ? [...hand, drawn] : [...hand]), [hand, drawn]);
  const myTurn = !state.over && !state.sub_over && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;
  const myQue = useMemo(() => {
    const q = (state.que as number[]) ?? [];
    if (mySeat >= 0 && mySeat < q.length && String(state.mode ?? '') === 'xuezhan') {
      return Number(q[mySeat]);
    }
    return -1;
  }, [state, mySeat]);

  const tryDiscard = useMemo(
    () => (id: number) => {
      if (myQue >= 0 && tsuit(Math.floor(id / 4)) !== myQue) {
        for (const hid of allHand) {
          if (tsuit(Math.floor(hid / 4)) === myQue) {
            Net.showToast(`要先把缺的那门（${SUIT_CH[myQue]}）打完`);
            return;
          }
        }
      }
      setSelected(new Set());
      Net.sendAction({ type: 'discard', tile: id });
    },
    [myQue, allHand],
  );

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'mahjong_cloth');
      const melds = (state.melds as MeldItem[][]) ?? [[], [], [], []];
      const discs = (state.discards as number[][]) ?? [[], [], [], []];
      const reveal = (state.reveal as number[][]) ?? [[], [], [], []];

      let nMeldsTiles = 0;
      let nMeldGroups = 0;
      for (const m of melds[me] ?? []) {
        nMeldsTiles += m.tiles.length;
        nMeldGroups += 1;
      }
      const nh = hand.length + (drawn >= 0 ? 1 : 0);
      const tw = Math.max(
        32,
        Math.min(
          (w - 36) / (Math.max(nh, 13) + 0.55 + nMeldsTiles * 0.78 + nMeldGroups * 0.22),
          h * 0.145,
          78,
        ),
      );
      const th = tw * 1.38;

      const wildTile = Number(state.wild_tile ?? -1);
      const wildShow = Number(state.wild_show ?? -1);
      const wildLabel = String(state.wild_label ?? '精');

      const drawTile = (
        x: number,
        y: number,
        rw: number,
        rh: number,
        t: number,
        hl = false,
        dimmed = false,
      ) => {
        drawMahjongTile(ctx, x, y, rw, rh, t, hl, dimmed);
        if (wildTile >= 0 && t === wildTile && rw >= 20) {
          const bw = Math.max(13, Math.min(20, rw * 0.42));
          const bx = x + rw - bw - 1.5;
          const by = y + 1.5;
          ctx.save();
          roundRectPath(ctx, bx, by + 1, bw, bw, 4);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fill();
          roundRectPath(ctx, bx, by, bw, bw, 4);
          const wg = ctx.createLinearGradient(bx, by, bx, by + bw);
          wg.addColorStop(0, '#e53935');
          wg.addColorStop(1, '#991b1b');
          ctx.fillStyle = wg;
          ctx.fill();
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          drawText(ctx, wildLabel, bx + bw / 2, by + bw * 0.56, {
            size: Math.max(10, bw * 0.66),
            color: '#ffe066',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
          ctx.restore();
        }
      };

      const drawBack = (x: number, y: number, rw: number, rh: number) => {
        drawMahjongBack(ctx, x, y, rw, rh);
      };

      const drawTilesRow = (ids: number[], px: number, py: number, rw: number, maxw = 0) => {
        const rh = rw * 1.36;
        let step = rw;
        if (maxw > 0 && ids.length > 1 && step * ids.length > maxw) {
          step = maxw / ids.length;
        }
        for (let i = 0; i < ids.length; i++) {
          drawTile(px + i * step, py, rw - 1, rh, Math.floor(Number(ids[i]) / 4));
        }
      };

      const drawMelds = (ms: MeldItem[], px: number, py: number, rw: number) => {
        let x = px;
        const rh = rw * 1.36;
        for (const m of ms) {
          for (let i = 0; i < m.tiles.length; i++) {
            if (m.k === 'agang' && (i === 0 || i === 3)) {
              drawBack(x + i * rw, py, rw - 1, rh);
            } else {
              drawTile(x + i * rw, py, rw - 1, rh, Math.floor(Number(m.tiles[i]) / 4));
            }
          }
          x += m.tiles.length * rw + rw * 0.3;
        }
        return x - px;
      };

      const queText = (s: number) => {
        const q = (state.que as number[]) ?? [];
        if (String(state.mode ?? '') !== 'xuezhan' || s >= q.length) return '';
        const v = Number(q[s]);
        if (v === -2) return '已定缺';
        if (v < 0) return '';
        return '缺' + SUIT_CH[v];
      };

      const winOf = (s: number): Record<string, unknown> | undefined => {
        for (const wObj of (state.wins as Array<Record<string, unknown>>) ?? []) {
          if (Number(wObj.seat) === s) return wObj;
        }
        return undefined;
      };

      const cur = Number(state.current_seat ?? -1);
      const counts = (state.counts as number[]) ?? [0, 0, 0, 0];
      const matchLen = Number(state.match_len ?? 1);
      const matchScores = (state.match_scores as number[]) ?? [0, 0, 0, 0];
      const feiBao = (state.fei_bao as number[]) ?? [0, 0, 0, 0];
      const lianZhuang = Number(state.lian_zhuang ?? 0);
      const dealerSeat = Number(state.dealer ?? -1);
      const drawBox = (s: number, px: number, py: number, wbox: number) => {
        const isActive = s === cur && !state.over && !state.sub_over;
        const wObj = winOf(s);
        ctx.save();
        drawLacqueredSeatBox(ctx, px, py, wbox, 92, {
          active: isActive,
          isSelf: s === mySeat,
          isDealer: s === dealerSeat && dealerSeat >= 0,
          dealerLabel: lianZhuang > 0 ? `👑 庄·连${lianZhuang}` : '👑 庄家',
          radius: 12,
        });
        if (wObj) {
          roundRectPath(ctx, px, py, wbox, 92, 12);
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        drawCartoonAvatar(ctx, px + 28, py + 46, 19, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
          winner: Boolean(wObj),
          badge: s === dealerSeat ? '庄' : undefined,
        });

        const tx = px + 56;
        const twBox = wbox - 64;
        const tag = s === dealerSeat ? (lianZhuang > 0 ? `庄(连${lianZhuang}) ` : '庄 ') : '';
        drawText(ctx, tag + nm(names, s), tx, py + 26, {
          size: 18,
          color: isActive ? '#ffe066' : '#ffffff',
          bold: true,
          maxWidth: twBox,
        });
        const fbTxt = (feiBao[s] ?? 0) > 0 ? ` 飞宝×${feiBao[s]}` : '';
        drawText(ctx, `${Number(counts[s] ?? 0)}张  ${queText(s)}${fbTxt}`, tx, py + 53, {
          size: 16,
          color: fbTxt ? '#ffe066' : '#d5eadc',
          maxWidth: twBox,
        });
        const dispScore =
          matchLen > 1 ? Number(matchScores[s] ?? 0) : Number(room.scores[String(s)] ?? 0);
        let line3 = `${matchLen > 1 ? '本圈' : '总分'} ${dispScore >= 0 ? `+${dispScore}` : dispScore}`;
        if (wObj) {
          line3 += `  已胡${tname(Number(wObj.tile))}（第${Number(wObj.order)}个）`;
        }
        drawText(ctx, line3, tx, py + 79, {
          size: 15,
          color: wObj ? '#ffe066' : 'rgba(255,255,255,0.85)',
          maxWidth: twBox,
        });
        ctx.restore();
      };

      const right = (me + 1) % 4;
      const top = (me + 2) % 4;
      const left = (me + 3) % 4;
      const ld = (state.last_discard as Record<string, unknown>) ?? {};
      const lastId = Number(ld.tile ?? -1);
      const sw = Math.max(22, Math.min(tw * 0.64, 40));
      const rw = Math.max(22, Math.min(w / 34, tw * 0.65, 40));
      const rh = rw * 1.38;
      const cx = w / 2;
      const cy = (h - th - 96) / 2 + 16;

      drawBox(top, cx - 130, 12, 260);
      drawMelds(melds[top] ?? [], cx + 138, 12, sw);
      if ((reveal[top] ?? []).length) {
        drawTilesRow(reveal[top], cx + 138, 12 + sw * 1.36 + 6, sw * 0.85, w - cx - 148);
      }

      drawBox(left, 10, 104, 248);
      const lmY = 204;
      drawMelds(melds[left] ?? [], 10, lmY, sw * 0.9);
      if ((reveal[left] ?? []).length) {
        drawTilesRow(reveal[left], 10, lmY + sw * 1.3 + 6, sw * 0.75, 248);
      }

      drawBox(right, w - 258, 104, 248);
      drawMelds(melds[right] ?? [], w - 258, lmY, sw * 0.9);
      if ((reveal[right] ?? []).length) {
        drawTilesRow(reveal[right], w - 258, lmY + sw * 1.3 + 6, sw * 0.75, 248);
      }

      // Center automatic Mahjong turntable console + wild indicator
      const wallN = Number(state.wall ?? 0);
      const wallCol = wallN <= 8 ? '#ff6b6b' : wallN <= 16 ? '#ffe066' : '#ffffff';
      const consoleW = wildTile >= 0 ? 228 : 168;
      const consoleH = 56;
      const consoleX = cx - consoleW / 2;
      const consoleY = cy - consoleH / 2;
      const windChars = ['东', '南', '西', '北'];
      const windSeats = [
        { seatIdx: top, label: windChars[top % 4], wx: cx, wy: consoleY + 6, align: 'center' as const },
        { seatIdx: me, label: windChars[me % 4], wx: cx, wy: consoleY + consoleH - 5, align: 'center' as const },
        { seatIdx: left, label: windChars[left % 4], wx: consoleX + 10, wy: cy + 1, align: 'center' as const },
        { seatIdx: right, label: windChars[right % 4], wx: consoleX + consoleW - 10, wy: cy + 1, align: 'center' as const },
      ];

      ctx.save();
      roundRectPath(ctx, consoleX, consoleY + 2, consoleW, consoleH, 12);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fill();

      roundRectPath(ctx, consoleX, consoleY, consoleW, consoleH, 12);
      const cg = ctx.createLinearGradient(consoleX, consoleY, consoleX, consoleY + consoleH);
      cg.addColorStop(0, '#0f2d23');
      cg.addColorStop(0.5, '#091f18');
      cg.addColorStop(1, '#061510');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 165, 33, 0.68)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      roundRectPath(ctx, consoleX + 2.5, consoleY + 2.5, consoleW - 5, consoleH - 5, 10);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4 directional active turn wind indicators
      for (const wd of windSeats) {
        const isLit = cur === wd.seatIdx && !state.over && !state.sub_over;
        if (isLit) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(wd.wx, wd.wy - 0.5, 7, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 224, 102, 0.24)';
          ctx.fill();
          ctx.restore();
        }
        drawText(ctx, wd.label, wd.wx, wd.wy, {
          size: 10.5,
          color: isLit ? '#ffe066' : 'rgba(180, 214, 196, 0.38)',
          align: wd.align,
          baseline: 'middle',
          bold: isLit,
        });
      }
      ctx.restore();

      if (wildTile >= 0) {
        const iw = Math.max(24, Math.min(rw, 33));
        const ih = iw * 1.36;
        const textCx = cx - 36;
        drawText(ctx, `剩余 ${wallN} 张`, textCx, cy - 4, {
          size: 16,
          color: wallCol,
          align: 'center',
          bold: true,
        });
        drawText(ctx, `${String(state.mode_name ?? '')}`, textCx, cy + 16, {
          size: 12.5,
          color: '#ffe066',
          align: 'center',
        });

        // Recessed pedestal slot for wild indicator tiles
        const pedX = cx + 22;
        const pedW = (wildShow >= 0 ? iw * 2 + 12 : iw + 8);
        ctx.save();
        roundRectPath(ctx, pedX - 4, cy - ih / 2 - 3, pedW, ih + 6, 6);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(217, 165, 33, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        if (wildShow >= 0) {
          drawTile(pedX, cy - ih / 2, iw, ih, wildShow);
        }
        drawTile(pedX + (wildShow >= 0 ? iw + 4 : 0), cy - ih / 2, iw, ih, wildTile, true);
      } else {
        drawText(ctx, `剩余 ${wallN} 张`, cx, cy - 4, {
          size: 17,
          color: wallCol,
          align: 'center',
          bold: true,
        });
        drawText(ctx, String(state.mode_name ?? ''), cx, cy + 16, {
          size: 13,
          color: 'rgba(220, 240, 228, 0.78)',
          align: 'center',
        });
      }

      const drawRiver = (ids: number[], px: number, py: number, cols: number) => {
        for (let i = 0; i < ids.length; i++) {
          const rx = px + (i % cols) * rw;
          const ry = py + Math.floor(i / cols) * rh;
          const isLast = Number(ids[i]) === lastId;
          ctx.save();
          if (isLast) {
            const sc = 1 + 0.9 * (1 - easeOutCubic((now - animRef.current.discMs) / 280));
            const rcx = rx + (rw - 1) / 2;
            const rcy = ry + (rh - 1) / 2;
            ctx.translate(rcx, rcy);
            ctx.scale(sc, sc);
            ctx.translate(-rcx, -rcy);
          }
          drawTile(rx, ry, rw - 1, rh - 1, Math.floor(Number(ids[i]) / 4), isLast);
          ctx.restore();
        }
      };

      drawRiver(discs[me] ?? [], cx - 4 * rw, cy + 32, 8);
      const trows = Math.ceil((discs[top] ?? []).length / 8);
      drawRiver(discs[top] ?? [], cx - 4 * rw, cy - 32 - trows * rh, 8);
      drawRiver(discs[left] ?? [], cx - 4 * rw - 14 - 6 * rw, cy - 1.5 * rh, 6);
      drawRiver(discs[right] ?? [], cx + 4 * rw + 14, cy - 1.5 * rh, 6);

      // Me info + hand
      const myDispScore =
        matchLen > 1 ? Number(matchScores[me] ?? 0) : Number(room.scores[String(me)] ?? 0);
      const myTag = me === dealerSeat ? (lianZhuang > 0 ? `庄(连${lianZhuang}) ` : '庄 ') : '';
      const myFb = (feiBao[me] ?? 0) > 0 ? `  飞宝×${feiBao[me]}` : '';
      let info = `${myTag}${nm(names, me)}  ${queText(me)}${myFb}  ${matchLen > 1 ? '本圈' : '总分'}${myDispScore >= 0 ? `+${myDispScore}` : myDispScore}`;
      const mw = winOf(me);
      if (mw) info += `  已胡${tname(Number(mw.tile))}，等其他人打完`;
      drawCartoonAvatar(ctx, 30, h - th - 36, 16, avatarSeedForSeat(me, nm(names, me)), {
        active: cur === me && !state.over && !state.sub_over,
        isSelf: true,
        winner: Boolean(mw),
        badge: me === dealerSeat ? '庄' : undefined,
      });
      if (me === dealerSeat && dealerSeat >= 0) {
        drawDealerCrownBadge(ctx, 54, h - th - 71, {
          label: lianZhuang > 0 ? `👑 庄·连${lianZhuang}` : '👑 庄家',
          align: 'left',
        });
      }
      drawText(ctx, info, 54, h - th - 30, {
        size: 17.5,
        color: cur === me ? '#ffe066' : '#ffffff',
        bold: true,
        maxWidth: w * 0.62,
      });

      const shown = (reveal[me] ?? []).length > 0 && hand.length === 0 ? reveal[me] : hand;
      const meldSpan = nMeldsTiles * tw * 0.76 + Math.max(0, nMeldGroups - 1) * tw * 0.25 + (nMeldGroups > 0 ? tw * 0.5 : 0);
      const handSpan = shown.length * tw + (drawn >= 0 ? tw * 1.4 : 0);
      const x0 = Math.max(14, (w - (handSpan + meldSpan)) / 2);
      const y0 = h - th - 10;
      const ph = String(state.phase ?? '');
      const canPick = myTurn && (ph === 'turn' || ph === 'exchange');
      const hits: TileHit[] = [];

      for (let i = 0; i < shown.length; i++) {
        const id = Number(shown[i]);
        const y = y0 - (selected.has(id) ? 18 : 0);
        const rx = x0 + i * tw;
        const isQueTile = myQue >= 0 && tsuit(Math.floor(id / 4)) === myQue;
        drawTile(rx, y, tw - 2, th, Math.floor(id / 4), selected.has(id), isQueTile);
        if (canPick) hits.push({ id, x: rx, y, w: tw - 2, h: th });
      }

      let xe = x0 + shown.length * tw;
      if (drawn >= 0) {
        xe += tw * 0.4;
        const y2 = y0 - (selected.has(drawn) ? 18 : 0);
        const dropDy = -(1 - easeOutCubic((now - animRef.current.drawnMs) / 240)) * 90;
        const isQueDrawn = myQue >= 0 && tsuit(Math.floor(drawn / 4)) === myQue;
        drawTile(xe, y2 + dropDy, tw - 2, th, Math.floor(drawn / 4), selected.has(drawn), isQueDrawn);
        if (canPick) hits.push({ id: drawn, x: xe, y: y2, w: tw - 2, h: th });
        xe += tw;
      }
      hitsRef.current = hits;
      drawMelds(melds[me] ?? [], xe + tw * 0.45, y0 + th * 0.24, tw * 0.76);

      // Over / Sub-hand settlement panel
      if (state.over || state.sub_over) {
        const rw0 = Math.min(760, w - 40);
        const rx0 = (w - rw0) / 2;
        drawLacqueredSeatBox(ctx, rx0, 70, rw0, 330, { active: true, radius: 14 });
        const mr = Number(state.match_round ?? 1);
        const titleTxt = state.over
          ? matchLen > 1
            ? `整圈总结算（共${matchLen}盘）`
            : '本局结算'
          : `第 ${mr}/${matchLen} 盘结算`;
        drawText(ctx, titleTxt, w / 2, 104, { size: 24, color: '#ffe066', align: 'center', bold: true });
        const sc = (state.scores as number[]) ?? [0, 0, 0, 0];
        let sy = 140;
        for (let s = 0; s < 4; s++) {
          const wObj = winOf(s);
          const sv = Number(sc[s] ?? 0);
          const mv = Number(matchScores[s] ?? sv);
          let line = `${nm(names, s)}  本盘 ${sv >= 0 ? `+${sv}` : sv}分`;
          if (matchLen > 1) line += `（累计 ${mv >= 0 ? `+${mv}` : mv}）`;
          if (wObj) {
            const fans = ((wObj.fans as Array<[string, number]>) ?? []).map((x) => x[0]);
            line += `  ${wObj.zimo ? '自摸' : ''}胡${tname(Number(wObj.tile))}：${fans.join('、')}（${Number(wObj.fan)}番）`;
            if (Number(wObj.hits ?? 0) > 0) line += ` 中马${Number(wObj.hits)}`;
          }
          drawText(ctx, line, rx0 + 20, sy, { size: 17, color: '#ffffff', maxWidth: rw0 - 40 });
          drawTilesRow(reveal[s] ?? [], rx0 + 20, sy + 6, 22, rw0 - 40);
          sy += 62;
        }
        const checks = (state.checks as string[]) ?? [];
        if (checks.length > 0) {
          drawText(ctx, fixNames(checks.join('；'), names), rx0 + 20, sy, {
            size: 15,
            color: '#ffcc80',
            maxWidth: rw0 - 40,
          });
        }
      }

      return now < animRef.current.until;
    },
    [state, room, mySeat, names, hand, drawn, selected, myTurn, myQue],
    { minW: 1040, minH: 620 },
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { x: px, y: py } = toPoint(e);
    const ph = String(state.phase ?? '');
    for (const it of hitsRef.current) {
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
        if (ph === 'exchange') {
          setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(it.id)) next.delete(it.id);
            else if (next.size < 3) next.add(it.id);
            return next;
          });
        } else if (ph === 'turn') {
          if (selected.has(it.id)) {
            tryDiscard(it.id);
          } else {
            setSelected(new Set([it.id]));
          }
        }
        return;
      }
    }
  };

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!myTurn) return;
    const ph = String(state.phase ?? '');
    if (ph === 'turn') {
      const { x: px, y: py } = toPoint(e);
      for (const it of hitsRef.current) {
        if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
          tryDiscard(it.id);
          return;
        }
      }
      if (selected.size === 1) {
        tryDiscard(Array.from(selected)[0]);
      }
    } else if (ph === 'claim') {
      const claims = (state.claim as Array<Record<string, unknown>>) ?? [];
      if (!claims.some((c) => String(c.act ?? '') === 'hu')) {
        Net.sendAction({ type: 'claim', act: 'pass' });
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!myTurn) return;
      const ph = String(state.phase ?? '');
      if (ph === 'turn') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const o = (state.opts as Record<string, unknown>) ?? {};
          if (o.hu) {
            Net.sendAction({ type: 'hu' });
          } else if (selected.size === 1) {
            tryDiscard(Array.from(selected)[0]);
          }
        } else if (e.key === 'h' || e.key === 'H') {
          e.preventDefault();
          const myMelds = ((state.melds as MeldItem[][]) ?? [[], [], [], []])[me] ?? [];
          const ex = myMelds.length;
          const modeStr = String(state.mode ?? '');
          const allowLan13 = Boolean(
            state.allow_lan13 ?? (modeStr === 'jiangxi' || modeStr === 'fuzhou' || modeStr === 'ganzhou'),
          );
          const allowQingFake = Boolean(state.allow_qing_fake ?? false);
          const honorSeq = (String(state.honor_seq ?? 'off') as HonorSeqMode) || 'off';
          const id = suggestDiscard(
            allHand,
            ex,
            myQue,
            modeStr === 'xuezhan' ? 27 : 34,
            Number(state.wild_tile ?? -1),
            allowLan13,
            honorSeq,
            allowQingFake,
            myMelds,
          );
          if (id >= 0) setSelected(new Set([id]));
        } else if (e.key === 'Escape') {
          setSelected(new Set());
        }
      } else if (ph === 'claim' && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        Net.sendAction({ type: 'claim', act: 'pass' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [myTurn, state, selected, allHand, me, myQue, tryDiscard]);

  const actions = useMemo(() => {
    const out: Array<{ label: string; disabled?: boolean; highlight?: boolean; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const mr = Number(state.match_round ?? 1);
        const ml = Number(state.match_len ?? 4);
        out.push({
          label: `继续下一盘（第${mr + 1}/${ml}盘）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }
    if (!myTurn) return out;
    const ph = String(state.phase ?? '');
    if (ph === 'exchange') {
      out.push({
        label: '提示',
        onClick: () => setSelected(new Set(suggestExchange(allHand))),
      });
      out.push({
        label: `换出这3张（已选${selected.size}/3）`,
        disabled: selected.size !== 3,
        onClick: () => {
          Net.sendAction({ type: 'exchange', tiles: Array.from(selected) });
          setSelected(new Set());
        },
      });
    } else if (ph === 'dingque') {
      const sug = suggestQue(allHand);
      for (let s = 0; s < 3; s++) {
        const suitIdx = s;
        out.push({
          label: `缺${SUIT_CH[suitIdx]}${suitIdx === sug ? '（推荐）' : ''}`,
          onClick: () => Net.sendAction({ type: 'que', suit: suitIdx }),
        });
      }
    } else if (ph === 'turn') {
      const o = (state.opts as Record<string, unknown>) ?? {};
      if (o.hu) {
        out.push({ label: '胡！', highlight: true, onClick: () => Net.sendAction({ type: 'hu' }) });
      }
      for (const g of (o.gangs as number[]) ?? []) {
        const t = Number(g);
        out.push({ label: `杠 ${tname(t)}`, onClick: () => Net.sendAction({ type: 'gang', t }) });
      }
      out.push({
        label: '提示',
        onClick: () => {
          const myMelds = ((state.melds as MeldItem[][]) ?? [[], [], [], []])[me] ?? [];
          const ex = myMelds.length;
          const modeStr = String(state.mode ?? '');
          const allowLan13 = Boolean(
            state.allow_lan13 ?? (modeStr === 'jiangxi' || modeStr === 'fuzhou' || modeStr === 'ganzhou'),
          );
          const allowQingFake = Boolean(state.allow_qing_fake ?? false);
          const honorSeq = (String(state.honor_seq ?? 'off') as HonorSeqMode) || 'off';
          const id = suggestDiscard(
            allHand,
            ex,
            myQue,
            modeStr === 'xuezhan' ? 27 : 34,
            Number(state.wild_tile ?? -1),
            allowLan13,
            honorSeq,
            allowQingFake,
            myMelds,
          );
          if (id >= 0) setSelected(new Set([id]));
        },
      });
      out.push({
        label: '打出',
        disabled: selected.size !== 1,
        onClick: () => {
          if (selected.size === 1) {
            tryDiscard(Array.from(selected)[0]);
          }
        },
      });
    } else if (ph === 'claim') {
      const t = Number(state.claim_tile ?? -1);
      for (const o of (state.claim as Array<Record<string, unknown>>) ?? []) {
        const act = String(o.act ?? '');
        if (act === 'hu') {
          out.push({ label: '胡！', highlight: true, onClick: () => Net.sendAction({ type: 'claim', act: 'hu' }) });
        } else if (act === 'peng') {
          out.push({ label: `碰 ${tname(t)}`, onClick: () => Net.sendAction({ type: 'claim', act: 'peng' }) });
        } else if (act === 'gang') {
          out.push({ label: `杠 ${tname(t)}`, onClick: () => Net.sendAction({ type: 'claim', act: 'gang' }) });
        } else if (act === 'chi') {
          const u = (o.use as number[]) ?? [0, 0];
          const seq = [Number(u[0]), Number(u[1]), t].sort((a, b) => a - b);
          const label =
            t >= 27
              ? `吃 ${seq.map((x) => tname(x)).join('')}`
              : `吃 ${seq.map((x) => NUMS[x % 9]).join('')}${SUIT_CH[Math.floor(t / 9)]}`;
          out.push({
            label,
            onClick: () => Net.sendAction({ type: 'claim', act: 'chi', use: [Number(u[0]), Number(u[1])] }),
          });
        }
      }
      out.push({ label: '过', onClick: () => Net.sendAction({ type: 'claim', act: 'pass' }) });
    }
    return out;
  }, [state, myTurn, mySeat, allHand, selected, me, myQue, tryDiscard]);

  const visibleCounts = useMemo(() => {
    const cnt = Array(34).fill(0) as number[];
    for (const id of allHand) {
      const t = Math.floor(Number(id) / 4);
      if (t >= 0 && t < 34) cnt[t]++;
    }
    for (const ms of (state.melds as MeldItem[][]) ?? []) {
      for (const m of ms ?? []) {
        for (const id of m.tiles ?? []) {
          const t = Math.floor(Number(id) / 4);
          if (t >= 0 && t < 34) cnt[t]++;
        }
      }
    }
    for (const ds of (state.discards as number[][]) ?? []) {
      for (const id of ds ?? []) {
        const t = Math.floor(Number(id) / 4);
        if (t >= 0 && t < 34) cnt[t]++;
      }
    }
    const ws = Number(state.wild_show ?? -1);
    if (ws >= 0 && ws < 34) cnt[ws]++;
    return cnt;
  }, [allHand, state.melds, state.discards, state.wild_show]);

  const discardTing = useMemo(() => {
    if (!myTurn || String(state.phase ?? '') !== 'turn' || selected.size !== 1) return [] as number[];
    const [selId] = Array.from(selected);
    const remHand = allHand.filter((id) => Number(id) !== selId);
    if (remHand.length % 3 !== 1) return [] as number[];
    const modeStr = String(state.mode ?? '');
    if (modeStr === 'xuezhan' && myQue >= 0 && remHand.some((id) => tsuit(Math.floor(id / 4)) === myQue)) {
      return [] as number[];
    }
    const myMelds = ((state.melds as MeldItem[][]) ?? [[], [], [], []])[me] ?? [];
    const exMelds = myMelds.length;
    const wildTile = Number(state.wild_tile ?? -1);
    const nTypes = modeStr === 'xuezhan' ? 27 : 34;
    const allowLan13 = Boolean(
      state.allow_lan13 ?? (modeStr === 'jiangxi' || modeStr === 'fuzhou' || modeStr === 'ganzhou'),
    );
    const allowQingFake = Boolean(state.allow_qing_fake ?? false);
    const honorSeq = (String(state.honor_seq ?? 'off') as HonorSeqMode) || 'off';
    const cnt = countsOf(remHand);
    const out: number[] = [];
    for (let t = 0; t < nTypes; t++) {
      if (modeStr === 'xuezhan' && myQue >= 0 && tsuit(t) === myQue) continue;
      if (cnt[t] >= 4) continue;
      cnt[t]++;
      if (
        isWinWild(cnt, exMelds, wildTile, true, modeStr !== 'xuezhan', allowLan13, honorSeq) ||
        (allowQingFake && isPureOneSuit(cnt, myMelds, wildTile))
      ) {
        out.push(t);
      }
      cnt[t]--;
    }
    return out;
  }, [myTurn, state.phase, state.mode, state.melds, state.wild_tile, state.honor_seq, state.allow_lan13, state.allow_qing_fake, selected, allHand, myQue, me]);

  const activeTing = useMemo(() => ((state.ting as number[]) ?? []).map((x) => Number(x)), [state.ting]);
  const showTingList = discardTing.length > 0 ? discardTing : activeTing;
  const showTingTitle = discardTing.length > 0 ? '打出可听：' : '当前听牌：';

  const tingBottom = Math.round(Math.max(44, Math.min(viewport.vh * 0.145, 78)) * 1.38 + 46);
  const actionsBottom = state.sub_over
    ? '22%'
    : Math.round(Math.max(96, Math.min(viewport.vh * 0.16, 170)));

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
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 max-w-[235px]">
            <div
              className={`px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm ${
                callout.kind === 'danger'
                  ? 'bg-red-950/95 text-red-100 border border-red-400 shadow-xl'
                  : callout.kind === 'hu'
                    ? 'bg-amber-950/95 text-[#ffe066] border border-[#ffe066] shadow-xl'
                    : 'qpl-callout text-[#ffe066]'
              }`}
            >
              {callout.text}
            </div>
          </div>
        )}
        {!state.over && !state.sub_over && showTingList.length > 0 && (
          <div
            className="pointer-events-none absolute left-3 z-10 max-w-[340px]"
            style={{ bottom: `${tingBottom}px` }}
          >
            <div className="qpl-panel px-3 py-1.5 rounded-xl flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-[#ffe066]">{showTingTitle}</span>
              {showTingList.map((t) => {
                const rem = Math.max(0, 4 - (visibleCounts[t] ?? 0));
                return (
                  <span
                    key={t}
                    className={`px-1.5 py-0.5 rounded border font-bold tabular-nums ${
                      rem === 0
                        ? 'bg-white/10 text-white/45 border-white/15 line-through'
                        : 'bg-emerald-950/90 text-emerald-100 border-emerald-400/50'
                    }`}
                  >
                    {tname(t)}
                    <span className="ml-0.5 text-[10px] text-[#ffe066]">({rem}张)</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
        {actions.length > 0 && (
          <div
            className="absolute inset-x-0 flex flex-wrap items-center justify-center gap-3 pointer-events-none"
            style={{ bottom: actionsBottom }}
          >
            {actions.map((a, idx) => (
              <button
                key={idx}
                type="button"
                disabled={a.disabled}
                onClick={a.onClick}
                className={`pointer-events-auto min-w-[112px] h-12 px-4 rounded-xl font-bold text-lg whitespace-nowrap cursor-pointer tabular-nums ${
                  a.highlight ? 'qpl-btn-gold' : 'qpl-btn-emerald'
                } disabled:opacity-45 disabled:cursor-not-allowed`}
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
