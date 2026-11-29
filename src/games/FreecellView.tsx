import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { FC_RANK_TXT, fcIsRed, fcRank, fcSuit } from '../shared/games/freecell/FreecellLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawPokerCard, getFourColorCards, type SuitIndex } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

export function freecellStatusText(s: Record<string, unknown>): string {
  const ev = String(s.event ?? '');
  if (s.over) return ev;
  const fnds = (s.foundations as number[][]) ?? [[], [], [], []];
  const done = fnds.reduce((acc, p) => acc + p.length, 0);
  return `剩余 ${52 - done} 张 ｜ 步数 ${Number(s.moves ?? 0)} ｜ ${ev}`;
}

interface HitArea {
  kind: 'free' | 'found' | 'col' | 'col_empty';
  idx: number;
  cardIdx: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Selection {
  from: 'free' | 'found' | 'col';
  fromIdx: number;
  cardIdx: number;
}

const SUIT_MARKS = ['♠', '♥', '♣', '♦'];

function drawKingBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gaze: 'left' | 'right' | 'win',
): void {
  ctx.save();
  // Classic 3D sunken/raised Windows box around King portrait
  ctx.fillStyle = '#008000';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = '#004000';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, size, size);
  ctx.strokeStyle = '#00b800';
  ctx.beginPath();
  ctx.moveTo(x + size, y);
  ctx.lineTo(x + size, y + size);
  ctx.lineTo(x, y + size);
  ctx.stroke();

  const cx = x + size / 2;
  const cy = y + size * 0.56;
  const r = size * 0.25;

  // Royal blue cloak
  ctx.fillStyle = '#1b479e';
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.15, y + size - 3);
  ctx.lineTo(cx - r * 0.85, cy + r * 0.35);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.35);
  ctx.lineTo(cx + r * 1.15, y + size - 3);
  ctx.closePath();
  ctx.fill();

  // Face
  ctx.fillStyle = '#ffd1a3';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.1, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Gold crown
  ctx.fillStyle = '#ffdf22';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.75, cy - r * 0.58);
  ctx.lineTo(cx - r * 0.85, cy - r * 1.32);
  ctx.lineTo(cx - r * 0.32, cy - r * 0.9);
  ctx.lineTo(cx, cy - r * 1.42);
  ctx.lineTo(cx + r * 0.32, cy - r * 0.9);
  ctx.lineTo(cx + r * 0.85, cy - r * 1.32);
  ctx.lineTo(cx + r * 0.75, cy - r * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  // Eyes looking toward FreeCell (left), HomeCell (right), or grinning on win
  const dx = gaze === 'left' ? -1.4 : gaze === 'right' ? 1.4 : 0;
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx - r * 0.34 + dx, cy - r * 0.22, 2.2, 2.2);
  ctx.fillRect(cx + r * 0.14 + dx, cy - r * 0.22, 2.2, 2.2);

  // Smile / mustache
  ctx.beginPath();
  if (gaze === 'win') {
    ctx.arc(cx, cy + r * 0.12, r * 0.32, 0, Math.PI);
  } else {
    ctx.moveTo(cx - r * 0.28, cy + r * 0.22);
    ctx.lineTo(cx + r * 0.28, cy + r * 0.22);
  }
  ctx.stroke();
  ctx.restore();
}

