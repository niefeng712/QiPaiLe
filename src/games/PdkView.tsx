import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  canBeat,
  candidates,
  classify,
  maxCard,
  type PdkPattern,
  rank,
  rankText,
  suit,
} from '../shared/games/paodekuai/PdkRules';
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
  for (let i = 2; i >= 0; i--) {
    out = out.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  return out;
}

export function pdkStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 2; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const ml = Number(s.match_len ?? 1);
  const mr = Number(s.match_round ?? 1);
  const prog = ml > 1 ? `第${mr}/${ml}盘 ｜ ` : '';
  if (s.over) {
    const sc = ((ml > 1 ? s.match_scores : s.scores) as number[]) ?? [0, 0, 0];
    const d = seat >= 0 && seat < sc.length ? Number(sc[seat]) : 0;
    const winners = (s.winners as number[]) ?? [];
    const sign = d >= 0 ? `+${d}` : String(d);
    return `${prog}${winners.includes(seat) ? '你赢了整局！' : '整局结束。'} 本场累计 ${sign} 分 ｜ ${ev}`;
  }
  if (s.sub_over) {
    const sc = (s.scores as number[]) ?? [0, 0, 0];
    const ms = (s.match_scores as number[]) ?? sc;
    const d = seat >= 0 && seat < sc.length ? Number(sc[seat]) : 0;
    const m = seat >= 0 && seat < ms.length ? Number(ms[seat]) : d;
    const sign = d >= 0 ? `+${d}` : String(d);
    const msign = m >= 0 ? `+${m}` : String(m);
    return `${prog}本盘 ${sign} 分（累计 ${msign} 分）｜ 请点「继续下一盘」 ｜ ${ev}`;
  }
  const cur = Number(s.current_seat ?? -1);
  let tip = '';
  if (cur === seat) {
    tip = s.lead
      ? '轮到你出牌'
      : !(s.must ?? true)
        ? '轮到你：管上或要不起'
        : '轮到你：能管上就必须管';
  } else {
    tip = `等待 ${nm(names, cur)} 出牌…`;
  }
  return `${prog}${tip} ｜ ${ev}`;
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

