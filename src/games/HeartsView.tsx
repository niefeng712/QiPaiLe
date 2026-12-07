import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { HRT_RANK_TXT, hrtEffRank, hrtRank, hrtSuit } from '../shared/games/hearts/HeartsLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawCenterResultBox, drawLacqueredSeatBox } from './casinoChipCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, ScaledOverlay, useScaledHiDpiCanvas } from './useCanvas';

export function heartsStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  const ev = String(s.event ?? '');
  if (s.over) return ev;
  const phase = String(s.phase ?? 'play');
  const totals = (s.total_scores as number[]) ?? [0, 0, 0, 0];
  const cur = Number(s.cur ?? 0);
  const who = cur === seat ? '轮到你' : `轮到 ${names[cur] ?? `座位${cur + 1}`}`;
  const broken = s.hearts_broken ? '♥已破心' : '♥未破心';
  const scoreTxt = totals.map((sc, i) => `${names[i] ?? `P${i + 1}`}:${sc}`).join(' ');
  if (phase === 'pass') return `第${Number(s.sub_round ?? 1)}局 · 传牌阶段 ｜ 总分[${scoreTxt}] ｜ ${ev}`;
  return `第${Number(s.sub_round ?? 1)}局 第${Number(s.trick_no ?? 1)}/13墩 · ${who} · ${broken} ｜ 总分[${scoreTxt}]`;
}

interface HitCard {
  card: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const PASS_ARROW: Record<string, string> = {
  left: '← 向左家传 3 张牌',
  right: '→ 向右家传 3 张牌',
  across: '↑ 向对家传 3 张牌',
  hold: '本轮不传牌',
};

function fixNames(text: string, names: string[]): string {
  let out = text;
  for (let i = 3; i >= 0; i--) {
    const nm = names[i] ?? `玩家${i + 1}`;
    out = out.replaceAll(`座位${i + 1}`, nm).replaceAll(`玩家${i + 1}`, nm);
  }
  return out;
}

export const HeartsView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [selected, setSelected] = useState<number[]>([]);
  const [callout, setCallout] = useState<{ kind: string; text: string } | null>(null);
  const lastCalloutSeqRef = useRef(0);
  const hitsRef = useRef<HitCard[]>([]);
  const seatIdx = mySeat >= 0 ? mySeat : 0;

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

  const phase = String(state.phase ?? 'play');
  const passDir = String(state.pass_dir ?? 'left');
  const cur = Number(state.cur ?? 0);
  const subRound = Number(state.sub_round ?? 1);
  const targetScore = Number(state.target_score ?? 100);
  const heartsBroken = Boolean(state.hearts_broken ?? false);
  const hand = useMemo(() => (state.hand as number[]) ?? [], [state.hand]);
  const legalPlays = useMemo(() => new Set((state.legal_plays as number[]) ?? []), [state.legal_plays]);
  const receivedSet = useMemo(() => new Set((state.received_cards as number[]) ?? []), [state.received_cards]);
  const counts = useMemo(() => (state.counts as number[]) ?? [13, 13, 13, 13], [state.counts]);
  const trick = useMemo(
    () => (state.trick as Array<{ seat: number; card: number }>) ?? [],
    [state.trick],
  );
  const handScores = useMemo(() => (state.hand_scores as number[]) ?? [0, 0, 0, 0], [state.hand_scores]);
  const totalScores = useMemo(() => (state.total_scores as number[]) ?? [0, 0, 0, 0], [state.total_scores]);
  const passedDone = useMemo(() => (state.passed_done as boolean[]) ?? [false, false, false, false], [state.passed_done]);
  const passedCards = useMemo(() => (state.passed_cards as number[]) ?? [], [state.passed_cards]);
  const takenCards = useMemo(() => (state.taken_cards as number[][]) ?? [[], [], [], []], [state.taken_cards]);
  const lastTrickWinner = Number(state.last_trick_winner ?? -1);
  const trickActiveLen = Number(state.trick_active_len ?? 0);
  const ruleHint = fixNames(String(state.rule_hint ?? ''), names);