export const FreecellView: React.FC<PokerViewProps> = ({ state }) => {
  const [sel, setSel] = useState<Selection | null>(null);
  const [hintBox, setHintBox] = useState<{ from: string; fromIdx: number; to: string; toIdx: number } | null>(null);
  const [gazeSide, setGazeSide] = useState<'left' | 'right'>('left');
  const hitsRef = useRef<HitArea[]>([]);
  const lastTapRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const free = useMemo(() => (state.free as Array<number | null>) ?? [null, null, null, null], [state.free]);
  const foundations = useMemo(() => (state.foundations as number[][]) ?? [[], [], [], []], [state.foundations]);
  const cols = useMemo(() => (state.cols as number[][]) ?? Array.from({ length: 8 }, () => []), [state.cols]);
  const doneCount = foundations.reduce((acc, p) => acc + p.length, 0);
  const remaining = 52 - doneCount;
  const won = Boolean(state.won ?? false);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, selected = false) => {
    const su = fcSuit(c) as SuitIndex;
    const rk = fcRank(c);
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: FC_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: fcIsRed(su),
      selected,
      classic: true,
    });
  };

  const drawSlot = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, red = false, hl = false) => {
    ctx.save();
    ctx.fillStyle = '#006800';
    ctx.fillRect(x, y, w, h);
    // Classic Windows FreeCell beveled recessed slot border
    ctx.strokeStyle = hl ? '#ffff00' : '#004000';
    ctx.lineWidth = hl ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    ctx.strokeStyle = hl ? '#ffff00' : '#00b400';
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.stroke();

    if (label) {
      const four = getFourColorCards();
      let slotColor = red ? 'rgba(255,110,110,0.52)' : 'rgba(255,255,255,0.34)';
      if (four) {
        if (label === '♥') slotColor = 'rgba(255, 110, 120, 0.65)';
        else if (label === '♦') slotColor = 'rgba(130, 185, 255, 0.65)';
        else if (label === '♣') slotColor = 'rgba(130, 240, 165, 0.62)';
        else if (label === '♠') slotColor = 'rgba(255, 255, 255, 0.42)';
      }
      drawText(ctx, label, x + w / 2, y + h / 2 + 2, {
        size: Math.max(15, Math.min(26, w * 0.32)),
        color: slotColor,
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
    }
    ctx.restore();
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h) => {
      hitsRef.current = [];
      ctx.fillStyle = '#008000';
      ctx.fillRect(0, 0, w, h);

      const kingSpace = Math.max(40, Math.min(62, w * 0.065));
      const cw = Math.max(42, Math.min((w - kingSpace - 88) / 8.8, h * 0.18, 90));
      const ch = cw * 1.4;
      const gap = Math.max(5, Math.min(14, (w - 8 * cw - kingSpace) / 9));
      const boardW = 8 * cw + 6 * gap + kingSpace + gap * 2;
      const x0 = Math.max(10, (w - boardW) / 2);
      const topY = 12;

      // 4 Free cells (left)
      for (let i = 0; i < 4; i++) {
        const fx = x0 + i * (cw + gap);
        const c = free[i];
        const isSel = sel?.from === 'free' && sel.fromIdx === i;
        const isHint = (hintBox?.from === 'free' && hintBox.fromIdx === i) || (hintBox?.to === 'free' && hintBox.toIdx === i);
        drawSlot(ctx, fx, topY, cw, ch, '', false, isHint);
        if (c !== null && c !== undefined) {
          drawCard(ctx, fx, topY, cw, ch, Number(c), isSel || isHint);
        }
        hitsRef.current.push({ kind: 'free', idx: i, cardIdx: 0, x: fx, y: topY, w: cw, h: ch });
      }

      // Classic Center Pixel King Portrait Box
      const kingX = x0 + 4 * cw + 3 * gap + gap;
      const kingSize = Math.min(kingSpace, ch * 0.56);
      drawKingBox(ctx, kingX + (kingSpace - kingSize) / 2, topY + (ch - kingSize) / 2, kingSize, won ? 'win' : gazeSide);

      // 4 Foundations (right)
      const rightX0 = kingX + kingSpace + gap;
      for (let f = 0; f < 4; f++) {
        const fx = rightX0 + f * (cw + gap);
        const fPile = foundations[f] ?? [];
        const isHintTo = hintBox?.to === 'found' && hintBox.toIdx === f;
        drawSlot(ctx, fx, topY, cw, ch, SUIT_MARKS[f], f === 1 || f === 3, isHintTo);
        if (fPile.length > 0) {
          const topCard = Number(fPile[fPile.length - 1]);
          const isSel = sel?.from === 'found' && sel.fromIdx === f;
          drawCard(ctx, fx, topY, cw, ch, topCard, isSel || isHintTo);
        }
        hitsRef.current.push({ kind: 'found', idx: f, cardIdx: fPile.length - 1, x: fx, y: topY, w: cw, h: ch });
      }

      // 8 Columns centered under full board width
      const tabW = 8 * cw + 7 * gap;
      const colGap = (boardW - 8 * cw) / 7;
      const tabX0 = x0;
      const tabY = topY + ch + 18;
      const availH = h - tabY - 24;
      for (let c = 0; c < 8; c++) {
        const cx = tabX0 + c * (cw + (tabW > 0 ? colGap : gap));
        const col = cols[c] ?? [];
        const isHintTo = hintBox?.to === 'col' && hintBox.toIdx === c;
        drawSlot(ctx, cx, tabY, cw, ch, '', false, isHintTo);
        if (col.length === 0) {
          hitsRef.current.push({ kind: 'col_empty', idx: c, cardIdx: 0, x: cx, y: tabY, w: cw, h: ch });
          continue;
        }
        const maxStep = Math.max(16, Math.min(26, ch * 0.26));
        const step = col.length > 1 ? Math.max(14, Math.min(maxStep, (availH - ch) / (col.length - 1))) : maxStep;
        for (let i = 0; i < col.length; i++) {
          const cy = tabY + i * step;
          const isSel = sel?.from === 'col' && sel.fromIdx === c && i >= sel.cardIdx;
          const isLast = i === col.length - 1;
          const isHintFrom = hintBox?.from === 'col' && hintBox.fromIdx === c && isLast;
          drawCard(ctx, cx, cy, cw, ch, Number(col[i]), isSel || isHintFrom || (isLast && isHintTo));
          hitsRef.current.push({
            kind: 'col',
            idx: c,
            cardIdx: i,
            x: cx,
            y: cy,
            w: cw,
            h: isLast ? ch : step,
          });
        }
      }

      return false;
    },
    [free, foundations, cols, sel, hintBox, gazeSide, won],
  );

  const runHint = () => {
    for (let i = 0; i < 4; i++) {
      const c = free[i];
      if (c !== null && c !== undefined && fcRank(Number(c)) === (foundations[fcSuit(Number(c))]?.length ?? 0) + 1) {
        setHintBox({ from: 'free', fromIdx: i, to: 'found', toIdx: fcSuit(Number(c)) });
        Net.showToast('提示：可将空当的牌收到回收区');
        return;
      }
    }
    for (let c = 0; c < 8; c++) {
      const col = cols[c] ?? [];
      if (col.length > 0) {
        const top = Number(col[col.length - 1]);
        const su = fcSuit(top);
        if (fcRank(top) === (foundations[su]?.length ?? 0) + 1) {
          setHintBox({ from: 'col', fromIdx: c, to: 'found', toIdx: su });
          Net.showToast(`提示：第${c + 1}列顶牌可收到回收区`);
          return;
        }
      }
    }
    for (let f = 0; f < 8; f++) {
      const col = cols[f] ?? [];
      if (col.length === 0) continue;
      const top = Number(col[col.length - 1]);
      for (let t = 0; t < 8; t++) {
        if (t === f) continue;
        const dst = cols[t] ?? [];
        if (dst.length > 0) {
          const dTop = Number(dst[dst.length - 1]);
          if (fcIsRed(fcSuit(top)) !== fcIsRed(fcSuit(dTop)) && fcRank(top) === fcRank(dTop) - 1) {
            setHintBox({ from: 'col', fromIdx: f, to: 'col', toIdx: t });
            Net.showToast(`提示：第${f + 1}列顶牌可接到第${t + 1}列`);
            return;
          }
        }
      }
    }
    setHintBox(null);
    Net.showToast('提示：可把挡路的牌暂存到左上角空当');
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || e.button === 2) return;
    setHintBox(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    setGazeSide(px < rect.width / 2 ? 'left' : 'right');

    const hits = hitsRef.current;
    let hit: HitArea | null = null;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        hit = h;
        break;
      }
    }
    if (!hit) {
      setSel(null);
      return;
    }

    const now = performance.now();
    const tapKey = `${hit.kind}:${hit.idx}:${hit.cardIdx}`;
    const isDouble = lastTapRef.current.key === tapKey && now - lastTapRef.current.ts < 420;
    lastTapRef.current = { key: tapKey, ts: now };

    if (isDouble && ((hit.kind === 'free' && free[hit.idx] !== null) || hit.kind === 'col')) {
      setSel(null);
      Net.sendAction({ type: 'auto_move', from: hit.kind, fromIdx: hit.idx, cardIdx: hit.cardIdx });
      return;
    }

    if (!sel) {
      if (hit.kind === 'free' && free[hit.idx] !== null) {
        setSel({ from: 'free', fromIdx: hit.idx, cardIdx: 0 });
      } else if (hit.kind === 'col') {
        setSel({ from: 'col', fromIdx: hit.idx, cardIdx: hit.cardIdx });
      } else if (hit.kind === 'found' && (foundations[hit.idx] ?? []).length > 0) {
        setSel({ from: 'found', fromIdx: hit.idx, cardIdx: 0 });
      }
      return;
    }

    if (
      (sel.from === 'free' && hit.kind === 'free' && sel.fromIdx === hit.idx) ||
      (sel.from === 'col' && hit.kind === 'col' && sel.fromIdx === hit.idx && sel.cardIdx === hit.cardIdx)
    ) {
      setSel(null);
      Net.sendAction({ type: 'auto_move', from: sel.from, fromIdx: sel.fromIdx, cardIdx: sel.cardIdx });
      return;
    }

    if (hit.kind === 'free') {
      Net.sendAction({ type: 'move', from: sel.from, fromIdx: sel.fromIdx, cardIdx: sel.cardIdx, to: 'free', toIdx: hit.idx });
      setSel(null);
      return;
    }
    if (hit.kind === 'found') {
      Net.sendAction({ type: 'move', from: sel.from, fromIdx: sel.fromIdx, cardIdx: sel.cardIdx, to: 'found', toIdx: hit.idx });
      setSel(null);
      return;
    }
    if (hit.kind === 'col' || hit.kind === 'col_empty') {
      Net.sendAction({ type: 'move', from: sel.from, fromIdx: sel.fromIdx, cardIdx: sel.cardIdx, to: 'col', toIdx: hit.idx });
      setSel(null);
      return;
    }
    setSel(null);
  };

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (state.over) return;
    setHintBox(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        if ((h.kind === 'free' && free[h.idx] !== null) || h.kind === 'col') {
          setSel(null);
          Net.sendAction({ type: 'auto_move', from: h.kind, fromIdx: h.idx, cardIdx: h.cardIdx });
          return;
        }
      }
    }
    setSel(null);
    Net.sendAction({ type: 'auto_collect' });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'F2') {
        e.preventDefault();
        setSel(null);
        Net.startGame();
        return;
      }
      if (state.over) return;
      if ((e.ctrlKey || e.metaKey || !e.shiftKey) && (e.key === 'z' || e.key === 'Z')) {
        if (state.can_undo) {
          e.preventDefault();
          setSel(null);
          Net.sendAction({ type: 'undo' });
        }
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        runHint();
      } else if (e.key === ' ') {
        e.preventDefault();
        setSel(null);
        Net.sendAction({ type: 'auto_collect' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden">
      {/* Classic Windows XP FreeCell menu bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 text-xs text-black border-b border-[#808080] shrink-0"
        style={{ backgroundColor: '#ece9d8' }}
      >
        <div className="flex items-center gap-2 font-bold">
          <span>👑 空当接龙 (FreeCell)</span>
          <span className="text-[#555] font-normal">· 剩余牌数: {remaining} · 步数: {Number(state.moves ?? 0)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={Boolean(state.over) || !state.can_undo}
            onClick={() => {
              setSel(null);
              Net.sendAction({ type: 'undo' });
            }}
            className="px-2.5 py-0.5 text-xs font-medium disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: '#ece9d8',
              borderTop: '1px solid #ffffff',
              borderLeft: '1px solid #ffffff',
              borderRight: '1px solid #808080',
              borderBottom: '1px solid #808080',
            }}
          >
            撤销[Z]
          </button>
          <button
            type="button"
            disabled={Boolean(state.over)}
            onClick={runHint}
            className="px-2.5 py-0.5 text-xs font-medium disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: '#ece9d8',
              borderTop: '1px solid #ffffff',
              borderLeft: '1px solid #ffffff',
              borderRight: '1px solid #808080',
              borderBottom: '1px solid #808080',
            }}
          >
            提示[H]
          </button>
          <button
            type="button"
            disabled={Boolean(state.over)}
            onClick={() => {
              setSel(null);
              Net.sendAction({ type: 'auto_collect' });
            }}
            className="px-2.5 py-0.5 text-xs font-bold text-[#003399] disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: '#ece9d8',
              borderTop: '1px solid #ffffff',
              borderLeft: '1px solid #ffffff',
              borderRight: '1px solid #808080',
              borderBottom: '1px solid #808080',
            }}
          >
            自动收牌[Space]
          </button>
          <button
            type="button"
            onClick={() => {
              setSel(null);
              Net.startGame();
            }}
            className="px-2.5 py-0.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: '#ece9d8',
              borderTop: '1px solid #ffffff',
              borderLeft: '1px solid #ffffff',
              borderRight: '1px solid #808080',
              borderBottom: '1px solid #808080',
            }}
          >
            新局[F2]
          </button>
          {!state.over && (
            <button
              type="button"
              onClick={() => {
                setSel(null);
                Net.sendAction({ type: 'giveup' });
              }}
              className="px-2.5 py-0.5 text-xs font-medium text-[#900] cursor-pointer"
              style={{
                backgroundColor: '#ece9d8',
                borderTop: '1px solid #ffffff',
                borderLeft: '1px solid #ffffff',
                borderRight: '1px solid #808080',
                borderBottom: '1px solid #808080',
              }}
            >
              认输
            </button>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onContextMenu={onContextMenu}
          className="w-full h-full block cursor-pointer"
        />
      </div>
    </div>
  );
};