export const PdkView: React.FC<PokerViewProps> = ({ state, room, mySeat, names }) => {
  const hand = useMemo(() => ((state.my_hand as number[]) ?? []), [state.my_hand]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const prevLenRef = useRef(0);
  const hitsRef = useRef<CardHit[]>([]);
  const hintRef = useRef<{ key: string; idx: number }>({ key: '', idx: 0 });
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
    if (!co) setCallout(null);
    return undefined;
  }, [state.callout]);

  useEffect(() => {
    const oldN = prevLenRef.current;
    prevLenRef.current = hand.length;
    if (hand.length !== oldN) {
      setSelected(new Set());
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
    if (rd !== animRef.current.roundSeen) {
      animRef.current.roundSeen = rd;
      animRef.current.dealMs = now;
      animRef.current.until = Math.max(animRef.current.until, now + 320 + hand.length * 22);
    }
  }, [state, hand]);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, isSel = false) => {
    const rk = rank(c);
    const su = suit(c) as SuitIndex;
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: rankText(rk),
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3,
      selected: isSel,
    });
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'card_felt');
      const me = mySeat >= 0 ? mySeat : 0;
      const right = (me + 1) % 3;
      const left = (me + 2) % 3;
      const counts = (state.counts as number[]) ?? [0, 0, 0];
      const table = (state.table as Array<Record<string, unknown>>) ?? [{}, {}, {}];
      const reveal = (state.reveal as number[][]) ?? [];
      const cur = Number(state.current_seat ?? -1);
      const ch = Math.max(72, Math.min(h * 0.19, w * 0.115, 134));
      const cw = ch / 1.4;
      const sw = cw * 0.72;
      const sh = ch * 0.72;
      const scoreOf = (i: number) => Number(room.scores[String(i)] ?? 0);

      const drawBox = (s: number, px: number, py: number) => {
        const isActive = s === cur && !state.over && !state.sub_over;
        ctx.save();
        roundRectPath(ctx, px, py, 224, 136, 12);
        ctx.fillStyle = isActive ? 'rgba(180, 128, 18, 0.42)' : 'rgba(8, 18, 28, 0.72)';
        ctx.fill();
        ctx.strokeStyle = isActive ? '#ffe066' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = isActive ? 2 : 1.2;
        ctx.stroke();

        drawCartoonAvatar(ctx, px + 29, py + 28, 19, avatarSeedForSeat(s, nm(names, s)), {
          active: isActive,
        });
        drawText(ctx, nm(names, s), px + 56, py + 31, { size: 17, color: '#fff', bold: true, maxWidth: 160 });
        const cnt = Number(counts[s] ?? 0);
        drawCardBack(ctx, px + 12, py + 54, 34, 48, 'blue');
        drawText(ctx, `${cnt} 张`, px + 54, py + 86, {
          size: 24,
          color: cnt <= 2 ? '#ff6b6b' : '#ffffff',
          bold: true,
        });
        if (!state.over && !state.sub_over && cnt > 0 && cnt <= 2) {
          const pulse = cnt === 1 ? 0.72 + 0.28 * Math.sin(now / 150) : 0.9;
          ctx.save();
          ctx.globalAlpha = pulse;
          roundRectPath(ctx, px + 132, py + 54, 82, 26, 6);
          ctx.fillStyle = cnt === 1 ? '#dc2626' : '#d97706';
          ctx.fill();
          drawText(ctx, cnt === 1 ? '🚨 报单!' : '⚠️ 剩2张', px + 173, py + 72, {
            size: 13,
            color: '#ffffff',
            align: 'center',
            bold: true,
          });
          ctx.restore();
          animRef.current.until = Math.max(animRef.current.until, now + 100);
        }
        drawText(ctx, `总分 ${scoreOf(s)}`, px + 12, py + 124, { size: 16, color: 'rgba(255,255,255,0.9)' });
        ctx.restore();
      };

      const drawRow = (cards: number[], ax: number, ay: number, rw: number, rh: number, fromRight: boolean) => {
        if (!cards.length) return;
        let step = rw * 0.70;
        const maxw = w * 0.46;
        if (cards.length > 1 && step * (cards.length - 1) + rw > maxw) {
          step = (maxw - rw) / (cards.length - 1);
        }
        const tw = step * (cards.length - 1) + rw;
        const x = fromRight ? ax - tw : ax;
        for (let i = 0; i < cards.length; i++) {
          drawCard(ctx, x + i * step, ay, rw, rh, Number(cards[i]));
        }
      };

      const drawTcards = (e: Record<string, unknown> | undefined, ax: number, ay: number, fromRight: boolean) => {
        if (!e) return;
        const k = String(e.kind ?? '');
        if (k === 'pass') {
          drawText(ctx, '要不起', fromRight ? ax - 16 : ax, ay + sh * 0.55, {
            size: 26,
            color: '#ffe066',
            align: fromRight ? 'right' : 'left',
            bold: true,
          });
          return;
        }
        if (k !== 'play') return;
        const cards = (e.cards as number[]) ?? [];
        drawRow(cards, ax, ay, sw, sh, fromRight);
        const tw = Math.min(sw * 0.70 * Math.max(cards.length - 1, 0) + sw, w * 0.46);
        drawText(ctx, String(e.desc ?? ''), fromRight ? ax - tw : ax, ay - 6, {
          size: 17,
          color: '#ffe066',
          bold: true,
        });
      };

      const fly = (seat: number, dx: number, dy: number): [number, number] => {
        const e = easeOutCubic((now - (animRef.current.tFly[seat] ?? -100000)) / 280);
        return [dx * 170 * (1 - e), dy * 170 * (1 - e)];
      };

      drawBox(left, 14, 14);
      drawBox(right, w - 238, 14);
      const [lfx, lfy] = fly(left, -1, 0);
      drawTcards(table[left], 24 + lfx, 166 + lfy, false);
      const [rfx, rfy] = fly(right, 1, 0);
      drawTcards(table[right], w - 24 + rfx, 166 + rfy, true);

      if (reveal.length === 3) {
        drawRow(reveal[left] ?? [], 24, 180 + sh, sw * 0.8, sh * 0.8, false);
        drawRow(reveal[right] ?? [], w - 24, 180 + sh, sw * 0.8, sh * 0.8, true);
      }

      const myY = h - ch - 94 - sh - 22;
      const mt = table[me];
      if (mt && String(mt.kind ?? '') === 'play') {
        const cards = (mt.cards as number[]) ?? [];
        const tw = Math.min(sw * 0.70 * Math.max(cards.length - 1, 0) + sw, w * 0.46);
        const [mfx, mfy] = fly(me, 0, 1);
        drawTcards(mt, (w - tw) / 2 + mfx, myY + mfy, false);
      } else if (mt && String(mt.kind ?? '') === 'pass') {
        drawText(ctx, '要不起', w / 2, myY + sh * 0.6, {
          size: 28,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });
      }

      const selfAlert = !state.over && !state.sub_over && hand.length > 0 && hand.length <= 2 ? (hand.length === 1 ? ' 🚨报单' : ' ⚠️剩2张') : '';
      drawCartoonAvatar(ctx, 32, h - ch - 40, 16, avatarSeedForSeat(me, nm(names, me)), {
        active: cur === me && !state.over && !state.sub_over,
        isSelf: true,
      });
      drawText(ctx, `${nm(names, me)}  ${hand.length}张${selfAlert}  总分${scoreOf(me)}`, 56, h - ch - 35, {
        size: 18,
        color: hand.length <= 2 && !state.over && !state.sub_over ? '#ff8080' : cur === me ? '#ffe066' : '#ffffff',
        bold: true,
      });

      const n = hand.length;
      if (n > 0) {
        const sp = Math.min(cw * 0.78, (w - 28 - cw) / Math.max(n - 1, 1));
        const x0 = (w - (sp * (n - 1) + cw)) / 2;
        const hits: CardHit[] = [];
        for (let i = 0; i < n; i++) {
          const c = Number(hand[i]);
          const isSel = selected.has(c);
          const dealE = easeOutCubic((now - animRef.current.dealMs - i * 22) / 240);
          const dy = (1 - dealE) * 260;
          const y = h - ch - 8 - (isSel ? 20 : 0) + dy;
          drawCard(ctx, x0 + i * sp, y, cw, ch, c, isSel);
          hits.push({ c, x: x0 + i * sp, y: h - ch - 8 - (isSel ? 20 : 0), w: cw, h: ch });
        }
        hitsRef.current = hits;
      }
      return now < animRef.current.until;
    },
    [state, room, mySeat, names, hand, selected],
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

  const mine = !state.over && !state.sub_over && mySeat >= 0 && Number(state.current_seat ?? -1) === mySeat;
  const prev = state.lead ? null : ((state.last_pattern as PdkPattern | null) ?? null);

  const nextSingleWarn = Boolean(state.next_single_warn);
  const nextSingleMax = String(state.next_single_max ?? '');

  const playCards = useMemo(
    () => (cards: number[]) => {
      if (!cards.length) {
        Net.showToast('请先点选要出的牌');
        return;
      }
      const p = classify(cards, cards.length === hand.length);
      if (!p) {
        Net.showToast('这不是有效的牌型');
        return;
      }
      if (!canBeat(p, prev)) {
        Net.showToast('管不上上家的牌');
        return;
      }
      if (cards.length === 1 && nextSingleWarn && hand.length > 0 && rank(cards[0]) !== rank(maxCard(hand))) {
        const mxLabel = nextSingleMax || rankText(rank(maxCard(hand)));
        Net.showToast(`下家已报单，出单张必须出最大牌（${mxLabel}）`);
        return;
      }
      Net.sendAction({ type: 'play', cards });
    },
    [hand, prev, nextSingleWarn, nextSingleMax],
  );

  const runHint = useMemo(
    () => () => {
      const key = JSON.stringify(state.table ?? []) + ':' + hand.length + ':' + String(nextSingleWarn);
      let list = candidates(hand, prev);
      const fc = Number(state.first_card ?? -1);
      if (fc >= 0) {
        list = list.filter((it) => it[0].includes(fc));
      }
      if (nextSingleWarn && hand.length > 0) {
        const mxRank = rank(maxCard(hand));
        list = list.filter((it) => it[0].length !== 1 || rank(it[0][0]) === mxRank);
      }
      if (!list.length) {
        Net.showToast('没有能管上的牌，点「要不起」');
        return;
      }
      if (hintRef.current.key !== key) {
        hintRef.current = { key, idx: 0 };
      } else {
        hintRef.current.idx += 1;
      }
      const pick = list[hintRef.current.idx % list.length][0];
      setSelected(new Set(pick.map(Number)));
    },
    [state.table, state.first_card, hand, prev, nextSingleWarn],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!mine) return;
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
  }, [mine, state.lead, hand, selected, playCards, runHint]);

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!mine) return;
    const picked = hand.filter((c) => selected.has(Number(c)));
    if (picked.length > 0) {
      playCards(picked);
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
    if (!state.lead) {
      setSelected(new Set());
      Net.sendAction({ type: 'pass' });
    }
  };

  return (
    <div className="relative w-full h-full select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onContextMenu={onContextMenu}
        className="w-full h-full block cursor-pointer"
      />
      {Boolean(state.sub_over) && mySeat >= 0 && (
        <div
          className="absolute inset-x-0 flex items-center justify-center gap-3 pointer-events-none"
          style={{ bottom: '42%' }}
        >
          <button
            type="button"
            onClick={() => Net.sendAction({ type: 'next_hand' })}
            className="pointer-events-auto min-w-[160px] h-12 px-5 rounded-xl bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] font-bold text-lg shadow-lg border border-[#ffe066] whitespace-nowrap cursor-pointer"
          >
            继续下一盘（第{Number(state.match_round ?? 1) + 1}/{Number(state.match_len ?? 3)}盘）
          </button>
        </div>
      )}
      {callout && (
        <div className="absolute top-4 inset-x-0 flex justify-center pointer-events-none z-20">
          <div
            className={`px-5 py-2 rounded-full font-extrabold text-base md:text-lg shadow-xl border backdrop-blur-sm ${
              callout.kind === 'bomb'
                ? 'bg-red-900/90 border-amber-300 text-amber-200'
                : callout.kind === 'alert'
                ? 'bg-amber-950/90 border-red-400 text-red-200'
                : 'bg-emerald-950/90 border-emerald-300/60 text-emerald-100'
            }`}
          >
            {fixNames(callout.text, names)}
          </div>
        </div>
      )}
      {mine && (nextSingleWarn || (!state.lead && (state.must ?? true))) && (
        <div
          className="absolute inset-x-0 flex justify-center pointer-events-none z-10"
          style={{ bottom: 'calc(min(19%, 134px) + 84px)' }}
        >
          <div
            className={`px-4 py-1 rounded-full text-xs md:text-sm font-bold shadow-lg border ${
              nextSingleWarn
                ? 'bg-red-950/90 border-red-400/75 text-red-100'
                : 'bg-amber-950/85 border-amber-400/60 text-amber-200'
            }`}
          >
            {nextSingleWarn
              ? `⚠️ 下家已报单（剩1张）！出单张必须出最大牌 ${nextSingleMax}`
              : '⚠️ 有大必压规则生效：有能管上的牌必须出牌'}
          </div>
        </div>
      )}
      {mine && (
        <div
          className="absolute inset-x-0 flex items-center justify-center gap-3 pointer-events-none"
          style={{ bottom: 'calc(min(19%, 134px) + 26px)' }}
        >
          <button
            type="button"
            disabled={Boolean(state.lead)}
            onClick={() => {
              setSelected(new Set());
              Net.sendAction({ type: 'pass' });
            }}
            className="pointer-events-auto min-w-[112px] h-12 px-4 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-lg shadow-lg border border-white/15"
          >
            要不起
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="pointer-events-auto min-w-[100px] h-12 px-4 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] text-white font-bold text-lg shadow-lg border border-white/15"
          >
            重选
          </button>
          <button
            type="button"
            onClick={runHint}
            className="pointer-events-auto min-w-[100px] h-12 px-4 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] text-white font-bold text-lg shadow-lg border border-white/15"
          >
            提示
          </button>
          <button
            type="button"
            onClick={() => playCards(hand.filter((c) => selected.has(Number(c))))}
            className="pointer-events-auto min-w-[112px] h-12 px-4 rounded-xl bg-[#d9a521] hover:bg-[#e8b632] text-[#2b1d00] font-bold text-lg shadow-lg"
          >
            出牌
          </button>
        </div>
      )}
    </div>
  );
};
