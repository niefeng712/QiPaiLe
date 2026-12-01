import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  burySuggest,
  checkFollow,
  eff,
  followPlay,
  leadSuggest,
  levelText,
  makeCtx,
  pointsOf,
  rank,
  rankText,
  sameSuit,
  suit,
  TRUMP,
  trumpText,
} from '../shared/games/tuolaji/TljRules';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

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

export function tuolajiStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const ev = fixNames(String(s.event ?? ''), names);
  const cur = Number(s.current_seat ?? -1);
  const ph = String(s.phase ?? '');
  const mine = cur === seat && seat >= 0;
  const targetTxt = `打2→过${rankText(Number(s.target_lv ?? 14))}`;
  if (s.over) {
    const winners = (s.winners as number[]) ?? [];
    const won = seat >= 0 && winners.includes(seat);
    return `${won ? '我方打过级赢得整场！' : '对方率先打过级，本完整局结束'}（${targetTxt}） ｜ ${ev}`;
  }
  if (s.sub_over) {
    const hw = (s.hand_winners as number[]) ?? [];
    const won = seat >= 0 && hw.includes(seat);
    const nextLv = levelText(Number(s.next_level ?? s.level ?? 2));
    return `${won ? '我方赢下本副！' : '对方赢下本副'}（下副打${nextLv}，${targetTxt}）｜ 请点「继续下一副」 ｜ ${ev}`;
  }
  if (ph === 'declare') {
    const w1 = mine ? '轮到你：要亮主吗？' : `等待 ${nm(names, cur)} 亮主…`;
    return `亮主（打${rankText(Number(s.level ?? 2))}，${targetTxt}）｜ ${w1} ｜ ${ev}`;
  }
  if (ph === 'bury') {
    const w2 = mine ? '你是庄家：选8张牌扣到底下（可点「提示」）' : '等待庄家扣底…';
    return `${w2} ｜ ${ev}`;
  }
  const lead = (s.lead_cards as number[]) ?? [];
  const w3 = mine
    ? lead.length === 0
      ? '轮到你出牌'
      : `轮到你跟牌（出${lead.length}张）`
    : `等待 ${nm(names, cur)} 出牌…`;
  return `打${rankText(Number(s.level ?? 2))}（${targetTxt}）｜ ${w3} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

interface CardHit {
  c: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const TuolajiView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const hand = useMemo(() => ((state.my_hand as number[]) ?? []), [state.my_hand]);
  const ctxRules = useMemo(
    () => makeCtx(Number(state.level ?? 2), Number(state.trump ?? -2)),
    [state.level, state.trump],
  );
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const prevLenRef = useRef(0);
  const hitsRef = useRef<CardHit[]>([]);
  const animRef = useRef<{
    roundSeen: number;
    dealMs: number;
    seenPlays: Set<string>;
    tFly: Record<number, number>;
    until: number;
  }>({ roundSeen: -1, dealMs: -100000, seenPlays: new Set(), tFly: {}, until: 0 });

  useEffect(() => {
    const co = state.callout as { seq?: number; kind?: string; text?: string } | null | undefined;
    if (co && typeof co.seq === 'number' && co.seq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = co.seq;
      setCallout({ kind: String(co.kind ?? 'info'), text: String(co.text ?? '') });
      const tid = window.setTimeout(() => setCallout(null), 3200);
      return () => window.clearTimeout(tid);
    }
    if (!co) setCallout(null);
    return undefined;
  }, [state.callout]);

  useEffect(() => {
    const oldN = prevLenRef.current;
    prevLenRef.current = hand.length;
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
    const rd = Number(state.rounds ?? 0) * 100 + Number(state.round ?? 0);
    if (rd !== animRef.current.roundSeen || hand.length > oldN + 2) {
      if (rd !== animRef.current.roundSeen) {
        animRef.current.seenPlays.clear();
      }
      animRef.current.roundSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 320 + hand.length * 22);
    }
    const trick = (state.trick as Array<[number, number[]]>) ?? [];
    for (const p of trick) {
      const key = JSON.stringify(p);
      if (!animRef.current.seenPlays.has(key)) {
        animRef.current.seenPlays.add(key);
        animRef.current.tFly[Number(p[0])] = now;
        animRef.current.until = Math.max(animRef.current.until, now + 360);
      }
    }
  }, [state, hand]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, isSel = false) => {
    const rk = rank(c);
    const su = suit(c) as SuitIndex;
    const isTrump = eff(c, ctxRules) === TRUMP;
    const pts = pointsOf(c);
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: rankText(rk),
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3 || rk === 16,
      isJoker: rk >= 15,
      jokerKind: rk === 16 ? 'big' : rk === 15 ? 'small' : undefined,
      isTrump,
      points: w >= 40 ? pts : 0,
      selected: isSel,
    });
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'card_felt');
      const me = mySeat >= 0 ? mySeat : 0;
      const cur = Number(state.current_seat ?? -1);
      const counts = (state.counts as number[]) ?? [0, 0, 0, 0];
      const ch = Math.max(70, Math.min(h * 0.18, w * 0.108, 128));
      const cw = ch / 1.4;
      const sw = cw * 0.68;
      const sh = ch * 0.68;

      const teamTag = (s: number) => {
        const t = s % 2 === me % 2 ? '我方' : '对方';
        return s === Number(state.dealer ?? -1) ? `${t}·庄` : t;
      };

      // Info panel (top-left)
      const lv = (state.levels as number[]) ?? [2, 2];
      const mineLv = Number(lv[me % 2] ?? 2);
      const theirsLv = Number(lv[1 - (me % 2)] ?? 2);
      const dl = Number(state.dealer ?? -1);
      ctx.save();
      roundRectPath(ctx, 14, 10, 300, 134, 12);
      ctx.fillStyle = 'rgba(8, 18, 28, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const tr = Number(state.trump ?? -2);
      let tt = trumpText(tr);
      if (String(state.phase ?? '') === 'declare' && tr !== -2) tt += '（亮主中）';
      const trumpBg =
        tr === 1 || tr === 3 ? '#dc2626' : tr === 0 || tr === 2 ? '#111827' : tr === -1 ? '#6d28d9' : 'transparent';
      drawText(ctx, '主牌：', 22, 32, { size: 19, color: '#ffffff', bold: true });
      if (tr >= -1) {
        ctx.fillStyle = trumpBg;
        ctx.fillRect(78, 12, 222, 28);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(78, 12, 222, 28);
      }
      drawText(ctx, tt, tr >= -1 ? 86 : 78, 32, {
        size: 18,
        color: tr === -1 ? '#fef08a' : '#ffffff',
        bold: true,
        maxWidth: 210,
      });
      const dn = dl >= 0 ? nm(names, dl) : '待定';
      const targetTxt = `过${rankText(Number(state.target_lv ?? 14))}结束`;
      drawText(ctx, `打${rankText(Number(state.level ?? 2))}（${targetTxt}） ｜ 庄：${dn}`, 22, 60, {
        size: 17,
        color: '#ffffff',
        maxWidth: 280,
      });
      drawText(ctx, `我方打${levelText(mineLv)} ｜ 对方打${levelText(theirsLv)}`, 22, 88, {
        size: 18,
        color: '#ffffff',
        maxWidth: 280,
      });
      const att = Number(state.attackers ?? -1);
      const who = att >= 0 ? (att === me % 2 ? '（我方）' : '（对方）') : '';
      drawText(
        ctx,
        `闲家${who}得分：${Number(state.points ?? 0)} ｜ 第${Math.min(Number(state.tricks_done ?? 0) + 1, 25)}/25轮`,
        22,
        116,
        { size: 18, color: '#ffe066', maxWidth: 280 },
      );
      ctx.restore();

      const noTrumpArr = (state.no_trump as boolean[]) ?? [];
      const voidArr = (state.void_suits as number[][]) ?? [];
      const suitIcons = ['♠', '♥', '♣', '♦'];
      const voidLabel = (s: number) => {
        const parts: string[] = [];
        if (noTrumpArr[s]) parts.push('无主');
        const vs = voidArr[s] ?? [];
        if (vs.length > 0) parts.push(`缺${vs.map((v) => suitIcons[v] ?? '').join('')}`);
        return parts.join(' ');
      };

      const drawBox = (s: number, px: number, py: number) => {
        const isActive = s === cur && !state.over && !state.sub_over;
        ctx.save();
        roundRectPath(ctx, px, py, 250, 128, 12);
        ctx.fillStyle = isActive ? 'rgba(180, 128, 18, 0.42)' : 'rgba(8, 18, 28, 0.72)';
        ctx.fill();
        ctx.strokeStyle = isActive ? '#ffe066' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = isActive ? 2 : 1.2;
        ctx.stroke();

        drawCartoonAvatar(ctx, px + 30, py + 31, 19, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
          badge: s === dl ? '庄' : undefined,
        });
        drawText(ctx, nm(names, s), px + 58, py + 28, { size: 17, color: '#fff', bold: true, maxWidth: 184 });
        drawText(ctx, teamTag(s), px + 58, py + 51, {
          size: 15,
          color: s % 2 === me % 2 ? '#8fd3ff' : '#ffb3a7',
          bold: true,
        });
        const cnt = Number(counts[s] ?? 0);
        drawCardBack(ctx, px + 14, py + 66, 34, 48, 'blue');
        drawText(ctx, `${cnt} 张`, px + 58, py + 94, { size: 21, color: '#ffffff', bold: true });
        const decl = state.decl as Record<string, unknown> | undefined;
        if (decl && Number(decl.seat ?? -1) === s) {
          drawText(ctx, '亮主', px + 132, py + 94, { size: 17, color: '#ffe066', bold: true });
        }
        const vl = voidLabel(s);
        if (vl) {
          drawText(ctx, vl, px + 58, py + 118, {
            size: 14,
            color: noTrumpArr[s] ? '#ff7b7b' : '#ffd166',
            bold: true,
            maxWidth: 184,
          });
        }
        ctx.restore();
      };

      const right = (me + 1) % 4;
      const top = (me + 2) % 4;
      const left = (me + 3) % 4;
      drawBox(top, w / 2 - 125, 10);
      drawBox(left, 14, 152);
      drawBox(right, w - 264, 152);

      const rowWidth = (count: number, rw: number) => {
        if (count <= 0) return 0;
        let step = rw * 0.64;
        const maxw = w * 0.38;
        if (count > 1 && step * (count - 1) + rw > maxw) {
          step = (maxw - rw) / (count - 1);
        }
        return step * (count - 1) + rw;
      };
      const drawRow = (cards: number[], px: number, py: number, rw: number, rh: number) => {
        if (!cards.length) return;
        let step = rw * 0.64;
        const maxw = w * 0.38;
        if (cards.length > 1 && step * (cards.length - 1) + rw > maxw) {
          step = (maxw - rw) / (cards.length - 1);
        }
        for (let i = 0; i < cards.length; i++) {
          drawCard(ctx, px + i * step, py, rw, rh, Number(cards[i]));
        }
      };

      let trick = (state.trick as Array<[number, number[]]>) ?? [];
      let best = Number(state.best_seat ?? -1);
      let faded = false;
      const lastTrick = (state.last_trick as Array<[number, number[]]>) ?? [];
      if (trick.length === 0 && lastTrick.length > 0 && !state.over && !state.sub_over) {
        trick = lastTrick;
        best = Number(state.last_winner ?? -1);
        faded = true;
      }

      const meY = h - ch - 96 - sh - 24;
      const midY = (150 + meY) / 2;
      const dirs: [number, number][] = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ];

      for (const p of trick) {
        const s = Number(p[0]);
        const cards = p[1] ?? [];
        const rel = (s - me + 4) % 4;
        const tw = rowWidth(cards.length, sw);
        let px = 0;
        let py = 0;
        if (rel === 0) {
          px = (w - tw) / 2;
          py = meY;
        } else if (rel === 1) {
          px = w - 280 - tw;
          py = midY - sh / 2;
        } else if (rel === 2) {
          px = (w - tw) / 2;
          py = 142;
        } else {
          px = 280;
          py = midY - sh / 2;
        }
        let fx = 0;
        let fy = 0;
        if (!faded) {
          const e = easeOutCubic((now - (animRef.current.tFly[s] ?? -100000)) / 280);
          fx = dirs[rel][0] * 170 * (1 - e);
          fy = dirs[rel][1] * 170 * (1 - e);
        }
        ctx.save();
        if (faded) ctx.globalAlpha = 0.65;
        drawRow(cards, px + fx, py + fy, sw, sh);
        ctx.restore();
        if (s === best) {
          drawText(ctx, '最大', px + fx, py + fy - 6, { size: 17, color: '#ffe066', bold: true });
        }
      }
      if (faded) {
        drawText(ctx, '（上一轮）', w / 2, midY + sh / 2 + 26, {
          size: 17,
          color: 'rgba(255,255,255,0.75)',
          align: 'center',
        });
      }

      const bottom = (state.bottom as number[]) ?? [];
      if (bottom.length > 0 && !state.over && !state.sub_over) {
        drawText(ctx, '我扣的底牌：', 12, 306, { size: 15, color: 'rgba(255,255,255,0.85)' });
        drawRow(bottom, 12, 314, sw * 0.6, sh * 0.6);
      }

      if (state.over || state.sub_over) {
        const bw = Math.min(680, w - 40);
        const bx = (w - bw) / 2;
        const by = 142;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
        ctx.fillRect(bx, by, bw, 210);
        ctx.strokeStyle = '#d9a521';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, 210);
        const winArr = (state.over ? (state.winners as number[]) : (state.hand_winners as number[])) ?? [];
        const won = mySeat >= 0 && winArr.includes(mySeat);
        let head = won ? '我方赢下这一副！' : '对方赢下这一副';
        if (state.over) {
          head = won ? `🎉 我方打过${rankText(Number(state.target_lv ?? 14))}，赢得整场！` : '对方率先打过级，本完整局结束';
        }
        drawText(ctx, head, w / 2, by + 40, { size: 26, color: '#ffe066', align: 'center', bold: true });
        drawText(ctx, fixNames(String(state.event ?? ''), names), bx + 20, by + 84, {
          size: 17,
          color: '#ffffff',
          maxWidth: bw - 40,
        });
        drawText(ctx, '底牌：', bx + 20, by + 152, { size: 17, color: '#ffffff' });
        drawRow(bottom, bx + 80, by + 126, sw * 0.6, sh * 0.6);
        ctx.restore();
      }

      const selfVoid = voidLabel(me);
      drawCartoonAvatar(ctx, 32, h - ch - 40, 16, avatarSeedForSeat(me, nm(names, me)), {
        active: cur === me && !state.over && !state.sub_over,
        isSelf: true,
        badge: me === dl ? '庄' : undefined,
      });
      drawText(ctx, `${nm(names, me)}（${teamTag(me)}）  ${hand.length}张${selfVoid ? '  ' + selfVoid : ''}`, 56, h - ch - 35, {
        size: 18,
        color: cur === me ? '#ffe066' : '#ffffff',
        bold: true,
        maxWidth: w - 72,
      });

      const n = hand.length;
      if (n > 0) {
        const spacing = Math.min(cw * 0.76, (w - 28 - cw) / Math.max(n - 1, 1));
        const total = spacing * (n - 1) + cw;
        const x0 = (w - total) / 2;
        const y0 = h - ch - 8;
        const hits: CardHit[] = [];
        for (let i = 0; i < n; i++) {
          const c = Number(hand[i]);
          const isSel = selected.has(c);
          const dealE = easeOutCubic((now - animRef.current.dealMs - i * 22) / 240);
          const dy = (1 - dealE) * 260;
          const y = y0 - (isSel ? 20 : 0) + dy;
          drawCard(ctx, x0 + i * spacing, y, cw, ch, c, isSel);
          hits.push({ c, x: x0 + i * spacing, y: y0 - (isSel ? 20 : 0), w: cw, h: ch });
        }
        hitsRef.current = hits;
      }
      return now < animRef.current.until;
    },
    [state, mySeat, names, hand, selected, ctxRules],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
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

  const myTurn = !state.over && !state.sub_over && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;
  const ph = String(state.phase ?? '');
  const lead = useMemo(() => (state.lead_cards as number[]) ?? [], [state.lead_cards]);

  const playCards = useMemo(
    () => (cards: number[]) => {
      if (!cards.length) {
        Net.showToast('请先点选要出的牌');
        return;
      }
      if (lead.length === 0) {
        if (!sameSuit(cards, ctxRules)) {
          Net.showToast('首家出的牌必须是同一花色（或都是主牌）');
          return;
        }
      } else {
        const err = checkFollow(hand, cards, lead, ctxRules);
        if (err) {
          Net.showToast(err);
          return;
        }
      }
      Net.sendAction({ type: 'play', cards });
    },
    [hand, lead, ctxRules],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!myTurn) return;
      if (e.key === 'Enter' || e.key === ' ') {
        if (ph === 'play') {
          e.preventDefault();
          playCards(hand.filter((c) => selected.has(c)));
        } else if (ph === 'bury' && selected.size === 8) {
          e.preventDefault();
          Net.sendAction({ type: 'bury', cards: hand.filter((c) => selected.has(c)) });
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (ph === 'bury') {
          e.preventDefault();
          setSelected(new Set(burySuggest(hand, ctxRules)));
        } else if (ph === 'play') {
          e.preventDefault();
          const pick = lead.length === 0 ? leadSuggest(hand, ctxRules) : followPlay(hand, lead, ctxRules, 'low');
          setSelected(new Set(pick));
        }
      } else if (e.key === 'Escape') {
        setSelected(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [myTurn, ph, hand, ctxRules, selected, lead, playCards]);

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!myTurn) return;
    if (ph === 'bury') {
      const cards = hand.filter((c) => selected.has(c));
      if (cards.length === 8) Net.sendAction({ type: 'bury', cards });
      else Net.showToast('请选择8张牌扣底');
      return;
    }
    if (ph !== 'play') return;
    const cards = hand.filter((c) => selected.has(c));
    if (cards.length > 0) {
      playCards(cards);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const it = hits[i];
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
        playCards([it.c]);
        return;
      }
    }
  };

  const declareSuitClass = (s: number): string => {
    if (s === 0 || s === 2) return 'bg-[#111827] hover:bg-[#1f2937] text-white border-white/55';
    if (s === 1 || s === 3) return 'bg-[#c81e1e] hover:bg-[#dc2626] text-white border-[#fca5a5]';
    return 'bg-[#6d28d9] hover:bg-[#7c3aed] text-[#fef08a] border-[#d8b4fe]';
  };

  const actions = useMemo(() => {
    const out: Array<{ label: string; disabled?: boolean; highlight?: boolean; btnClass?: string; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const nextLv = levelText(Number(state.next_level ?? state.level ?? 2));
        out.push({
          label: `继续打${nextLv}（下一副）`,
          highlight: true,
          onClick: () => Net.sendAction({ type: 'next_hand' }),
        });
      }
      return out;
    }
    if (!myTurn) return out;
    if (ph === 'declare') {
      const opts = (state.declare_opts as Array<{ label: string; suit: number; str: number }>) ?? [];
      for (const o of opts) {
        out.push({
          label: o.label,
          btnClass: declareSuitClass(Number(o.suit)),
          onClick: () => Net.sendAction({ type: 'declare', suit: o.suit, str: o.str }),
        });
      }
      out.push({ label: '不亮', onClick: () => Net.sendAction({ type: 'declare', pass: true }) });
    } else if (ph === 'bury') {
      out.push({ label: '重选', onClick: () => setSelected(new Set()) });
      out.push({
        label: '提示',
        onClick: () => setSelected(new Set(burySuggest(hand, ctxRules))),
      });
      out.push({
        label: `扣底（已选${selected.size}/8）`,
        disabled: selected.size !== 8,
        onClick: () => {
          const cards = hand.filter((c) => selected.has(c));
          if (cards.length !== 8) {
            Net.showToast('请选择8张牌扣底');
            return;
          }
          Net.sendAction({ type: 'bury', cards });
        },
      });
    } else if (ph === 'play') {
      out.push({ label: '重选', onClick: () => setSelected(new Set()) });
      out.push({
        label: '提示',
        onClick: () => {
          const pick = lead.length === 0 ? leadSuggest(hand, ctxRules) : followPlay(hand, lead, ctxRules, 'low');
          setSelected(new Set(pick));
        },
      });
      out.push({
        label: '出牌',
        onClick: () => playCards(hand.filter((c) => selected.has(c))),
      });
    }
    return out;
  }, [state.sub_over, state.next_level, state.level, mySeat, myTurn, ph, state.declare_opts, hand, ctxRules, selected, lead, playCards]);

  const followHint = String(state.follow_hint ?? '');

  return (
    <div className="relative w-full h-full select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onContextMenu={onContextMenu}
        className="w-full h-full block cursor-pointer"
      />
      {callout && (
        <div className="absolute top-3 right-3 pointer-events-none z-20 max-w-[340px]">
          <div
            className={`px-4 py-2 rounded-xl font-extrabold text-sm md:text-base shadow-xl border backdrop-blur-sm ${
              callout.kind === 'bomb'
                ? 'bg-red-900/90 border-amber-300 text-amber-200'
                : callout.kind === 'trump'
                ? 'bg-amber-900/90 border-yellow-300 text-yellow-100'
                : callout.kind === 'alert'
                ? 'bg-rose-950/90 border-red-400 text-red-200'
                : 'bg-emerald-950/90 border-emerald-300/60 text-emerald-100'
            }`}
          >
            {fixNames(callout.text, names)}
          </div>
        </div>
      )}
      {myTurn && ph === 'play' && followHint && (
        <div
          className="absolute inset-x-0 flex justify-center pointer-events-none z-10"
          style={{ bottom: 'calc(min(18%, 128px) + 84px)' }}
        >
          <div className="px-4 py-1 rounded-full bg-black/75 border border-amber-300/50 text-amber-100 text-xs md:text-sm font-bold shadow-lg">
            {followHint}
          </div>
        </div>
      )}
      {actions.length > 0 && (
        <div
          className="absolute inset-x-0 flex flex-wrap items-center justify-center gap-3 pointer-events-none"
          style={{ bottom: state.sub_over ? '22%' : 'calc(min(18%, 128px) + 26px)' }}
        >
          {actions.map((a, idx) => (
            <button
              key={idx}
              type="button"
              disabled={a.disabled}
              onClick={a.onClick}
              className={`pointer-events-auto min-w-[118px] h-12 px-4 rounded-xl font-bold text-lg shadow-lg border whitespace-nowrap cursor-pointer ${
                a.btnClass
                  ? a.btnClass
                  : a.highlight
                    ? 'bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] border-[#ffe066]'
                    : 'bg-[#2b7a4f] hover:bg-[#35935f] text-white border-white/15'
              } disabled:bg-[#233a2e]/75 disabled:text-white/40`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
