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

  // Compact rail-mounted player nameplates sit neatly above bottom action dock (dock uses ~62px)
  const railHeight = h < 560 ? 52 : 58;
  const railBottom = h - 74;
  const railTop = Math.max(220, railBottom - railHeight);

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

function drawWoodSurround(ctx: CanvasRenderingContext2D, w: number, h: number, baseDark: string, baseWarm: string) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  bg.addColorStop(0, baseWarm);
  bg.addColorStop(0.65, baseDark);
  bg.addColorStop(1, '#120a05');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wood grain streaks
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 206, 145, 0.045)';
  ctx.lineWidth = 1;
  const step = 14;
  for (let y = 6; y < h; y += step) {
    const wave = Math.sin(y * 0.13) * 4;
    ctx.beginPath();
    ctx.moveTo(0, y + wave);
    ctx.bezierCurveTo(w * 0.33, y - wave, w * 0.66, y + wave * 1.4, w, y - wave * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFeltWeave(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBlackjackTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = getBlackjackTableGeom(w, h);
  drawWoodSurround(ctx, w, h, '#24140a', '#3d2211');

  // Outer carved mahogany semi-circular table rim & padded dark leather rail
  ctx.save();
  // Drop shadow under table
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy + 8, g.arcRx + 16, g.arcRy + 18, 0, -0.05 * Math.PI, 1.05 * Math.PI);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fill();

  // Mahogany outer bezel
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, g.arcRx + 10, g.arcRy + 14, 0, -0.04 * Math.PI, 1.04 * Math.PI);
  const woodGrad = ctx.createLinearGradient(0, g.arcCy, 0, g.arcCy + g.arcRy + 14);
  woodGrad.addColorStop(0, '#78441e');
  woodGrad.addColorStop(0.5, '#593014');
  woodGrad.addColorStop(1, '#3b1e0b');
  ctx.fillStyle = woodGrad;
  ctx.fill();

  // Padded dark espresso leather bumper rail
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, g.arcRx - 2, g.arcRy + 2, 0, -0.04 * Math.PI, 1.04 * Math.PI);
  const leatherGrad = ctx.createLinearGradient(0, g.arcCy, 0, g.arcCy + g.arcRy);
  leatherGrad.addColorStop(0, '#362721');
  leatherGrad.addColorStop(1, '#1d1411');
  ctx.fillStyle = leatherGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(218, 175, 86, 0.48)';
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
  feltGrad.addColorStop(0, '#1e7d4b');
  feltGrad.addColorStop(0.6, '#145a36');
  feltGrad.addColorStop(1, '#0c3b23');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, 0, w, h);
  drawFeltWeave(ctx, w, h);

  // Subtle gold inner table arc strictly in the dealer/info zone (well above player hands!)
  const innerArcRy = Math.max(80, g.ruleTextY - g.arcCy + 14);
  const innerArcRx = Math.min(feltRx - 24, innerArcRy * 1.9);
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, innerArcRx, innerArcRy, 0, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.strokeStyle = 'rgba(232, 189, 88, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Printed gold felt rule text inside the arc
  drawText(ctx, 'BLACKJACK 1赔1.5  ｜  庄家补到17点  ｜  支持分牌与投降', g.cx, g.ruleTextY, {
    size: 13.5,
    color: 'rgba(255, 224, 128, 0.65)',
    align: 'center',
    bold: true,
  });

  ctx.restore();

  // Gold brass trim separating felt and padded leather front rail
  ctx.beginPath();
  ctx.ellipse(g.cx, g.arcCy, feltRx, feltRy, 0, 0.02 * Math.PI, 0.98 * Math.PI);
  ctx.strokeStyle = 'rgba(220, 178, 84, 0.65)';
  ctx.lineWidth = 2.2;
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
  drawWoodSurround(ctx, w, h, '#20130b', '#382214');

  const cx = opts.cx ?? w / 2;
  const cy = opts.cy ?? h / 2;
  const rx = opts.rx ?? Math.max(140, w * 0.41);
  const ry = opts.ry ?? Math.max(96, h * 0.36);

  ctx.save();
  // Table drop shadow
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, rx + 20, ry + 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fill();

  // Outer carved walnut rail
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 16, ry + 16, 0, 0, Math.PI * 2);
  const rimGrad = ctx.createLinearGradient(cx, cy - ry - 16, cx, cy + ry + 16);
  rimGrad.addColorStop(0, '#8b5228');
  rimGrad.addColorStop(0.5, '#5e3416');
  rimGrad.addColorStop(1, '#3d1f0b');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 200, 110, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Padded leather armrest bumper
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 7, ry + 7, 0, 0, Math.PI * 2);
  const padGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  padGrad.addColorStop(0, '#362620');
  padGrad.addColorStop(1, '#1a120f');
  ctx.fillStyle = padGrad;
  ctx.fill();

  // Main felt surface
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(cx, cy - ry * 0.15, 20, cx, cy, Math.max(rx, ry));
  if (variant === 'green') {
    feltGrad.addColorStop(0, '#228b52');
    feltGrad.addColorStop(0.65, '#156238');
    feltGrad.addColorStop(1, '#0b3c22');
  } else {
    feltGrad.addColorStop(0, '#9b2434');
    feltGrad.addColorStop(0.65, '#721925');
    feltGrad.addColorStop(1, '#470d15');
  }
  ctx.fillStyle = feltGrad;
  ctx.fillRect(cx - rx - 4, cy - ry - 4, (rx + 4) * 2, (ry + 4) * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  // Brass inner border + betting line
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#d4a640';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (rx > 80 && ry > 60) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 18, ry - 16, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCardFeltTable(ctx: CanvasRenderingContext2D, w: number, h: number, classicGreen = false) {
  // Mahogany wooden frame border around card table
  const rim = Math.max(8, Math.min(14, Math.round(Math.min(w, h) * 0.018)));
  drawWoodSurround(ctx, w, h, '#3d2110', '#63371b');

  ctx.save();
  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 14);
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  if (classicGreen) {
    feltGrad.addColorStop(0, '#0f8644');
    feltGrad.addColorStop(0.65, '#096332');
    feltGrad.addColorStop(1, '#044220');
  } else {
    feltGrad.addColorStop(0, '#1e7649');
    feltGrad.addColorStop(0.65, '#125333');
    feltGrad.addColorStop(1, '#09341e');
  }
  ctx.fillStyle = feltGrad;
  ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  // Inner brass inlay rim
  ctx.save();
  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 14);
  ctx.strokeStyle = 'rgba(225, 182, 85, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRectPath(ctx, rim + 4, rim + 4, Math.max(32, w - (rim + 4) * 2), Math.max(32, h - (rim + 4) * 2), 11);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawMahjongClothTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rim = Math.max(10, Math.min(16, Math.round(Math.min(w, h) * 0.02)));
  drawWoodSurround(ctx, w, h, '#462612', '#704020');

  // Corner miter highlights on mahjong machine frame
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.18)';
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
  const cloth = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  cloth.addColorStop(0, '#1e7e55');
  cloth.addColorStop(0.65, '#125a3c');
  cloth.addColorStop(1, '#093824');
  ctx.fillStyle = cloth;
  ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);
  drawFeltWeave(ctx, w, h);
  ctx.restore();

  roundRectPath(ctx, rim, rim, Math.max(40, w - rim * 2), Math.max(40, h - rim * 2), 12);
  ctx.strokeStyle = 'rgba(230, 188, 92, 0.58)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawWoodDeskTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawWoodSurround(ctx, w, h, '#28160b', '#4d2b16');

  // Subtle brass corner table molding
  ctx.save();
  const pad = 6;
  roundRectPath(ctx, pad, pad, Math.max(32, w - pad * 2), Math.max(32, h - pad * 2), 10);
  ctx.strokeStyle = 'rgba(218, 174, 88, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawRealisticTable(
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
