import { roundRectPath } from './pokerCardCanvas';
import { drawText } from './useCanvas';

export type TableTheme =
  | 'blackjack'
  | 'casino_green'
  | 'casino_crimson'
  | 'card_felt'
  | 'mahjong_cloth'
  | 'wood_desk'
  | 'classic_baize';

export interface TableSurfaceOptions {
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
}

export interface BlackjackTableGeom {
  cx: number;
  dealerY: number;
  dealerCardW: number;
  dealerCardH: number;
  arcCy: number;
  arcRx: number;
  arcRy: number;
  ruleTextY: number;
  feltTop: number;
  railTop: number;
  railHeight: number;
  railBottom: number;
  cardZoneTop: number;
  cardZoneBottom: number;
}

export function getBlackjackTableGeom(w: number, h: number): BlackjackTableGeom {
  const cx = w / 2;
  const dealerCardW = Math.max(44, Math.min(w / 14, h * 0.135, 76));
  const dealerCardH = dealerCardW * 1.4;
  const dealerY = 48;

  // Compact rail-mounted player nameplates sit neatly above rule_hint + bottom action dock
  const railHeight = h < 560 ? 52 : 58;
  const railBottom = h - 94;
  const railTop = Math.max(210, railBottom - railHeight);

  const dealerBottom = dealerY + dealerCardH + 26;
  const ruleTextY = Math.round(dealerBottom + Math.max(22, (railTop - dealerBottom) * 0.11));
  const cardZoneTop = Math.round(ruleTextY + 26);
  const cardZoneBottom = Math.round(railTop - 10);

  // Semi-oval curved Blackjack table top & front rail spanning cleanly around the playfield
  const arcCy = Math.max(12, Math.round(dealerY - 26));
  const arcRx = Math.max(240, Math.round(w * 0.495));
  const arcRy = Math.max(180, Math.round(railBottom - arcCy));

  return {
    cx,
    dealerY,
    dealerCardW,
    dealerCardH,
    arcCy,
    arcRx,
    arcRy,
    ruleTextY,
    feltTop: dealerY - 28,
    railTop,
    railHeight,
    railBottom,
    cardZoneTop,
    cardZoneBottom,
  };
}

export interface OvalTableGeom {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  padX: number;
  topY: number;
  oppBoxW: number;
  oppBoxH: number;
  meBoxW: number;
  meBoxH: number;
  meSw: number;
  meSh: number;
  meDockH: number;
  dockY: number;
  midY: number;
  upperY: number;
  lowerY: number;
}

export function getOvalTableGeom(w: number, h: number): OvalTableGeom {
  const padX = Math.max(14, Math.round(w * 0.018));
  const topY = 10;
  const oppBoxW = Math.max(154, Math.min(200, Math.round(w * 0.168)));
  const oppBoxH = 82;

  const meBoxW = Math.max(186, Math.min(216, Math.round(w * 0.195)));
  const meBoxH = 88;
  const meSw = Math.max(46, Math.min(68, w * 0.058, h * 0.122));
  const meSh = meSw * 1.4;
  const meDockH = Math.max(meBoxH, meSh);
  const dockY = h - 84 - meDockH;

  // Consistent generous oval felt clear of top seat badge & bottom dock
  const tableTopInner = topY + oppBoxH + 18;
  const meBoxY = Math.round(dockY + (meDockH - meBoxH) / 2);
  const tableBotInner = Math.max(tableTopInner + 180, Math.min(meBoxY - 26, dockY - 22));

  const cx = w / 2;
  const cy = Math.round((tableTopInner + tableBotInner) / 2);
  const rx = Math.max(220, Math.round(Math.min(w * 0.42, w / 2 - 44)));
  const ry = Math.max(94, Math.round((tableBotInner - tableTopInner) / 2));

  const bandTop = tableTopInner - 10;
  const bandBottom = tableBotInner + 10;
  const availH = bandBottom - bandTop;
  const sideMargin = Math.round(Math.max(4, (availH - oppBoxH * 2) * 0.15));
  const midY = Math.round(cy - oppBoxH / 2);
  const upperY = bandTop + sideMargin;
  const lowerY = bandBottom - oppBoxH - sideMargin;

  return {
    cx,
    cy,
    rx,
    ry,
    padX,
    topY,
    oppBoxW,
    oppBoxH,
    meBoxW,
    meBoxH,
    meSw,
    meSh,
    meDockH,
    dockY,
    midY,
    upperY,
    lowerY,
  };
}

