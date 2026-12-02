import { roundRectPath } from './pokerCardCanvas';
import { drawText } from './useCanvas';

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

  // Color ramp by bet size (crimson -> emerald -> sapphire -> obsidian/gold)
  const [bodyCol, darkCol, rimCol] =
    val >= 300
      ? ['#1f2937', '#0f172a', '#ffe066']
      : val >= 100
        ? ['#2563eb', '#1e3a8a', '#ffffff']
        : val >= 40
          ? ['#16a34a', '#14532d', '#ffffff']
          : ['#dc2626', '#7f1d1d', '#ffffff'];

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

export function drawLacqueredSeatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { active?: boolean; isSelf?: boolean; dimmed?: boolean; radius?: number } = {},
): void {
  const r = opts.radius ?? 10;
  ctx.save();
  roundRectPath(ctx, x, y + 2, w, h, r);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();

  roundRectPath(ctx, x, y, w, h, r);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  if (opts.active) {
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

  ctx.strokeStyle = opts.active
    ? '#ffe066'
    : opts.isSelf
      ? 'rgba(255, 224, 102, 0.55)'
      : 'rgba(110, 162, 230, 0.38)';
  ctx.lineWidth = opts.active ? 2 : 1.2;
  ctx.stroke();

  // Top specular bevel hairline
  roundRectPath(ctx, x + 1, y + 1, Math.max(4, w - 2), Math.max(4, h - 2), Math.max(2, r - 1));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
