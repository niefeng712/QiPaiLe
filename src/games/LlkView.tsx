import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Net } from '../net/NetClient';
import {
  isTileFree3D,
  isTileUncoveredTriple,
  isTripleMode,
  tilesMatch,
  type LlkTile,
  type TrayTile,
} from '../shared/games/lianliankan/LlkLogic';
import type { PokerViewProps } from './DoudizhuView';
import { avatarSeedForSeat, drawCartoonAvatar } from './avatarCanvas';
import { drawLacqueredSeatBox } from './casinoChipCanvas';
import { drawPatternTile, getPatternDisplayName, type PatternTheme } from './patternTileCanvas';
import { roundRectPath } from './pokerCardCanvas';
import { drawRealisticTable } from './tableSurfaceCanvas';
import { ScaledOverlay, drawText, useScaledHiDpiCanvas } from './useCanvas';

function nm(names: string[], i: number): string {
  return i >= 0 && i < names.length ? names[i] : `座位${i + 1}`;
}

export function llkStatusText(s: Record<string, unknown>, seat: number, names: string[]): string {
  let ev = String(s.event ?? '');
  for (let i = 3; i >= 0; i--) {
    ev = ev.replaceAll(`座位${i + 1}`, nm(names, i));
  }
  const modeName = String(s.mode_name ?? '七槽三消连连看');
  if (s.over) {
    const w = (s.winners as number[]) ?? [];
    const res = w.includes(seat) ? '挑战成功！' : '挑战结束';
    return `${modeName} ｜ ${res} ｜ ${ev}`;
  }
  const mode = String(s.mode ?? 'triple_chaos');
  const tip = isTripleMode(mode)
    ? '点击顶层未压住图案放入下方7槽，凑齐3个相同图案自动消除'
    : mode === 'classic_link'
      ? '点两张相同图案，最多拐两个弯连线消除'
      : '点两张未被压住且左或右空出的相同图案消除';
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

interface HoldHit {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const DIFF_LABEL: Record<string, string> = {
  easy: '轻松',
  normal: '普通',
  hard: '高难',
  hell: '地狱极限',
};

const THEME_LABEL: Record<PatternTheme, string> = {
  random: '每局随机图案',
  mix_all: '麻将+萌趣全混搭',
  all: '百变萌趣全图案',
  fruit_sweet: '鲜果甜品派对',
  animal_nature: '萌宠星空自然',
  treasure_life: '宝藏生活百货',
  mahjong: '经典麻将牌面',
};

export const LlkView: React.FC<PokerViewProps> = ({ state, mySeat, names }) => {
  const [sel, setSel] = useState(-1);
  const [hoverId, setHoverId] = useState(-1);
  const [hoverHold, setHoverHold] = useState(-1);
  const prevBoardRef = useRef<number[]>([]);
  const prevLastRef = useRef<string>('');
  const prevMatchedRef = useRef<string>('');
  const prevScoreRef = useRef<number>(0);
  const animRef = useRef<{
    recvMs: number;
    flash: number[];
    flashMs: number;
    ghost: Array<[number, number]>;
    burstTiles: Array<{ id: number; hx: number; hy: number; z: number; kind: number }>;
    burstMs: number;
    triplePopMs: number;
  }>({
    recvMs: performance.now(),
    flash: [],
    flashMs: -100000,
    ghost: [],
    burstTiles: [],
    burstMs: -100000,
    triplePopMs: -100000,
  });

  const classicLayoutRef = useRef<{ ox: number; oy: number; tw: number; th: number; gw: number; gh: number }>({
    ox: 0,
    oy: 0,
    tw: 40,
    th: 50,
    gw: 16,
    gh: 10,
  });
  const stackHitsRef = useRef<StackHit[]>([]);
  const holdHitsRef = useRef<HoldHit[]>([]);

  const mode = String(state.mode ?? 'triple_chaos');
  const diff = String(state.difficulty ?? 'hard');
  const theme = String(state.theme ?? 'mix_all') as PatternTheme;
  const themeMode = String(state.theme_mode ?? theme) as PatternTheme;
  const isTriple = isTripleMode(mode);
  const isClassic = mode === 'classic_link';
  const tiles = useMemo(() => (state.tiles as LlkTile[]) ?? [], [state.tiles]);
  const tray = useMemo(() => (state.tray as TrayTile[]) ?? [], [state.tray]);
  const holding = useMemo(() => (state.holding as TrayTile[]) ?? [], [state.holding]);

  const freeSet = useMemo(() => {
    const s = new Set<number>();
    if (!isClassic) {
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].kind < 0) continue;
        if (isTriple ? isTileUncoveredTriple(tiles, i) : isTileFree3D(tiles, i)) {
          s.add(i);
        }
      }
    }
    return s;
  }, [isClassic, isTriple, tiles]);

  const availablePairCount = useMemo(() => {
    if (isClassic || isTriple) return -1;
    const freeKinds: number[] = [];
    for (const idx of freeSet) freeKinds.push(tiles[idx].kind);
    let pairs = 0;
    for (let i = 0; i < freeKinds.length; i++) {
      for (let j = i + 1; j < freeKinds.length; j++) {
        if (tilesMatch(freeKinds[i], freeKinds[j], theme)) pairs += 1;
      }
    }
    return pairs;
  }, [isClassic, isTriple, freeSet, tiles, theme]);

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

    const curScore = Number(state.score ?? 0);
    if (isTriple && curScore > prevScoreRef.current) {
      animRef.current.triplePopMs = now;
    }
    prevScoreRef.current = curScore;

    const board = (state.board as number[]) ?? [];
    prevBoardRef.current = [...board];
    if (isClassic) {
      if (sel >= 0 && (sel >= board.length || Number(board[sel]) < 0)) setSel(-1);
    } else if (!isTriple) {
      if (sel >= 0 && (sel >= tiles.length || (tiles[sel]?.kind ?? -1) < 0 || !freeSet.has(sel))) {
        setSel(-1);
      }
    } else if (sel !== -1) {
      setSel(-1);
    }
  }, [state, sel, isClassic, isTriple, tiles, freeSet]);

  const { canvasRef, viewport, toPoint } = useScaledHiDpiCanvas(
    (ctx, w, h, now) => {
      stackHitsRef.current = [];
      holdHitsRef.current = [];
      const compact = w < 740;
      const panelW = compact ? 0 : 206;
      const bottomBar = compact ? 58 : 0;
      const topBar = compact ? 36 : 0;
      const areaW = w - panelW - 10;
      const areaH = h - bottomBar - 8;

      // Realistic physical card felt tabletop across full viewport + recessed play border
      drawRealisticTable(ctx, w, h, 'card_felt');
      ctx.save();
      roundRectPath(ctx, 4, 4, Math.max(40, areaW - 2), Math.max(40, areaH - 2), 14);
      ctx.strokeStyle = 'rgba(217, 165, 33, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      const hint = (state.hint as number[]) ?? [];
      const aspect = theme === 'mahjong' ? 1.32 : theme === 'mix_all' || theme === 'all' ? 1.2 : 1.14;

      // Compact top HUD bar when width < 740
      if (compact) {
        const baseTime = Number(state.time_left ?? 0);
        const tNow = state.over ? baseTime : Math.max(0, baseTime - (now - animRef.current.recvMs) / 1000);
        const mins = Math.floor(tNow / 60);
        const secs = Math.floor(tNow % 60);
        const meObj = ((state.players as Array<Record<string, unknown>>) ?? []).find(
          (p) => Number(p.seat) === mySeat,
        );
        const remLeft = Number(meObj?.left ?? 0);
        const selfSeat = Math.max(0, mySeat);
        drawCartoonAvatar(ctx, 22, 20, 11.5, avatarSeedForSeat(selfSeat, nm(names, selfSeat)), {
          isSelf: true,
          active: !state.over,
        });
        drawText(ctx, `${DIFF_LABEL[diff] ?? '高难'} · 剩${remLeft}张`, 39, 24, {
          size: 13.5,
          color: '#ffe066',
          bold: true,
        });
        drawText(ctx, `分 ${Number(state.score ?? 0)}`, areaW * 0.56, 24, {
          size: 13.5,
          color: '#ffffff',
          align: 'center',
          bold: true,
        });
        drawText(ctx, `${mins}:${String(secs).padStart(2, '0')}`, areaW - 14, 24, {
          size: 14.5,
          color: tNow <= 30 ? '#ff6b6b' : '#a5d6a7',
          align: 'right',
          bold: true,
        });
      }

      if (isClassic) {
        // =================== CLASSIC FLAT LINK MODE ===================
        const gw = Number(state.w ?? 14) + 2;
        const gh = Number(state.h ?? 8) + 2;
        const maxTw = (areaW - 20) / gw;
        const maxTh = (areaH - topBar - 16) / gh;
        const tw = Math.min(maxTw, maxTh / aspect);
        const th = tw * aspect;
        const ox = 4 + (areaW - gw * tw) / 2;
        const oy = 4 + topBar + (areaH - topBar - gh * th) / 2;
        classicLayoutRef.current = { ox, oy, tw, th, gw, gh };

        const b = (state.board as number[]) ?? [];
        for (let i = 0; i < b.length; i++) {
          const k = Number(b[i]);
          if (k < 0) continue;
          const px = ox + (i % gw) * tw + 1.5;
          const py = oy + Math.floor(i / gw) * th + 1.5;
          const isSel = i === sel;
          const isHint = hint.includes(i);
          drawPatternTile(ctx, px, py - (isSel ? 5 : 0), tw - 3, th - 4, k, theme, isSel || isHint, false);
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
          const flPts = animRef.current.flash.map((idxRaw) => {
            const idx = Number(idxRaw);
            return [ox + ((idx % gw) + 0.5) * tw, oy + (Math.floor(idx / gw) + 0.5) * th] as const;
          });
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          flPts.forEach(([lx, ly], k2) => {
            if (k2 === 0) ctx.moveTo(lx, ly);
            else ctx.lineTo(lx, ly);
          });
          ctx.strokeStyle = 'rgba(255, 165, 0, 0.72)';
          ctx.shadowColor = '#ff9800';
          ctx.shadowBlur = 16;
          ctx.lineWidth = 8.5;
          ctx.stroke();

          ctx.shadowBlur = 6;
          ctx.strokeStyle = '#fff59d';
          ctx.lineWidth = 3.2;
          ctx.stroke();

          for (const [lx, ly] of flPts) {
            ctx.beginPath();
            ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
          }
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
            drawPatternTile(ctx, -(tw - 3) / 2, -(th - 4) / 2, tw - 3, th - 4, kind, theme, true, false);
            ctx.restore();
          }
        }
      } else {
        // =================== 3D LAYERED BOARD (TRIPLE-7 OR TURTLE) ===================
        let dockH = 0;
        let holdH = 0;
        let slotW = 46;
        let slotH = 54;
        let dockX = 16;
        let dockY = areaH - 80;
        let dockW = 360;

        if (isTriple) {
          slotW = Math.max(34, Math.min(56, (areaW - 64) / 7 - 7));
          slotH = slotW * aspect;
          dockW = slotW * 7 + 7 * 6 + 22;
          dockH = slotH + 24;
          dockY = areaH - dockH - 6;
          dockX = 4 + (areaW - dockW) / 2;
          if (holding.length > 0) {
            holdH = slotH * 0.82 + 20;
          }
        }

        const boardX = 8;
        const boardY = 6 + topBar;
        const boardW = Math.max(120, areaW - 12);
        const boardH = Math.max(120, areaH - topBar - 10 - (isTriple ? dockH + holdH + (holding.length > 0 ? 10 : 6) : 0));

        // Exact rendered bounding box across all slots with compact Z-elevation for maximum tile clarity
        const visZ = (z: number) => Math.min(z, 7) + Math.max(0, z - 7) * 0.24;
        const dxFrac = 0.08;
        const dyFrac = 0.072;

        let minNX = 999;
        let maxNX = -999;
        let minNY = 999;
        let maxNY = -999;
        for (const t of tiles) {
          const vz = visZ(t.z);
          const x0 = t.hx * 0.5 - vz * dxFrac;
          const x1 = x0 + 1;
          const y0 = t.hy * 0.5 - vz * dyFrac;
          const y1 = y0 + 1;
          if (x0 < minNX) minNX = x0;
          if (x1 > maxNX) maxNX = x1;
          if (y0 < minNY) minNY = y0;
          if (y1 > maxNY) maxNY = y1;
        }
        if (tiles.length === 0) {
          minNX = 0;
          maxNX = 10;
          minNY = 0;
          maxNY = 6;
        }

        const spanX = Math.max(3, maxNX - minNX);
        const spanY = Math.max(3, maxNY - minNY);
        const tileW = Math.max(24, Math.min((boardW - 12) / spanX, (boardH - 10) / (spanY * aspect), 86));
        const tileH = tileW * aspect;
        const unitX = tileW * 0.5;
        const unitY = tileH * 0.5;
        const layerDx = tileW * dxFrac;
        const layerDy = tileH * dyFrac;

        const ox = boardX + (boardW - spanX * tileW) / 2 - minNX * tileW;
        const oy = boardY + (boardH - spanY * tileH) / 2 - minNY * tileH;

        const activeTiles = tiles.filter((t) => t.kind >= 0);
        const sorted = [...activeTiles].sort((a, b) => {
          if (a.z !== b.z) return a.z - b.z;
          if (a.hy !== b.hy) return a.hy - b.hy;
          return a.hx - b.hx;
        });

        for (const tile of sorted) {
          const isFree = freeSet.has(tile.id);
          const isSel = !isTriple && tile.id === sel;
          const isHint = hint.includes(tile.id);
          const isHover = isFree && tile.id === hoverId;

          const vz = visZ(tile.z);
          const lift = isSel ? 7 : isHover ? 3.5 : 0;
          const px = ox + tile.hx * unitX - vz * layerDx;
          const py = oy + tile.hy * unitY - vz * layerDy - lift;

          if (tile.z > 0) {
            ctx.save();
            roundRectPath(ctx, px + layerDx * 0.75, py + layerDy * 0.85 + lift, tileW - 2, tileH - 2, 5);
            ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.38, 0.16 + Math.min(tile.z, 8) * 0.03)})`;
            ctx.fill();
            ctx.restore();
          }

          drawPatternTile(ctx, px, py, tileW - 2, tileH - 2, tile.kind, theme, isSel || isHint, !isFree);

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
            ctx.strokeStyle = 'rgba(255, 224, 102, 0.85)';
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

        // Elimination / pick pop burst animation
        const be = easeOutCubic((now - animRef.current.burstMs) / 280);
        if (be < 1 && animRef.current.burstTiles.length > 0) {
          for (const bt of animRef.current.burstTiles) {
            const vz = visZ(bt.z);
            const px = ox + bt.hx * unitX - vz * layerDx;
            const py = oy + bt.hy * unitY - vz * layerDy - be * 18;
            const sc = 1 + be * 0.16;
            ctx.save();
            ctx.translate(px + (tileW - 2) / 2, py + (tileH - 2) / 2);
            ctx.scale(sc, sc);
            ctx.globalAlpha = 1 - be;
            drawPatternTile(ctx, -(tileW - 2) / 2, -(tileH - 2) / 2, tileW - 2, tileH - 2, bt.kind, theme, true, false);
            ctx.restore();
          }
        }

        // =================== 7-SLOT HOLDING TRAY + RESCUE SHELF ===================
        if (isTriple) {
          // 1) Temporary Holding Shelf (shown when player used 移出3张)
          if (holding.length > 0) {
            const hTw = slotW * 0.84;
            const hTh = slotH * 0.84;
            const holdY = dockY - holdH - 6;
            const holdW = Math.max(180, holding.length * (hTw + 8) + 28);
            const holdX = 6 + (areaW - holdW) / 2;

            ctx.save();
            drawLacqueredSeatBox(ctx, holdX, holdY, holdW, holdH, { radius: 12 });

            drawText(ctx, '暂存区（点击图案放回下方槽位）', holdX + holdW / 2, holdY + 13, {
              size: 11,
              color: '#9ef0bf',
              align: 'center',
              bold: true,
            });

            const startHx = holdX + (holdW - (holding.length * hTw + (holding.length - 1) * 8)) / 2;
            const itemHy = holdY + 18;
            for (let i = 0; i < holding.length; i++) {
              const hx = startHx + i * (hTw + 8);
              const isHov = i === hoverHold;
              drawPatternTile(ctx, hx, itemHy - (isHov ? 3 : 0), hTw, hTh, holding[i].kind, theme, isHov, false);
              holdHitsRef.current.push({
                index: i,
                x: hx,
                y: itemHy - (isHov ? 3 : 0),
                w: hTw,
                h: hTh,
              });
            }
            ctx.restore();
          }

          // 2) Main 7-Slot Holding Dock
          const isFull = tray.length >= 7;
          const isNearFull = tray.length === 6;
          ctx.save();
          roundRectPath(ctx, dockX, dockY + 2, dockW, dockH, 14);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fill();

          roundRectPath(ctx, dockX, dockY, dockW, dockH, 14);
          const dg = ctx.createLinearGradient(dockX, dockY, dockX, dockY + dockH);
          if (isFull) {
            dg.addColorStop(0, 'rgba(84, 22, 22, 0.95)');
            dg.addColorStop(1, 'rgba(46, 10, 10, 0.98)');
          } else {
            dg.addColorStop(0, 'rgba(54, 34, 17, 0.94)');
            dg.addColorStop(1, 'rgba(30, 18, 8, 0.97)');
          }
          ctx.fillStyle = dg;
          ctx.fill();
          ctx.strokeStyle = isFull
            ? '#ff5252'
            : isNearFull
              ? '#ffb300'
              : 'rgba(217, 165, 33, 0.78)';
          ctx.lineWidth = isFull || isNearFull ? 2.5 : 1.8;
          ctx.stroke();

          roundRectPath(ctx, dockX + 1.5, dockY + 1.5, dockW - 3, dockH - 3, 12.5);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Subtle header / warning inside or just above dock
          const headerTxt = isFull
            ? '⚠️ 7个槽位已满！请点击「移出3张」或「撤回」救场'
            : isNearFull
              ? '还剩最后 1 个空位！凑齐 3 个相同自动消除'
              : `7槽暂存区（${tray.length}/7 · 3个相同图案自动消除）`;
          drawText(ctx, headerTxt, dockX + dockW / 2, dockY + 15, {
            size: 11.5,
            color: isFull ? '#ff8a80' : isNearFull ? '#ffd54f' : '#e8d5a7',
            align: 'center',
            bold: true,
          });

          // Draw 7 individual recessed slots
          const slotsLeft = dockX + 12;
          const slotsTop = dockY + 22;
          for (let sIdx = 0; sIdx < 7; sIdx++) {
            const sx = slotsLeft + sIdx * (slotW + 7);
            roundRectPath(ctx, sx, slotsTop, slotW, slotH, 6);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.fill();
            ctx.strokeStyle = isFull ? 'rgba(255, 138, 128, 0.45)' : 'rgba(255, 224, 150, 0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();

            if (sIdx < tray.length) {
              drawPatternTile(ctx, sx, slotsTop, slotW, slotH, tray[sIdx].kind, theme, false, false);
            } else {
              drawText(ctx, String(sIdx + 1), sx + slotW / 2, slotsTop + slotH * 0.56, {
                size: 12,
                color: 'rgba(255,255,255,0.18)',
                align: 'center',
                bold: true,
              });
            }
          }

          // Match-3 pop celebration badge above dock
          const pe = easeOutCubic((now - animRef.current.triplePopMs) / 700);
          if (pe < 1) {
            ctx.save();
            ctx.globalAlpha = 1 - pe;
            drawText(ctx, '三连消除！', dockX + dockW / 2, dockY - 10 - pe * 18, {
              size: 19,
              color: '#ffe066',
              align: 'center',
              bold: true,
            });
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // =================== SIDE STATUS PANEL (DESKTOP) ===================
      if (!compact) {
        const px = w - 202;
        const players = (state.players as Array<Record<string, unknown>>) ?? [];
        const cardH = 206 + players.length * 36;
        ctx.save();
        drawLacqueredSeatBox(ctx, px, 4, 198, cardH, { radius: 14 });

        drawText(ctx, String(state.mode_name ?? '七槽三消 · 乱序迷阵'), px + 12, 26, {
          size: 15.5,
          color: '#ffe066',
          bold: true,
          maxWidth: 174,
        });

        const thTxt =
          themeMode === 'random'
            ? `随机·${THEME_LABEL[theme] ?? '混搭图案'}`
            : (THEME_LABEL[theme] ?? '混搭图案');
        drawText(ctx, `${DIFF_LABEL[diff] ?? '高难'} · ${thTxt}`, px + 12, 49, {
          size: 12,
          color: '#b9f6ca',
          maxWidth: 174,
        });

        const baseTime = Number(state.time_left ?? 0);
        const tNow = state.over ? baseTime : Math.max(0, baseTime - (now - animRef.current.recvMs) / 1000);
        const mins = Math.floor(tNow / 60);
        const secs = Math.floor(tNow % 60);
        drawText(ctx, `剩余时间 ${mins}:${String(secs).padStart(2, '0')}`, px + 12, 79, {
          size: 19,
          color: tNow <= 30 ? '#ff6b6b' : '#ffffff',
          bold: true,
          maxWidth: 174,
        });

        const combo = Number(state.combo ?? 0);
        drawText(ctx, `得分 ${Number(state.score ?? 0)}`, px + 12, 110, {
          size: 18,
          color: '#ffe066',
          bold: true,
        });
        if (combo > 1) {
          drawText(ctx, `连击 ×${combo}`, px + 186, 110, {
            size: 14.5,
            color: '#7bed9f',
            align: 'right',
            bold: true,
          });
        }

        if (isTriple) {
          drawText(ctx, `顶层可选：${freeSet.size} 张`, px + 12, 138, {
            size: 14,
            color: '#a5d6a7',
            bold: true,
          });
          const hoverTile = hoverId >= 0 ? tiles[hoverId] : null;
          const hoverName =
            hoverTile && hoverTile.kind >= 0
              ? `当前指向：${getPatternDisplayName(hoverTile.kind, theme)}`
              : '规则：凑齐3个相同图案自动消';
          drawText(ctx, hoverName, px + 12, 162, {
            size: 11.5,
            color: 'rgba(255,255,255,0.74)',
            maxWidth: 174,
          });
        } else if (!isClassic && availablePairCount >= 0) {
          drawText(ctx, `当前可消：${availablePairCount} 对`, px + 12, 138, {
            size: 14.5,
            color: availablePairCount <= 2 ? '#ffb74d' : '#a5d6a7',
            bold: true,
          });
          drawText(ctx, '点两张外露相同图案即可消除', px + 12, 162, {
            size: 11.5,
            color: 'rgba(255,255,255,0.7)',
            maxWidth: 174,
          });
        } else {
          const shName =
            state.shift === 'down' ? '模式：消除下落' : state.shift === 'inward' ? '模式：向中靠拢' : '模式：经典固定';
          drawText(ctx, shName, px + 12, 138, {
            size: 14,
            color: '#a5d6a7',
            bold: true,
          });
          drawText(ctx, '最多拐两个弯连线消除相同图案', px + 12, 162, {
            size: 11.5,
            color: 'rgba(255,255,255,0.7)',
            maxWidth: 174,
          });
        }

        let py = 198;
        for (const p of players) {
          const s = Number(p.seat);
          drawCartoonAvatar(ctx, px + 24, py - 2, 13, avatarSeedForSeat(s, nm(names, s)), {
            isSelf: s === mySeat,
            active: !state.over && !p.done && !p.failed,
            winner: Boolean(p.done),
            dimmed: Boolean(p.failed),
          });
          const txt = p.done
            ? `${nm(names, s)} 已消完！`
            : p.failed
              ? `${nm(names, s)} 槽满`
              : `${nm(names, s)}${s === mySeat ? '(你)' : ''} 剩${Number(p.left ?? 0)}`;
          drawText(ctx, txt, px + 44, py + 3, {
            size: 13.5,
            color: p.failed ? '#ff8a80' : s === mySeat ? '#ffe066' : '#ffffff',
            maxWidth: 146,
          });
          py += 36;
        }
        ctx.restore();
      }

      return !state.over;
    },
    [state, mySeat, names, sel, hoverId, hoverHold, isClassic, isTriple, tiles, tray, holding, freeSet, availablePairCount, diff, theme],
    { minW: 580, minH: 500 },
  );

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.over || !state.playing) {
      if (hoverId !== -1) setHoverId(-1);
      if (hoverHold !== -1) setHoverHold(-1);
      return;
    }
    const { x: px, y: py } = toPoint(e);

    // Check holding shelf first
    let foundHold = -1;
    for (const hh of holdHitsRef.current) {
      if (px >= hh.x && px <= hh.x + hh.w && py >= hh.y && py <= hh.y + hh.h) {
        foundHold = hh.index;
        break;
      }
    }
    if (foundHold !== hoverHold) setHoverHold(foundHold);

    if (isClassic || foundHold >= 0) {
      if (hoverId !== -1) setHoverId(-1);
      return;
    }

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
    const { x: px, y: py } = toPoint(e);

    if (isTriple) {
      // 1) Click holding shelf tile -> return to tray
      for (const hh of holdHitsRef.current) {
        if (px >= hh.x && px <= hh.x + hh.w && py >= hh.y && py <= hh.y + hh.h) {
          if (tray.length >= 7) {
            Net.showToast('下方7个槽位已满！请先用「移出3张」或「撤回」救场');
            return;
          }
          Net.sendAction({ type: 'pick_hold', index: hh.index });
          return;
        }
      }

      // 2) Click top-most uncovered board tile -> put into tray
      for (let k = stackHitsRef.current.length - 1; k >= 0; k--) {
        const h = stackHitsRef.current[k];
        if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
          if (!h.free) {
            Net.showToast('该图案被上层图案压住了，请先拿走压在上面的图案');
            return;
          }
          if (tray.length >= 7) {
            Net.showToast('下方7个槽位已满！请先用「移出3张」或「撤回一步」救场');
            return;
          }
          Net.sendAction({ type: 'pick_triple', id: h.id });
          return;
        }
      }
      return;
    }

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
      } else if (tilesMatch(Number(b[sel]), Number(b[i]), theme)) {
        Net.sendAction({ type: 'pick', a: sel, b: i });
        setSel(-1);
      } else {
        setSel(i);
      }
      return;
    }

    // 3D Turtle pair-match hit test from top-most drawn tile down
    for (let k = stackHitsRef.current.length - 1; k >= 0; k--) {
      const h = stackHitsRef.current[k];
      if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
        if (!h.free) {
          Net.showToast('这个图案被压住或左右夹住了，请先消除外侧或上层的图案');
          return;
        }
        if (sel < 0 || sel === h.id) {
          setSel(sel === h.id ? -1 : h.id);
        } else if (tilesMatch(tiles[sel]?.kind ?? -1, tiles[h.id]?.kind ?? -1, theme)) {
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
  const shiftOuts = Number(state.shift_outs ?? 0);
  const undoCount = Number(state.undo_count ?? 0);

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        className="w-full h-full block cursor-pointer"
      />

      {/* Action Controls: desktop right-bottom column; compact horizontal bottom bar */}
      <ScaledOverlay viewport={viewport}>
        <div className="pointer-events-none absolute right-2 left-2 bottom-2 min-[740px]:left-auto min-[740px]:right-4 min-[740px]:bottom-4 flex flex-row min-[740px]:flex-col justify-center gap-1.5 min-[740px]:gap-2">
          {isTriple && (
            <button
              type="button"
              disabled={!playing || shiftOuts <= 0 || tray.length === 0}
              onClick={() => Net.sendAction({ type: 'shift_out' })}
              className="pointer-events-auto qpl-btn-cyan min-[740px]:w-48 h-9 min-[740px]:h-11 px-2.5 min-[740px]:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-bold text-xs min-[740px]:text-base whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {`移出3张（${shiftOuts}）`}
            </button>
          )}
          <button
            type="button"
            disabled={!playing || undoCount <= 0}
            onClick={() => Net.sendAction({ type: 'undo' })}
            className="pointer-events-auto qpl-btn-emerald min-[740px]:w-48 h-9 min-[740px]:h-11 px-2.5 min-[740px]:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-bold text-xs min-[740px]:text-base whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {`撤回一步（${undoCount}）`}
          </button>
          <button
            type="button"
            disabled={!playing || shuffles <= 0}
            onClick={() => Net.sendAction({ type: 'shuffle' })}
            className="pointer-events-auto qpl-btn-gold min-[740px]:w-48 h-9 min-[740px]:h-11 px-2.5 min-[740px]:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-bold text-xs min-[740px]:text-base whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {`洗牌重排（${shuffles}）`}
          </button>
          <button
            type="button"
            disabled={!playing || hints <= 0}
            onClick={() => Net.sendAction({ type: 'hint' })}
            className="pointer-events-auto qpl-btn-emerald min-[740px]:w-48 h-9 min-[740px]:h-11 px-2.5 min-[740px]:px-3 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-bold text-xs min-[740px]:text-base whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {isTriple ? `提示一组（${hints}）` : `提示一对（${hints}）`}
          </button>
          {isTriple && tray.length >= 7 && playing && (
            <button
              type="button"
              onClick={() => Net.sendAction({ type: 'give_up' })}
              className="pointer-events-auto qpl-btn-crimson min-[740px]:w-48 h-9 min-[740px]:h-11 px-2.5 min-[740px]:px-3 rounded-xl font-bold text-xs min-[740px]:text-base whitespace-nowrap shrink-0 cursor-pointer"
            >
              放弃本局
            </button>
          )}
        </div>
      </ScaledOverlay>
    </div>
  );
};