let woodGrainTile: HTMLCanvasElement | null = null;
let feltWeaveTile: HTMLCanvasElement | null = null;
const patternCache = new WeakMap<
  CanvasRenderingContext2D,
  { wood: CanvasPattern | null; felt: CanvasPattern | null }
>();

function getTexturePatterns(ctx: CanvasRenderingContext2D): {
  wood: CanvasPattern | null;
  felt: CanvasPattern | null;
} {
  const existing = patternCache.get(ctx);
  if (existing) return existing;

  if (typeof document === 'undefined') {
    return { wood: null, felt: null };
  }

  if (!woodGrainTile) {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 96;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, c.width, c.height);
      for (let y = 3; y < c.height; y += 6) {
        g.strokeStyle = y % 12 === 3 ? 'rgba(255, 210, 148, 0.045)' : 'rgba(18, 7, 2, 0.14)';
        g.lineWidth = y % 12 === 3 ? 1 : 1.2;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(
          48,
          y + Math.sin(y * 0.31) * 3.5,
          112,
          y - Math.cos(y * 0.27) * 3.5,
          160,
          y,
        );
        g.stroke();
      }
      // Fine timber pores
      g.fillStyle = 'rgba(0, 0, 0, 0.11)';
      for (let i = 0; i < 42; i++) {
        const px = (i * 37) % 156;
        const py = (i * 23) % 94;
        g.fillRect(px, py, 5 + (i % 7), 1);
      }
    }
    woodGrainTile = c;
  }

  if (!feltWeaveTile) {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 24, 24);
      g.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      g.lineWidth = 1;
      for (let i = 0; i < 24; i += 4) {
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(24, i);
        g.moveTo(i, 0);
        g.lineTo(i, 24);
        g.stroke();
      }
      g.fillStyle = 'rgba(0, 0, 0, 0.04)';
      for (let x = 2; x < 24; x += 6) {
        for (let y = 2; y < 24; y += 6) {
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    feltWeaveTile = c;
  }

  const entry = {
    wood: ctx.createPattern(woodGrainTile, 'repeat'),
    felt: ctx.createPattern(feltWeaveTile, 'repeat'),
  };
  patternCache.set(ctx, entry);
  return entry;
}

