import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TractorIcon } from '../components/TractorIcon';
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
import { drawDealerCrownBadge } from './casinoChipCanvas';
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

interface CardHit {
  c: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WinTractorView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const hand = useMemo(() => (state.my_hand as number[]) ?? [], [state.my_hand]);
  const ctxRules = useMemo(
    () => makeCtx(Number(state.level ?? 2), Number(state.trump ?? -2)),
    [state.level, state.trump],
  );
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const prevLenRef = useRef(0);
  const hitsRef = useRef<CardHit[]>([]);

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
  }, [hand]);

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
      classic: true,
    });
  };

  const me = mySeat >= 0 ? mySeat : 0;
  const cur = Number(state.current_seat ?? -1);
  const lv = (state.levels as number[]) ?? [2, 2];
  const mineLv = Number(lv[me % 2] ?? 2);
  const theirsLv = Number(lv[1 - (me % 2)] ?? 2);
  const trump = Number(state.trump ?? -2);
  const points = Number(state.points ?? 0);
  const dealer = Number(state.dealer ?? -1);

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'classic_baize');

      const counts = (state.counts as number[]) ?? [0, 0, 0, 0];
      const ch = Math.max(68, Math.min(h * 0.19, w * 0.105, 118));
      const cw = ch / 1.4;
      const sw = cw * 0.68;
      const sh = ch * 0.68;

      const teamTag = (s: number) => {
        const t = s % 2 === me % 2 ? '我方' : '对方';
        return s === dealer ? `${t}·庄` : t;
      };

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

      const boxW = 216;
      const drawWinBox = (s: number, px: number, py: number) => {
        const vl = voidLabel(s);
        const bh = vl ? 92 : 76;
        const isBanker = s === dealer && dealer >= 0;
        ctx.save();
        ctx.fillStyle = s === cur ? '#fff7c2' : isBanker ? '#fdf2d6' : '#ece9d8';
        ctx.fillRect(px, py, boxW, bh);
        ctx.strokeStyle = isBanker ? '#f59e0b' : '#ffffff';
        ctx.lineWidth = isBanker ? 2.6 : 1.5;
        ctx.beginPath();
        ctx.moveTo(px, py + bh);
        ctx.lineTo(px, py);
        ctx.lineTo(px + boxW, py);
        ctx.stroke();
        ctx.strokeStyle = isBanker ? '#d97706' : '#606060';
        ctx.beginPath();
        ctx.moveTo(px + boxW, py);
        ctx.lineTo(px + boxW, py + bh);
        ctx.lineTo(px, py + bh);
        ctx.stroke();
        if (isBanker) {
          drawDealerCrownBadge(ctx, px + boxW - 4, py - 9, { label: '👑 庄家', align: 'right' });
        }

        drawText(ctx, `${nm(names, s)} (${teamTag(s)})`, px + 8, py + 17, {
          size: 13.5,
          color: '#000000',
          bold: true,
          maxWidth: boxW - 16,
        });
        drawCartoonAvatar(ctx, px + 26, py + 48, 16, avatarSeedForSeat(s, nm(names, s)), {
          active: s === cur && !state.over && !state.sub_over,
          badge: isBanker ? '庄' : undefined,
        });
        drawCardBack(ctx, px + 48, py + 28, 24, 34, 'win_blue');
        const cnt = Number(counts[s] ?? 0);
        drawText(ctx, `余 ${cnt} 张`, px + 78, py + 50, {
          size: 14,
          color: '#1f3b73',
          bold: true,
        });
        const decl = state.decl as Record<string, unknown> | undefined;
        if (decl && Number(decl.seat ?? -1) === s) {
          drawText(ctx, '★亮主', px + 148, py + 50, { size: 13, color: '#b71c1c', bold: true });
        }
        if (vl) {
          drawText(ctx, vl, px + 8, py + 83, {
            size: 12.5,
            color: noTrumpArr[s] ? '#c62828' : '#7a4900',
            bold: true,
            maxWidth: boxW - 16,
          });
        }
        ctx.restore();
      };

      const right = (me + 1) % 4;
      const top = (me + 2) % 4;
      const left = (me + 3) % 4;
      drawWinBox(top, w / 2 - boxW / 2, 10);
      drawWinBox(left, 12, 16);
      drawWinBox(right, w - boxW - 12, 16);

      const rowWidth = (count: number, rw: number) => {
        if (count <= 0) return 0;
        let step = rw * 0.62;
        const maxw = w * 0.36;
        if (count > 1 && step * (count - 1) + rw > maxw) {
          step = (maxw - rw) / (count - 1);
        }
        return step * (count - 1) + rw;
      };
      const drawRow = (cards: number[], px: number, py: number, rw: number, rh: number) => {
        if (!cards.length) return;
        let step = rw * 0.62;
        const maxw = w * 0.36;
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

      const meY = h - ch - 84 - sh - 18;
      const midY = (90 + meY) / 2;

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
          px = w - 236 - tw;
          py = midY - sh / 2;
        } else if (rel === 2) {
          px = (w - tw) / 2;
          py = 104;
        } else {
          px = 236;
          py = midY - sh / 2;
        }
        ctx.save();
        if (faded) ctx.globalAlpha = 0.65;
        drawRow(cards, px, py, sw, sh);
        ctx.restore();
        if (s === best) {
          drawText(ctx, '最大', px, py - 6, { size: 14, color: '#ffff00', bold: true });
        }
      }

      const bottom = (state.bottom as number[]) ?? [];
      if (bottom.length > 0 && !state.over && !state.sub_over) {
        drawText(ctx, '扣底牌：', 12, 112, { size: 13, color: '#ffffff' });
        drawRow(bottom, 12, 122, sw * 0.56, sh * 0.56);
      }

      if (state.over || state.sub_over) {
        const bw = Math.min(580, w - 36);
        const bx = (w - bw) / 2;
        const by = 104;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(bx + 4, by + 5, bw, 208);
        ctx.fillStyle = '#ece9d8';
        ctx.fillRect(bx, by, bw, 208);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by + 208);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + bw, by);
        ctx.stroke();
        ctx.strokeStyle = '#404040';
        ctx.beginPath();
        ctx.moveTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + 208);
        ctx.lineTo(bx, by + 208);
        ctx.stroke();
        // Authentic Windows Classic blue gradient title bar
        const tg = ctx.createLinearGradient(bx + 3, by + 3, bx + bw - 3, by + 3);
        tg.addColorStop(0, '#0a246a');
        tg.addColorStop(1, '#a6caf0');
        ctx.fillStyle = tg;
        ctx.fillRect(bx + 3, by + 3, bw - 6, 24);
        drawText(ctx, '拖拉机升级 · 结算战报', bx + 12, by + 16, {
          size: 13,
          color: '#ffffff',
          baseline: 'middle',
          bold: true,
        });
        const winArr = (state.over ? (state.winners as number[]) : (state.hand_winners as number[])) ?? [];
        const won = mySeat >= 0 && winArr.includes(mySeat);
        let head = won ? '我方胜出本副！' : '对方胜出本副';
        if (state.over) {
          head = won ? `🏆 我方打过 ${rankText(Number(state.target_lv ?? 14))}，赢得全场！` : '对方率先打过级，本完整局结束';
        }
        drawText(ctx, head, w / 2, by + 52, { size: 22, color: '#000080', align: 'center', bold: true });
        drawText(ctx, fixNames(String(state.event ?? ''), names), bx + 18, by + 90, {
          size: 14,
          color: '#222222',
          maxWidth: bw - 36,
        });
        drawText(ctx, '底牌：', bx + 18, by + 150, { size: 14, color: '#000000', bold: true });
        drawRow(bottom, bx + 74, by + 124, sw * 0.56, sh * 0.56);
        ctx.restore();
      }

      const selfVl = voidLabel(me);
      if (!state.over && !state.sub_over) {
        const selfHudY = h - ch - 40;
        const meIsBanker = me === dealer && dealer >= 0;
        ctx.save();
        roundRectPath(ctx, 10, selfHudY - 20, selfVl ? 268 : 170, 40, 10);
        ctx.fillStyle = meIsBanker ? 'rgba(255, 245, 214, 0.96)' : 'rgba(236, 233, 216, 0.92)';
        ctx.fill();
        ctx.strokeStyle = meIsBanker ? '#f59e0b' : cur === me ? '#ffe066' : '#606060';
        ctx.lineWidth = meIsBanker || cur === me ? 2.2 : 1.2;
        ctx.stroke();
        if (meIsBanker) {
          drawDealerCrownBadge(ctx, 16, selfHudY - 38, { label: '👑 庄家', align: 'left' });
        }
        drawCartoonAvatar(ctx, 30, selfHudY, 15, avatarSeedForSeat(me, nm(names, me)), {
          active: cur === me,
          isSelf: true,
          badge: meIsBanker ? '庄' : undefined,
        });
        drawText(ctx, `${nm(names, me)}（你）`, 52, selfHudY - 2, {
          size: 13,
          color: '#111111',
          bold: true,
          maxWidth: 112,
        });
        drawText(ctx, selfVl ? `${teamTag(me)} · ${selfVl}` : teamTag(me), 52, selfHudY + 13, {
          size: 11.5,
          color: selfVl ? '#b71c1c' : '#1f3b73',
          bold: true,
          maxWidth: 205,
        });
        ctx.restore();
      }
      const n = hand.length;
      if (n > 0) {
        const spacing = Math.min(cw * 0.72, (w - 30 - cw) / Math.max(n - 1, 1));
        const total = spacing * (n - 1) + cw;
        const x0 = (w - total) / 2;
        const y0 = h - ch - 10;
        const hits: CardHit[] = [];
        for (let i = 0; i < n; i++) {
          const c = Number(hand[i]);
          const isSel = selected.has(c);
          const cy = y0 - (isSel ? 18 : 0);
          drawCard(ctx, x0 + i * spacing, cy, cw, ch, c, isSel);
          hits.push({ c, x: x0 + i * spacing, y: cy, w: cw, h: ch });
        }
        hitsRef.current = hits;
      }

      return false;
    },
    [state, mySeat, names, hand, selected, ctxRules, me, cur, dealer],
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

  const myTurn = !state.over && !state.sub_over && mySeat >= 0 && cur === mySeat;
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
    const { x: px, y: py } = toPoint(e);
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const it = hits[i];
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
        playCards([it.c]);
        return;
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'F2') {
        e.preventDefault();
        Net.startGame();
        return;
      }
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

  const declareSuitStyle = (s: number): React.CSSProperties => {
    if (s === 0 || s === 2) return { backgroundColor: '#1e293b', color: '#ffffff' };
    if (s === 1 || s === 3) return { backgroundColor: '#ffe4e6', color: '#c80019' };
    return { backgroundColor: '#f3e8ff', color: '#581c87' };
  };

  const trumpRibbonClass = (t: number): string => {
    if (t === 0 || t === 2) return 'bg-[#111827] text-white px-1.5 py-0.5 rounded-sm';
    if (t === 1 || t === 3) return 'bg-[#ffe4e6] text-[#c80019] px-1.5 py-0.5 rounded-sm border border-[#fca5a5]';
    if (t === -1) return 'bg-[#f3e8ff] text-[#6d28d9] px-1.5 py-0.5 rounded-sm border border-[#d8b4fe]';
    return 'text-[#555555]';
  };

  const actions = useMemo(() => {
    const out: Array<{ label: string; disabled?: boolean; btnStyle?: React.CSSProperties; onClick: () => void }> = [];
    if (state.sub_over) {
      if (mySeat >= 0) {
        const nextLv = levelText(Number(state.next_level ?? state.level ?? 2));
        out.push({
          label: `继续打${nextLv}（下一副）`,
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
          btnStyle: declareSuitStyle(Number(o.suit)),
          onClick: () => Net.sendAction({ type: 'declare', suit: o.suit, str: o.str }),
        });
      }
      out.push({ label: '不亮', onClick: () => Net.sendAction({ type: 'declare', pass: true }) });
    } else if (ph === 'bury') {
      out.push({ label: '重选', onClick: () => setSelected(new Set()) });
      out.push({
        label: '提示[H]',
        onClick: () => setSelected(new Set(burySuggest(hand, ctxRules))),
      });
      out.push({
        label: `扣底 (${selected.size}/8)`,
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
        label: '提示[H]',
        onClick: () => {
          const pick = lead.length === 0 ? leadSuggest(hand, ctxRules) : followPlay(hand, lead, ctxRules, 'low');
          setSelected(new Set(pick));
        },
      });
      out.push({
        label: '出牌 [Space]',
        onClick: () => playCards(hand.filter((c) => selected.has(c))),
      });
    }
    return out;
  }, [state.sub_over, state.next_level, state.level, mySeat, myTurn, ph, state.declare_opts, hand, ctxRules, selected, lead, playCards]);

  const followHint = String(state.follow_hint ?? '');

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden">
      {/* Classic Windows Tractor Menu & Status Ribbon with Tractor Icon */}
      <div className="xp-ribbon flex items-center justify-between gap-2 px-2 sm:px-3 py-1 text-xs text-black shrink-0 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-2 font-bold tabular-nums shrink-0">
          <TractorIcon size={18} />
          <span className="hidden sm:inline">拖拉机升级 (Windows版)</span>
          <span className="text-[#000080]">
            我方打{levelText(mineLv)} / 对方打{levelText(theirsLv)} (打2→过{rankText(Number(state.target_lv ?? 14))})
          </span>
          <span className={trumpRibbonClass(trump)}>主:{trumpText(trump)}</span>
          <span className="text-[#006400]">抓分:{points}/80</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[#555] hidden md:inline">右键出牌 · H提示 · F2重开整局</span>
          <button
            type="button"
            onClick={() => Net.startGame()}
            className="xp-btn px-2.5 py-0.5 text-xs font-medium cursor-pointer whitespace-nowrap rounded-xs"
          >
            重开整局[F2]
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden">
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
              style={{ bottom: 'calc(min(19%, 118px) + 92px)' }}
            >
              <div
                className={`xp-bevel-out px-4 py-1 text-sm font-bold ${
                  callout.kind === 'bomb' || callout.kind === 'alert' ? 'text-[#8b0000]' : 'text-[#000080]'
                }`}
                style={{
                  backgroundColor: callout.kind === 'bomb' || callout.kind === 'alert' ? '#ffe4e1' : '#fff7c2',
                }}
              >
                {fixNames(callout.text, names)}
              </div>
            </div>
          )}
          {myTurn && ph === 'play' && followHint && (
            <div
              className="absolute inset-x-0 flex justify-center pointer-events-none z-10"
              style={{ bottom: 'calc(min(19%, 118px) + 58px)' }}
            >
              <div className="xp-bevel-out px-3 py-0.5 text-xs font-bold text-black">
                {followHint}
              </div>
            </div>
          )}
          {actions.length > 0 && (
            <div
              className="absolute inset-x-0 flex flex-wrap items-center justify-center gap-2.5 pointer-events-none"
              style={{ bottom: state.sub_over ? '22%' : 'calc(min(19%, 118px) + 22px)' }}
            >
              {actions.map((a, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={a.disabled}
                  onClick={a.onClick}
                  className="pointer-events-auto xp-btn min-w-[96px] px-4 py-1.5 text-sm font-bold tabular-nums disabled:opacity-45 cursor-pointer whitespace-nowrap rounded-xs"
                  style={a.btnStyle}
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </ScaledOverlay>
      </div>
    </div>
  );
};
