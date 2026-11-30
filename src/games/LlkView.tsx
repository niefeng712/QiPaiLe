import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import { isTileFree3D, tilesMatch, type LlkTile } from '../shared/games/lianliankan/LlkLogic';
import type { PokerViewProps } from './DoudizhuView';
import { drawMahjongTile } from './mahjongTileCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawText, useHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function llkStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 3; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const modeName = String(s.mode_name ?? '麻将连连看');
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const res = w.includes(seat) ? '你赢了！' : '没有赢';
    return `${modeName} ｜ ${res} ｜ ${ev}`;
  }
  const tip =
    String(s.mode ?? 'pyramid') === 'classic_link'
      ? '点两张相同的麻将牌，最多拐两个弯连线消除'
      : '点两张未被压住且左或右空出的同花色麻将消除（春夏秋冬、梅兰竹菊可互消）';
  return `${modeName} ｜ ${tip} ｜ ${ev}`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

interface StackHit {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  free: boolean;
}

export const LlkView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [sel, setSel] = useState(-1);
  const [hoverId, setHoverId] = useState(-1);
  const prevBoardRef = useRef<number[]>([]);
  const prevLastRef = useRef<string>('');
  const prevMatchedRef = useRef<string>('');
  const animRef = useRef<{
    recvMs: number;
    flash: number[];
    flashMs: number;
    ghost: Array<[number, number]>;
    burstTiles: Array<{ id: number; hx: number; hy: number; z: number; kind: number }>;
    burstMs: number;
  }>({
    recvMs: performance.now(),
    flash: [],
    flashMs: -100000,
    ghost: [],
    burstTiles: [],
    burstMs: -100000,
  });

  const classicLayoutRef = useRef<{ ox: number; oy: number; tw: number; th: number; gw: number; gh: number }>({
    ox: 0,
    oy: 0,
    tw: 40,
    th: 54,
    gw: 16,
    gh: 10,
  });
  const stackHitsRef = useRef<StackHit[]>([]);

  const mode = String(state.mode ?? 'pyramid');
  const isClassic = mode === 'classic_link';
  const tiles = useMemo(() => (state.tiles as LlkTile[]) ?? [], [state.tiles]);

  const freeSet = useMemo(() => {
    const s = new Set<number>();
    if (!isClassic) {
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].kind >= 0 && isTileFree3D(tiles, i)) s.add(i);
      }
    }
    return s;
  }, [isClassic, tiles]);

  const availablePairCount = useMemo(() => {
    if (isClassic) return -1;
    const freeKinds: number[] = [];
    for (const idx of freeSet) freeKinds.push(tiles[idx].kind);
    let pairs = 0;
    for (let i = 0; i < freeKinds.length; i++) {
      for (let j = i + 1; j < freeKinds.length; j++) {
        if (tilesMatch(freeKinds[i], freeKinds[j])) pairs += 1;
      }
    }
    return pairs;
  }, [isClassic, freeSet, tiles]);

  useEffect(() => {
    const now = performance.now();
    animRef.current.recvMs = now;
    const lst = (state.last as number[]) ?? [];
    const lstStr = JSON.stringify(lst);
    const oldBoard = prevBoardRef.current;
    if (lst.length > 0 && lstStr !== prevLastRef.current) {
      prevLastRef.current = lstStr;
      animRef.current.flash = lst;
      animRef.current.flashMs = now;
      const g: Array<[number, number]> = [];
      for (const cell of [Number(lst[0]), Number(lst[lst.length - 1])]) {
        if (cell >= 0 && cell < oldBoard.length && Number(oldBoard[cell]) >= 0) {
          g.push([cell, Number(oldBoard[cell])]);
        }
      }
      animRef.current.ghost = g;
    }

    const lm = (state.last_matched as Array<{ id: number; hx: number; hy: number; z: number; kind: number }>) ?? [];
    const lmStr = JSON.stringify(lm);
    if (lm.length > 0 && lmStr !== prevMatchedRef.current) {
      prevMatchedRef.current = lmStr;
      animRef.current.burstTiles = lm;
      animRef.current.burstMs = now;
    }

    const board = (state.board as number[]) ?? [];
    prevBoardRef.current = [...board];
    if (isClassic) {
      if (sel >= 0 && (sel >= board.length || Number(board[sel]) < 0)) setSel(-1);
    } else {
      if (sel >= 0 && (sel >= tiles.length || (tiles[sel]?.kind ?? -1) < 0 || !freeSet.has(sel))) {
        setSel(-1);
      }
    }
  }, [state, sel, isClassic, tiles, freeSet]);

  const canvasRef = useHiDpiCanvas(
    (ctx, w, h, now) => {
      stackHitsRef.current = [];
      const compact = w < 720;
      const panelW = compact ? 0 : 226;
      const bottomBar = compact ? 84 : 0;
      const areaW = w - panelW - 16;
      const areaH = h - bottomBar - 12;

      // Subtle emerald felt tabletop vignette
      ctx.save();
      const bgGrad = ctx.createRadialGradient(areaW * 0.5, areaH * 0.5, 40, areaW * 0.5, areaH * 0.5, Math.max(areaW, areaH) * 0.72);
      bgGrad.addColorStop(0, '#145a38');
      bgGrad.addColorStop(1, '#082b1a');
      ctx.fillStyle = bgGrad;
      roundRectPath(ctx, 6, 6, Math.max(40, areaW - 6), Math.max(40, areaH - 4), 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 165, 33, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const hint = (state.hint as number[]) ?? [];

      if (isClassic) {
        // =================== CLASSIC FLAT MAHJONG LIANLIANKAN ===================
        const gw = Number(state.w ?? 14) + 2;
        const gh = Number(state.h ?? 8) + 2;
        const maxTw = (areaW - 24) / gw;
        const maxTh = (areaH - 20) / gh;
        const tw = Math.min(maxTw, maxTh / 1.32);
        const th = tw * 1.32;
        const ox = 6 + (areaW - gw * tw) / 2;
        const oy = 6 + (areaH - gh * th) / 2;
        classicLayoutRef.current = { ox, oy, tw, th, gw, gh };

        const b = (state.board as number[]) ?? [];
        for (let i = 0; i < b.length; i++) {
          const k = Number(b[i]);
          if (k < 0) continue;
          const px = ox + (i % gw) * tw + 1.5;
          const py = oy + Math.floor(i / gw) * th + 1.5;
          const isSel = i === sel;
          const isHint = hint.includes(i);
          drawMahjongTile(ctx, px, py - (isSel ? 5 : 0), tw - 3, th - 4, k, isSel || isHint, false);
          if (isHint && !isSel) {
            ctx.save();
            roundRectPath(ctx, px, py, tw - 3, th - 4, 5);
            ctx.strokeStyle = '#00e676';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.restore();
          }
        }

        if (animRef.current.flash.length > 0 && now - animRef.current.flashMs < 460) {
          ctx.save();
          ctx.strokeStyle = '#ffeb3b';
          ctx.shadowColor = '#ff9800';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 4.5;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let k2 = 0; k2 < animRef.current.flash.length; k2++) {
            const idx = Number(animRef.current.flash[k2]);
            const lx = ox + ((idx % gw) + 0.5) * tw;
            const ly = oy + (Math.floor(idx / gw) + 0.5) * th;
            if (k2 === 0) ctx.moveTo(lx, ly);
            else ctx.lineTo(lx, ly);
          }
          ctx.stroke();
          ctx.restore();
        }

        const ge = easeOutCubic((now - animRef.current.flashMs) / 280);
        if (ge < 1) {
          for (const [gi, kind] of animRef.current.ghost) {
            const gx = ox + (gi % gw) * tw + 1.5;
            const gy = oy + Math.floor(gi / gw) * th + 1.5;
            const sc = 1 - ge * 0.7;
            ctx.save();
            ctx.translate(gx + (tw - 3) / 2, gy + (th - 4) / 2);
            ctx.scale(sc, sc);
            ctx.globalAlpha = 1 - ge;
            drawMahjongTile(ctx, -(tw - 3) / 2, -(th - 4) / 2, tw - 3, th - 4, kind, true, false);
            ctx.restore();
          }
        }
      } else {
        // =================== 3D STACKED MAHJONG PYRAMID / SOLITAIRE ===================
        const activeTiles = tiles.filter((t) => t.kind >= 0);
        // Compute bounding box across ALL slots (even eliminated ones so layout never jumps!)
        let minHx = 999;
        let maxHx = -999;
        let minHy = 999;
        let maxHy = -999;
        let maxZ = 0;
        for (const t of tiles) {
          if (t.hx < minHx) minHx = t.hx;
          if (t.hx + 2 > maxHx) maxHx = t.hx + 2;
          if (t.hy < minHy) minHy = t.hy;
          if (t.hy + 2 > maxHy) maxHy = t.hy + 2;
          if (t.z > maxZ) maxZ = t.z;
        }
        if (tiles.length === 0) {
          minHx = 0;
          maxHx = 18;
          minHy = 0;
          maxHy = 12;
        }
        const spanUnitsX = Math.max(4, (maxHx - minHx) / 2);
        const spanUnitsY = Math.max(4, (maxHy - minHy) / 2);
        const tileW = Math.max(
          26,
          Math.min(
            (areaW - 44) / (spanUnitsX + maxZ * 0.14 + 0.5),
            (areaH - 40) / ((spanUnitsY + maxZ * 0.12 + 0.5) * 1.36),
            72,
          ),
        );
        const tileH = tileW * 1.34;
        const unitX = tileW * 0.5;
        const unitY = tileH * 0.5;
        const layerDx = tileW * 0.11;
        const layerDy = tileH * 0.095;

        const boardPxW = spanUnitsX * tileW;
        const boardPxH = spanUnitsY * tileH;
        const ox = 8 + (areaW - boardPxW) / 2 + maxZ * layerDx * 0.45 - minHx * unitX;
        const oy = 10 + (areaH - boardPxH) / 2 + maxZ * layerDy * 0.45 - minHy * unitY;

        // Back-to-front painter's sort: z ascending, then hy ascending, then hx ascending
        const sorted = [...activeTiles].sort((a, b) => {
          if (a.z !== b.z) return a.z - b.z;
          if (a.hy !== b.hy) return a.hy - b.hy;
          return a.hx - b.hx;
        });

        for (const tile of sorted) {
          const isFree = freeSet.has(tile.id);
          const isSel = tile.id === sel;
          const isHint = hint.includes(tile.id);
          const isHover = isFree && tile.id === hoverId;

          const lift = isSel ? 7 : isHover ? 3 : 0;
          const px = ox + tile.hx * unitX - tile.z * layerDx;
          const py = oy + tile.hy * unitY - tile.z * layerDy - lift;

          // Extra soft shadow cast onto underlying layer for higher z tiles
          if (tile.z > 0) {
            ctx.save();
            roundRectPath(ctx, px + layerDx * 0.85, py + layerDy * 0.95 + lift, tileW - 2, tileH - 2, 5);
            ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.42, 0.18 + tile.z * 0.05)})`;
            ctx.fill();
            ctx.restore();
          }

          drawMahjongTile(ctx, px, py, tileW - 2, tileH - 2, tile.kind, isSel || isHint, !isFree);

          if (isHint && !isSel) {
            ctx.save();
            roundRectPath(ctx, px, py, tileW - 2, tileH - 2, 5);
            ctx.strokeStyle = '#00e676';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.restore();
          } else if (isHover && !isSel) {
            ctx.save();
            roundRectPath(ctx, px, py, tileW - 2, tileH - 2, 5);
            ctx.strokeStyle = 'rgba(255, 224, 102, 0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
          }

          stackHitsRef.current.push({
            id: tile.id,
            x: px,
            y: py,
            w: tileW - 2,
            h: tileH - 2,
            free: isFree,
          });
        }

        // Elimination pop burst animation on matched pyramid tiles
        const be = easeOutCubic((now - animRef.current.burstMs) / 300);
        if (be < 1 && animRef.current.burstTiles.length > 0) {
          for (const bt of animRef.current.burstTiles) {
            const px = ox + bt.hx * unitX - bt.z * layerDx;
            const py = oy + bt.hy * unitY - bt.z * layerDy - be * 18;
            const sc = 1 + be * 0.18;
            ctx.save();
            ctx.translate(px + (tileW - 2) / 2, py + (tileH - 2) / 2);
            ctx.scale(sc, sc);
            ctx.globalAlpha = 1 - be;
            drawMahjongTile(ctx, -(tileW - 2) / 2, -(tileH - 2) / 2, tileW - 2, tileH - 2, bt.kind, true, false);
            ctx.restore();
          }
        }
      }

      // =================== SIDE STATUS PANEL ===================
      if (!compact) {
        const px = w - 216;
        const players = (state.players as Array<Record<string, unknown>>) ?? [];
        const cardH = 190 + players.length * 32;
        ctx.save();
        roundRectPath(ctx, px, 6, 210, cardH, 14);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(217,165,33,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        drawText(ctx, String(state.mode_name ?? '麻将金字塔'), px + 14, 30, {
          size: 18,
          color: '#ffe066',
          bold: true,
          maxWidth: 184,
        });

        const baseTime = Number(state.time_left ?? 0);
        const tNow = state.over ? baseTime : Math.max(0, baseTime - (now - animRef.current.recvMs) / 1000);
        const mins = Math.floor(tNow / 60);
        const secs = Math.floor(tNow % 60);
        drawText(ctx, `剩余时间 ${mins}:${String(secs).padStart(2, '0')}`, px + 14, 62, {
          size: 21,
          color: tNow <= 30 ? '#ff6b6b' : '#ffffff',
          bold: true,
        });

        const combo = Number(state.combo ?? 0);
        drawText(ctx, `得分 ${Number(state.score ?? 0)}`, px + 14, 94, {
          size: 19,
          color: '#ffe066',
          bold: true,
        });
        if (combo > 1) {
          drawText(ctx, `连击 ×${combo}`, px + 194, 94, {
            size: 16,
            color: '#7bed9f',
            align: 'right',
            bold: true,
          });
        }

        if (!isClassic && availablePairCount >= 0) {
          drawText(ctx, `当前可消：${availablePairCount} 对`, px + 14, 122, {
            size: 15,
            color: availablePairCount <= 2 ? '#ffb74d' : '#a5d6a7',
            bold: true,
          });
        } else if (isClassic) {
          const shName =
            state.shift === 'down' ? '模式：消除下落' : state.shift === 'inward' ? '模式：向中靠拢' : '模式：经典固定';
          drawText(ctx, shName, px + 14, 122, {
            size: 14,
            color: '#a5d6a7',
            bold: true,
          });
        }

        drawText(ctx, '花牌提示：春夏秋冬 / 梅兰竹菊可互消', px + 14, 146, {
          size: 11.5,
          color: 'rgba(255,255,255,0.68)',
          maxWidth: 184,
        });

        let py = 178;
        for (const p of players) {
          const s = Number(p.seat);
          const txt = p.done
            ? `${nm(names, s)} 已全部消完！`
            : `${nm(names, s)}${s === mySeat ? '（你）' : ''} 剩 ${Number(p.left ?? 0)} 张`;
          drawText(ctx, txt, px + 14, py, {
            size: 15,
            color: s === mySeat ? '#ffe066' : '#ffffff',
            maxWidth: 184,
          });
          py += 30;
        }
        ctx.restore();
      }

      return !state.over;
    },
    [state, mySeat, names, sel, hoverId, isClassic, tiles, freeSet, availablePairCount],
  );

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isClassic || state.over || !state.playing) {
      if (hoverId !== -1) setHoverId(-1);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    // Scan reverse (front-most painted tiles first!)
    let found = -1;
    for (let k = stackHitsRef.current.length - 1; k >= 0; k--) {
      const h = stackHitsRef.current[k];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        if (h.free) found = h.id;
        break;
      }
    }
    if (found !== hoverId) setHoverId(found);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (state.over || !state.playing) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (isClassic) {
      const { ox, oy, tw, th, gw, gh } = classicLayoutRef.current;
      const x = Math.floor((px - ox) / tw);
      const y = Math.floor((py - oy) / th);
      if (x < 0 || y < 0 || x >= gw || y >= gh) return;
      const i = y * gw + x;
      const b = (state.board as number[]) ?? [];
      if (Number(b[i]) < 0) {
        setSel(-1);
      } else if (sel < 0 || sel === i) {
        setSel(sel === i ? -1 : i);
      } else if (tilesMatch(Number(b[sel]), Number(b[i]))) {
        Net.sendAction({ type: 'pick', a: sel, b: i });
        setSel(-1);
      } else {
        setSel(i);
      }
      return;
    }

    // 3D Pyramid hit test from top-most drawn tile down
    for (let k = stackHitsRef.current.length - 1; k >= 0; k--) {
      const h = stackHitsRef.current[k];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        if (!h.free) {
          Net.showToast('这张麻将牌被压住或左右夹住了，请先消除外侧或上层的牌');
          return;
        }
        if (sel < 0 || sel === h.id) {
          setSel(sel === h.id ? -1 : h.id);
        } else if (tilesMatch(tiles[sel]?.kind ?? -1, tiles[h.id]?.kind ?? -1)) {
          Net.sendAction({ type: 'pick', a: sel, b: h.id });
          setSel(-1);
        } else {
          setSel(h.id);
        }
        return;
      }
    }
    setSel(-1);
  };

  const playing = Boolean(state.playing) && !state.over;
  const hints = Number(state.hints ?? 0);
  const shuffles = Number(state.shuffles ?? 0);
  const undoCount = Number(state.undo_count ?? 0);

  return (
    <div className="relative w-full h-full select-none">
      <canvas
        ref={canvasRef}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        className="w-full h-full block cursor-pointer"
      />
      <div className="absolute right-4 bottom-4 flex flex-col gap-2">
        <button
          type="button"
          disabled={!playing || hints <= 0}
          onClick={() => Net.sendAction({ type: 'hint' })}
          className="w-48 h-11 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-base shadow-lg border border-white/15 cursor-pointer"
        >
          {`提示一对（${hints}）`}
        </button>
        <button
          type="button"
          disabled={!playing || undoCount <= 0}
          onClick={() => Net.sendAction({ type: 'undo' })}
          className="w-48 h-11 rounded-xl bg-[#2b7a4f] hover:bg-[#35935f] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-white font-bold text-base shadow-lg border border-white/15 cursor-pointer"
        >
          {`悔牌一步（${undoCount}）`}
        </button>
        <button
          type="button"
          disabled={!playing || shuffles <= 0}
          onClick={() => Net.sendAction({ type: 'shuffle' })}
          className="w-48 h-11 rounded-xl bg-[#d9a521] hover:bg-[#e8b632] disabled:bg-[#233a2e]/75 disabled:text-white/40 text-[#2b1d00] font-bold text-base shadow-lg border border-[#ffe066]/40 cursor-pointer"
        >
          {`重新排列（${shuffles}）`}
        </button>
      </div>
    </div>
  );
};