function drawWoodSurround(ctx: CanvasRenderingContext2D, w: number, h: number, baseDark: string, baseWarm: string) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 36, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  bg.addColorStop(0, baseWarm);
  bg.addColorStop(0.62, baseDark);
  bg.addColorStop(1, '#100804');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const pats = getTexturePatterns(ctx);
  if (pats.wood) {
    ctx.save();
    ctx.fillStyle = pats.wood;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawFeltWeave(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const pats = getTexturePatterns(ctx);
  if (pats.felt) {
    ctx.save();
    ctx.fillStyle = pats.felt;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Overhead parlor spotlight sheen
  ctx.save();
  const lamp = ctx.createRadialGradient(w * 0.5, h * 0.32, 10, w * 0.5, h * 0.38, Math.max(w, h) * 0.58);
  lamp.addColorStop(0, 'rgba(255, 250, 220, 0.09)');
  lamp.addColorStop(0.55, 'rgba(255, 250, 220, 0.02)');
  lamp.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawBlackjackTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = getBlackjackTableGeom(w, h);
  drawWoodSurround(ctx, w, h, '#24140a', '#422412');

  ctx.save();
  // Drop shadow under table
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy + 10, g.arcRx + 18, g.arcRy + 20, 0, -0.05 * Math.PI, 1.05 * Math.PI);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.fill();

  // Mahogany outer bezel
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, g.arcRx + 10, g.arcRy + 14, 0, -0.04 * Math.PI, 1.04 * Math.PI);
  const woodGrad = ctx.createLinearGradient(0, g.arcCy, 0, g.arcCy + g.arcRy + 14);
  woodGrad.addColorStop(0, '#854c22');
  woodGrad.addColorStop(0.5, '#593014');
  woodGrad.addColorStop(1, '#361b09');
  ctx.fillStyle = woodGrad;
  ctx.fill();

  // Padded dark espresso leather bumper rail
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, g.arcRx - 2, g.arcRy + 2, 0, -0.04 * Math.PI, 1.04 * Math.PI);
  const leatherGrad = ctx.createLinearGradient(0, g.arcCy, 0, g.arcCy + g.arcRy);
  leatherGrad.addColorStop(0, '#3e2c25');
  leatherGrad.addColorStop(0.45, '#291c18');
  leatherGrad.addColorStop(1, '#18100d');
  ctx.fillStyle = leatherGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 184, 92, 0.56)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Recessed lush emerald green baize felt inside the leather rail
  const feltRx = Math.max(180, g.arcRx - 18);
  const feltRy = Math.max(140, g.railTop - g.arcCy + 6);
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, feltRx, feltRy, 0, -0.04 * Math.PI, 1.04 * Math.PI);
  ctx.closePath();
  ctx.save();
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(g.cx, g.arcCy + feltRy * 0.35, 30, g.cx, g.arcCy + feltRy * 0.45, Math.max(feltRx, feltRy));
  feltGrad.addColorStop(0, '#218751');
  feltGrad.addColorStop(0.6, '#145a36');
  feltGrad.addColorStop(1, '#0b3820');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, 0, w, h);
  drawFeltWeave(ctx, w, h);

  // Subtle gold inner table arc strictly in the dealer/info zone
  const innerArcRy = Math.max(80, g.ruleTextY - g.arcCy + 14);
  const innerArcRx = Math.min(feltRx - 24, innerArcRy * 1.9);
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, innerArcRx, innerArcRy, 0, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.strokeStyle = 'rgba(232, 189, 88, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Printed gold felt rule text inside the arc
  drawText(ctx, 'BLACKJACK 1赔1.5  ｜  庄家补到17点  ｜  支持分牌与投降', g.cx, g.ruleTextY, {
    size: 13.5,
    color: 'rgba(255, 224, 128, 0.68)',
    align: 'center',
    bold: true,
  });

  ctx.restore();

  // Gold brass trim separating felt and padded leather front rail
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, feltRx, feltRy, 0, 0.02 * Math.PI, 0.98 * Math.PI);
  ctx.strokeStyle = 'rgba(226, 184, 90, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.restore();
}

function drawOvalCasinoTable(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: 'green' | 'crimson',
  opts: TableSurfaceOptions,
) {
  drawWoodSurround(ctx, w, h, '#20130b', '#3d2415');

  const cx = opts.cx ?? w / 2;
  const cy = opts.cy ?? h / 2;
  const rx = opts.rx ?? Math.max(140, w * 0.41);
  const ry = opts.ry ?? Math.max(96, h * 0.36);

  ctx.save();
  // Table drop shadow
  ctx.beginPath();
  ctx.ellipse(cx, cy + 10, rx + 22, ry + 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.fill();

  // Outer carved walnut rail
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 16, ry + 16, 0, 0, Math.PI * 2);
  const rimGrad = ctx.createLinearGradient(cx, cy - ry - 16, cx, cy + ry + 16);
  rimGrad.addColorStop(0, '#96592c');
  rimGrad.addColorStop(0.5, '#5e3416');
  rimGrad.addColorStop(1, '#391d0a');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 200, 110, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Padded leather armrest bumper
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 7, ry + 7, 0, 0, Math.PI * 2);
  const padGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  padGrad.addColorStop(0, '#3c2a23');
  padGrad.addColorStop(0.5, '#261a15');
  padGrad.addColorStop(1, '#170f0c');
  ctx.fillStyle = padGrad;
  ctx.fill();

  // Main felt surface
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(cx, cy - ry * 0.15, 20, cx, cy, Math.max(rx, ry));
  if (variant === 'green') {
    feltGrad.addColorStop(0, '#249457');
    feltGrad.addColorStop(0.65, '#156238');
    feltGrad.addColorStop(1, '#0b3a20');
  } else {
    feltGrad.addColorStop(0, '#a62637');
    feltGrad.addColorStop(0.65, '#721925');
    feltGrad.addColorStop(1, '#440c14');
  }
  ctx.fillStyle = feltGrad;
  ctx.fillRect(cx - rx - 4, cy - ry - 4, (rx + 4) * 2, (ry + 4) * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  // Brass inner border + betting line
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#d9ac46';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  if (rx > 80 && ry > 60) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 18, ry - 16, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBrassCorner(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, len: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(236, 194, 96, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + dy * len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + dx * len, y);
  ctx.stroke();
  ctx.restore();
}

