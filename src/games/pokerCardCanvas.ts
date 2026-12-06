export type SuitIndex = 0 | 1 | 2 | 3 | -1; // 0:♠ 1:♥ 2:♣ 3:♦ -1:Joker

export function getSuitColor(suit: SuitIndex, isRed?: boolean, classic?: boolean): string {
  const red = isRed ?? (suit === 1 || suit === 3);
  if (red) return classic ? '#ef0018' : '#d91424'; // 真实扑克红桃/方块正红
  return classic ? '#000000' : '#0b0e14'; // 真实扑克黑桃/梅花纯黑
}

export function getSuitTintRgba(suit: SuitIndex, isRed?: boolean): { bg: string; border: string; wash: string } {
  const red = isRed ?? (suit === 1 || suit === 3);
  if (red) return { bg: 'rgba(230, 25, 46, 0.13)', border: 'rgba(230, 25, 46, 0.26)', wash: '#fff1f2' };
  return { bg: 'rgba(15, 23, 42, 0.09)', border: 'rgba(15, 23, 42, 0.22)', wash: '#f1f5f9' };
}

export interface PokerCardDrawOptions {
  x: number;
  y: number;
  w: number;
  h: number;
  rankLabel: string; // 'A','2'..'10','J','Q','K','大王','小王'
  rankNum: number; // 1..14 (or 15 for '2', 16/17 jokers)
  suit: SuitIndex;
  isRed?: boolean;
  isJoker?: boolean;
  jokerKind?: 'big' | 'small';
  isLaizi?: boolean;
  isTrump?: boolean;
  points?: number;
  selected?: boolean;
  highlight?: boolean;
  subtle?: boolean;
  classic?: boolean;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawSuitSymbol(
  ctx: CanvasRenderingContext2D,
  suit: SuitIndex,
  cx: number,
  cy: number,
  size: number,
  color: string,
  upsideDown = false,
): void {
  if (suit < 0 || size <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  if (upsideDown) ctx.rotate(Math.PI);
  ctx.fillStyle = color;

  const s = size * 0.5;
  if (suit === 1) {
    // Heart ♥ (plump top lobes + crisp sharp bottom tip)
    ctx.beginPath();
    ctx.moveTo(0, s * 0.98);
    ctx.bezierCurveTo(-s * 1.2, s * 0.24, -s * 1.14, -s * 0.84, -s * 0.47, -s * 0.92);
    ctx.bezierCurveTo(-s * 0.12, -s * 0.94, 0, -s * 0.56, 0, -s * 0.34);
    ctx.bezierCurveTo(0, -s * 0.56, s * 0.12, -s * 0.94, s * 0.47, -s * 0.92);
    ctx.bezierCurveTo(s * 1.14, -s * 0.84, s * 1.2, s * 0.24, 0, s * 0.98);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 3) {
    // Diamond ♦ (crisp fuller real-poker diamond)
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.02);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.34, s * 0.92, 0);
    ctx.quadraticCurveTo(s * 0.36, s * 0.34, 0, s * 1.02);
    ctx.quadraticCurveTo(-s * 0.36, s * 0.34, -s * 0.92, 0);
    ctx.quadraticCurveTo(-s * 0.36, -s * 0.34, 0, -s * 1.02);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 0) {
    // Spade ♠ (sharp upward apex + deep stem notch + clear pedestal)
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.04);
    ctx.bezierCurveTo(s * 1.1, -s * 0.14, s * 1.12, s * 0.58, s * 0.48, s * 0.58);
    ctx.bezierCurveTo(s * 0.22, s * 0.58, s * 0.1, s * 0.4, s * 0.08, s * 0.26);
    ctx.quadraticCurveTo(s * 0.14, s * 0.76, s * 0.44, s * 0.98);
    ctx.lineTo(-s * 0.44, s * 0.98);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.76, -s * 0.08, s * 0.26);
    ctx.bezierCurveTo(-s * 0.1, s * 0.4, -s * 0.22, s * 0.58, -s * 0.48, s * 0.58);
    ctx.bezierCurveTo(-s * 1.12, s * 0.58, -s * 1.1, -s * 0.14, 0, -s * 1.04);
    ctx.closePath();
    ctx.fill();
  } else {
    // Club ♣ (distinct 3-lobe clover + clean tapered stem)
    const r = s * 0.40;
    ctx.beginPath();
    ctx.arc(0, -s * 0.48, r, 0, Math.PI * 2);
    ctx.arc(-s * 0.49, s * 0.14, r, 0, Math.PI * 2);
    ctx.arc(s * 0.49, s * 0.14, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.11, s * 0.02);
    ctx.lineTo(s * 0.11, s * 0.02);
    ctx.quadraticCurveTo(s * 0.15, s * 0.74, s * 0.40, s * 0.96);
    ctx.lineTo(-s * 0.40, s * 0.96);
    ctx.quadraticCurveTo(-s * 0.15, s * 0.74, -s * 0.11, s * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Normalized pip coordinates [nx in -1..1, ny in -1..1, flipped]
const PIP_LAYOUTS: Record<number, Array<[number, number, boolean?]>> = {
  2: [
    [0, -0.78],
    [0, 0.78, true],
  ],
  3: [
    [0, -0.82],
    [0, 0],
    [0, 0.82, true],
  ],
  4: [
    [-0.56, -0.78],
    [0.56, -0.78],
    [-0.56, 0.78, true],
    [0.56, 0.78, true],
  ],
  5: [
    [-0.56, -0.78],
    [0.56, -0.78],
    [0, 0],
    [-0.56, 0.78, true],
    [0.56, 0.78, true],
  ],
  6: [
    [-0.56, -0.82],
    [0.56, -0.82],
    [-0.56, 0],
    [0.56, 0],
    [-0.56, 0.82, true],
    [0.56, 0.82, true],
  ],
  7: [
    [-0.56, -0.82],
    [0.56, -0.82],
    [0, -0.42],
    [-0.56, 0],
    [0.56, 0],
    [-0.56, 0.82, true],
    [0.56, 0.82, true],
  ],
  8: [
    [-0.56, -0.82],
    [0.56, -0.82],
    [0, -0.42],
    [-0.56, 0],
    [0.56, 0],
    [0, 0.42, true],
    [-0.56, 0.82, true],
    [0.56, 0.82, true],
  ],
  9: [
    [-0.56, -0.85],
    [0.56, -0.85],
    [-0.56, -0.28],
    [0.56, -0.28],
    [0, 0],
    [-0.56, 0.28, true],
    [0.56, 0.28, true],
    [-0.56, 0.85, true],
    [0.56, 0.85, true],
  ],
  10: [
    [-0.56, -0.85],
    [0.56, -0.85],
    [0, -0.56],
    [-0.56, -0.28],
    [0.56, -0.28],
    [-0.56, 0.28, true],
    [0.56, 0.28, true],
    [0, 0.56, true],
    [-0.56, 0.85, true],
    [0.56, 0.85, true],
  ],
};

function drawCornerIndex(
  ctx: CanvasRenderingContext2D,
  rankLabel: string,
  suit: SuitIndex,
  color: string,
  isRed: boolean | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  rotated: boolean,
): void {
  const rankFontSize = Math.max(13, Math.min(w * 0.275, h * 0.205, 28));
  const pipSize = Math.max(9.5, Math.min(w * 0.195, h * 0.145, 19));
  const cornerColW = Math.max(14, w * 0.24);
  const padY = Math.max(3, h * 0.042);

  ctx.save();
  if (rotated) {
    ctx.translate(x + w, y + h);
    ctx.rotate(Math.PI);
    ctx.translate(-x, -y);
  }

  const cx = x + cornerColW * 0.54;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  ctx.save();
  ctx.font = `800 ${rankFontSize}px "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
  if (rankLabel === '10') {
    ctx.translate(cx, y + padY);
    ctx.scale(0.72, 1);
    ctx.fillText(rankLabel, 0, 0);
  } else {
    ctx.fillText(rankLabel, cx, y + padY);
  }
  ctx.restore();

  if (suit >= 0) {
    drawSuitSymbol(
      ctx,
      suit,
      cx,
      y + padY + rankFontSize * 0.96 + pipSize * 0.5,
      pipSize,
      color,
    );
  }
  ctx.restore();
}

function drawCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  stroke: string,
): void {
  const hw = size * 0.65;
  const hh = size * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(-hw, hh);
  ctx.lineTo(-hw * 1.08, -hh * 0.55);
  ctx.lineTo(-hw * 0.42, hh * 0.05);
  ctx.lineTo(0, -hh);
  ctx.lineTo(hw * 0.42, hh * 0.05);
  ctx.lineTo(hw * 1.08, -hh * 0.55);
  ctx.lineTo(hw, hh);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.strokeStyle = stroke;
  ctx.stroke();
  for (const jx of [-hw * 0.98, 0, hw * 0.98]) {
    const jy = jx === 0 ? -hh : -hh * 0.55;
    ctx.beginPath();
    ctx.arc(jx, jy, Math.max(1.5, size * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
  }
  ctx.restore();
}

function drawCenterArtwork(
  ctx: CanvasRenderingContext2D,
  opts: PokerCardDrawOptions,
  color: string,
): void {
  const { x, y, w, h, rankLabel, rankNum, suit, isJoker, jokerKind } = opts;
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (isJoker) {
    const jColor = jokerKind === 'big' ? '#d91424' : '#183668';
    const accent = jokerKind === 'big' ? '#e6a817' : '#4e73be';
    const r = Math.min(w, h) * 0.23;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = jokerKind === 'big' ? 'rgba(217, 20, 36, 0.08)' : 'rgba(24, 54, 104, 0.08)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = accent;
    ctx.stroke();
    drawCrown(ctx, cx, cy - r * 0.28, r * 0.94, accent, jColor);
    ctx.fillStyle = jColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(11.5, Math.min(w * 0.23, 21))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(jokerKind === 'big' ? '大王' : '小王', cx, cy + r * 0.46);
    ctx.restore();
    return;
  }

  // Very compact cards: large central suit shifted cleanly out of the corner rank
  if (w < 46 || h < 64) {
    const bigSuit = Math.max(13, Math.min(w * 0.44, h * 0.34));
    drawSuitSymbol(ctx, suit, cx + w * 0.04, cy + h * 0.12, bigSuit, color);
    return;
  }

  // Ace (rank 14 or 1)
  if (rankLabel === 'A' || rankNum === 1 || rankNum === 14) {
    const aceSize = Math.min(w * 0.48, h * 0.38);
    if (opts.classic && suit === 0 && w >= 48) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, aceSize * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (!opts.classic) {
      const tint = getSuitTintRgba(suit, opts.isRed);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, aceSize * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = tint.bg;
      ctx.fill();
      ctx.restore();
    }
    drawSuitSymbol(ctx, suit, cx, cy, aceSize, color);
    return;
  }

  // Face / Court cards: J, Q, K (contained inside center safe box x+0.26w .. x+0.74w)
  if (rankLabel === 'J' || rankLabel === 'Q' || rankLabel === 'K') {
    const fw = w * 0.48;
    const fh = h * 0.64;
    const fx = cx - fw / 2;
    const fy = cy - fh / 2;
    const gold = opts.classic ? '#d4a017' : '#d49d27';

    ctx.save();
    if (opts.classic) {
      ctx.fillStyle = '#fff9d6';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#1b479e';
      ctx.strokeRect(fx, fy, fw, fh);

      ctx.fillStyle = color;
      ctx.fillRect(fx + 2, fy + fh * 0.54, fw - 4, fh * 0.43);
      ctx.fillStyle = '#f5c724';
      ctx.fillRect(fx + 2, fy + fh * 0.47, fw - 4, fh * 0.09);

      const miniPip = Math.max(6.5, fw * 0.24);
      drawSuitSymbol(ctx, suit, fx + miniPip * 0.72, fy + miniPip * 0.75, miniPip, color);
      drawSuitSymbol(ctx, suit, fx + fw - miniPip * 0.72, fy + fh - miniPip * 0.75, miniPip, color, true);

      const crownSize = Math.max(10, fw * 0.42);
      if (rankLabel === 'K') {
        drawCrown(ctx, cx, cy - fh * 0.22, crownSize, '#f7cf2c', '#8a5a00');
      } else if (rankLabel === 'Q') {
        drawCrown(ctx, cx, cy - fh * 0.22, crownSize * 0.92, '#ffe066', '#9e1c40');
      } else {
        drawSuitSymbol(ctx, suit, cx, cy - fh * 0.22, crownSize * 0.85, color);
      }

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.max(14, Math.min(fw * 0.58, fh * 0.34))}px "Times New Roman", Georgia, serif`;
      ctx.strokeText(rankLabel, cx, cy + fh * 0.23);
      ctx.fillText(rankLabel, cx, cy + fh * 0.23);
      ctx.restore();
      return;
    }

    const tint = getSuitTintRgba(suit, opts.isRed);
    roundRectPath(ctx, fx, fy, fw, fh, Math.max(4, w * 0.055));
    ctx.fillStyle = tint.wash;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = gold;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(212, 157, 39, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(fx + 2.5, fy + 2.5, fw - 5, fh - 5);

    const miniPip = Math.max(7, fw * 0.25);
    drawSuitSymbol(ctx, suit, fx + miniPip * 0.82, fy + miniPip * 0.88, miniPip, color);
    drawSuitSymbol(ctx, suit, fx + fw - miniPip * 0.82, fy + fh - miniPip * 0.88, miniPip, color, true);

    const crownSize = Math.max(11, fw * 0.44);
    if (rankLabel === 'K') {
      drawCrown(ctx, cx, cy - fh * 0.22, crownSize, '#f3c64f', '#9c6a0d');
    } else if (rankLabel === 'Q') {
      drawCrown(ctx, cx, cy - fh * 0.22, crownSize * 0.92, '#f9d876', '#a83e6d');
    } else {
      drawSuitSymbol(ctx, suit, cx, cy - fh * 0.22, crownSize * 0.88, color);
    }

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(15, Math.min(fw * 0.62, fh * 0.38))}px Georgia, "Times New Roman", serif`;
    ctx.fillText(rankLabel, cx, cy + fh * 0.16);
    ctx.restore();
    return;
  }

  // Number cards 2..10 (contained cleanly within center safe box so corner indices never overlap)
  const pipCount = rankLabel === '2' || rankNum === 15 ? 2 : Number.parseInt(rankLabel, 10);
  const layout = PIP_LAYOUTS[pipCount];
  if (layout && w >= 46 && h >= 64) {
    const areaW = w * 0.44;
    const areaH = h * 0.64;
    const pipSize = Math.max(8, Math.min(w * 0.185, h * 0.135, pipCount >= 8 ? 14.5 : 17.5));
    for (const [nx, ny, flip] of layout) {
      drawSuitSymbol(
        ctx,
        suit,
        cx + nx * (areaW * 0.5),
        cy + ny * (areaH * 0.5),
        pipSize,
        color,
        Boolean(flip),
      );
    }
    return;
  }

  drawSuitSymbol(ctx, suit, cx, cy + h * 0.08, Math.min(w * 0.44, h * 0.32), color);
}

function drawPokerCardUncached(ctx: CanvasRenderingContext2D, opts: PokerCardDrawOptions): void {
  const { x, y, w, h, rankLabel, suit, isJoker, jokerKind, isLaizi, isTrump, points, selected, highlight, subtle, classic } =
    opts;

  const rx = classic ? Math.max(2.5, Math.min(w * 0.05, 4)) : Math.max(5, Math.min(w * 0.10, 10));
  const color = isJoker
    ? jokerKind === 'big'
      ? classic ? '#ef0018' : '#e6192e'
      : classic ? '#000000' : '#0b0e14'
    : getSuitColor(suit, opts.isRed, classic);
  const tint = getSuitTintRgba(suit, opts.isRed);

  ctx.save();
  // Crisp layered contact shadow (no expensive Gaussian shadowBlur per frame)
  if (selected) {
    roundRectPath(ctx, x - 1.5, y - 1.5, w + 3, h + 3, rx + 1.5);
    ctx.fillStyle = classic ? 'rgba(255, 215, 0, 0.28)' : 'rgba(255, 204, 0, 0.28)';
    ctx.fill();
    roundRectPath(ctx, x + 0.5, y + 3.2, w, h, rx);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();
  } else {
    roundRectPath(ctx, x + 0.8, y + (classic ? 1.8 : 2.6), w, h, rx);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.fill();
  }

  // Subtle 3D cardstock bottom thickness edge on modern parlor cards
  if (!classic && w >= 38) {
    roundRectPath(ctx, x, y + 1.8, w, h, rx);
    ctx.fillStyle = selected ? '#d4a31e' : '#c9c1ae';
    ctx.fill();
  }

  roundRectPath(ctx, x, y, w, h, rx);
  let fill: string | CanvasGradient = classic ? '#ffffff' : '#fffdf8';
  if (isLaizi) {
    fill = '#ffe48a';
  } else if (isTrump) {
    fill = '#fff0b3';
  } else if (subtle) {
    fill = '#f8f6ef';
  } else if (!classic) {
    const grad = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#fdfaf1');
    grad.addColorStop(1, '#f4eedf');
    fill = grad;
  }
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Delicate diagonal linen sheen on modern cards
  if (!classic && w >= 46 && !subtle) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, rx);
    ctx.clip();
    const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.025)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  roundRectPath(ctx, x, y, w, h, rx);
  if (selected || highlight) {
    ctx.strokeStyle = classic ? '#0055ff' : '#ffcf33';
    ctx.lineWidth = classic ? Math.max(2.2, w * 0.036) : Math.max(2.5, w * 0.042);
  } else {
    ctx.strokeStyle = classic ? '#000000' : 'rgba(25, 34, 42, 0.44)';
    ctx.lineWidth = classic ? 1 : 1.3;
  }
  ctx.stroke();

  if (!classic && w >= 54 && h >= 76) {
    roundRectPath(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(2, rx - 2));
    ctx.strokeStyle = isLaizi
      ? 'rgba(212, 130, 10, 0.25)'
      : isTrump
        ? 'rgba(180, 130, 20, 0.22)'
        : !isJoker && suit >= 0
          ? tint.border
          : 'rgba(0, 0, 0, 0.05)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawCenterArtwork(ctx, opts, color);

  if (isJoker) {
    const jFs = Math.max(11, Math.min(w * 0.19, h * 0.14, 18));
    const chars = jokerKind === 'big' ? ['大', '王'] : ['小', '王'];
    ctx.fillStyle = color;
    ctx.font = `900 ${jFs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const padX = Math.max(6, w * 0.13);
    const padY = Math.max(4, h * 0.05);
    ctx.fillText(chars[0], x + padX, y + padY);
    ctx.fillText(chars[1], x + padX, y + padY + jFs * 1.06);

    if (w >= 38 && h >= 54) {
      ctx.save();
      ctx.translate(x + w, y + h);
      ctx.rotate(Math.PI);
      ctx.fillText(chars[0], padX, padY);
      ctx.fillText(chars[1], padX, padY + jFs * 1.06);
      ctx.restore();
    }
  } else {
    drawCornerIndex(ctx, rankLabel, suit, color, opts.isRed, x, y, w, h, false);
    if (w >= 34 && h >= 48) {
      drawCornerIndex(ctx, rankLabel, suit, color, opts.isRed, x, y, w, h, true);
    }
  }

  if (isLaizi) {
    const bw = Math.max(16, w * 0.28);
    const bh = Math.max(16, bw);
    const bx = x + w - bw - 3;
    const by = y + 3;
    roundRectPath(ctx, bx, by, bw, bh, 4);
    ctx.fillStyle = '#d35400';
    ctx.fill();
    ctx.fillStyle = '#fff9e6';
    ctx.font = `900 ${Math.max(10, bw * 0.65)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('癞', bx + bw / 2, by + bh / 2 + 0.5);
  }

  if (points && points > 0) {
    const text = `${points}分`;
    const bw = Math.max(24, w * 0.44);
    const bh = Math.max(15, h * 0.15);
    const bx = x + 3;
    const by = y + h - bh - 3;
    roundRectPath(ctx, bx, by, bw, bh, 4);
    ctx.fillStyle = 'rgba(21, 101, 52, 0.92)';
    ctx.fill();
    ctx.fillStyle = '#fff8dc';
    ctx.font = `800 ${Math.max(9.5, bh * 0.72)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
  }

  ctx.restore();
}

interface CardSpriteEntry {
  canvas: HTMLCanvasElement;
  cw: number;
  ch: number;
  pad: number;
}

const MAX_CARD_SPRITES = 180;
const MAX_BACK_SPRITES = 24;
const cardSpriteCache = new Map<string, CardSpriteEntry>();
const cardBackCache = new Map<string, CardSpriteEntry>();

export function drawPokerCard(ctx: CanvasRenderingContext2D, opts: PokerCardDrawOptions): void {
  const { x, y, w, h } = opts;
  if (typeof document === 'undefined' || w <= 2 || h <= 2) {
    drawPokerCardUncached(ctx, opts);
    return;
  }
  const m = ctx.getTransform();
  // Use vertical transform scale so horizontal flip animations (scale(sx, 1)) reuse the same cached sprite
  const scale = Math.max(0.75, Math.min(2.5, Math.hypot(m.c, m.d) || 1));
  const qScale = Math.round(scale * 10) / 10;
  const cw = Math.max(4, Math.round(w * 2) / 2);
  const ch = Math.max(4, Math.round(h * 2) / 2);
  const pad = opts.selected ? 6 : 4;
  const key = [
    cw,
    ch,
    qScale,
    opts.rankLabel,
    opts.rankNum,
    opts.suit,
    opts.isRed ? 1 : 0,
    opts.isJoker ? 1 : 0,
    opts.jokerKind ?? '',
    opts.isLaizi ? 1 : 0,
    opts.isTrump ? 1 : 0,
    opts.points ?? 0,
    opts.selected ? 1 : 0,
    opts.highlight ? 1 : 0,
    opts.subtle ? 1 : 0,
    opts.classic ? 1 : 0,
  ].join('|');

  let entry = cardSpriteCache.get(key);
  if (!entry) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round((cw + pad * 2) * qScale));
    off.height = Math.max(1, Math.round((ch + pad * 2) * qScale));
    const octx = off.getContext('2d');
    if (!octx) {
      drawPokerCardUncached(ctx, opts);
      return;
    }
    octx.setTransform(qScale, 0, 0, qScale, 0, 0);
    drawPokerCardUncached(octx, { ...opts, x: pad, y: pad, w: cw, h: ch });
    if (cardSpriteCache.size >= MAX_CARD_SPRITES) {
      const oldest = cardSpriteCache.keys().next().value;
      if (oldest !== undefined) cardSpriteCache.delete(oldest);
    }
    entry = { canvas: off, cw, ch, pad };
    cardSpriteCache.set(key, entry);
  } else {
    cardSpriteCache.delete(key);
    cardSpriteCache.set(key, entry);
  }

  const padX = (entry.pad * w) / entry.cw;
  const padY = (entry.pad * h) / entry.ch;
  ctx.drawImage(entry.canvas, x - padX, y - padY, w + padX * 2, h + padY * 2);
}

