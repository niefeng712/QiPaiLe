import React, { useEffect, useRef } from 'react';
import { drawText } from './useCanvas';

export interface CartoonAvatarOptions {
  active?: boolean;
  isSelf?: boolean;
  dimmed?: boolean;
  winner?: boolean;
  ringColor?: string;
  badge?: string;
  mood?: 'normal' | 'happy' | 'sad';
}

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/** Deterministic character index (0..7) guaranteeing distinct portraits across seats 0..7 at the same table. */
export function avatarSeedForSeat(seat: number, name?: string): number {
  if (seat >= 0) {
    return ((seat % 8) + 8) % 8;
  }
  return name ? hashName(name) % 8 : 0;
}

const BACKGROUNDS = [
  ['#3b82f6', '#1d4ed8'], // 0 元气少年: sky-royal blue
  ['#f472b6', '#be185d'], // 1 甜心少女: sakura-rose
  ['#475569', '#0f172a'], // 2 酷墨镜侠: slate-noir
  ['#22c55e', '#15803d'], // 3 憨萌熊猫: bamboo green
  ['#f97316', '#c2410c'], // 4 机灵小狐: warm amber
  ['#a855f7', '#6b21a8'], // 5 皇家猫咪: plum violet
  ['#06b6d4', '#0e7490'], // 6 眼镜博士: cyan-teal
  ['#eab308', '#a16207'], // 7 元气柴犬: golden honey
];