function drawCardFeltTable(ctx: CanvasRenderingContext2D, w: number, h: number, classicGreen = false) {
  const rim = Math.max(8, Math.min(14, Math.round(Math.min(w, h) * 0.018)));
  drawWoodSurround(ctx, w, h, '#3d2110', '#6a3a1c');

  ctx.save();
  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 14);
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(w * 0.5, h * 0.4, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  if (classicGreen) {
    feltGrad.addColorStop(0, '#108c47');
    feltGrad.addColorStop(0.65, '#096332');
    feltGrad.addColorStop(1, '#043f1e');
  } else {
    feltGrad.addColorStop(0, '#207d4e');
    feltGrad.addColorStop(0.65, '#125333');
    feltGrad.addColorStop(1, '#08311c');
  }
  ctx.fillStyle = feltGrad;
  ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  // Inner brass inlay rim + subtle recessed shadow
  ctx.save();
  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 14);
  ctx.strokeStyle = 'rgba(232, 188, 88, 0.58)';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRectPath(ctx, rim + 4, rim + 4, Math.max(32, w - (rim + 4) * 2), Math.max(32, h - (rim + 4) * 2), 11);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (!classicGreen) {
    const cOff = rim + 10;
    drawBrassCorner(ctx, cOff, cOff, 1, 1, 16);
    drawBrassCorner(ctx, w - cOff, cOff, -1, 1, 16);
    drawBrassCorner(ctx, cOff, h - cOff, 1, -1, 16);
    drawBrassCorner(ctx, w - cOff, h - cOff, -1, -1, 16);
  }
  ctx.restore();
}

function drawMahjongClothTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rim = Math.max(10, Math.min(16, Math.round(Math.min(w, h) * 0.02)));
  drawWoodSurround(ctx, w, h, '#462612', '#734221');

  // Corner miter highlights on mahjong machine frame
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(rim, rim);
  ctx.moveTo(w, 0);
  ctx.lineTo(w - rim, rim);
  ctx.moveTo(0, h);
  ctx.lineTo(rim, h - rim);
  ctx.moveTo(w, h);
  ctx.lineTo(w - rim, h - rim);
  ctx.stroke();

  // Recessed automatic mahjong velvet surface
  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 12);
  ctx.save();
  ctx.clip();
  const cloth = ctx.createRadialGradient(w * 0.5, h * 0.44, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  cloth.addColorStop(0, '#20865a');
  cloth.addColorStop(0.65, '#125a3c');
  cloth.addColorStop(1, '#083422');
  ctx.fillStyle = cloth;
  ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 12);
  ctx.strokeStyle = 'rgba(232, 190, 94, 0.62)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const cOff = rim + 10;
  drawBrassCorner(ctx, cOff, cOff, 1, 1, 16);
  drawBrassCorner(ctx, w - cOff, cOff, -1, 1, 16);
  drawBrassCorner(ctx, cOff, h - cOff, 1, -1, 16);
  drawBrassCorner(ctx, w - cOff, h - cOff, -1, -1, 16);
  ctx.restore();
}

function drawWoodDeskTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawWoodSurround(ctx, w, h, '#28160b', '#522e18');

  // Overhead parlor study lamp warm pool
  ctx.save();
  const lamp = ctx.createRadialGradient(w * 0.52, h * 0.42, 20, w * 0.52, h * 0.46, Math.max(w, h) * 0.65);
  lamp.addColorStop(0, 'rgba(255, 224, 170, 0.08)');
  lamp.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, w, h);

  // Subtle brass corner table molding
  const pad = 6;
  roundRectPath(ctx, pad, pad, Math.max(32, w - pad * 2), Math.max(32, h - pad * 2), 10);
  ctx.strokeStyle = 'rgba(222, 178, 92, 0.26)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawBrassCorner(ctx, pad + 8, pad + 8, 1, 1, 14);
  drawBrassCorner(ctx, w - pad - 8, pad + 8, -1, 1, 14);
  drawBrassCorner(ctx, pad + 8, h - pad - 8, 1, -1, 14);
  drawBrassCorner(ctx, w - pad - 8, h - pad - 8, -1, -1, 14);
  ctx.restore();
}

const tableCache = new Map<string, HTMLCanvasElement>();

function drawRealisticTableUncached(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: TableTheme,
  opts: TableSurfaceOptions = {},
): void {
  switch (theme) {
    case 'blackjack':
      drawBlackjackTable(ctx, w, h);
      break;
    case 'casino_green':
      drawOvalCasinoTable(ctx, w, h, 'green', opts);
      break;
    case 'casino_crimson':
      drawOvalCasinoTable(ctx, w, h, 'crimson', opts);
      break;
    case 'card_felt':
      drawCardFeltTable(ctx, w, h, false);
      break;
    case 'classic_baize':
      drawCardFeltTable(ctx, w, h, true);
      break;
    case 'mahjong_cloth':
      drawMahjongClothTable(ctx, w, h);
      break;
    case 'wood_desk':
      drawWoodDeskTable(ctx, w, h);
      break;
  }
}

export function drawRealisticTable(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: TableTheme,
  opts: TableSurfaceOptions = {},
): void {
  if (typeof document === 'undefined' || w <= 0 || h <= 0) {
    drawRealisticTableUncached(ctx, w, h, theme, opts);
    return;
  }

  const m = ctx.getTransform();
  const scale = Math.max(0.5, Math.min(3, Math.hypot(m.a, m.b) || 1));
  const qw = Math.round(w * 2) / 2;
  const qh = Math.round(h * 2) / 2;
  const qScale = Math.round(scale * 20) / 20;
  const cxKey = opts.cx !== undefined ? Math.round(opts.cx) : 'd';
  const cyKey = opts.cy !== undefined ? Math.round(opts.cy) : 'd';
  const rxKey = opts.rx !== undefined ? Math.round(opts.rx) : 'd';
  const ryKey = opts.ry !== undefined ? Math.round(opts.ry) : 'd';
  const key = `${theme}:${qw}:${qh}:${qScale}:${cxKey}:${cyKey}:${rxKey}:${ryKey}`;

  let cached = tableCache.get(key);
  if (!cached) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(qw * qScale));
    off.height = Math.max(1, Math.round(qh * qScale));
    const octx = off.getContext('2d');
    if (!octx) {
      drawRealisticTableUncached(ctx, w, h, theme, opts);
      return;
    }
    octx.setTransform(qScale, 0, 0, qScale, 0, 0);
    drawRealisticTableUncached(octx, qw, qh, theme, opts);
    if (tableCache.size >= 4) {
      const oldest = tableCache.keys().next().value;
      if (oldest !== undefined) tableCache.delete(oldest);
    }
    tableCache.set(key, off);
    cached = off;
  } else {
    // Refresh LRU order
    tableCache.delete(key);
    tableCache.set(key, cached);
  }

  ctx.drawImage(cached, 0, 0, w, h);
}
