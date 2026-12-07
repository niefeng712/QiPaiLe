import { roundRectPath } from './pokerCardCanvas';
import { drawText } from './useCanvas';

export interface ChipFlight {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  amount: number;
  startMs: number;
  duration: number;
  seed: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function chipColorsForAmount(val: number): [string, string, string] {
  if (val >= 300) return ['#1f2937', '#0f172a', '#ffe066'];
  if (val >= 100) return ['#2563eb', '#1e3a8a', '#ffffff'];
  if (val >= 40) return ['#16a34a', '#14532d', '#ffffff'];
  return ['#dc2626', '#7f1d1d', '#ffffff'];
}

export function drawStackedCasinoChips(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  amount: number,
  opts: { radius?: number; compact?: boolean; label?: string } = {},
): void {
  const r = opts.radius ?? 14;
  const val = Math.max(0, Math.round(amount));
  const stackCount =
    val >= 500 ? 5 : val >= 200 ? 4 : val >= 80 ? 3 : val >= 20 ? 2 : 1;

  const [bodyCol, darkCol, rimCol] = chipColorsForAmount(val);

  ctx.save();
  // Drop shadow on felt
  ctx.beginPath();
  ctx.ellipse(cx + 1, cy + 3, r + 1, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  const stepY = Math.max(2.6, r * 0.2);
  for (let i = 0; i < stackCount; i++) {
    const iy = cy - i * stepY;
    // Cylinder edge thickness
    ctx.beginPath();
    ctx.ellipse(cx, iy + 2.2, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = darkCol;
    ctx.fill();

    // Chip top face
    ctx.beginPath();
    ctx.ellipse(cx, iy, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyCol;
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Side dashed edge notches on top chip
    if (i === stackCount - 1) {
      ctx.save();
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.setLineDash([r * 0.28, r * 0.32]);
      ctx.beginPath();
      ctx.ellipse(cx, iy, r * 0.78, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Inner medallion disc
      ctx.beginPath();
      ctx.ellipse(cx, iy, r * 0.52, r * 0.37, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
      ctx.fill();
    }
  }

  const topY = cy - (stackCount - 1) * stepY;
  const txt = opts.label ?? String(val);
  drawText(ctx, txt, cx, topY + 0.5, {
    size: Math.max(8.5, Math.round(r * (opts.compact ? 0.62 : 0.68))),
    color: val >= 300 ? '#78350f' : darkCol,
    align: 'center',
    baseline: 'middle',
    bold: true,
    maxWidth: r * 1.4,
  });
  ctx.restore();
}

/** Draws realistic parabolic chip-toss animations onto the table center / pot. */
export function drawFlyingChips(
  ctx: CanvasRenderingContext2D,
  flights: ChipFlight[],
  now: number,
): boolean {
  let anyActive = false;
  for (const fl of flights) {
    const elapsed = now - fl.startMs;
    if (elapsed < 0 || elapsed > fl.duration + 260) continue;
    anyActive = true;

    const rawT = Math.max(0, Math.min(1, elapsed / fl.duration));
    const e = easeOutCubic(rawT);
    const chipCount = fl.amount >= 200 ? 5 : fl.amount >= 60 ? 4 : fl.amount >= 20 ? 3 : 2;
    const [bodyCol, darkCol, rimCol] = chipColorsForAmount(fl.amount);
    const r = 10.5;

    for (let i = 0; i < chipCount; i++) {
      // Stagger each tossed chip slightly for a physical fan-out
      const delay = i * 0.08;
      const localT = Math.max(0, Math.min(1, (rawT - delay) / Math.max(0.45, 1 - delay)));
      if (localT <= 0) continue;
      const le = easeOutCubic(localT);
      const jitterX = (((fl.seed * 37 + i * 53) % 21) - 10) * 1.25;
      const jitterY = (((fl.seed * 19 + i * 41) % 15) - 7) * 1.1;

      const gx = fl.fromX + (fl.toX + jitterX - fl.fromX) * le;
      const gy = fl.fromY + (fl.toY + jitterY - fl.fromY) * le;
      const arcLift = Math.sin(localT * Math.PI) * (34 + i * 4);
      const chipY = gy - arcLift;

      ctx.save();
      // Ground shadow under airborne chip
      const shadowScale = 1 - Math.sin(localT * Math.PI) * 0.35;
      ctx.beginPath();
      ctx.ellipse(
        gx,
        gy + 4,
        r * shadowScale,
        r * 0.65 * shadowScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = `rgba(0, 0, 0, ${0.38 * shadowScale})`;
      ctx.fill();

      // Slight spin tilt during flight
      const tilt = (1 - le) * ((i % 2 === 0 ? 1 : -1) * 0.45);
      ctx.translate(gx, chipY);
      ctx.rotate(tilt);

      // Edge thickness
      ctx.beginPath();
      ctx.ellipse(0, 2, r, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = darkCol;
      ctx.fill();

      // Top face
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = bodyCol;
      ctx.fill();
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Crisp casino rim ring + center medallion (avoids slow per-chip setLineDash)
      ctx.strokeStyle = rimCol;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.76, r * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.46, r * 0.33, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
      ctx.fill();
      ctx.restore();
    }

    // Impact ring & floating amount badge near landing
    if (rawT >= 0.72) {
      const popT = Math.min(1, (elapsed - fl.duration * 0.72) / 340);
      const alpha = Math.max(0, 1 - popT);
      ctx.save();
      if (rawT < 1) {
        const ringR = 12 + popT * 22;
        ctx.beginPath();
        ctx.ellipse(fl.toX, fl.toY, ringR, ringR * 0.65, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 224, 102, ${alpha * 0.7})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      if (fl.amount > 0) {
        ctx.globalAlpha = alpha;
        drawText(ctx, `+${fl.amount}`, fl.toX, fl.toY - 14 - popT * 18, {
          size: 14.5,
          color: '#ffe066',
          align: 'center',
          bold: true,
        });
      }
      ctx.restore();
    } else if (e > 0.15 && fl.amount > 0) {
      // Trail tag following lead chip
      const leadX = fl.fromX + (fl.toX - fl.fromX) * e;
      const leadY = fl.fromY + (fl.toY - fl.fromY) * e - Math.sin(rawT * Math.PI) * 38;
      drawText(ctx, `${fl.amount}`, leadX, leadY - 14, {
        size: 12.5,
        color: '#ffe899',
        align: 'center',
        bold: true,
      });
    }
  }
  return anyActive;
}

/** High-visibility golden-crimson banker/landlord emblem pill rendered on seat boxes or HUDs. */
export function drawDealerCrownBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { label?: string; provisional?: boolean; align?: 'left' | 'right' | 'center' } = {},
): void {
  const label = opts.label ?? (opts.provisional ? '⚔ 暂庄' : '👑 庄家');
  const align = opts.align ?? 'right';
  const pw = Math.max(58, label.length * 12 + 16);
  const ph = 22;
  const rx = align === 'right' ? x - pw : align === 'center' ? x - pw / 2 : x;
  const ry = y;

  ctx.save();
  // Soft warm aura + crisp drop shadow without expensive Gaussian shadowBlur
  roundRectPath(ctx, rx - 3, ry - 3, pw + 6, ph + 6, (ph + 6) / 2);
  ctx.fillStyle = opts.provisional ? 'rgba(249, 115, 22, 0.28)' : 'rgba(255, 212, 59, 0.32)';
  ctx.fill();
  roundRectPath(ctx, rx, ry + 1.5, pw, ph, ph / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  roundRectPath(ctx, rx, ry, pw, ph, ph / 2);
  const bg = ctx.createLinearGradient(rx, ry, rx + pw, ry + ph);
  if (opts.provisional) {
    bg.addColorStop(0, '#c2410c');
    bg.addColorStop(1, '#7c2d12');
  } else {
    bg.addColorStop(0, '#ffe066');
    bg.addColorStop(0.55, '#f59f00');
    bg.addColorStop(1, '#b45309');
  }
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.strokeStyle = opts.provisional ? '#fed7aa' : '#fff9db';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawText(ctx, label, rx + pw / 2, ry + ph / 2 + 0.5, {
    size: 12,
    color: opts.provisional ? '#fff7ed' : '#3a1a00',
    align: 'center',
    baseline: 'middle',
    bold: true,
  });
  ctx.restore();
}

export function drawLacqueredSeatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    active?: boolean;
    isSelf?: boolean;
    dimmed?: boolean;
    radius?: number;
    isDealer?: boolean;
    isProvisionalDealer?: boolean;
    dealerLabel?: string;
  } = {},
): void {
  const r = opts.radius ?? 10;
  const isBanker = Boolean(opts.isDealer);
  const isProv = Boolean(opts.isProvisionalDealer && !opts.isDealer);

  ctx.save();
  // Prominent outer golden/crimson aura for Banker
  if (isBanker || isProv) {
    roundRectPath(ctx, x - 3, y - 3, w + 6, h + 6, r + 3);
    ctx.fillStyle = isBanker ? 'rgba(255, 212, 59, 0.16)' : 'rgba(249, 115, 22, 0.14)';
    ctx.fill();
  }

  roundRectPath(ctx, x, y + 2, w, h, r);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();

  roundRectPath(ctx, x, y, w, h, r);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  if (isBanker) {
    bg.addColorStop(0, opts.active ? 'rgba(110, 58, 18, 0.96)' : 'rgba(78, 38, 14, 0.94)');
    bg.addColorStop(1, opts.active ? 'rgba(42, 20, 8, 0.97)' : 'rgba(28, 14, 6, 0.96)');
  } else if (isProv) {
    bg.addColorStop(0, 'rgba(92, 34, 16, 0.94)');
    bg.addColorStop(1, 'rgba(34, 14, 10, 0.96)');
  } else if (opts.active) {
    bg.addColorStop(0, 'rgba(38, 62, 102, 0.94)');
    bg.addColorStop(1, 'rgba(14, 28, 52, 0.96)');
  } else if (opts.dimmed) {
    bg.addColorStop(0, 'rgba(18, 24, 34, 0.76)');
    bg.addColorStop(1, 'rgba(10, 14, 22, 0.84)');
  } else {
    bg.addColorStop(0, 'rgba(14, 36, 68, 0.9)');
    bg.addColorStop(1, 'rgba(7, 20, 40, 0.94)');
  }
  ctx.fillStyle = bg;
  ctx.fill();

  if (isBanker) {
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = opts.active ? 2.8 : 2.4;
  } else if (isProv) {
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.2;
  } else {
    ctx.strokeStyle = opts.active
      ? '#ffe066'
      : opts.isSelf
        ? 'rgba(255, 224, 102, 0.55)'
        : 'rgba(110, 162, 230, 0.38)';
    ctx.lineWidth = opts.active ? 2 : 1.2;
  }
  ctx.stroke();

  // Top specular bevel hairline
  roundRectPath(ctx, x + 1, y + 1, Math.max(4, w - 2), Math.max(4, h - 2), Math.max(2, r - 1));
  ctx.strokeStyle = isBanker ? 'rgba(255, 243, 176, 0.32)' : 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Prominent banker / provisional banker emblem pill anchored on top-right corner
  if (isBanker || isProv) {
    drawDealerCrownBadge(ctx, x + w - 4, y - 9, {
      label: opts.dealerLabel ?? (isProv ? '⚔ 暂庄' : '👑 庄家'),
      provisional: isProv,
      align: 'right',
    });
  }
  ctx.restore();
}

export interface CenterResultRow {
  text: string;
  color: string;
}

export function drawCenterResultBox(
  ctx: CanvasRenderingContext2D,
  opts: {
    cx: number;
    cy?: number;
    topY?: number;
    maxW: number;
    maxH: number;
    title?: string;
    rows: CenterResultRow[];
    maxCols?: number;
  },
): void {
  const { cx, maxW, maxH, title = '', rows, maxCols = 3 } = opts;
  if (!rows.length) return;

  const count = rows.length;
  const headerH = title ? 30 : 0;
  const padY = 8;

  let cols = 1;
  if (count > 3 || headerH + padY * 2 + count * 22 > maxH) {
    cols = Math.min(maxCols, 2);
  }
  let nRows = Math.ceil(count / cols);
  if (cols === 2 && maxCols >= 3 && count >= 5 && headerH + padY * 2 + nRows * 19 > maxH) {
    cols = 3;
    nRows = Math.ceil(count / cols);
  }

  const rowH = Math.min(24, Math.max(17, Math.floor((maxH - headerH - padY * 2) / Math.max(nRows, 1))));
  const boxH = headerH + padY * 2 + nRows * rowH;
  const idealW = cols === 1 ? 348 : cols === 2 ? 470 : 540;
  const boxW = Math.min(maxW, idealW);
  const bx = cx - boxW / 2;
  const by = opts.topY !== undefined ? opts.topY : (opts.cy ?? 0) - boxH / 2;

  ctx.save();
  roundRectPath(ctx, bx, by + 2, boxW, boxH, 12);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  roundRectPath(ctx, bx, by, boxW, boxH, 12);
  ctx.fillStyle = 'rgba(6, 18, 36, 0.90)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 224, 102, 0.62)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (title) {
    drawText(ctx, title, cx, by + 16, {
      size: 14.5,
      color: '#ffe066',
      align: 'center',
      baseline: 'middle',
      bold: true,
      maxWidth: boxW - 22,
    });
    ctx.beginPath();
    ctx.moveTo(bx + 12, by + headerH);
    ctx.lineTo(bx + boxW - 12, by + headerH);
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const colW = (boxW - 20) / cols;
  const fontSize = cols === 1 ? 15 : cols === 2 ? 13.5 : 12.5;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const item = rows[i];
    const tx = bx + 10 + colW * (c + 0.5);
    const ty = by + headerH + padY + rowH * (r + 0.5);
    drawText(ctx, item.text, tx, ty, {
      size: fontSize,
      color: item.color,
      align: 'center',
      baseline: 'middle',
      bold: true,
      maxWidth: colW - 8,
    });
  }
  ctx.restore();
}