function drawSmile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  mood: 'normal' | 'happy' | 'sad',
  strokeCol = '#5c2c16',
) {
  ctx.save();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(1.2, r * 0.085);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'happy') {
    ctx.arc(cx, cy, r * 0.22, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.fillStyle = '#e11d48';
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'sad') {
    ctx.arc(cx, cy + r * 0.18, r * 0.18, 1.18 * Math.PI, 1.82 * Math.PI);
    ctx.stroke();
  } else {
    ctx.arc(cx, cy, r * 0.18, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEye(ctx: CanvasRenderingContext2D, ex: number, ey: number, r: number, color = '#1e1b18') {
  const er = Math.max(1.4, r * 0.1);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(ex, ey, er * 0.9, er * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - er * 0.25, ey - er * 0.32, Math.max(0.7, er * 0.36), 0, Math.PI * 2);
  ctx.fill();
}

function drawBlush(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 110, 125, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.34, cy + r * 0.12, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.34, cy + r * 0.12, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBustShoulders(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, primary: string, collar?: string) {
  ctx.save();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.96, r * 0.78, r * 0.56, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  if (collar) {
    ctx.fillStyle = collar;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, cy + r * 0.52);
    ctx.lineTo(cx, cy + r * 0.76);
    ctx.lineTo(cx + r * 0.28, cy + r * 0.52);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCartoonAvatarUncached(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  seed: number,
  opts: CartoonAvatarOptions = {},
): void {
  const idx = ((Math.trunc(seed) % 8) + 8) % 8;
  const mood: 'normal' | 'happy' | 'sad' = opts.winner ? 'happy' : opts.dimmed ? 'sad' : (opts.mood ?? 'normal');
  const bg = BACKGROUNDS[idx];

  ctx.save();

  // Active turn outer radial golden aura
  if (opts.active) {
    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r + 9);
    aura.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
    aura.addColorStop(0.55, 'rgba(255, 210, 64, 0.25)');
    aura.addColorStop(1, 'rgba(255, 210, 64, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp contact drop shadow under portrait disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx + 0.5, cy + 2, r + 1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();
  ctx.restore();

  // Clipped circular portrait backdrop
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.35, r * 0.1, cx, cy, r * 1.1);
  grad.addColorStop(0, bg[0]);
  grad.addColorStop(1, bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Subtle top highlight arc inside portrait
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.55, r * 0.9, 0, Math.PI * 2);
  ctx.fill();

  const fY = cy - r * 0.04;

  if (idx === 0) {
    // 0: 元气少年 (Boy with spiky chestnut hair + royal hoodie)
    drawBustShoulders(ctx, cx, cy, r, '#1e40af', '#93c5fd');
    // Hair back
    ctx.fillStyle = '#5c3317';
    ctx.beginPath();
    ctx.arc(cx, fY - r * 0.08, r * 0.58, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    // Face
    ctx.fillStyle = '#ffd5b3';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.04, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    // Spiky bangs
    ctx.fillStyle = '#6b3a19';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.52, fY - r * 0.08);
    ctx.lineTo(cx - r * 0.4, fY - r * 0.56);
    ctx.lineTo(cx - r * 0.16, fY - r * 0.34);
    ctx.lineTo(cx + r * 0.02, fY - r * 0.65);
    ctx.lineTo(cx + r * 0.18, fY - r * 0.32);
    ctx.lineTo(cx + r * 0.42, fY - r * 0.54);
    ctx.lineTo(cx + r * 0.52, fY - r * 0.08);
    ctx.quadraticCurveTo(cx, fY - r * 0.36, cx - r * 0.52, fY - r * 0.08);
    ctx.fill();
    drawBlush(ctx, cx, fY + r * 0.08, r);
    drawEye(ctx, cx - r * 0.2, fY + r * 0.02, r);
    drawEye(ctx, cx + r * 0.2, fY + r * 0.02, r);
    drawSmile(ctx, cx, fY + r * 0.22, r, mood);
  } else if (idx === 1) {
    // 1: 甜心少女 (Rose hair + twin side locks + gold bow hairpin)
    ctx.fillStyle = '#9d174d';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.45, fY + r * 0.24, r * 0.19, r * 0.44, -0.15, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.45, fY + r * 0.24, r * 0.19, r * 0.44, 0.15, 0, Math.PI * 2);
    ctx.fill();
    drawBustShoulders(ctx, cx, cy, r, '#e11d48', '#fecdd3');
    // Face
    ctx.fillStyle = '#ffe0c8';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.05, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
    // Hair dome & bangs
    ctx.fillStyle = '#be185d';
    ctx.beginPath();
    ctx.arc(cx, fY - r * 0.06, r * 0.54, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(cx + r * 0.18, fY - r * 0.26, cx, fY - r * 0.1);
    ctx.quadraticCurveTo(cx - r * 0.18, fY - r * 0.26, cx - r * 0.54, fY - r * 0.06);
    ctx.fill();
    // Golden ribbon bow on left side
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, fY - r * 0.36);
    ctx.lineTo(cx - r * 0.44, fY - r * 0.48);
    ctx.lineTo(cx - r * 0.4, fY - r * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, fY - r * 0.36);
    ctx.lineTo(cx - r * 0.12, fY - r * 0.46);
    ctx.lineTo(cx - r * 0.16, fY - r * 0.26);
    ctx.closePath();
    ctx.fill();
    drawBlush(ctx, cx, fY + r * 0.1, r);
    drawEye(ctx, cx - r * 0.19, fY + r * 0.04, r * 1.08);
    drawEye(ctx, cx + r * 0.19, fY + r * 0.04, r * 1.08);
    drawSmile(ctx, cx, fY + r * 0.23, r, mood);
  } else if (idx === 2) {
    // 2: 酷墨镜侠 (Silver-blue hair + sunglasses + gold lapel jacket)
    drawBustShoulders(ctx, cx, cy, r, '#111827', '#f59e0b');
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(cx, fY - r * 0.08, r * 0.56, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.fillStyle = '#f8cfa8';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.06, r * 0.49, 0, Math.PI * 2);
    ctx.fill();
    // Swept cool bangs
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.52, fY - r * 0.08);
    ctx.quadraticCurveTo(cx - r * 0.1, fY - r * 0.62, cx + r * 0.54, fY - r * 0.16);
    ctx.quadraticCurveTo(cx + r * 0.05, fY - r * 0.36, cx - r * 0.52, fY - r * 0.08);
    ctx.fill();
    // Sunglasses
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(1, r * 0.06);
    const gw = r * 0.36;
    const gh = r * 0.21;
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.4, fY - r * 0.08, gw, gh, 3);
    ctx.roundRect(cx + r * 0.04, fY - r * 0.08, gw, gh, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.04, fY + r * 0.01);
    ctx.lineTo(cx + r * 0.04, fY + r * 0.01);
    ctx.stroke();
    // Lens shine
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.34, fY + r * 0.08);
    ctx.lineTo(cx - r * 0.22, fY - r * 0.04);
    ctx.moveTo(cx + r * 0.1, fY + r * 0.08);
    ctx.lineTo(cx + r * 0.22, fY - r * 0.04);
    ctx.stroke();
    drawSmile(ctx, cx, fY + r * 0.24, r, mood);
  } else if (idx === 3) {
    // 3: 憨萌熊猫 (Panda)
    drawBustShoulders(ctx, cx, cy, r, '#1f2937', '#4ade80');
    // Ears
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx - r * 0.42, fY - r * 0.38, r * 0.22, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.42, fY - r * 0.38, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // White head
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.04, r * 0.56, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye patches
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.22, fY + r * 0.01, r * 0.17, r * 0.13, -0.3, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.22, fY + r * 0.01, r * 0.17, r * 0.13, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Sparkle eyes inside patches
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - r * 0.2, fY - r * 0.01, Math.max(1.3, r * 0.065), 0, Math.PI * 2);
    ctx.arc(cx + r * 0.2, fY - r * 0.01, Math.max(1.3, r * 0.065), 0, Math.PI * 2);
    ctx.fill();
    drawBlush(ctx, cx, fY + r * 0.12, r);
    // Little nose
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.14, r * 0.08, r * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSmile(ctx, cx, fY + r * 0.23, r * 0.9, mood, '#1f2937');
  } else if (idx === 4) {
    // 4: 机灵小狐 (Orange fox with pointed ears + emerald scarf)
    drawBustShoulders(ctx, cx, cy, r, '#047857', '#a7f3d0');
    // Pointed ears
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.48, fY - r * 0.1);
    ctx.lineTo(cx - r * 0.56, fY - r * 0.68);
    ctx.lineTo(cx - r * 0.12, fY - r * 0.38);
    ctx.closePath();
    ctx.moveTo(cx + r * 0.48, fY - r * 0.1);
    ctx.lineTo(cx + r * 0.56, fY - r * 0.68);
    ctx.lineTo(cx + r * 0.12, fY - r * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, fY - r * 0.16);
    ctx.lineTo(cx - r * 0.47, fY - r * 0.52);
    ctx.lineTo(cx - r * 0.2, fY - r * 0.32);
    ctx.closePath();
    ctx.moveTo(cx + r * 0.42, fY - r * 0.16);
    ctx.lineTo(cx + r * 0.47, fY - r * 0.52);
    ctx.lineTo(cx + r * 0.2, fY - r * 0.32);
    ctx.closePath();
    ctx.fill();
    // Fox head
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.04, r * 0.54, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cream lower cheeks
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.24, r * 0.44, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - r * 0.2, fY + r * 0.01, r, '#431407');
    drawEye(ctx, cx + r * 0.2, fY + r * 0.01, r, '#431407');
    ctx.fillStyle = '#29150b';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.14, r * 0.065, 0, Math.PI * 2);
    ctx.fill();
    drawSmile(ctx, cx, fY + r * 0.24, r * 0.85, mood, '#5c2c16');
  } else if (idx === 5) {
    // 5: 皇家猫咪 (Cream-ginger kitty + whiskers + red bowtie)
    drawBustShoulders(ctx, cx, cy, r, '#4c1d95', '#f43f5e');
    // Cat ears
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.48, fY - r * 0.05);
    ctx.lineTo(cx - r * 0.46, fY - r * 0.62);
    ctx.lineTo(cx - r * 0.1, fY - r * 0.35);
    ctx.closePath();
    ctx.moveTo(cx + r * 0.48, fY - r * 0.05);
    ctx.lineTo(cx + r * 0.46, fY - r * 0.62);
    ctx.lineTo(cx + r * 0.1, fY - r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.41, fY - r * 0.12);
    ctx.lineTo(cx - r * 0.4, fY - r * 0.48);
    ctx.lineTo(cx - r * 0.18, fY - r * 0.28);
    ctx.closePath();
    ctx.moveTo(cx + r * 0.41, fY - r * 0.12);
    ctx.lineTo(cx + r * 0.4, fY - r * 0.48);
    ctx.lineTo(cx + r * 0.18, fY - r * 0.28);
    ctx.closePath();
    ctx.fill();
    // Face
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.06, r * 0.54, r * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();
    // Forehead tabby stripes
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx, fY - r * 0.38);
    ctx.lineTo(cx, fY - r * 0.22);
    ctx.moveTo(cx - r * 0.13, fY - r * 0.35);
    ctx.lineTo(cx - r * 0.09, fY - r * 0.22);
    ctx.moveTo(cx + r * 0.13, fY - r * 0.35);
    ctx.lineTo(cx + r * 0.09, fY - r * 0.22);
    ctx.stroke();
    drawEye(ctx, cx - r * 0.2, fY + r * 0.03, r * 1.05, '#0f766e');
    drawEye(ctx, cx + r * 0.2, fY + r * 0.03, r * 1.05, '#0f766e');
    // Pink nose & whiskers
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.15, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.32, fY + r * 0.14);
    ctx.lineTo(cx - r * 0.58, fY + r * 0.1);
    ctx.moveTo(cx - r * 0.32, fY + r * 0.21);
    ctx.lineTo(cx - r * 0.56, fY + r * 0.25);
    ctx.moveTo(cx + r * 0.32, fY + r * 0.14);
    ctx.lineTo(cx + r * 0.58, fY + r * 0.1);
    ctx.moveTo(cx + r * 0.32, fY + r * 0.21);
    ctx.lineTo(cx + r * 0.56, fY + r * 0.25);
    ctx.stroke();
    drawSmile(ctx, cx, fY + r * 0.23, r * 0.85, mood, '#78350f');
  } else if (idx === 6) {
    // 6: 眼镜博士 (Smart navy hair + round gold glasses + teal vest)
    drawBustShoulders(ctx, cx, cy, r, '#134e4a', '#ffffff');
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, fY - r * 0.09, r * 0.56, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#ffd9ba';
    ctx.beginPath();
    ctx.arc(cx, fY + r * 0.05, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, fY - r * 0.12, r * 0.51, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    drawBlush(ctx, cx, fY + r * 0.12, r);
    drawEye(ctx, cx - r * 0.2, fY + r * 0.04, r * 0.92);
    drawEye(ctx, cx + r * 0.2, fY + r * 0.04, r * 0.92);
    // Round gold glasses
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = Math.max(1.2, r * 0.06);
    ctx.beginPath();
    ctx.arc(cx - r * 0.2, fY + r * 0.04, r * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + r * 0.2, fY + r * 0.04, r * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.04, fY + r * 0.04);
    ctx.lineTo(cx + r * 0.04, fY + r * 0.04);
    ctx.stroke();
    drawSmile(ctx, cx, fY + r * 0.23, r, mood);
  } else {
    // 7: 元气柴犬 (Golden Shiba Inu + red bandana)
    drawBustShoulders(ctx, cx, cy, r, '#dc2626', '#fef2f2');
    // Upright triangle ears
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.46, fY - r * 0.08);
    ctx.lineTo(cx - r * 0.46, fY - r * 0.62);
    ctx.lineTo(cx - r * 0.1, fY - r * 0.36);
    ctx.closePath();
    ctx.moveTo(cx + r * 0.46, fY - r * 0.08);
    ctx.lineTo(cx + r * 0.46, fY - r * 0.62);
    ctx.lineTo(cx + r * 0.1, fY - r * 0.36);
    ctx.closePath();
    ctx.fill();
    // Golden head
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.05, r * 0.54, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cream Shiba mask
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.21, r * 0.46, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cream eyebrow dots
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.19, fY - r * 0.13, r * 0.075, r * 0.045, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.19, fY - r * 0.13, r * 0.075, r * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, cx - r * 0.2, fY + r * 0.02, r, '#29150b');
    drawEye(ctx, cx + r * 0.2, fY + r * 0.02, r, '#29150b');
    ctx.fillStyle = '#1f1209';
    ctx.beginPath();
    ctx.ellipse(cx, fY + r * 0.15, r * 0.075, r * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSmile(ctx, cx, fY + r * 0.25, r * 0.85, mood, '#5c2c16');
  }

  // Dimmed overlay if folded/out
  if (opts.dimmed) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  ctx.restore();

  // Outer brushed metallic bezel ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (opts.active) {
    const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rimGrad.addColorStop(0, '#fff7b8');
    rimGrad.addColorStop(0.5, '#ffd54f');
    rimGrad.addColorStop(1, '#c9880b');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 2.8;
  } else {
    ctx.strokeStyle = opts.ringColor ?? (opts.isSelf ? '#fbbf24' : 'rgba(255, 255, 255, 0.82)');
    ctx.lineWidth = 2;
  }
  ctx.stroke();

  // Optional corner badge (e.g., 庄 / 地主 / 暂 / 你)
  if (opts.badge) {
    const isBankerBadge = opts.badge === '庄' || opts.badge === '地主' || opts.badge === '暂';
    const br = isBankerBadge ? Math.max(9.5, r * 0.48) : Math.max(7.5, r * 0.38);
    const bx = cx + r * 0.74;
    const by = cy - r * 0.72;
    ctx.save();
    if (isBankerBadge) {
      ctx.beginPath();
      ctx.arc(bx, by, br + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = opts.badge === '暂' ? 'rgba(249, 115, 22, 0.34)' : 'rgba(255, 212, 59, 0.38)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    if (opts.badge === '暂') {
      ctx.fillStyle = '#ea580c';
    } else if (isBankerBadge) {
      ctx.fillStyle = '#ffd43b';
    } else {
      ctx.fillStyle = '#ef4444';
    }
    ctx.fill();
    ctx.strokeStyle = isBankerBadge ? '#fff9db' : '#ffffff';
    ctx.lineWidth = isBankerBadge ? 1.8 : 1.4;
    ctx.stroke();
    drawText(ctx, opts.badge, bx, by + 0.5, {
      size: Math.max(10, Math.round(br * (opts.badge.length > 1 ? 0.88 : 1.18))),
      color: opts.badge === '暂' ? '#ffffff' : isBankerBadge ? '#451a03' : '#ffffff',
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    ctx.restore();
  }

  ctx.restore();
}

interface AvatarSpriteEntry {
  canvas: HTMLCanvasElement;
  half: number;
  r: number;
}

const avatarSpriteCache = new Map<string, AvatarSpriteEntry>();

export function drawCartoonAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  seed: number,
  opts: CartoonAvatarOptions = {},
): void {
  if (typeof document === 'undefined' || r <= 2) {
    drawCartoonAvatarUncached(ctx, cx, cy, r, seed, opts);
    return;
  }
  const m = ctx.getTransform();
  const scale = Math.max(0.75, Math.min(2.5, Math.hypot(m.a, m.b) || 1));
  const qScale = Math.round(scale * 10) / 10;
  const qr = Math.max(4, Math.round(r * 2) / 2);
  const idx = ((Math.trunc(seed) % 8) + 8) % 8;
  const key = [
    idx,
    qr,
    qScale,
    opts.active ? 1 : 0,
    opts.isSelf ? 1 : 0,
    opts.dimmed ? 1 : 0,
    opts.winner ? 1 : 0,
    opts.ringColor ?? '',
    opts.badge ?? '',
    opts.mood ?? 'normal',
  ].join('|');

  let entry = avatarSpriteCache.get(key);
  if (!entry) {
    const pad = Math.ceil(Math.max(12, qr * 0.52));
    const half = qr + pad;
    const size = half * 2;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(size * qScale));
    off.height = Math.max(1, Math.round(size * qScale));
    const octx = off.getContext('2d');
    if (!octx) {
      drawCartoonAvatarUncached(ctx, cx, cy, r, seed, opts);
      return;
    }
    octx.setTransform(qScale, 0, 0, qScale, 0, 0);
    drawCartoonAvatarUncached(octx, half, half, qr, seed, opts);
    if (avatarSpriteCache.size >= 64) {
      const oldest = avatarSpriteCache.keys().next().value;
      if (oldest !== undefined) avatarSpriteCache.delete(oldest);
    }
    entry = { canvas: off, half, r: qr };
    avatarSpriteCache.set(key, entry);
  } else {
    avatarSpriteCache.delete(key);
    avatarSpriteCache.set(key, entry);
  }

  const drawHalf = (entry.half * r) / entry.r;
  ctx.drawImage(entry.canvas, cx - drawHalf, cy - drawHalf, drawHalf * 2, drawHalf * 2);
}