function drawCardBackUncached(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: 'blue' | 'crimson' | 'win_blue' | 'win_spider' = 'blue',
): void {
  const isWin = theme === 'win_blue' || theme === 'win_spider';
  const rx = isWin ? Math.max(2.5, Math.min(w * 0.05, 4)) : Math.max(4, Math.min(w * 0.1, 10));
  ctx.save();
  roundRectPath(ctx, x + 0.8, y + (isWin ? 1.8 : 2.4), w, h, rx);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.fill();
  if (!isWin && w >= 36) {
    roundRectPath(ctx, x, y + 1.5, w, h, rx);
    ctx.fillStyle = '#c9c1ae';
    ctx.fill();
  }
  roundRectPath(ctx, x, y, w, h, rx);
  ctx.fillStyle = isWin ? '#ffffff' : '#f9f6ee';
  ctx.fill();

  ctx.strokeStyle = isWin ? '#000000' : 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const pad = isWin ? Math.max(2.5, Math.min(w * 0.065, 4.5)) : Math.max(2.5, Math.min(w * 0.07, 5));
  const ix = x + pad;
  const iy = y + pad;
  const iw = Math.max(4, w - pad * 2);
  const ih = Math.max(4, h - pad * 2);

  if (theme === 'win_blue') {
    // Classic Windows 98 / XP Solitaire blue cross-hatch lattice back
    ctx.fillStyle = '#002899';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeStyle = '#66b2ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 1, iy + 1, Math.max(1, iw - 2), Math.max(1, ih - 2));

    if (iw >= 14 && ih >= 18) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix + 1.5, iy + 1.5, Math.max(1, iw - 3), Math.max(1, ih - 3));
      ctx.clip();
      const step = Math.max(5, Math.min(iw, ih) * 0.14);
      ctx.strokeStyle = 'rgba(180, 224, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let d = -ih; d < iw + ih; d += step) {
        ctx.moveTo(ix + d, iy);
        ctx.lineTo(ix + d + ih, iy + ih);
        ctx.moveTo(ix + d + ih, iy);
        ctx.lineTo(ix + d, iy + ih);
      }
      ctx.stroke();

      // Classic white/cyan cross dots inside lattice intersections
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(ix + 4, iy + 4, Math.max(1, iw - 8), Math.max(1, ih - 8));
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (theme === 'win_spider') {
    // Classic Windows XP Spider Solitaire deep blue filigree card back
    ctx.fillStyle = '#0b3474';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeStyle = '#7bb4f7';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(ix + 1, iy + 1, Math.max(1, iw - 2), Math.max(1, ih - 2));

    if (iw >= 14 && ih >= 18) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix + 1.5, iy + 1.5, Math.max(1, iw - 3), Math.max(1, ih - 3));
      ctx.clip();
      const step = Math.max(6, Math.min(iw, ih) * 0.18);
      ctx.strokeStyle = 'rgba(130, 190, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let d = -ih; d < iw + ih; d += step) {
        ctx.moveTo(ix + d, iy);
        ctx.lineTo(ix + d + ih, iy + ih);
        ctx.moveTo(ix + d + ih, iy);
        ctx.lineTo(ix + d, iy + ih);
      }
      ctx.stroke();

      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(iw, ih) * 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1b5bb5';
      ctx.fill();
      ctx.strokeStyle = '#d4e9ff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.65);
      ctx.lineTo(cx + r * 0.65, cy);
      ctx.lineTo(cx, cy + r * 0.65);
      ctx.lineTo(cx - r * 0.65, cy);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  roundRectPath(ctx, ix, iy, iw, ih, Math.max(2, rx - 2));
  ctx.fillStyle = theme === 'crimson' ? '#8b1f2b' : '#1f4e8c';
  ctx.fill();
  ctx.strokeStyle = theme === 'crimson' ? '#e3b54c' : '#6fa8eb';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (iw >= 16 && ih >= 22) {
    ctx.save();
    roundRectPath(ctx, ix + 1, iy + 1, iw - 2, ih - 2, Math.max(1, rx - 3));
    ctx.clip();
    ctx.strokeStyle =
      theme === 'crimson' ? 'rgba(227, 181, 76, 0.24)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    const step = Math.max(6, Math.min(iw, ih) * 0.25);
    ctx.beginPath();
    for (let d = -ih; d < iw + ih; d += step) {
      ctx.moveTo(ix + d, iy);
      ctx.lineTo(ix + d + ih, iy + ih);
      ctx.moveTo(ix + d + ih, iy);
      ctx.lineTo(ix + d, iy + ih);
    }
    ctx.stroke();

    const cx = x + w / 2;
    const cy = y + h / 2;
    const er = Math.min(iw, ih) * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx, cy - er);
    ctx.lineTo(cx + er * 0.75, cy);
    ctx.lineTo(cx, cy + er);
    ctx.lineTo(cx - er * 0.75, cy);
    ctx.closePath();
    ctx.fillStyle = theme === 'crimson' ? '#e3b54c' : '#8ec2ff';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawCardBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: 'blue' | 'crimson' | 'win_blue' | 'win_spider' = 'blue',
): void {
  if (typeof document === 'undefined' || w <= 2 || h <= 2) {
    drawCardBackUncached(ctx, x, y, w, h, theme);
    return;
  }
  const m = ctx.getTransform();
  const scale = Math.max(0.75, Math.min(2.5, Math.hypot(m.c, m.d) || 1));
  const qScale = Math.round(scale * 10) / 10;
  const cw = Math.max(4, Math.round(w * 2) / 2);
  const ch = Math.max(4, Math.round(h * 2) / 2);
  const pad = 4;
  const key = `${cw}|${ch}|${qScale}|${theme}`;

  let entry = cardBackCache.get(key);
  if (!entry) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round((cw + pad * 2) * qScale));
    off.height = Math.max(1, Math.round((ch + pad * 2) * qScale));
    const octx = off.getContext('2d');
    if (!octx) {
      drawCardBackUncached(ctx, x, y, w, h, theme);
      return;
    }
    octx.setTransform(qScale, 0, 0, qScale, 0, 0);
    drawCardBackUncached(octx, pad, pad, cw, ch, theme);
    if (cardBackCache.size >= MAX_BACK_SPRITES) {
      const oldest = cardBackCache.keys().next().value;
      if (oldest !== undefined) cardBackCache.delete(oldest);
    }
    entry = { canvas: off, cw, ch, pad };
    cardBackCache.set(key, entry);
  } else {
    cardBackCache.delete(key);
    cardBackCache.set(key, entry);
  }

  const padX = (entry.pad * w) / entry.cw;
  const padY = (entry.pad * h) / entry.ch;
  ctx.drawImage(entry.canvas, x - padX, y - padY, w + padX * 2, h + padY * 2);
}
