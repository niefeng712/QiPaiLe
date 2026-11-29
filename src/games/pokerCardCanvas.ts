export type SuitIndex = 0 | 1 | 2 | 3 | -1; // 0:♠ 1:♥ 2:♣ 3:♦ -1:Joker

const FOUR_COLOR_KEY = 'qipaile_four_color_cards';
let _fourColorCached: boolean | null = null;

export function getFourColorCards(): boolean {
  if (_fourColorCached !== null) return _fourColorCached;
  try {
    const raw = localStorage.getItem(FOUR_COLOR_KEY);
    if (raw === '0' || raw === 'false') {
      _fourColorCached = false;
      return false;
    }
  } catch {
    // ignore storage errors
  }
  _fourColorCached = true;
  return true;
}

export function setFourColorCards(enabled: boolean): void {
  _fourColorCached = enabled;
  try {
    localStorage.setItem(FOUR_COLOR_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qipaile:card-color'));
  }
}

export function getSuitColor(suit: SuitIndex, isRed?: boolean, classic?: boolean): string {
  const fourColor = getFourColorCards();
  if (fourColor) {
    if (suit === 1) return classic ? '#ef0018' : '#e6192e'; // 红桃 ♥ 鲜亮正红
    if (suit === 3) return classic ? '#0044cc' : '#1d4ed8'; // 方块 ♦ 亮宝蓝
    if (suit === 2) return classic ? '#007a2f' : '#15803d'; // 梅花 ♣ 翠绿
    if (suit === 0) return classic ? '#000000' : '#0b0f17'; // 黑桃 ♠ 纯漆黑
  }
  const red = isRed ?? (suit === 1 || suit === 3);
  if (red) return classic ? '#ef0018' : '#e6192e';
  return classic ? '#000000' : '#0b0f17';
}

export function getSuitTintRgba(suit: SuitIndex, isRed?: boolean): { bg: string; border: string; wash: string } {
  const fourColor = getFourColorCards();
  if (fourColor) {
    if (suit === 1) return { bg: 'rgba(230, 25, 46, 0.14)', border: 'rgba(230, 25, 46, 0.28)', wash: '#fff1f2' };
    if (suit === 3) return { bg: 'rgba(29, 78, 216, 0.12)', border: 'rgba(29, 78, 216, 0.24)', wash: '#eff6ff' };
    if (suit === 2) return { bg: 'rgba(21, 128, 61, 0.12)', border: 'rgba(21, 128, 61, 0.24)', wash: '#f0fdf4' };
    if (suit === 0) return { bg: 'rgba(15, 23, 42, 0.09)', border: 'rgba(15, 23, 42, 0.22)', wash: '#f1f5f9' };
  }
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
    // Diamond ♦
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.0);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.34, s * 0.88, 0);
    ctx.quadraticCurveTo(s * 0.34, s * 0.34, 0, s * 1.0);
    ctx.quadraticCurveTo(-s * 0.34, s * 0.34, -s * 0.88, 0);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.34, 0, -s * 1.0);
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
    // Club ♣
    const r = s * 0.43;
    ctx.beginPath();
    ctx.arc(0, -s * 0.43, r, 0, Math.PI * 2);
    ctx.arc(-s * 0.47, s * 0.14, r, 0, Math.PI * 2);
    ctx.arc(s * 0.47, s * 0.14, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.1, s * 0.05);
    ctx.lineTo(s * 0.1, s * 0.05);
    ctx.quadraticCurveTo(s * 0.14, s * 0.74, s * 0.38, s * 0.96);
    ctx.lineTo(-s * 0.38, s * 0.96);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.74, -s * 0.1, s * 0.05);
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
  const rankFontSize = Math.max(12, Math.min(w * 0.30, h * 0.215, 29));
  const pipSize = Math.max(10, Math.min(w * 0.23, h * 0.165, 22));
  const padX = Math.max(3.5, w * 0.065);
  const padY = Math.max(3, h * 0.045);

  ctx.save();
  if (rotated) {
    ctx.translate(x + w, y + h);
    ctx.rotate(Math.PI);
    ctx.translate(-x, -y);
  }

  const cx = x + padX + rankFontSize * 0.44;
  if (suit >= 0 && w >= 36) {
    const tint = getSuitTintRgba(suit, isRed);
    const badgeW = Math.max(rankFontSize * 0.96, pipSize * 1.18);
    const badgeH = rankFontSize * 1.0 + pipSize + 3;
    const bx = cx - badgeW / 2;
    const by = y + padY - 1.5;
    roundRectPath(ctx, bx, by, badgeW, badgeH, Math.max(3, badgeW * 0.22));
    ctx.fillStyle = tint.bg;
    ctx.fill();
    ctx.strokeStyle = tint.border;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  ctx.save();
  ctx.font = `900 ${rankFontSize}px "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif`;
  if (rankLabel === '10') {
    ctx.translate(cx, y + padY);
    ctx.scale(0.80, 1);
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
      y + padY + rankFontSize * 1.02 + pipSize * 0.46,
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
    const jColor = jokerKind === 'big' ? '#c62828' : '#1f3b73';
    const accent = jokerKind === 'big' ? '#e6a817' : '#4e73be';
    const r = Math.min(w, h) * 0.27;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fillStyle = jokerKind === 'big' ? 'rgba(198, 40, 40, 0.09)' : 'rgba(31, 59, 115, 0.09)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = accent;
    ctx.stroke();
    drawCrown(ctx, cx, cy - r * 0.28, r * 0.96, accent, jColor);
    ctx.fillStyle = jColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(12, Math.min(w * 0.26, 22))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(jokerKind === 'big' ? '大王' : '小王', cx, cy + r * 0.46);
    ctx.restore();
    return;
  }

  // Very compact cards: large bold central suit + crisp corner already visible
  if (w < 44 || h < 62) {
    const bigSuit = Math.max(14, Math.min(w * 0.52, h * 0.38));
    drawSuitSymbol(ctx, suit, cx, cy + h * 0.09, bigSuit, color);
    return;
  }

  // Ace (rank 14 or 1)
  if (rankLabel === 'A' || rankNum === 1 || rankNum === 14) {
    const aceSize = Math.min(w * 0.64, h * 0.48);
    if (opts.classic && suit === 0 && w >= 48) {
      // Classic Windows Ace of Spades ornate center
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

  // Face / Court cards: J, Q, K
  if (rankLabel === 'J' || rankLabel === 'Q' || rankLabel === 'K') {
    const fw = opts.classic ? w * 0.62 : w * 0.58;
    const fh = opts.classic ? h * 0.66 : h * 0.62;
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

      // Classic two-tone royal tunic bands inside portrait box
      ctx.fillStyle = color;
      ctx.fillRect(fx + 2, fy + fh * 0.54, fw - 4, fh * 0.43);
      ctx.fillStyle = '#f5c724';
      ctx.fillRect(fx + 2, fy + fh * 0.47, fw - 4, fh * 0.09);

      const miniPip = Math.max(7, fw * 0.24);
      drawSuitSymbol(ctx, suit, fx + miniPip * 0.72, fy + miniPip * 0.75, miniPip, color);
      drawSuitSymbol(ctx, suit, fx + fw - miniPip * 0.72, fy + fh - miniPip * 0.75, miniPip, color, true);

      const crownSize = Math.max(11, fw * 0.44);
      if (rankLabel === 'K') {
        drawCrown(ctx, cx, cy - fh * 0.22, crownSize, '#f7cf2c', '#8a5a00');
      } else if (rankLabel === 'Q') {
        drawCrown(ctx, cx, cy - fh * 0.22, crownSize * 0.92, '#ffe066', '#9e1c40');
      } else {
        drawSuitSymbol(ctx, suit, cx, cy - fh * 0.22, crownSize * 0.85, color);
      }

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.4;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.max(15, Math.min(fw * 0.58, fh * 0.38))}px "Times New Roman", Georgia, serif`;
      ctx.strokeText(rankLabel, cx, cy + fh * 0.23);
      ctx.fillText(rankLabel, cx, cy + fh * 0.23);
      ctx.restore();
      return;
    }

    const tint = getSuitTintRgba(suit, opts.isRed);
    roundRectPath(ctx, fx, fy, fw, fh, Math.max(4, w * 0.055));
    ctx.fillStyle = tint.wash;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = gold;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(212, 157, 39, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(fx + 2.5, fy + 2.5, fw - 5, fh - 5);

    const miniPip = Math.max(8, fw * 0.25);
    drawSuitSymbol(ctx, suit, fx + miniPip * 0.82, fy + miniPip * 0.88, miniPip, color);
    drawSuitSymbol(ctx, suit, fx + fw - miniPip * 0.82, fy + fh - miniPip * 0.88, miniPip, color, true);

    const crownSize = Math.max(12, fw * 0.45);
    if (rankLabel === 'K') {
      drawCrown(ctx, cx, cy - fh * 0.22, crownSize, '#f3c64f', '#9c6a0d');
    } else if (rankLabel === 'Q') {
      drawCrown(ctx, cx, cy - fh * 0.22, crownSize * 0.92, '#f9d876', '#a83e6d');
    } else {
      drawSuitSymbol(ctx, suit, cx, cy - fh * 0.22, crownSize * 0.9, color);
    }

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(16, Math.min(fw * 0.64, fh * 0.42))}px Georgia, "Times New Roman", serif`;
    ctx.fillText(rankLabel, cx, cy + fh * 0.16);
    ctx.restore();
    return;
  }

  // Number cards 2..10 (including rankNum 15 = '2' in DDZ/PDK)
  const pipCount = rankLabel === '2' || rankNum === 15 ? 2 : Number.parseInt(rankLabel, 10);
  const layout = PIP_LAYOUTS[pipCount];
  if (layout && w >= 44 && h >= 62) {
    const areaW = w * 0.56;
    const areaH = h * 0.64;
    const pipSize = Math.max(9, Math.min(w * 0.23, h * 0.165, pipCount >= 8 ? 17.5 : 22));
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

  drawSuitSymbol(ctx, suit, cx, cy + h * 0.06, Math.min(w * 0.5, h * 0.34), color);
}

export function drawPokerCard(ctx: CanvasRenderingContext2D, opts: PokerCardDrawOptions): void {
  const { x, y, w, h, rankLabel, suit, isJoker, jokerKind, isLaizi, isTrump, points, selected, highlight, subtle, classic } =
    opts;

  const rx = classic ? Math.max(2.5, Math.min(w * 0.05, 4)) : Math.max(5, Math.min(w * 0.10, 10));
  const color = isJoker
    ? jokerKind === 'big'
      ? classic ? '#ef0018' : '#e6192e'
      : '#1e40af'
    : getSuitColor(suit, opts.isRed, classic);
  const tint = getSuitTintRgba(suit, opts.isRed);

  ctx.save();
  if (classic) {
    ctx.shadowColor = selected ? 'rgba(255, 215, 0, 0.7)' : 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = selected ? 8 : 2;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
  } else {
    ctx.shadowColor = selected ? 'rgba(255, 204, 0, 0.55)' : 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = selected ? 12 : Math.max(4, w * 0.09);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = selected ? 4 : 2;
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
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#faf6ea');
    fill = grad;
  }
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  roundRectPath(ctx, x, y, w, h, rx);
  if (selected || highlight) {
    ctx.strokeStyle = classic ? '#0055ff' : '#ffcf33';
    ctx.lineWidth = classic ? Math.max(2.2, w * 0.036) : Math.max(2.5, w * 0.042);
  } else {
    ctx.strokeStyle = classic ? '#000000' : 'rgba(25, 34, 42, 0.42)';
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
    const jFs = Math.max(10.5, Math.min(w * 0.22, h * 0.155, 18));
    const chars = jokerKind === 'big' ? ['大', '王'] : ['小', '王'];
    ctx.fillStyle = color;
    ctx.font = `900 ${jFs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const padX = Math.max(5, w * 0.125);
    const padY = Math.max(4, h * 0.055);
    ctx.fillText(chars[0], x + padX, y + padY);
    ctx.fillText(chars[1], x + padX, y + padY + jFs * 1.04);

    if (w >= 38 && h >= 54) {
      ctx.save();
      ctx.translate(x + w, y + h);
      ctx.rotate(Math.PI);
      ctx.fillText(chars[0], padX, padY);
      ctx.fillText(chars[1], padX, padY + jFs * 1.04);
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

export function drawCardBack(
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
  ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
  ctx.shadowBlur = isWin ? 2 : Math.max(3, w * 0.08);
  ctx.shadowOffsetX = isWin ? 1 : 0;
  ctx.shadowOffsetY = isWin ? 1 : 2;
  roundRectPath(ctx, x, y, w, h, rx);
  ctx.fillStyle = isWin ? '#ffffff' : '#f9f6ee';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = isWin ? '#000000' : 'rgba(0,0,0,0.28)';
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
