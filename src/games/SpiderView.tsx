import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { SPD_RANK_TXT, spdRank, spdSuit } from '../shared/games/spider/SpiderLogic';
import type { PokerViewProps } from './DoudizhuView';
import { CartoonAvatar, avatarSeedForSeat } from './avatarCanvas';
import { drawCardBack, drawPokerCard, roundRectPath, type SuitIndex } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

export function spiderStatusText(s: Record<string, unknown>): string {
  const ev = String(s.event ?? '');
  if (s.over) return ev;
  const comp = ((s.completed as number[]) ?? []).length;
  return `完成 ${comp}/8 组 ｜ 剩余发牌 ${Number(s.stock_deals ?? 0)} 次 ｜ 步数 ${Number(s.moves ?? 0)} ｜ ${ev}`;
}

interface HitArea {
  kind: 'stock' | 'col' | 'col_empty';
  idx: number;
  cardIdx: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SpiderFireworksOverlay: React.FC = () => {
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
    };
    resize();

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      life: number;
    }
    const colors = ['#ffeb3b', '#ff5252', '#40c4ff', '#69f0ae', '#ffffff', '#ff80ab'];
    let parts: Particle[] = [];
    let tick = 0;
    let raf = 0;

    const spawnBurst = () => {
      const rect = canvas.getBoundingClientRect();
      const bx = rect.width * (0.2 + Math.random() * 0.6);
      const by = rect.height * (0.2 + Math.random() * 0.45);
      for (let i = 0; i < 36; i++) {
        const ang = (Math.PI * 2 * i) / 36 + Math.random() * 0.15;
        const spd = 1.6 + Math.random() * 3.8;
        parts.push({
          x: bx,
          y: by,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color: colors[i % colors.length],
          life: 60 + Math.random() * 25,
        });
      }
    };
    spawnBurst();

    const loop = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      tick++;
      if (tick % 32 === 0) spawnBurst();
      parts = parts.filter((p) => p.life > 0);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.life--;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 45));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export const SpiderView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [sel, setSel] = useState<{ col: number; cardIdx: number } | null>(null);
  const [hintBox, setHintBox] = useState<{ from: number; to: number } | null>(null);
  const hitsRef = useRef<HitArea[]>([]);

  const cols = useMemo(() => (state.cols as number[][]) ?? Array.from({ length: 10 }, () => []), [state.cols]);
  const downCount = useMemo(() => (state.down_count as number[]) ?? Array(10).fill(0), [state.down_count]);
  const completed = useMemo(() => (state.completed as number[]) ?? [], [state.completed]);
  const stockDeals = Number(state.stock_deals ?? 0);
  const moves = Number(state.moves ?? 0);
  const suitsMode = Number(state.suits ?? 1);
  const won = Boolean(state.won ?? false);
  const winScore = Math.max(0, 500 - moves + completed.length * 100);

  const isMovableTail = (colIdx: number, cardIdx: number): boolean => {
    const col = cols[colIdx] ?? [];
    const dc = Number(downCount[colIdx] ?? 0);
    if (cardIdx < dc || cardIdx >= col.length) return false;
    for (let i = cardIdx; i < col.length - 1; i++) {
      const a = Number(col[i]);
      const b = Number(col[i + 1]);
      if (spdSuit(a) !== spdSuit(b) || spdRank(a) !== spdRank(b) + 1) return false;
    }
    return true;
  };

  const drawCard = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, selected = false) => {
    const su = spdSuit(c) as SuitIndex;
    const rk = spdRank(c);
    drawPokerCard(ctx, {
      x,
      y,
      w,
      h,
      rankLabel: SPD_RANK_TXT[rk],
      rankNum: rk,
      suit: su,
      isRed: su === 1 || su === 3,
      selected,
      classic: true,
    });
  };

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h) => {
      hitsRef.current = [];
      drawRealisticTable(ctx, w, h, 'classic_baize');

      const cw = Math.max(38, Math.min((w - 88) / 11, h * 0.165, 86));
      const ch = cw * 1.4;
      const gap = Math.max(5, Math.min(14, (w - 10 * cw) / 11));
      const boardW = 10 * cw + 9 * gap;
      const x0 = (w - boardW) / 2;
      const tabY = 12;
      const availH = h - tabY - ch * 0.9 - 26;

      for (let c = 0; c < 10; c++) {
        const cx = x0 + c * (cw + gap);
        const col = cols[c] ?? [];
        const dc = Number(downCount[c] ?? 0);
        const isHintTo = hintBox?.to === c;

        ctx.save();
        ctx.fillStyle = '#006030';
        ctx.fillRect(cx, tabY, cw, ch);
        ctx.strokeStyle = isHintTo ? '#ffff00' : '#004824';
        ctx.lineWidth = isHintTo ? 2.5 : 1.2;
        ctx.strokeRect(cx + 0.5, tabY + 0.5, cw - 1, ch - 1);
        ctx.restore();

        if (col.length === 0) {
          hitsRef.current.push({ kind: 'col_empty', idx: c, cardIdx: 0, x: cx, y: tabY, w: cw, h: ch });
          continue;
        }

        const downStep = Math.max(6, Math.min(10, ch * 0.1));
        const upCount = Math.max(0, col.length - dc - 1);
        const maxUp = Math.max(15, Math.min(24, ch * 0.25));
        const upStep = upCount > 0 ? Math.max(13, Math.min(maxUp, (availH - ch - dc * downStep) / upCount)) : maxUp;

        let cy = tabY;
        for (let i = 0; i < col.length; i++) {
          const card = Number(col[i]);
          if (i < dc) {
            drawCardBack(ctx, cx, cy, cw, ch, 'win_spider');
            cy += downStep;
          } else {
            const isSel = sel?.col === c && i >= sel.cardIdx;
            const isHintFrom = hintBox?.from === c && i === col.length - 1;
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

      // Bottom-left completed sets (A..K stacks)
      const smallW = Math.max(30, cw * 0.65);
      const smallH = smallW * 1.4;
      const botY = h - smallH - 10;
      for (let i = 0; i < completed.length; i++) {
        const su = Number(completed[i]) as SuitIndex;
        drawPokerCard(ctx, {
          x: 14 + i * (smallW * 0.44),
          y: botY,
          w: smallW,
          h: smallH,
          rankLabel: 'K',
          rankNum: 13,
          suit: su,
          isRed: su === 1 || su === 3,
          classic: true,
        });
      }

      // Classic Windows XP Spider center-bottom dark-green Score & Operations plaque
      const pw = Math.min(200, Math.max(146, w * 0.22));
      const ph = 54;
      const px = (w - pw) / 2;
      const py = h - ph - 10;
      ctx.save();
      roundRectPath(ctx, px, py, pw, ph, 4);
      ctx.fillStyle = '#034a24';
      ctx.fill();
      ctx.strokeStyle = '#0ca353';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(ctx, `分数:  ${winScore}`, w / 2, py + 19, {
        size: 14,
        color: '#ffffff',
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
      drawText(ctx, `操作:  ${moves}`, w / 2, py + 39, {
        size: 13,
        color: '#d4f5df',
        align: 'center',
        baseline: 'middle',
      });
      ctx.restore();

      // Bottom-right stock deal decks
      if (stockDeals > 0) {
        const sx0 = w - 14 - smallW - (stockDeals - 1) * 10;
        for (let i = 0; i < stockDeals; i++) {
          drawCardBack(ctx, sx0 + i * 10, botY, smallW, smallH, 'win_spider');
        }
        hitsRef.current.push({
          kind: 'stock',
          idx: 0,
          cardIdx: 0,
          x: sx0,
          y: botY,
          w: smallW + (stockDeals - 1) * 10,
          h: smallH,
        });
      }

      return false;
    },
    [cols, downCount, completed, stockDeals, sel, hintBox, moves, winScore],
  );

  const runHint = () => {
    for (let f = 0; f < 10; f++) {
      const col = cols[f] ?? [];
      const dc = Number(downCount[f] ?? 0);
      for (let ci = dc; ci < col.length; ci++) {
        if (!isMovableTail(f, ci)) continue;
        const head = Number(col[ci]);
        const attached = ci > dc && spdSuit(Number(col[ci - 1])) === spdSuit(head) && spdRank(Number(col[ci - 1])) === spdRank(head) + 1;
        if (attached) continue;
        for (let t = 0; t < 10; t++) {
          if (t === f) continue;
          const dst = cols[t] ?? [];
          if (dst.length > 0 && spdRank(Number(dst[dst.length - 1])) === spdRank(head) + 1) {
            setHintBox({ from: f, to: t });
            Net.showToast(`提示：把第${f + 1}列移到第${t + 1}列`);
            return;
          }
        }
      }
    }
    setHintBox(null);
    Net.showToast(stockDeals > 0 ? '提示：可移到空列，或点击右下角发一轮新牌' : '暂无可合并的同点连接');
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
      Net.sendAction({ type: 'deal' });
      return;
    }

    if (!sel) {
      if (hit.kind === 'col' && isMovableTail(hit.idx, hit.cardIdx)) {
        setSel({ col: hit.idx, cardIdx: hit.cardIdx });
      } else if (hit.kind === 'col') {
        Net.showToast('只有同花色连续递减的牌组才能一起拖动');
      }
      return;
    }

    if (sel.col === hit.idx) {
      setSel(null);
      return;
    }

    Net.sendAction({ type: 'move', fromIdx: sel.col, cardIdx: sel.cardIdx, toIdx: hit.idx });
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
        if (h.kind === 'stock') {
          setSel(null);
          Net.sendAction({ type: 'deal' });
          return;
        }
        if (h.kind === 'col' && isMovableTail(h.idx, h.cardIdx)) {
          const head = Number(cols[h.idx][h.cardIdx]);
          let target = -1;
          let bestRankMatch = -1;
          let emptyTarget = -1;
          for (let t = 0; t < 10; t++) {
            if (t === h.idx) continue;
            const dst = cols[t] ?? [];
            if (dst.length === 0) {
              if (emptyTarget < 0) emptyTarget = t;
            } else {
              const top = Number(dst[dst.length - 1]);
              if (spdRank(top) === spdRank(head) + 1) {
                if (spdSuit(top) === spdSuit(head)) {
                  target = t;
                  break;
                }
                if (bestRankMatch < 0) bestRankMatch = t;
              }
            }
          }
          const finalTarget = target >= 0 ? target : bestRankMatch >= 0 ? bestRankMatch : emptyTarget;
          if (finalTarget >= 0) {
            setSel(null);
            Net.sendAction({ type: 'move', fromIdx: h.idx, cardIdx: h.cardIdx, toIdx: finalTarget });
          } else {
            Net.showToast('当前这组牌没有合适的位置可放');
          }
          return;
        }
      }
    }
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
        if (stockDeals > 0) {
          e.preventDefault();
          setSel(null);
          Net.sendAction({ type: 'deal' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const suitLabel = suitsMode === 4 ? '四花色' : suitsMode === 2 ? '双花色' : '单花色';

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden">
      {/* Classic Windows XP Spider menu bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 text-xs text-black border-b border-[#808080] shrink-0"
        style={{ backgroundColor: '#ece9d8' }}
      >
        <div className="flex items-center gap-2 font-bold">
          <CartoonAvatar
            seed={avatarSeedForSeat(Math.max(0, mySeat), names[Math.max(0, mySeat)])}
            size={20}
            isSelf
          />
          <span>🕷 蜘蛛纸牌 (Spider Solitaire)</span>
          <span className="text-[#555] font-normal">· {suitLabel} · 完成 {completed.length}/8</span>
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
            disabled={Boolean(state.over) || stockDeals <= 0}
            onClick={() => {
              setSel(null);
              Net.sendAction({ type: 'deal' });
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
            发牌({stockDeals}轮)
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
        {won && <SpiderFireworksOverlay />}
      </div>
    </div>
  );
};
