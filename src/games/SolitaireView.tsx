import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { SOL_RANK_TXT, solIsRed, solRank, solSuit } from '../shared/games/solitaire/SolitaireLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawCardBack, drawPokerCard, getFourColorCards, type SuitIndex } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

export function solitaireStatusText(s: Record<string, unknown>): string {
  const ev = String(s.event ?? '');
  if (s.over) return ev;
  return `步数 ${Number(s.moves ?? 0)} ｜ 得分 ${Number(s.score ?? 0)} ｜ ${ev}`;
}

interface HitArea {
  kind: 'stock' | 'waste' | 'found' | 'col' | 'col_empty';
  idx: number;
  cardIdx: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Selection {
  from: 'waste' | 'found' | 'col';
  fromIdx: number;
  cardIdx: number;
}

const SUIT_MARKS = ['♠', '♥', '♣', '♦'];

const WinWaterfallOverlay: React.FC = () => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#008000';
      ctx.fillRect(0, 0, rect.width, rect.height);
    };
    resize();

    let cardRank = 13;
    let cardSuit = 0;
    const cw = 72;
    const ch = 100;
    let x = canvas.getBoundingClientRect().width * 0.55;
    let y = 24;
    let vx = (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 2.5);
    let vy = -1;
    let raf = 0;

    const step = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      vy += 0.45;
      x += vx;
      y += vy;
      if (y + ch > h) {
        y = h - ch;
        vy = -Math.abs(vy) * 0.82;
        if (Math.abs(vy) < 2.2) vy = -5;
      }

      drawPokerCard(ctx, {
        x,
        y,
        w: cw,
        h: ch,
        rankLabel: SOL_RANK_TXT[cardRank],
        rankNum: cardRank,
        suit: cardSuit as SuitIndex,
        isRed: cardSuit === 1 || cardSuit === 3,
        classic: true,
      });

      if (x < -cw - 10 || x > w + 10) {
        cardSuit = (cardSuit + 1) % 4;
        if (cardSuit === 0) cardRank = cardRank > 1 ? cardRank - 1 : 13;
        x = w * (0.45 + cardSuit * 0.11);
        y = 24;
        vx = (Math.random() > 0.5 ? 1 : -1) * (3 + Math.random() * 3.5);
        vy = -Math.random() * 3;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export const SolitaireView: React.FC<PokerViewProps> = ({ state }) => {
  const [sel, setSel] = useState<Selection | null>(null);
  const [hintBox, setHintBox] = useState<{ from: string; fromIdx: number; to: string; toIdx: number } | null>(null);
  const hitsRef = useRef<HitArea[]>([]);
  const lastTapRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const waste = useMemo(() => (state.waste as number[]) ?? [], [state.waste]);
  const foundations = useMemo(() => (state.foundations as number[][]) ?? [[], [], [], []], [state.foundations]);
  const cols = useMemo(() => (state.cols as number[][]) ?? [[], [], [], [], [], [], []], [state.cols]);
  const downCount = useMemo(() => (state.down_count as number[]) ?? [0, 0, 0, 0, 0, 0, 0], [state.down_count]);
  const stockCount = Number(state.stock_count ?? 0);
  const drawCount = Number(state.draw_count ?? 1);
  const won = Boolean(state.won ?? false);

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, selected = false) => {
    const su = solSuit(c) as SuitIndex;
    const rk = solRank(c);
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: SOL_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: solIsRed(su),
      selected,
      classic: true,
    });
  };

  const drawSlot = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, red = false, hl = false, isRecycle = false) => {
    ctx.save();
    ctx.fillStyle = '#006800';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = hl ? '#ffff00' : '#004800';
    ctx.lineWidth = hl ? 2.5 : 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    if (isRecycle) {
      // Classic Windows green circle recycle mark on empty stock
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#00b800';
      ctx.lineWidth = Math.max(3, w * 0.06);
      ctx.stroke();
    } else if (label) {
      const four = getFourColorCards();
      let slotColor = red ? 'rgba(255, 110, 110, 0.55)' : 'rgba(255, 255, 255, 0.36)';
      if (four) {
        if (label === '♥') slotColor = 'rgba(255, 110, 120, 0.65)';
        else if (label === '♦') slotColor = 'rgba(130, 185, 255, 0.65)';
        else if (label === '♣') slotColor = 'rgba(130, 240, 165, 0.62)';
        else if (label === '♠') slotColor = 'rgba(255, 255, 255, 0.42)';
      }
      drawText(ctx, label, x + w / 2, y + h / 2 + 2, {
        size: Math.max(16, Math.min(28, w * 0.34)),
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

      const cw = Math.max(46, Math.min((w - 84) / 7.8, h * 0.2, 100));
      const ch = cw * 1.4;
      const gap = Math.max(8, Math.min(22, (w - 7 * cw) / 8));
      const boardW = 7 * cw + 6 * gap;
      const x0 = (w - boardW) / 2;
      const topY = 14;

      // Stock
      const stockX = x0;
      if (stockCount > 0) {
        drawCardBack(ctx, stockX, topY, cw, ch, 'win_blue');
        drawText(ctx, `${stockCount}`, stockX + cw / 2, topY + ch - 12, {
          size: 12,
          color: '#ffffff',
          align: 'center',
          bold: true,
        });
      } else {
        drawSlot(ctx, stockX, topY, cw, ch, '', false, false, true);
      }
      hitsRef.current.push({ kind: 'stock', idx: 0, cardIdx: 0, x: stockX, y: topY, w: cw, h: ch });

      // Waste (up to 3 cards fanned when draw=3)
      const wasteX = x0 + cw + gap;
      drawSlot(ctx, wasteX, topY, cw, ch, '');
      const showN = drawCount === 3 ? Math.min(3, waste.length) : Math.min(1, waste.length);
      const fanStep = Math.max(14, cw * 0.28);
      for (let i = 0; i < showN; i++) {
        const card = Number(waste[waste.length - showN + i]);
        const cx = wasteX + i * fanStep;
        const isTop = i === showN - 1;
        const isSel = isTop && sel?.from === 'waste';
        const isHint = isTop && hintBox?.from === 'waste';
        drawCard(ctx, cx, topY, cw, ch, card, isSel || isHint);
        if (isTop) {
          hitsRef.current.push({ kind: 'waste', idx: 0, cardIdx: waste.length - 1, x: cx, y: topY, w: cw, h: ch });
        }
      }

      // 4 Foundations (slots 3..6)
      for (let f = 0; f < 4; f++) {
        const fx = x0 + (3 + f) * (cw + gap);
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

      // 7 Tableau columns
      const tabY = topY + ch + 18;
      const availH = h - tabY - 18;
      for (let c = 0; c < 7; c++) {
        const cx = x0 + c * (cw + gap);
        const col = cols[c] ?? [];
        const dc = Number(downCount[c] ?? 0);
        const isHintTo = hintBox?.to === 'col' && hintBox.toIdx === c;
        drawSlot(ctx, cx, tabY, cw, ch, 'K', false, isHintTo);
        if (col.length === 0) {
          hitsRef.current.push({ kind: 'col_empty', idx: c, cardIdx: 0, x: cx, y: tabY, w: cw, h: ch });
          continue;
        }
        const downStep = Math.max(6, Math.min(11, ch * 0.11));
        const upCount = Math.max(0, col.length - dc - 1);
        const maxUpStep = Math.max(16, Math.min(26, ch * 0.26));
        const rawUpStep = upCount > 0 ? Math.min(maxUpStep, (availH - ch - dc * downStep) / upCount) : maxUpStep;
        const upStep = Math.max(14, rawUpStep);

        let cy = tabY;
        for (let i = 0; i < col.length; i++) {
          const card = Number(col[i]);
          if (i < dc) {
            drawCardBack(ctx, cx, cy, cw, ch, 'win_blue');
            cy += downStep;
          } else {
            const isSel = sel?.from === 'col' && sel.fromIdx === c && i >= sel.cardIdx;
            const isHintFrom = hintBox?.from === 'col' && hintBox.fromIdx === c && i === col.length - 1;
            const isLast = i === col.length - 1;
            drawCard(ctx, cx, cy, cw, ch, card, isSel || isHintFrom || (isLast && isHintTo));
            hitsRef.current.push({
              kind: 'col',
              idx: c,
              cardIdx: i,
              x: cx,
              y: cy,
              w: cw,
              h: isLast ? ch : upStep,
            });
            cy += upStep;
          }
        }
      }
      return false;
    },
    [waste, foundations, cols, downCount, stockCount, drawCount, sel, hintBox],
  );

  const runHint = () => {
    if (waste.length > 0) {
      const w = Number(waste[waste.length - 1]);
      const su = solSuit(w);
      if (solRank(w) === (foundations[su]?.length ?? 0) + 1) {
        setHintBox({ from: 'waste', fromIdx: 0, to: 'found', toIdx: su });
        Net.showToast('提示：可将废牌收到右上角回收区');
        return;
      }
    }
    for (let c = 0; c < 7; c++) {
      const col = cols[c] ?? [];
      if (col.length > 0) {
        const top = Number(col[col.length - 1]);
        const su = solSuit(top);
        if (solRank(top) === (foundations[su]?.length ?? 0) + 1) {
          setHintBox({ from: 'col', fromIdx: c, to: 'found', toIdx: su });
          Net.showToast(`提示：第${c + 1}列顶牌可收到回收区`);
          return;
        }
      }
    }
    for (let c = 0; c < 7; c++) {
      const col = cols[c] ?? [];
      const dc = Number(downCount[c] ?? 0);
      if (dc >= col.length) continue;
      const head = Number(col[dc]);
      for (let t = 0; t < 7; t++) {
        if (t === c) continue;
        const dst = cols[t] ?? [];
        if (dst.length === 0) {
          if (solRank(head) === 13 && dc > 0) {
            setHintBox({ from: 'col', fromIdx: c, to: 'col', toIdx: t });
            Net.showToast(`提示：把第${c + 1}列 K 移到第${t + 1}空列`);
            return;
          }
        } else {
          const top = Number(dst[dst.length - 1]);
          if (solIsRed(solSuit(head)) !== solIsRed(solSuit(top)) && solRank(head) === solRank(top) - 1) {
            setHintBox({ from: 'col', fromIdx: c, to: 'col', toIdx: t });
            Net.showToast(`提示：第${c + 1}列可接到第${t + 1}列`);
            return;
          }
        }
      }
    }
    if (waste.length > 0) {
      const w = Number(waste[waste.length - 1]);
      for (let t = 0; t < 7; t++) {
        const dst = cols[t] ?? [];
        if (
          dst.length === 0
            ? solRank(w) === 13
            : solIsRed(solSuit(w)) !== solIsRed(solSuit(Number(dst[dst.length - 1]))) &&
              solRank(w) === solRank(Number(dst[dst.length - 1])) - 1
        ) {
          setHintBox({ from: 'waste', fromIdx: 0, to: 'col', toIdx: t });
          Net.showToast(`提示：废牌可放到第${t + 1}列`);
          return;
        }
      }
    }
    setHintBox(null);
    Net.showToast(stockCount > 0 || waste.length > 0 ? '提示：点击左上角发牌堆翻牌' : '暂无明显可移动的牌');
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || e.button === 2) return;
    setHintBox(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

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

    if (hit.kind === 'stock') {
      setSel(null);
      Net.sendAction({ type: 'draw' });
      return;
    }

    const now = performance.now();
    const tapKey = `${hit.kind}:${hit.idx}:${hit.cardIdx}`;
    const isDouble = lastTapRef.current.key === tapKey && now - lastTapRef.current.ts < 420;
    lastTapRef.current = { key: tapKey, ts: now };

    if (isDouble && (hit.kind === 'waste' || hit.kind === 'col')) {
      setSel(null);
      Net.sendAction({ type: 'auto_move', from: hit.kind, fromIdx: hit.idx, cardIdx: hit.cardIdx });
      return;
    }

    if (!sel) {
      if (hit.kind === 'waste' && waste.length > 0) {
        setSel({ from: 'waste', fromIdx: 0, cardIdx: 0 });
      } else if (hit.kind === 'col') {
        setSel({ from: 'col', fromIdx: hit.idx, cardIdx: hit.cardIdx });
      } else if (hit.kind === 'found' && (foundations[hit.idx] ?? []).length > 0) {
        setSel({ from: 'found', fromIdx: hit.idx, cardIdx: 0 });
      }
      return;
    }

    if (
      (sel.from === 'waste' && hit.kind === 'waste') ||
      (sel.from === 'col' && hit.kind === 'col' && sel.fromIdx === hit.idx && sel.cardIdx === hit.cardIdx)
    ) {
      setSel(null);
      Net.sendAction({ type: 'auto_move', from: sel.from, fromIdx: sel.fromIdx, cardIdx: sel.cardIdx });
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
        if (h.kind === 'waste' && waste.length > 0) {
          setSel(null);
          Net.sendAction({ type: 'auto_move', from: 'waste', fromIdx: 0, cardIdx: waste.length - 1 });
          return;
        }
        if (h.kind === 'col') {
          setSel(null);
          Net.sendAction({ type: 'auto_move', from: 'col', fromIdx: h.idx, cardIdx: h.cardIdx });
          return;
        }
        if (h.kind === 'stock') {
          setSel(null);
          Net.sendAction({ type: 'draw' });
          return;
        }
      }
    }
    setSel(null);
    Net.sendAction({ type: 'auto_complete' });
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
        if (stockCount > 0 || waste.length > 0) Net.sendAction({ type: 'draw' });
        else Net.sendAction({ type: 'auto_complete' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden">
      {/* Classic Windows XP Solitaire menu / tool ribbon */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 text-xs text-black border-b border-[#808080] shrink-0"
        style={{ backgroundColor: '#ece9d8' }}
      >
        <div className="flex items-center gap-2 font-bold">
          <span>🂡 纸牌 (Solitaire)</span>
          <span className="text-[#555] font-normal">每次翻{drawCount}张 · 得分 {Number(state.score ?? 0)} · 步数 {Number(state.moves ?? 0)}</span>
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
              Net.sendAction({ type: 'auto_complete' });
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
            {state.can_auto ? '一键全收' : '自动收牌'}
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
        {won && <WinWaterfallOverlay />}
      </div>
    </div>
  );
};
