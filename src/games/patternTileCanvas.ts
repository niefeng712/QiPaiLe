import { drawMahjongTile } from './mahjongTileCanvas';
import { roundRectPath } from './pokerCardCanvas';

export type PatternTheme = 'all' | 'fruit_sweet' | 'animal_nature' | 'mahjong';

export const PATTERN_NAMES: string[] = [
  '红苹果', '香蕉', '西瓜', '草莓', '葡萄', '香橙', '菠萝', '樱桃',
  '甜甜圈', '纸杯蛋糕', '冰淇淋', '珍珠奶茶', '棒棒糖', '奶酪',
  '小橘猫', '大熊猫', '小狐狸', '青蛙', '小黄鸡', '企鹅', '猫头鹰', '小白兔',
  '蓝钻石', '金皇冠', '太阳', '弯月', '火箭', '四叶草', '樱花', '金铃铛',
];

export const THEME_KINDS: Record<Exclude<PatternTheme, 'mahjong'>, number[]> = {
  all: Array.from({ length: 30 }, (_, i) => i),
  fruit_sweet: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 22, 23, 28, 29],
  animal_nature: [14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 0, 3, 6],
};

function drawPatternVector(ctx: CanvasRenderingContext2D, idx: number, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const k = ((idx % 30) + 30) % 30;

  switch (k) {
    case 0: {
      // Apple
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(-r * 0.08, -r * 0.92, r * 0.16, r * 0.36);
      ctx.fillStyle = '#43a047';
      ctx.beginPath();
      ctx.ellipse(r * 0.25, -r * 0.72, r * 0.26, r * 0.12, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#8e0000';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.bezierCurveTo(r * 0.65, -r * 0.75, r * 0.92, -r * 0.05, r * 0.58, r * 0.68);
      ctx.bezierCurveTo(r * 0.35, r * 0.95, r * 0.08, r * 0.85, 0, r * 0.76);
      ctx.bezierCurveTo(-r * 0.08, r * 0.85, -r * 0.35, r * 0.95, -r * 0.58, r * 0.68);
      ctx.bezierCurveTo(-r * 0.92, -r * 0.05, -r * 0.65, -r * 0.75, 0, -r * 0.52);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.18, r * 0.12, r * 0.26, 0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 1: {
      // Banana
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#b28900';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, r * 0.42);
      ctx.quadraticCurveTo(-r * 0.05, r * 0.95, r * 0.72, -r * 0.42);
      ctx.quadraticCurveTo(r * 0.68, -r * 0.78, r * 0.48, -r * 0.68);
      ctx.quadraticCurveTo(r * 0.05, r * 0.35, -r * 0.64, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5d4037';
      ctx.beginPath();
      ctx.arc(r * 0.6, -r * 0.64, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 2: {
      // Watermelon slice
      ctx.fillStyle = '#2e7d32';
      ctx.beginPath();
      ctx.arc(0, -r * 0.38, r * 0.92, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c8e6c9';
      ctx.beginPath();
      ctx.arc(0, -r * 0.38, r * 0.8, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef5350';
      ctx.beginPath();
      ctx.arc(0, -r * 0.38, r * 0.7, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#263238';
      for (const [sx, sy] of [[-0.25, 0.1], [0, 0.18], [0.25, 0.1], [-0.12, -0.05], [0.14, -0.04]]) {
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, r * 0.045, r * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 3: {
      // Strawberry
      ctx.fillStyle = '#e91e63';
      ctx.strokeStyle = '#880e4f';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.84);
      ctx.bezierCurveTo(r * 0.75, r * 0.42, r * 0.78, -r * 0.45, 0, -r * 0.48);
      ctx.bezierCurveTo(-r * 0.78, -r * 0.45, -r * 0.75, r * 0.42, 0, r * 0.84);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#43a047';
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.42);
      ctx.lineTo(0, -r * 0.8);
      ctx.lineTo(r * 0.44, -r * 0.42);
      ctx.lineTo(0, -r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe082';
      for (const [sx, sy] of [[-0.25, -0.05], [0.25, -0.05], [0, 0.18], [-0.16, 0.42], [0.16, 0.42], [0, -0.2]]) {
        ctx.beginPath();
        ctx.arc(sx * r, sy * r, r * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 4: {
      // Grapes
      ctx.fillStyle = '#43a047';
      ctx.beginPath();
      ctx.ellipse(r * 0.16, -r * 0.68, r * 0.34, r * 0.16, -0.25, 0, Math.PI * 2);
      ctx.fill();
      const berries: Array<[number, number]> = [
        [-0.32, -0.24], [0, -0.24], [0.32, -0.24],
        [-0.18, 0.1], [0.18, 0.1],
        [0, 0.45],
      ];
      for (const [bx, by] of berries) {
        ctx.fillStyle = '#8e24aa';
        ctx.strokeStyle = '#4a148c';
        ctx.lineWidth = Math.max(1, r * 0.06);
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc((bx - 0.07) * r, (by - 0.07) * r, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 5: {
      // Citrus Orange Slice
      ctx.fillStyle = '#fb8c00';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a0 = (i * Math.PI) / 3 + 0.08;
        const a1 = ((i + 1) * Math.PI) / 3 - 0.08;
        ctx.fillStyle = '#ffa726';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.6, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 6: {
      // Pineapple
      ctx.fillStyle = '#2e7d32';
      for (const ang of [-0.45, 0, 0.45]) {
        ctx.save();
        ctx.translate(0, -r * 0.38);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, 0);
        ctx.lineTo(0, -r * 0.56);
        ctx.lineTo(r * 0.16, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffb300';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 0.52, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(191,54,12,0.5)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      for (const d of [-0.25, 0.25]) {
        ctx.beginPath();
        ctx.moveTo((d - 0.25) * r, -r * 0.1);
        ctx.lineTo((d + 0.25) * r, r * 0.55);
        ctx.moveTo((d + 0.25) * r, -r * 0.1);
        ctx.lineTo((d - 0.25) * r, r * 0.55);
        ctx.stroke();
      }
      break;
    }
    case 7: {
      // Cherries
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = Math.max(1.6, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.quadraticCurveTo(-r * 0.35, -r * 0.2, -r * 0.38, r * 0.32);
      ctx.moveTo(0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.35, -r * 0.2, r * 0.38, r * 0.38);
      ctx.stroke();
      ctx.fillStyle = '#558b2f';
      ctx.beginPath();
      ctx.ellipse(r * 0.22, -r * 0.66, r * 0.25, r * 0.12, -0.35, 0, Math.PI * 2);
      ctx.fill();
      for (const [cx0, cy0] of [[-0.38, 0.42], [0.38, 0.46]]) {
        ctx.fillStyle = '#d32f2f';
        ctx.strokeStyle = '#7f0000';
        ctx.lineWidth = Math.max(1.1, r * 0.06);
        ctx.beginPath();
        ctx.arc(cx0 * r, cy0 * r, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc((cx0 - 0.1) * r, (cy0 - 0.1) * r, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 8: {
      // Donut
      ctx.fillStyle = '#e6b87d';
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f48fb1';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const sp: Array<[number, number, string]> = [
        [-0.45, -0.2, '#29b6f6'], [0.4, -0.28, '#ffee58'], [0.05, -0.5, '#ab47bc'],
        [-0.36, 0.36, '#66bb6a'], [0.38, 0.34, '#ef5350'],
      ];
      for (const [sx, sy, col] of sp) {
        ctx.fillStyle = col;
        ctx.fillRect(sx * r, sy * r, r * 0.14, r * 0.07);
      }
      break;
    }
    case 9: {
      // Cupcake
      ctx.fillStyle = '#5c6bc0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, r * 0.08);
      ctx.lineTo(r * 0.56, r * 0.08);
      ctx.lineTo(r * 0.4, r * 0.8);
      ctx.lineTo(-r * 0.4, r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8bbd0';
      ctx.strokeStyle = '#c2185b';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.05, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.3, -r * 0.05, r * 0.32, 0, Math.PI * 2);
      ctx.arc(0, -r * 0.34, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.arc(0, -r * 0.7, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 10: {
      // Ice Cream Cone
      ctx.fillStyle = '#e0a96d';
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.05);
      ctx.lineTo(r * 0.45, -r * 0.05);
      ctx.lineTo(0, r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4dd0e1';
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.24, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8a80';
      ctx.beginPath();
      ctx.arc(r * 0.2, -r * 0.24, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(0, -r * 0.52, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 11: {
      // Boba Milk Tea
      ctx.strokeStyle = '#37474f';
      ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -r * 0.42);
      ctx.lineTo(r * 0.32, -r * 0.92);
      ctx.stroke();
      ctx.fillStyle = '#ffe0b2';
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.34);
      ctx.lineTo(r * 0.44, -r * 0.34);
      ctx.lineTo(r * 0.33, r * 0.78);
      ctx.lineTo(-r * 0.33, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff7043';
      ctx.fillRect(-r * 0.5, -r * 0.44, r, r * 0.16);
      ctx.fillStyle = '#3e2723';
      for (const [px0, py0] of [[-0.18, 0.58], [0, 0.6], [0.18, 0.58], [-0.09, 0.42], [0.1, 0.42]]) {
        ctx.beginPath();
        ctx.arc(px0 * r, py0 * r, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 12: {
      // Lollipop
      ctx.strokeStyle = '#90a4ae';
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.2);
      ctx.lineTo(0, r * 0.88);
      ctx.stroke();
      ctx.fillStyle = '#ff4081';
      ctx.strokeStyle = '#ad1457';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.38, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.18, 0, Math.PI * 1.4);
      ctx.stroke();
      break;
    }
    case 13: {
      // Cheese Wedge
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.05);
      ctx.lineTo(r * 0.65, -r * 0.56);
      ctx.lineTo(r * 0.72, r * 0.08);
      ctx.lineTo(r * 0.72, r * 0.56);
      ctx.lineTo(-r * 0.72, r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f57f17';
      for (const [hx, hy, hr] of [[-0.25, 0.3, 0.12], [0.22, 0.36, 0.1], [0.05, 0.04, 0.09]]) {
        ctx.beginPath();
        ctx.arc(hx * r, hy * r, hr * r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 14: {
      // Orange Cat
      ctx.fillStyle = '#ff9800';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.12);
      ctx.lineTo(-r * 0.56, -r * 0.76);
      ctx.lineTo(-r * 0.16, -r * 0.48);
      ctx.lineTo(r * 0.16, -r * 0.48);
      ctx.lineTo(r * 0.56, -r * 0.76);
      ctx.lineTo(r * 0.62, -r * 0.12);
      ctx.arc(0, r * 0.1, r * 0.64, -0.2, Math.PI + 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3e2723';
      ctx.beginPath();
      ctx.arc(-r * 0.22, r * 0.02, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.22, r * 0.02, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e91e63';
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 15: {
      // Panda
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.48, -r * 0.5, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.48, -r * 0.5, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = Math.max(1.4, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.68, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, 0, r * 0.16, r * 0.2, 0.3, 0, Math.PI * 2);
      ctx.ellipse(r * 0.25, 0, r * 0.16, r * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.02, r * 0.055, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.02, r * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(0, r * 0.24, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 16: {
      // Fox
      ctx.fillStyle = '#e65100';
      ctx.beginPath();
      ctx.moveTo(-r * 0.66, -r * 0.02);
      ctx.lineTo(-r * 0.52, -r * 0.78);
      ctx.lineTo(-r * 0.12, -r * 0.4);
      ctx.lineTo(r * 0.12, -r * 0.4);
      ctx.lineTo(r * 0.52, -r * 0.78);
      ctx.lineTo(r * 0.66, -r * 0.02);
      ctx.lineTo(0, r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, r * 0.04);
      ctx.quadraticCurveTo(-r * 0.22, r * 0.08, 0, r * 0.64);
      ctx.quadraticCurveTo(r * 0.22, r * 0.08, r * 0.6, r * 0.04);
      ctx.lineTo(0, r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.02, r * 0.075, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.02, r * 0.075, 0, Math.PI * 2);
      ctx.arc(0, r * 0.56, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 17: {
      // Frog
      ctx.fillStyle = '#66bb6a';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.74, r * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.15, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.07, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b5e20';
      ctx.beginPath();
      ctx.arc(0, r * 0.14, r * 0.4, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }
    case 18: {
      // Chick
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#f57f17';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6d00';
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, r * 0.12);
      ctx.lineTo(r * 0.16, r * 0.12);
      ctx.lineTo(0, r * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 19: {
      // Penguin
      ctx.fillStyle = '#37474f';
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.2, r * 0.12, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.2, r * 0.12, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, 0, r * 0.075, 0, Math.PI * 2);
      ctx.arc(r * 0.24, 0, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9800';
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, r * 0.16);
      ctx.lineTo(r * 0.16, r * 0.16);
      ctx.lineTo(0, r * 0.36);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 20: {
      // Owl
      ctx.fillStyle = '#7e57c2';
      ctx.strokeStyle = '#4527a0';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.64, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.06, r * 0.22, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.06, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.06, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.06, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, r * 0.12);
      ctx.lineTo(r * 0.1, r * 0.12);
      ctx.lineTo(0, r * 0.3);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 21: {
      // Bunny
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#78909c';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.45, r * 0.17, r * 0.42, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.26, -r * 0.45, r * 0.17, r * 0.42, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.45, r * 0.08, r * 0.28, -0.1, 0, Math.PI * 2);
      ctx.ellipse(r * 0.26, -r * 0.45, r * 0.08, r * 0.28, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 0.6, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#37474f';
      ctx.beginPath();
      ctx.arc(-r * 0.2, r * 0.16, r * 0.065, 0, Math.PI * 2);
      ctx.arc(r * 0.2, r * 0.16, r * 0.065, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f06292';
      ctx.beginPath();
      ctx.arc(0, r * 0.32, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 22: {
      // Diamond
      ctx.fillStyle = '#29b6f6';
      ctx.strokeStyle = '#0277bd';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.44);
      ctx.lineTo(r * 0.48, -r * 0.44);
      ctx.lineTo(r * 0.78, -r * 0.06);
      ctx.lineTo(0, r * 0.76);
      ctx.lineTo(-r * 0.78, -r * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#81d4fa';
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, -r * 0.44);
      ctx.lineTo(r * 0.34, -r * 0.44);
      ctx.lineTo(r * 0.24, -r * 0.06);
      ctx.lineTo(-r * 0.24, -r * 0.06);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 23: {
      // Gold Crown
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#b26a00';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, r * 0.52);
      ctx.lineTo(-r * 0.76, -r * 0.34);
      ctx.lineTo(-r * 0.32, r * 0.05);
      ctx.lineTo(0, -r * 0.55);
      ctx.lineTo(r * 0.32, r * 0.05);
      ctx.lineTo(r * 0.76, -r * 0.34);
      ctx.lineTo(r * 0.7, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.arc(0, r * 0.25, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e88e5';
      ctx.beginPath();
      ctx.arc(-r * 0.36, r * 0.3, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.36, r * 0.3, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 24: {
      // Sun
      ctx.fillStyle = '#ff9800';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, -r * 0.5);
        ctx.lineTo(0, -r * 0.85);
        ctx.lineTo(r * 0.14, -r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#ef6c00';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 25: {
      // Crescent Moon + Star
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#f9a825';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.arc(-r * 0.08, 0, r * 0.68, 0.32 * Math.PI, 1.68 * Math.PI);
      ctx.arc(r * 0.24, -r * 0.08, r * 0.52, 1.56 * Math.PI, 0.44 * Math.PI, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.arc(r * 0.42, -r * 0.24, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 26: {
      // Rocket
      ctx.save();
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, r * 0.48);
      ctx.lineTo(0, r * 0.86);
      ctx.lineTo(r * 0.14, r * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.2);
      ctx.lineTo(-r * 0.52, r * 0.55);
      ctx.lineTo(-r * 0.18, r * 0.5);
      ctx.closePath();
      ctx.moveTo(r * 0.22, r * 0.2);
      ctx.lineTo(r * 0.52, r * 0.55);
      ctx.lineTo(r * 0.18, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eceff1';
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.28, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#29b6f6';
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 27: {
      // Four-leaf Clover
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.12);
      ctx.quadraticCurveTo(r * 0.05, r * 0.6, -r * 0.16, r * 0.82);
      ctx.stroke();
      ctx.fillStyle = '#43a047';
      for (const [lx, ly] of [[0, -0.34], [0, 0.34], [-0.34, 0], [0.34, 0]]) {
        ctx.beginPath();
        ctx.arc(lx * r, ly * r, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#a5d6a7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 28: {
      // Sakura Blossom
      ctx.fillStyle = '#f48fb1';
      ctx.strokeStyle = '#c2185b';
      ctx.lineWidth = Math.max(1, r * 0.05);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.4, r * 0.22, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 29:
    default: {
      // Golden Bell
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#b26a00';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, r * 0.54, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.bezierCurveTo(r * 0.56, -r * 0.62, r * 0.48, r * 0.25, r * 0.72, r * 0.44);
      ctx.lineTo(-r * 0.72, r * 0.44);
      ctx.bezierCurveTo(-r * 0.48, r * 0.25, -r * 0.56, -r * 0.62, 0, -r * 0.62);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function drawPatternTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: number,
  theme: PatternTheme,
  selected = false,
  dimmed = false,
): void {
  if (theme === 'mahjong') {
    drawMahjongTile(ctx, x, y, w, h, kind, selected, dimmed);
    return;
  }

  ctx.save();
  const radius = Math.max(4, Math.min(10, w * 0.16));
  const lip = Math.max(3, h * 0.09);

  // Subtle drop shadow under tile
  roundRectPath(ctx, x + 1.5, y + 2.5, w, h, radius);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fill();

  // Warm wooden/amber bottom 3D thickness lip
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = selected ? '#d9a521' : '#b79764';
  ctx.fill();

  // Crisp ivory tile top face
  const faceH = Math.max(8, h - lip);
  const grad = ctx.createLinearGradient(x, y, x, y + faceH);
  if (selected) {
    grad.addColorStop(0, '#fffce0');
    grad.addColorStop(1, '#ffeaa0');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#f3ebd8');
  }
  roundRectPath(ctx, x + 0.8, y + 0.8, Math.max(4, w - 1.6), Math.max(4, faceH - 0.8), Math.max(3, radius - 1));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = selected ? '#f59f00' : '#d2c09d';
  ctx.lineWidth = selected ? 2.2 : 1;
  ctx.stroke();

  // Draw central custom vector illustration
  const iconR = Math.min(w * 0.36, faceH * 0.38);
  drawPatternVector(ctx, kind, x + w / 2, y + faceH * 0.52, iconR);

  // Dimmed matte veil for covered lower layers
  if (dimmed) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = 'rgba(14, 24, 28, 0.46)';
    ctx.fill();
  }
  ctx.restore();
}