  // Clean selection when hand changes
  useEffect(() => {
    setSelected((prev) => prev.filter((c) => hand.includes(c)));
  }, [hand]);

  const drawWinCard = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    c: number,
    opts?: { selected?: boolean; highlight?: boolean; subtle?: boolean },
  ) => {
    const su = hrtSuit(c) as SuitIndex;
    const rk = hrtRank(c);
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: HRT_RANK_TXT[rk],
      rankNum: hrtEffRank(c),
      suit: su,
      isRed: su === 1 || su === 3,
      selected: opts?.selected,
      highlight: opts?.highlight,
      subtle: opts?.subtle,
      classic: true,
    });
  };

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h) => {
      hitsRef.current = [];

      drawRealisticTable(ctx, w, h, 'classic_baize');

      const relOrder = [
        { s: seatIdx, pos: 'bottom' as const },
        { s: (seatIdx + 1) % 4, pos: 'left' as const },
        { s: (seatIdx + 2) % 4, pos: 'top' as const },
        { s: (seatIdx + 3) % 4, pos: 'right' as const },
      ];

      const oppW = Math.max(36, Math.min(54, w * 0.06));
      const oppH = oppW * 1.4;

      // Draw Top, Left, Right opponents
      for (const { s, pos } of relOrder) {
        if (pos === 'bottom') continue;
        const cnt = Number(counts[s] ?? 0);
        const nm = names[s] ?? `玩家${s + 1}`;
        const isTurn = !state.over && phase === 'play' && cur === s;
        const hasSq = (takenCards[s] ?? []).includes(11);
        const plaqueTxt = `${nm}  本局:${handScores[s] ?? 0} 总:${totalScores[s] ?? 0}${hasSq ? ' ♠Q' : ''}`;

        if (pos === 'top') {
          const step = Math.min(18, Math.max(9, (w * 0.38) / Math.max(1, cnt)));
          const fanW = oppW + Math.max(0, cnt - 1) * step;
          const fx0 = (w - fanW) / 2;
          for (let i = 0; i < cnt; i++) {
            drawCardBack(ctx, fx0 + i * step, 14, oppW, oppH, 'win_blue');
          }
          const pw = 274;
          const px = w / 2 - pw / 2;
          const py = 14 + oppH + 6;
          ctx.save();
          drawLacqueredSeatBox(ctx, px, py, pw, 32, { active: isTurn, radius: 8 });
          drawCartoonAvatar(ctx, px + 18, py + 16, 13, avatarSeedForSeat(s, nm), { active: isTurn });
          drawText(ctx, plaqueTxt, px + 36, py + 16.5, {
            size: 12.5,
            color: isTurn ? '#ffe066' : '#ffffff',
            align: 'left',
            baseline: 'middle',
            bold: true,
            maxWidth: pw - 44,
          });
          ctx.restore();
        } else if (pos === 'left') {
          const x = 18;
          const step = Math.min(14, Math.max(7, (h * 0.34) / Math.max(1, cnt)));
          const fanH = oppW + Math.max(0, cnt - 1) * step;
          const y0 = Math.max(48, h * 0.43 - fanH / 2);
          for (let i = 0; i < cnt; i++) {
            drawCardBack(ctx, x, y0 + i * step, oppH * 0.86, oppW * 0.92, 'win_blue');
          }
          const pw = 212;
          ctx.save();
          drawLacqueredSeatBox(ctx, x, y0 - 34, pw, 30, { active: isTurn, radius: 8 });
          drawCartoonAvatar(ctx, x + 17, y0 - 19, 12, avatarSeedForSeat(s, nm), { active: isTurn });
          drawText(ctx, plaqueTxt, x + 34, y0 - 18.5, {
            size: 12,
            color: isTurn ? '#ffe066' : '#ffffff',
            align: 'left',
            baseline: 'middle',
            bold: true,
            maxWidth: pw - 42,
          });
          ctx.restore();
        } else if (pos === 'right') {
          const cardDrawW = oppH * 0.86;
          const x = w - 18 - cardDrawW;
          const step = Math.min(14, Math.max(7, (h * 0.34) / Math.max(1, cnt)));
          const fanH = oppW + Math.max(0, cnt - 1) * step;
          const y0 = Math.max(48, h * 0.43 - fanH / 2);
          for (let i = 0; i < cnt; i++) {
            drawCardBack(ctx, x, y0 + i * step, cardDrawW, oppW * 0.92, 'win_blue');
          }
          const pw = 212;
          const px = w - 18 - pw;
          ctx.save();
          drawLacqueredSeatBox(ctx, px, y0 - 34, pw, 30, { active: isTurn, radius: 8 });
          drawCartoonAvatar(ctx, px + 17, y0 - 19, 12, avatarSeedForSeat(s, nm), { active: isTurn });
          drawText(ctx, plaqueTxt, px + 34, y0 - 18.5, {
            size: 12,
            color: isTurn ? '#ffe066' : '#ffffff',
            align: 'left',
            baseline: 'middle',
            bold: true,
            maxWidth: pw - 42,
          });
          ctx.restore();
        }
      }

      // Center table area: either Pass Banner or 4-seat Trick cards
      const cx = w / 2;
      const cy = h * 0.44;
      const tW = Math.max(58, Math.min(82, w * 0.088));
      const tH = tW * 1.4;

      if (phase === 'pass' && !state.over) {
        ctx.save();
        roundRectPath(ctx, cx - 175, cy - 42, 350, 84, 6);
        ctx.fillStyle = '#ece9d8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        drawText(ctx, PASS_ARROW[passDir] ?? '选择 3 张牌传出', cx, cy - 12, {
          size: 18,
          color: '#000080',
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
        const myPassed = passedDone[seatIdx];
        const hintLine = myPassed
          ? '已提交，等待其余玩家...'
          : `已选 ${selected.length}/3 张（左键选牌，右键或点击下方按钮传出）`;
        drawText(ctx, hintLine, cx, cy + 16, {
          size: 13,
          color: '#333333',
          align: 'center',
          baseline: 'middle',
        });
        ctx.restore();
      } else {
        // Subtle recessed trick ring on the felt
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, tW * 1.65, tH * 1.18, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.18)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        // Trick positions
        const offsets: Record<string, [number, number]> = {
          bottom: [0, tH * 0.46],
          left: [-tW * 0.92, 0],
          top: [0, -tH * 0.46],
          right: [tW * 0.92, 0],
        };
        for (const entry of trick) {
          const rel = relOrder.find((r) => r.s === entry.seat);
          if (!rel) continue;
          const [ox, oy] = offsets[rel.pos];
          const isWinCard = trickActiveLen === 0 && lastTrickWinner === entry.seat;
          drawWinCard(ctx, cx + ox - tW / 2, cy + oy - tH / 2, tW, tH, Number(entry.card), {
            highlight: isWinCard,
          });
        }

        // Hearts Broken subtle badge
        if (heartsBroken) {
          drawText(ctx, '♥ 已破心', cx, cy, {
            size: 12,
            color: 'rgba(255,215,215,0.65)',
            align: 'center',
            baseline: 'middle',
            bold: true,
          });
        }
      }

      if (state.over) {
        const winSet = new Set((state.winners as number[]) ?? []);
        const order = [0, 1, 2, 3].sort((a, b) => Number(totalScores[a] ?? 0) - Number(totalScores[b] ?? 0));
        const maxTot = Math.max(...order.map((s) => Number(totalScores[s] ?? 0)));
        const rows = order.map((s) => {
          const isWin = winSet.has(s);
          const hs = Number(handScores[s] ?? 0);
          const ts = Number(totalScores[s] ?? 0);
          const pName = names[s] ?? `玩家${s + 1}`;
          return {
            text: `${isWin ? '🏆 ' : ''}${pName} · 总分 ${ts} (本局 +${hs})`,
            color: isWin ? '#ffe066' : ts >= maxTot ? '#ff9e9e' : '#7dd3fc',
          };
        });
        drawCenterResultBox(ctx, {
          cx,
          cy,
          maxW: Math.min(440, Math.max(300, w - 480)),
          maxH: 170,
          title: `🏆 红心大战结束 · 目标 ${targetScore} 分`,
          rows,
          maxCols: 1,
        });
      }

      // Bottom Player's Hand
      const myCount = hand.length;
      if (myCount > 0) {
        const hcW = Math.max(62, Math.min(90, (w - 80) / 7.5, h * 0.22));
        const hcH = hcW * 1.4;
        const maxFanW = Math.min(w - 40, hcW + (myCount - 1) * (hcW * 0.56));
        const step = myCount > 1 ? Math.min(hcW * 0.58, (maxFanW - hcW) / (myCount - 1)) : 0;
        const totalW = hcW + (myCount - 1) * step;
        const x0 = (w - totalW) / 2;
        const baseY = h - hcH - 60;
        const myTurn = !state.over && ((phase === 'pass' && !passedDone[seatIdx]) || (phase === 'play' && cur === seatIdx));

        for (let i = 0; i < myCount; i++) {
          const c = Number(hand[i]);
          const isSel = selected.includes(c) || passedCards.includes(c);
          const isLegal = phase === 'play' && cur === seatIdx ? legalPlays.has(c) : true;
          const isReceived = receivedSet.has(c);
          const cxCard = x0 + i * step;
          const cyCard = baseY - (isSel ? 18 : isReceived ? 6 : 0);

          drawWinCard(ctx, cxCard, cyCard, hcW, hcH, c, {
            selected: isSel,
            highlight: !isSel && isReceived,
            subtle: myTurn && phase === 'play' && !isLegal,
          });
          hitsRef.current.push({
            card: c,
            x: cxCard,
            y: cyCard,
            w: i === myCount - 1 ? hcW : Math.max(step, 26),
            h: hcH,
          });
        }
      }

      // Self cartoon avatar plaque at bottom-left
      const myName = names[seatIdx] ?? `玩家${seatIdx + 1}`;
      const myIsTurn = !state.over && ((phase === 'pass' && !passedDone[seatIdx]) || (phase === 'play' && cur === seatIdx));
      const myHasSq = (takenCards[seatIdx] ?? []).includes(11);
      ctx.save();
      drawLacqueredSeatBox(ctx, 16, h - 52, 206, 36, { active: myIsTurn, isSelf: true, radius: 9 });
      drawCartoonAvatar(ctx, 36, h - 34, 14, avatarSeedForSeat(seatIdx, myName), {
        active: myIsTurn,
        isSelf: true,
      });
      drawText(ctx, `${myName} · 本:${handScores[seatIdx] ?? 0} 总:${totalScores[seatIdx] ?? 0}${myHasSq ? ' ♠Q' : ''}`, 56, h - 33, {
        size: 12.5,
        color: '#ffffff',
        baseline: 'middle',
        bold: true,
        maxWidth: 158,
      });
      ctx.restore();

      return false;
    },
    [
      seatIdx,
      phase,
      passDir,
      cur,
      heartsBroken,
      hand,
      legalPlays,
      receivedSet,
      counts,
      trick,
      handScores,
      totalScores,
      passedDone,
      passedCards,
      takenCards,
      lastTrickWinner,
      trickActiveLen,
      selected,
      names,
      state.over,
    ],
    { minW: 860, minH: 540 },
  );

  const cardAtPointer = (e: React.MouseEvent<HTMLCanvasElement>): number | null => {
    const { x: px, y: py } = toPoint(e);
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        return h.card;
      }
    }
    return null;
  };

  const submitPass = (cards: number[]) => {
    if (cards.length !== 3) {
      Net.showToast('请选择 3 张牌再传出');
      return;
    }
    Net.sendAction({ type: 'pass', cards });
    setSelected([]);
  };

  const submitPlay = (card: number) => {
    Net.sendAction({ type: 'play', card });
    setSelected([]);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || e.button !== 0) return;
    const card = cardAtPointer(e);
    if (card === null) {
      setSelected([]);
      return;
    }

    if (phase === 'pass') {
      if (passedDone[seatIdx]) return;
      setSelected((prev) => {
        if (prev.includes(card)) return prev.filter((x) => x !== card);
        if (prev.length >= 3) return [...prev.slice(1), card];
        return [...prev, card];
      });
      return;
    }

    if (cur !== seatIdx) return;
    if (!legalPlays.has(card)) {
      Net.showToast('当前不能出这张牌（需跟同花色，首墩先出♣2且未破心不能先领出♥）');
      return;
    }
    if (selected.length === 1 && selected[0] === card) {
      submitPlay(card);
    } else {
      setSelected([card]);
    }
  };

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (state.over) return;
    const card = cardAtPointer(e);
    if (phase === 'pass') {
      if (passedDone[seatIdx]) return;
      if (card !== null && !selected.includes(card) && selected.length < 3) {
        const next = [...selected, card];
        if (next.length === 3) {
          submitPass(next);
        } else {
          setSelected(next);
        }
        return;
      }
      if (selected.length === 3) submitPass(selected);
      return;
    }
    if (cur !== seatIdx) return;
    if (card !== null && legalPlays.has(card)) {
      submitPlay(card);
    } else if (selected.length === 1 && legalPlays.has(selected[0])) {
      submitPlay(selected[0]);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (state.over) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (phase === 'pass' && !passedDone[seatIdx] && selected.length === 3) {
          submitPass(selected);
        } else if (phase === 'play' && cur === seatIdx) {
          if (selected.length === 1 && legalPlays.has(selected[0])) {
            submitPlay(selected[0]);
          } else if (legalPlays.size === 1) {
            const [only] = Array.from(legalPlays);
            submitPlay(only);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const myHasSq = (takenCards[seatIdx] ?? []).includes(11);

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden">
      {/* Classic Windows XP Hearts top info ribbon */}
      <div className="xp-ribbon flex items-center justify-between gap-2 px-2 sm:px-3 py-1 text-xs text-black shrink-0 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-2 font-bold tabular-nums shrink-0">
          <span className="text-[#c62828]">♥ 红心大战 (Hearts)</span>
          <span className="text-[#444]">· 第 {subRound} 局 · 目标 {targetScore} 分</span>
        </div>
        <div className="flex items-center gap-3 font-medium tabular-nums shrink-0">
          <span>{names[seatIdx] ?? '你'}: 本局 {handScores[seatIdx] ?? 0} 分 / 总 {totalScores[seatIdx] ?? 0} 分{myHasSq ? ' ♠Q' : ''}</span>
          <span className="text-[#666] hidden md:inline">右键直接出牌 · Space/Enter 确认</span>
        </div>
      </div>

      {/* Contextual Windows XP Rule Hint Strip */}
      {!state.over && ruleHint && (
        <div className="px-2 sm:px-3 py-0.5 sm:py-1 text-xs font-bold text-[#1f1400] border-b border-[#aca899] bg-[#fff9db] shrink-0 text-center truncate" title={ruleHint}>
          💡 规则提示：{ruleHint}
        </div>
      )}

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
              className="pointer-events-none absolute top-3 right-3 xp-bevel-out px-3.5 py-1.5 text-xs font-bold text-black"
              style={{ backgroundColor: callout.kind === 'danger' ? '#ffebee' : '#fff9db' }}
            >
              {callout.text}
            </div>
          )}
          {!state.over && (
            <div className="absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-3 pointer-events-none">
              {phase === 'pass' && !passedDone[seatIdx] && (
                <button
                  type="button"
                  disabled={selected.length !== 3}
                  onClick={() => submitPass(selected)}
                  className="pointer-events-auto xp-btn px-5 py-1.5 text-sm font-bold text-black tabular-nums disabled:opacity-50 cursor-pointer rounded-xs"
                >
                  确认传牌 ({selected.length}/3)
                </button>
              )}
              {phase === 'play' && cur === seatIdx && (
                <button
                  type="button"
                  disabled={!(selected.length === 1 && legalPlays.has(selected[0]))}
                  onClick={() => submitPlay(selected[0])}
                  className="pointer-events-auto xp-btn px-5 py-1.5 text-sm font-bold text-black disabled:opacity-50 cursor-pointer rounded-xs"
                >
                  出牌 [Space]
                </button>
              )}
            </div>
          )}
        </ScaledOverlay>
      </div>
    </div>
  );
};