/** Cartoon Blackjack / Casino Dealer Croupier Portrait */
export function drawDealerAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: { active?: boolean; mood?: 'normal' | 'happy' | 'sad' } = {},
): void {
  const mood = opts.mood ?? 'normal';
  ctx.save();
  if (opts.active) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 224, 102, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#991b1b');
  grad.addColorStop(1, '#450a0a');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Tuxedo shoulders + white shirt + red bowtie
  drawBustShoulders(ctx, cx, cy, r, '#0f172a', '#ffffff');
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.62);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.53);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.71);
  ctx.closePath();
  ctx.moveTo(cx, cy + r * 0.62);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.53);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.71);
  ctx.closePath();
  ctx.fill();

  const fY = cy - r * 0.03;
  // Neat hair back
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, fY - r * 0.08, r * 0.54, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();
  // Face
  ctx.fillStyle = '#ffe0c2';
  ctx.beginPath();
  ctx.arc(cx, fY + r * 0.06, r * 0.47, 0, Math.PI * 2);
  ctx.fill();
  // Sleek side-parted hair
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, fY - r * 0.1, r * 0.5, Math.PI, Math.PI * 2);
  ctx.fill();

  // Casino visor brim (emerald + gold trim)
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.ellipse(cx, fY - r * 0.28, r * 0.52, r * 0.16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(1.2, r * 0.06);
  ctx.stroke();

  drawEye(ctx, cx - r * 0.18, fY + r * 0.04, r * 0.95);
  drawEye(ctx, cx + r * 0.18, fY + r * 0.04, r * 0.95);
  // Neat thin mustache
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = Math.max(1.1, r * 0.065);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.16, fY + r * 0.18);
  ctx.quadraticCurveTo(cx, fY + r * 0.13, cx + r * 0.16, fY + r * 0.18);
  ctx.stroke();
  drawSmile(ctx, cx, fY + r * 0.25, r * 0.85, mood, '#5c2c16');
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export const CartoonAvatar: React.FC<{
  seed: number;
  size?: number;
  active?: boolean;
  isSelf?: boolean;
  dimmed?: boolean;
  ringColor?: string;
  badge?: string;
  className?: string;
}> = ({ seed, size = 36, active, isSelf, dimmed, ringColor, badge, className = '' }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pad = 6;
    const total = size + pad * 2;
    canvas.width = Math.round(total * dpr);
    canvas.height = Math.round(total * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, total, total);
    drawCartoonAvatar(ctx, total / 2, total / 2, size / 2, seed, {
      active,
      isSelf,
      dimmed,
      ringColor,
      badge,
    });
  }, [seed, size, active, isSelf, dimmed, ringColor, badge]);

  return (
    <canvas
      ref={ref}
      style={{ width: size + 12, height: size + 12 }}
      className={`shrink-0 block ${className}`}
    />
  );
};
