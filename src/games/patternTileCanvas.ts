import { drawMahjongTile } from './mahjongTileCanvas';
import { roundRectPath } from './pokerCardCanvas';

export const MJ_OFFSET = 100;

export type PatternTheme =
  | 'random'
  | 'mix_all'
  | 'all'
  | 'fruit_sweet'
  | 'animal_nature'
  | 'treasure_life'
  | 'mahjong';

export const PATTERN_NAMES: string[] = [
  '红苹果', '香蕉', '西瓜', '草莓', '葡萄', '香橙', '菠萝', '樱桃',
  '甜甜圈', '纸杯蛋糕', '冰淇淋', '珍珠奶茶', '棒棒糖', '奶酪',
  '小橘猫', '大熊猫', '小狐狸', '青蛙', '小黄鸡', '企鹅', '猫头鹰', '小白兔',
  '蓝钻石', '金皇冠', '太阳', '星月', '火箭', '四叶草', '樱花', '金铃铛',
  '红心桃', '牛油果', '香甜玉米', '三文鱼寿司', '荷包蛋', '热咖啡',
  '小猪猪', '小鲸鱼', '金鱼', '红瓢虫', '花蝴蝶', '小乌龟',
  '红灯笼', '彩条雨伞', '音符', '足球', '金奖杯', '雪人',
];

export const MAHJONG_NAMES: string[] = [
  '一萬', '二萬', '三萬', '四萬', '五萬', '六萬', '七萬', '八萬', '九萬',
  '一條', '二條', '三條', '四條', '五條', '六條', '七條', '八條', '九條',
  '一筒', '二筒', '三筒', '四筒', '五筒', '六筒', '七筒', '八筒', '九筒',
  '東风', '南风', '西风', '北风', '红中', '發财', '白板',
  '春花', '夏花', '秋花', '冬花', '梅花', '兰花', '竹花', '菊花',
];

export function getPatternDisplayName(kind: number, theme: PatternTheme): string {
  if (kind < 0) return '';
  if (theme === 'mahjong' || kind >= MJ_OFFSET) {
    const mjIdx = kind >= MJ_OFFSET ? kind - MJ_OFFSET : kind;
    return MAHJONG_NAMES[mjIdx % MAHJONG_NAMES.length] ?? '麻将牌';
  }
  return PATTERN_NAMES[((kind % PATTERN_NAMES.length) + PATTERN_NAMES.length) % PATTERN_NAMES.length];
}

export const THEME_KINDS: Record<Exclude<PatternTheme, 'random' | 'mahjong'>, number[]> = {
  mix_all: [
    ...Array.from({ length: 48 }, (_, i) => i),
    ...Array.from({ length: 42 }, (_, i) => MJ_OFFSET + i),
  ],
  all: [
    ...Array.from({ length: 48 }, (_, i) => i),
    ...Array.from({ length: 42 }, (_, i) => MJ_OFFSET + i),
  ],
  fruit_sweet: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 30, 31, 32, 33, 34, 35, 22, 23, 28, 29, 42, 43, 44, 45, 46, 47],
  animal_nature: [14, 15, 16, 17, 18, 19, 20, 21, 36, 37, 38, 39, 40, 41, 24, 25, 27, 28, 0, 3, 6, 30, 31, 32, 42, 43, 44, 45, 46, 47],
  treasure_life: [22, 23, 24, 25, 26, 27, 28, 29, 42, 43, 44, 45, 46, 47, 8, 11, 12, 13, 0, 4, 7, 14, 15, 21, 33, 35, 37, 38, 40, 41],
};

// Subtle pastel backing tint per pattern so every tile reads cleanly while staying harmonious
const ICON_HALO_TINTS: string[] = [
  'rgba(255, 235, 238, 0.72)', // 0 apple
  'rgba(255, 249, 219, 0.75)', // 1 banana
  'rgba(232, 245, 233, 0.72)', // 2 watermelon
  'rgba(252, 228, 236, 0.72)', // 3 strawberry
  'rgba(243, 229, 245, 0.72)', // 4 grapes
  'rgba(255, 243, 224, 0.75)', // 5 orange
  'rgba(255, 248, 225, 0.75)', // 6 pineapple
  'rgba(255, 235, 238, 0.72)', // 7 cherries
  'rgba(252, 228, 236, 0.72)', // 8 donut
  'rgba(237, 231, 246, 0.72)', // 9 cupcake
  'rgba(224, 247, 250, 0.72)', // 10 ice cream
  'rgba(255, 243, 224, 0.75)', // 11 boba
  'rgba(252, 228, 236, 0.72)', // 12 lollipop
  'rgba(255, 248, 225, 0.75)', // 13 cheese
  'rgba(255, 243, 224, 0.75)', // 14 cat
  'rgba(236, 239, 241, 0.75)', // 15 panda
  'rgba(251, 233, 231, 0.75)', // 16 fox
  'rgba(232, 245, 233, 0.75)', // 17 frog
  'rgba(255, 249, 196, 0.65)', // 18 chick
  'rgba(227, 242, 253, 0.75)', // 19 penguin
  'rgba(237, 231, 246, 0.75)', // 20 owl
  'rgba(252, 228, 236, 0.72)', // 21 bunny
  'rgba(225, 245, 254, 0.78)', // 22 diamond
  'rgba(255, 248, 225, 0.78)', // 23 crown
  'rgba(255, 243, 224, 0.75)', // 24 sun
  'rgba(232, 234, 246, 0.78)', // 25 moon+star
  'rgba(227, 242, 253, 0.75)', // 26 rocket
  'rgba(232, 245, 233, 0.75)', // 27 clover
  'rgba(252, 228, 236, 0.75)', // 28 sakura
  'rgba(255, 248, 225, 0.75)', // 29 bell
  'rgba(252, 228, 236, 0.76)', // 30 peach
  'rgba(232, 245, 233, 0.76)', // 31 avocado
  'rgba(255, 249, 196, 0.72)', // 32 corn
  'rgba(255, 243, 224, 0.76)', // 33 sushi
  'rgba(255, 248, 225, 0.76)', // 34 fried egg
  'rgba(239, 235, 233, 0.78)', // 35 coffee
  'rgba(252, 228, 236, 0.76)', // 36 pig
  'rgba(225, 245, 254, 0.76)', // 37 whale
  'rgba(255, 243, 224, 0.76)', // 38 goldfish
  'rgba(255, 235, 238, 0.76)', // 39 ladybug
  'rgba(224, 247, 250, 0.76)', // 40 butterfly
  'rgba(232, 245, 233, 0.76)', // 41 turtle
  'rgba(255, 235, 238, 0.78)', // 42 red lantern
  'rgba(227, 242, 253, 0.76)', // 43 umbrella
  'rgba(243, 229, 245, 0.76)', // 44 music note
  'rgba(236, 239, 241, 0.78)', // 45 soccer
  'rgba(255, 248, 225, 0.78)', // 46 trophy
  'rgba(225, 245, 254, 0.76)', // 47 snowman
];

function drawStar5(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const sx = cx + Math.cos(ang) * rad;
    const sy = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
}

function drawPatternVector(ctx: CanvasRenderingContext2D, idx: number, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const k = ((idx % 48) + 48) % 48;
  const strokeW = Math.max(1.3, r * 0.068);

  switch (k) {
    case 0: {
      // Crisp Red Apple
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = Math.max(1.8, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.46);
      ctx.quadraticCurveTo(r * 0.04, -r * 0.78, r * 0.14, -r * 0.88);
      ctx.stroke();

      ctx.fillStyle = '#43a047';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(r * 0.28, -r * 0.68, r * 0.26, r * 0.12, -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const grad = ctx.createRadialGradient(-r * 0.22, -r * 0.18, r * 0.1, 0, r * 0.1, r * 0.9);
      grad.addColorStop(0, '#ff6659');
      grad.addColorStop(0.55, '#e53935');
      grad.addColorStop(1, '#b71c1c');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#7f0000';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.48);
      ctx.bezierCurveTo(r * 0.68, -r * 0.72, r * 0.92, -r * 0.04, r * 0.58, r * 0.68);
      ctx.bezierCurveTo(r * 0.34, r * 0.92, r * 0.08, r * 0.84, 0, r * 0.74);
      ctx.bezierCurveTo(-r * 0.08, r * 0.84, -r * 0.34, r * 0.92, -r * 0.58, r * 0.68);
      ctx.bezierCurveTo(-r * 0.92, -r * 0.04, -r * 0.68, -r * 0.72, 0, -r * 0.48);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.16, r * 0.11, r * 0.24, 0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 1: {
      // Twin Golden Bananas
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(r * 0.34, -r * 0.78, r * 0.2, r * 0.18);

      // Back banana
      ctx.fillStyle = '#fbc02d';
      ctx.strokeStyle = '#8d6e00';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.76, r * 0.14);
      ctx.quadraticCurveTo(-r * 0.1, r * 0.64, r * 0.52, -r * 0.64);
      ctx.quadraticCurveTo(r * 0.38, -r * 0.74, r * 0.28, -r * 0.62);
      ctx.quadraticCurveTo(-r * 0.14, r * 0.2, -r * 0.72, -r * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front banana
      ctx.fillStyle = '#ffee58';
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, r * 0.58);
      ctx.quadraticCurveTo(r * 0.14, r * 0.92, r * 0.68, -r * 0.54);
      ctx.quadraticCurveTo(r * 0.58, -r * 0.72, r * 0.42, -r * 0.64);
      ctx.quadraticCurveTo(r * 0.04, r * 0.42, -r * 0.56, r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5d4037';
      ctx.beginPath();
      ctx.arc(-r * 0.58, r * 0.47, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 2: {
      // Juicy Watermelon Slice
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, -r * 0.36, r * 0.92, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e8f5e9';
      ctx.beginPath();
      ctx.arc(0, -r * 0.36, r * 0.79, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.36);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ef5350';
      ctx.beginPath();
      ctx.arc(0, -r * 0.36, r * 0.69, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.lineTo(0, -r * 0.36);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#263238';
      for (const [sx, sy] of [[-0.25, 0.08], [0, 0.16], [0.25, 0.08], [-0.12, -0.07], [0.13, -0.06]]) {
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, r * 0.045, r * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 3: {
      // Plump Strawberry
      const grad = ctx.createLinearGradient(0, -r * 0.45, 0, r * 0.84);
      grad.addColorStop(0, '#ff4081');
      grad.addColorStop(1, '#c2185b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#880e4f';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.84);
      ctx.bezierCurveTo(r * 0.78, r * 0.44, r * 0.8, -r * 0.45, 0, -r * 0.48);
      ctx.bezierCurveTo(-r * 0.8, -r * 0.45, -r * 0.78, r * 0.44, 0, r * 0.84);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#43a047';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.4);
      ctx.lineTo(-r * 0.16, -r * 0.56);
      ctx.lineTo(0, -r * 0.82);
      ctx.lineTo(r * 0.16, -r * 0.56);
      ctx.lineTo(r * 0.46, -r * 0.4);
      ctx.lineTo(r * 0.18, -r * 0.3);
      ctx.lineTo(0, -r * 0.18);
      ctx.lineTo(-r * 0.18, -r * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff59d';
      for (const [sx, sy] of [[-0.27, -0.04], [0.27, -0.04], [0, 0.16], [-0.17, 0.42], [0.17, 0.42], [0, -0.18]]) {
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, r * 0.042, r * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 4: {
      // Grapes Cluster
      ctx.strokeStyle = '#4e342e';
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(0, -r * 0.82);
      ctx.stroke();

      ctx.fillStyle = '#43a047';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(r * 0.24, -r * 0.66, r * 0.32, r * 0.15, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const berries: Array<[number, number]> = [
        [-0.32, -0.22], [0, -0.22], [0.32, -0.22],
        [-0.18, 0.14], [0.18, 0.14],
        [0, 0.5],
      ];
      for (const [bx, by] of berries) {
        ctx.fillStyle = '#9c27b0';
        ctx.strokeStyle = '#4a148c';
        ctx.lineWidth = Math.max(1.1, r * 0.06);
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc((bx - 0.07) * r, (by - 0.07) * r, r * 0.065, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 5: {
      // Citrus Orange Slice
      ctx.fillStyle = '#ef6c00';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff8e1';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 8; i++) {
        const a0 = (i * Math.PI) / 4 + 0.07;
        const a1 = ((i + 1) * Math.PI) / 4 - 0.07;
        ctx.fillStyle = i % 2 === 0 ? '#ffa726' : '#fb8c00';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.62, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#fff8e1';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 6: {
      // Pineapple
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1, r * 0.05);
      for (const ang of [-0.48, 0, 0.48]) {
        ctx.save();
        ctx.translate(0, -r * 0.34);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, 0);
        ctx.lineTo(0, -r * 0.56);
        ctx.lineTo(r * 0.16, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      const grad = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.82);
      grad.addColorStop(0, '#ffd54f');
      grad.addColorStop(1, '#fb8c00');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.24, r * 0.52, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(191,54,12,0.55)';
      ctx.lineWidth = Math.max(1.1, r * 0.05);
      for (const d of [-0.22, 0.22]) {
        ctx.beginPath();
        ctx.moveTo((d - 0.24) * r, -r * 0.06);
        ctx.lineTo((d + 0.24) * r, r * 0.56);
        ctx.moveTo((d + 0.24) * r, -r * 0.06);
        ctx.lineTo((d - 0.24) * r, r * 0.56);
        ctx.stroke();
      }
      break;
    }
    case 7: {
      // Twin Cherries
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.74);
      ctx.quadraticCurveTo(-r * 0.36, -r * 0.24, -r * 0.36, r * 0.26);
      ctx.moveTo(0, -r * 0.74);
      ctx.quadraticCurveTo(r * 0.36, -r * 0.24, r * 0.36, r * 0.3);
      ctx.stroke();

      ctx.fillStyle = '#558b2f';
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(r * 0.24, -r * 0.66, r * 0.26, r * 0.13, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (const [cx0, cy0] of [[-0.36, 0.38], [0.36, 0.44]]) {
        ctx.fillStyle = '#e53935';
        ctx.strokeStyle = '#7f0000';
        ctx.lineWidth = strokeW;
        ctx.beginPath();
        ctx.arc(cx0 * r, cy0 * r, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc((cx0 - 0.1) * r, (cy0 - 0.1) * r, r * 0.085, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 8: {
      // Frosted Donut
      ctx.fillStyle = '#e6b87d';
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f06292';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.71, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#8d5524';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const sp: Array<[number, number, string, number]> = [
        [-0.44, -0.2, '#29b6f6', 0.4],
        [0.42, -0.26, '#ffee58', -0.4],
        [0.04, -0.48, '#ffffff', 0.2],
        [-0.36, 0.36, '#a5d6a7', -0.3],
        [0.36, 0.34, '#ffab91', 0.5],
      ];
      for (const [sx, sy, col, rot] of sp) {
        ctx.save();
        ctx.translate(sx * r, sy * r);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        roundRectPath(ctx, -r * 0.09, -r * 0.04, r * 0.18, r * 0.08, 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 9: {
      // Cupcake
      ctx.fillStyle = '#5c6bc0';
      ctx.strokeStyle = '#283593';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, r * 0.08);
      ctx.lineTo(r * 0.56, r * 0.08);
      ctx.lineTo(r * 0.4, r * 0.82);
      ctx.lineTo(-r * 0.4, r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8bbd0';
      ctx.strokeStyle = '#c2185b';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.04, r * 0.31, 0, Math.PI * 2);
      ctx.arc(r * 0.28, -r * 0.04, r * 0.31, 0, Math.PI * 2);
      ctx.arc(0, -r * 0.3, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#8e0000';
      ctx.beginPath();
      ctx.arc(0, -r * 0.68, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 10: {
      // Ice Cream Cone
      ctx.fillStyle = '#e0a96d';
      ctx.strokeStyle = '#8d5524';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.04);
      ctx.lineTo(r * 0.44, -r * 0.04);
      ctx.lineTo(0, r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#00838f';
      ctx.fillStyle = '#4dd0e1';
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.22, r * 0.29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#c62828';
      ctx.fillStyle = '#ff8a80';
      ctx.beginPath();
      ctx.arc(r * 0.22, -r * 0.22, r * 0.29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f57f17';
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(0, -r * 0.5, r * 0.29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 11: {
      // Boba Milk Tea
      ctx.strokeStyle = '#263238';
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.36);
      ctx.lineTo(r * 0.32, -r * 0.9);
      ctx.stroke();

      const cupGrad = ctx.createLinearGradient(0, -r * 0.34, 0, r * 0.8);
      cupGrad.addColorStop(0, '#fff3e0');
      cupGrad.addColorStop(0.5, '#ffcc80');
      cupGrad.addColorStop(1, '#e6a15c');
      ctx.fillStyle = cupGrad;
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.32);
      ctx.lineTo(r * 0.44, -r * 0.32);
      ctx.lineTo(r * 0.32, r * 0.78);
      ctx.lineTo(-r * 0.32, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ff7043';
      ctx.strokeStyle = '#bf360c';
      roundRectPath(ctx, -r * 0.5, -r * 0.45, r, r * 0.16, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3e2723';
      for (const [px0, py0] of [[-0.18, 0.58], [0, 0.6], [0.18, 0.58], [-0.09, 0.41], [0.1, 0.41]]) {
        ctx.beginPath();
        ctx.arc(px0 * r, py0 * r, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 12: {
      // Swirl Lollipop
      ctx.strokeStyle = '#78909c';
      ctx.lineWidth = Math.max(2.2, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.2);
      ctx.lineTo(0, r * 0.88);
      ctx.stroke();

      ctx.fillStyle = '#ff4081';
      ctx.strokeStyle = '#ad1457';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.38, 0.15, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.17, 0.2, Math.PI * 1.4);
      ctx.stroke();
      break;
    }
    case 13: {
      // 3D Cheese Wedge
      ctx.fillStyle = '#ffe082';
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.04);
      ctx.lineTo(r * 0.45, -r * 0.56);
      ctx.lineTo(r * 0.74, -r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.04);
      ctx.lineTo(r * 0.74, -r * 0.04);
      ctx.lineTo(r * 0.74, r * 0.56);
      ctx.lineTo(-r * 0.72, r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e65100';
      for (const [hx, hy, hr] of [[-0.28, 0.3, 0.11], [0.24, 0.32, 0.12], [0.02, 0.16, 0.085]]) {
        ctx.beginPath();
        ctx.arc(hx * r, hy * r, hr * r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 14: {
      // Cute Tabby Cat
      ctx.fillStyle = '#ff9800';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.64, -r * 0.1);
      ctx.lineTo(-r * 0.58, -r * 0.78);
      ctx.lineTo(-r * 0.16, -r * 0.46);
      ctx.lineTo(r * 0.16, -r * 0.46);
      ctx.lineTo(r * 0.58, -r * 0.78);
      ctx.lineTo(r * 0.64, -r * 0.1);
      ctx.arc(0, r * 0.1, r * 0.66, -0.2, Math.PI + 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner ears
      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.3);
      ctx.lineTo(-r * 0.48, -r * 0.62);
      ctx.lineTo(-r * 0.25, -r * 0.42);
      ctx.closePath();
      ctx.moveTo(r * 0.5, -r * 0.3);
      ctx.lineTo(r * 0.48, -r * 0.62);
      ctx.lineTo(r * 0.25, -r * 0.42);
      ctx.closePath();
      ctx.fill();

      // Forehead tabby stripes
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      for (const sx of [-0.14, 0, 0.14]) {
        ctx.beginPath();
        ctx.moveTo(sx * r, -r * 0.44);
        ctx.lineTo(sx * r, -r * 0.26);
        ctx.stroke();
      }

      // Eyes & nose & whiskers
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.24, r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e91e63';
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = Math.max(1, r * 0.045);
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * r * 0.4, r * 0.14);
        ctx.lineTo(dir * r * 0.78, r * 0.08);
        ctx.moveTo(dir * r * 0.4, r * 0.26);
        ctx.lineTo(dir * r * 0.78, r * 0.3);
        ctx.stroke();
      }
      break;
    }
    case 15: {
      // Panda
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.48, -r * 0.48, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.48, -r * 0.48, r * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = strokeW;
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
      ctx.arc(-r * 0.24, -r * 0.03, r * 0.055, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.03, r * 0.055, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(244, 143, 177, 0.65)';
      ctx.beginPath();
      ctx.arc(-r * 0.42, r * 0.2, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.42, r * 0.2, r * 0.09, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 16: {
      // Fox
      ctx.fillStyle = '#ef6c00';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, 0);
      ctx.lineTo(-r * 0.52, -r * 0.78);
      ctx.lineTo(-r * 0.12, -r * 0.4);
      ctx.lineTo(r * 0.12, -r * 0.4);
      ctx.lineTo(r * 0.52, -r * 0.78);
      ctx.lineTo(r * 0.68, 0);
      ctx.lineTo(0, r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, r * 0.06);
      ctx.quadraticCurveTo(-r * 0.22, r * 0.1, 0, r * 0.64);
      ctx.quadraticCurveTo(r * 0.22, r * 0.1, r * 0.6, r * 0.06);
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
      // Cute Frog
      ctx.fillStyle = '#66bb6a';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.74, r * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c8e6c9';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.28, r * 0.5, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.15, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.4, r * 0.075, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.4, r * 0.075, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1b5e20';
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.38, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }
    case 18: {
      // Little Yellow Chick
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#ef6c00';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crest feather
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.54);
      ctx.quadraticCurveTo(0, -r * 0.88, r * 0.12, -r * 0.54);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 112, 67, 0.5)';
      ctx.beginPath();
      ctx.arc(-r * 0.4, r * 0.16, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.4, r * 0.16, r * 0.09, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.02, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.02, r * 0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff6d00';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, r * 0.12);
      ctx.lineTo(r * 0.16, r * 0.12);
      ctx.lineTo(0, r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 19: {
      // Penguin
      ctx.fillStyle = '#37474f';
      ctx.strokeStyle = '#102027';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.2, r * 0.14, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.2, r * 0.14, r * 0.32, 0, Math.PI * 2);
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
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.64, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff59d';
      ctx.strokeStyle = '#4527a0';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.06, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.24, -r * 0.06, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.06, r * 0.095, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.06, r * 0.095, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.moveTo(-r * 0.12, r * 0.12);
      ctx.lineTo(r * 0.12, r * 0.12);
      ctx.lineTo(0, r * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 21: {
      // Bunny
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#607d8b';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.42, r * 0.17, r * 0.42, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.26, -r * 0.42, r * 0.17, r * 0.42, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.42, r * 0.08, r * 0.28, -0.1, 0, Math.PI * 2);
      ctx.ellipse(r * 0.26, -r * 0.42, r * 0.08, r * 0.28, 0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.24, r * 0.6, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#37474f';
      ctx.beginPath();
      ctx.arc(-r * 0.2, r * 0.18, r * 0.07, 0, Math.PI * 2);
      ctx.arc(r * 0.2, r * 0.18, r * 0.07, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f06292';
      ctx.beginPath();
      ctx.arc(0, r * 0.34, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 22: {
      // Sparkling Blue Diamond
      ctx.fillStyle = '#29b6f6';
      ctx.strokeStyle = '#01579b';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.48);
      ctx.lineTo(r * 0.48, -r * 0.48);
      ctx.lineTo(r * 0.8, -r * 0.06);
      ctx.lineTo(0, r * 0.78);
      ctx.lineTo(-r * 0.8, -r * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#81d4fa';
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, -r * 0.48);
      ctx.lineTo(r * 0.34, -r * 0.48);
      ctx.lineTo(r * 0.26, -r * 0.06);
      ctx.lineTo(-r * 0.26, -r * 0.06);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#e1f5fe';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -r * 0.06);
      ctx.lineTo(r * 0.78, -r * 0.06);
      ctx.moveTo(-r * 0.26, -r * 0.06);
      ctx.lineTo(0, r * 0.76);
      ctx.lineTo(r * 0.26, -r * 0.06);
      ctx.stroke();
      break;
    }
    case 23: {
      // Royal Gold Crown
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#995800';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.54);
      ctx.lineTo(-r * 0.78, -r * 0.34);
      ctx.lineTo(-r * 0.32, r * 0.06);
      ctx.lineTo(0, -r * 0.58);
      ctx.lineTo(r * 0.32, r * 0.06);
      ctx.lineTo(r * 0.78, -r * 0.34);
      ctx.lineTo(r * 0.72, r * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.arc(0, r * 0.24, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e88e5';
      ctx.beginPath();
      ctx.arc(-r * 0.38, r * 0.28, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.38, r * 0.28, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 24: {
      // Bright Sun
      ctx.fillStyle = '#fb8c00';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, -r * 0.5);
        ctx.lineTo(0, -r * 0.86);
        ctx.lineTo(r * 0.14, -r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#ef6c00';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 25: {
      // Crescent Moon & 5-Point Star
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(-r * 0.08, 0, r * 0.68, 0.32 * Math.PI, 1.68 * Math.PI);
      ctx.arc(r * 0.24, -r * 0.08, r * 0.52, 1.56 * Math.PI, 0.44 * Math.PI, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ff7043';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = Math.max(1, r * 0.05);
      drawStar5(ctx, r * 0.38, -r * 0.24, r * 0.24, r * 0.1);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 26: {
      // Space Rocket
      ctx.save();
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, r * 0.48);
      ctx.lineTo(0, r * 0.88);
      ctx.lineTo(r * 0.16, r * 0.48);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#8e0000';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.18);
      ctx.lineTo(-r * 0.54, r * 0.56);
      ctx.lineTo(-r * 0.18, r * 0.5);
      ctx.closePath();
      ctx.moveTo(r * 0.22, r * 0.18);
      ctx.lineTo(r * 0.54, r * 0.56);
      ctx.lineTo(r * 0.18, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5f7fa';
      ctx.strokeStyle = '#37474f';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.29, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#29b6f6';
      ctx.strokeStyle = '#0277bd';
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 27: {
      // Four-leaf Clover
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.12);
      ctx.quadraticCurveTo(r * 0.06, r * 0.6, -r * 0.16, r * 0.84);
      ctx.stroke();

      ctx.fillStyle = '#43a047';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = Math.max(1.1, r * 0.06);
      for (const [lx, ly] of [[0, -0.34], [0, 0.34], [-0.34, 0], [0.34, 0]]) {
        ctx.beginPath();
        ctx.arc(lx * r, ly * r, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#c8e6c9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 28: {
      // Sakura Blossom
      ctx.fillStyle = '#f48fb1';
      ctx.strokeStyle = '#ad1457';
      ctx.lineWidth = Math.max(1.1, r * 0.055);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.42, r * 0.24, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ffeb3b';
      ctx.strokeStyle = '#f57f17';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 29: {
      // Golden Bell
      ctx.fillStyle = '#ffca28';
      ctx.strokeStyle = '#995800';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, -r * 0.64, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, r * 0.56, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6);
      ctx.bezierCurveTo(r * 0.56, -r * 0.6, r * 0.48, r * 0.24, r * 0.72, r * 0.44);
      ctx.lineTo(-r * 0.72, r * 0.44);
      ctx.bezierCurveTo(-r * 0.48, r * 0.24, -r * 0.56, -r * 0.6, 0, -r * 0.6);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 30: {
      // Juicy Pink Peach
      const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, r * 0.1, r * 0.9);
      grad.addColorStop(0, '#ffd1dc');
      grad.addColorStop(0.55, '#ff80ab');
      grad.addColorStop(1, '#e91e63');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ad1457';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.78);
      ctx.bezierCurveTo(r * 0.9, r * 0.35, r * 0.88, -r * 0.55, 0, -r * 0.58);
      ctx.bezierCurveTo(-r * 0.88, -r * 0.55, -r * 0.9, r * 0.35, 0, r * 0.78);
      ctx.fill();
      ctx.stroke();
      // Leaf
      ctx.fillStyle = '#4caf50';
      ctx.strokeStyle = '#1b5e20';
      ctx.beginPath();
      ctx.ellipse(r * 0.26, -r * 0.64, r * 0.28, r * 0.13, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Center cleft
      ctx.strokeStyle = 'rgba(173, 20, 87, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.5);
      ctx.quadraticCurveTo(r * 0.1, r * 0.05, 0, r * 0.68);
      ctx.stroke();
      break;
    }
    case 31: {
      // Avocado Half
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, 0.04 * r, r * 0.58, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c5e1a5';
      ctx.beginPath();
      ctx.ellipse(0, 0.05 * r, r * 0.44, r * 0.64, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6d4c41';
      ctx.strokeStyle = '#3e2723';
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(-r * 0.08, r * 0.13, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 32: {
      // Sweet Corn Cob
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.08, r * 0.34, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Grid lines on kernels
      ctx.strokeStyle = 'rgba(230, 81, 0, 0.45)';
      ctx.lineWidth = Math.max(1, r * 0.04);
      for (let yy = -r * 0.5; yy <= r * 0.25; yy += r * 0.22) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.26, yy);
        ctx.lineTo(r * 0.26, yy);
        ctx.stroke();
      }
      // Green husks
      ctx.fillStyle = '#43a047';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.76);
      ctx.quadraticCurveTo(-r * 0.65, r * 0.45, -r * 0.48, -r * 0.08);
      ctx.quadraticCurveTo(-r * 0.16, r * 0.25, 0, r * 0.68);
      ctx.quadraticCurveTo(r * 0.16, r * 0.25, r * 0.48, -r * 0.08);
      ctx.quadraticCurveTo(r * 0.65, r * 0.45, 0, r * 0.76);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 33: {
      // Salmon Nigiri Sushi
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#90a4ae';
      ctx.lineWidth = strokeW;
      roundRectPath(ctx, -r * 0.64, r * 0.02, r * 1.28, r * 0.54, r * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff7043';
      ctx.strokeStyle = '#bf360c';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.06, r * 0.74, r * 0.34, 0, Math.PI, 0);
      ctx.quadraticCurveTo(0, r * 0.18, -r * 0.74, -r * 0.06);
      ctx.fill();
      ctx.stroke();
      // White fat stripes & nori band
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      for (const sx of [-r * 0.34, r * 0.34]) {
        ctx.beginPath();
        ctx.moveTo(sx, -r * 0.28);
        ctx.lineTo(sx + r * 0.14, r * 0.02);
        ctx.stroke();
      }
      ctx.fillStyle = '#263238';
      ctx.fillRect(-r * 0.12, -r * 0.39, r * 0.24, r * 0.95);
      break;
    }
    case 34: {
      // Sunny-side-up Egg
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#b0bec5';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.15);
      ctx.bezierCurveTo(-r * 0.85, -r * 0.7, -r * 0.1, -r * 0.86, r * 0.35, -r * 0.62);
      ctx.bezierCurveTo(r * 0.9, -r * 0.42, r * 0.86, r * 0.42, r * 0.35, r * 0.68);
      ctx.bezierCurveTo(-r * 0.18, r * 0.9, -r * 0.82, r * 0.55, -r * 0.65, -r * 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb300';
      ctx.strokeStyle = '#e65100';
      ctx.beginPath();
      ctx.arc(0.05 * r, 0.04 * r, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(-r * 0.06, -r * 0.08, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 35: {
      // Hot Coffee Cup
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = Math.max(1.8, r * 0.1);
      ctx.beginPath();
      ctx.arc(r * 0.46, r * 0.1, r * 0.24, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = '#8d6e63';
      ctx.strokeStyle = '#4e342e';
      ctx.lineWidth = strokeW;
      roundRectPath(ctx, -r * 0.52, -r * 0.22, r * 0.96, r * 0.72, r * 0.18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d7ccc8';
      ctx.fillRect(-r * 0.66, r * 0.54, r * 1.24, r * 0.14);
      // Steam curls
      ctx.strokeStyle = '#a1887f';
      ctx.lineWidth = Math.max(1.3, r * 0.065);
      for (const sx of [-r * 0.22, r * 0.08]) {
        ctx.beginPath();
        ctx.moveTo(sx, -r * 0.32);
        ctx.quadraticCurveTo(sx - r * 0.1, -r * 0.5, sx + r * 0.06, -r * 0.68);
        ctx.stroke();
      }
      break;
    }
    case 36: {
      // Cute Pink Piglet
      ctx.fillStyle = '#f48fb1';
      ctx.strokeStyle = '#ad1457';
      ctx.lineWidth = strokeW;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * 0.22, -r * 0.45);
        ctx.lineTo(s * r * 0.62, -r * 0.78);
        ctx.lineTo(s * r * 0.66, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Snout
      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.2, r * 0.34, r * 0.23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#880e4f';
      ctx.beginPath();
      ctx.arc(-r * 0.12, r * 0.2, r * 0.06, 0, Math.PI * 2);
      ctx.arc(r * 0.12, r * 0.2, r * 0.06, 0, Math.PI * 2);
      ctx.arc(-r * 0.28, -r * 0.12, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.28, -r * 0.12, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 37: {
      // Blue Spouting Whale
      ctx.fillStyle = '#29b6f6';
      ctx.strokeStyle = '#0277bd';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.18);
      ctx.bezierCurveTo(-r * 0.75, -r * 0.48, r * 0.35, -r * 0.5, r * 0.48, r * 0.12);
      ctx.lineTo(r * 0.82, -r * 0.15);
      ctx.lineTo(r * 0.74, r * 0.25);
      ctx.quadraticCurveTo(r * 0.15, r * 0.56, -r * 0.72, r * 0.18);
      ctx.fill();
      ctx.stroke();
      // Water spout
      ctx.strokeStyle = '#4fc3f7';
      ctx.beginPath();
      ctx.moveTo(-r * 0.18, -r * 0.36);
      ctx.quadraticCurveTo(-r * 0.34, -r * 0.75, -r * 0.52, -r * 0.65);
      ctx.moveTo(-r * 0.18, -r * 0.36);
      ctx.quadraticCurveTo(0, -r * 0.78, r * 0.18, -r * 0.65);
      ctx.stroke();
      ctx.fillStyle = '#0d47a1';
      ctx.beginPath();
      ctx.arc(-r * 0.38, r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 38: {
      // Golden Goldfish
      ctx.fillStyle = '#ff9800';
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = strokeW;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(r * 0.28, 0);
      ctx.lineTo(r * 0.8, -r * 0.42);
      ctx.quadraticCurveTo(r * 0.58, 0, r * 0.8, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.fillStyle = '#ff5722';
      ctx.beginPath();
      ctx.ellipse(-r * 0.14, 0, r * 0.56, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.08, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.arc(-r * 0.44, -r * 0.08, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 39: {
      // Red Spotted Ladybug
      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#7f0000';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(0, -r * 0.44, r * 0.28, Math.PI, 0);
      ctx.fill();
      // Center seam + spots
      ctx.strokeStyle = '#263238';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(0, r * 0.68);
      ctx.stroke();
      ctx.fillStyle = '#263238';
      for (const [sx, sy] of [
        [-r * 0.28, -r * 0.06],
        [r * 0.28, -r * 0.06],
        [-r * 0.24, r * 0.3],
        [r * 0.24, r * 0.3],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 40: {
      // Turquoise & Gold Butterfly
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = '#00695c';
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#26c6da';
        ctx.beginPath();
        ctx.ellipse(s * r * 0.42, -r * 0.24, r * 0.4, r * 0.34, s * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffca28';
        ctx.beginPath();
        ctx.ellipse(s * r * 0.32, r * 0.3, r * 0.3, r * 0.26, -s * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#37474f';
      roundRectPath(ctx, -r * 0.09, -r * 0.42, r * 0.18, r * 0.88, r * 0.09);
      ctx.fill();
      break;
    }
    case 41: {
      // Green Little Turtle
      ctx.fillStyle = '#8bc34a';
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = strokeW;
      // Head & Legs
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const [lx, ly] of [
        [-r * 0.46, -r * 0.28],
        [r * 0.46, -r * 0.28],
        [-r * 0.44, r * 0.36],
        [r * 0.44, r * 0.36],
      ]) {
        ctx.beginPath();
        ctx.arc(lx, ly, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Shell
      ctx.fillStyle = '#2e7d32';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.04, r * 0.48, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#aed581';
      ctx.beginPath();
      ctx.arc(0, r * 0.04, r * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 42: {
      // Festive Red Lantern
      ctx.strokeStyle = '#fbc02d';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.82);
      ctx.lineTo(0, -r * 0.56);
      ctx.moveTo(0, r * 0.52);
      ctx.lineTo(0, r * 0.86);
      ctx.stroke();
      ctx.fillStyle = '#d32f2f';
      ctx.strokeStyle = '#b71c1c';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.02, r * 0.62, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffca28';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.02, r * 0.28, r * 0.51, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb300';
      ctx.fillRect(-r * 0.28, -r * 0.58, r * 0.56, r * 0.14);
      ctx.fillRect(-r * 0.28, r * 0.42, r * 0.56, r * 0.14);
      break;
    }
    case 43: {
      // Striped Umbrella
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = Math.max(1.8, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(0, r * 0.56);
      ctx.arc(-r * 0.14, r * 0.56, r * 0.14, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#29b6f6';
      ctx.strokeStyle = '#0277bd';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, r * 0.06, r * 0.72, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffca28';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.66);
      ctx.lineTo(-r * 0.26, r * 0.06);
      ctx.lineTo(r * 0.26, r * 0.06);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 44: {
      // Double Eighth Music Note
      ctx.fillStyle = '#7e57c2';
      ctx.strokeStyle = '#4527a0';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.18, -r * 0.52);
      ctx.lineTo(r * 0.5, -r * 0.66);
      ctx.lineTo(r * 0.5, -r * 0.44);
      ctx.lineTo(-r * 0.18, -r * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = Math.max(2.2, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, -r * 0.42);
      ctx.lineTo(-r * 0.14, r * 0.42);
      ctx.moveTo(r * 0.44, -r * 0.56);
      ctx.lineTo(r * 0.44, r * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, r * 0.46, r * 0.24, r * 0.17, -0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.26, r * 0.32, r * 0.24, r * 0.17, -0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 45: {
      // Classic Soccer Ball
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#263238';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const px = Math.cos(ang) * r * 0.26;
        const py = Math.sin(ang) * r * 0.26;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.24, Math.sin(ang) * r * 0.24);
        ctx.lineTo(Math.cos(ang) * r * 0.68, Math.sin(ang) * r * 0.68);
        ctx.stroke();
      }
      break;
    }
    case 46: {
      // Golden Trophy Cup
      ctx.strokeStyle = '#bf8000';
      ctx.lineWidth = Math.max(1.8, r * 0.1);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * r * 0.45, -r * 0.24, r * 0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#996000';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.62);
      ctx.lineTo(r * 0.46, -r * 0.62);
      ctx.quadraticCurveTo(r * 0.42, r * 0.18, 0, r * 0.24);
      ctx.quadraticCurveTo(-r * 0.42, r * 0.18, -r * 0.46, -r * 0.62);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-r * 0.1, r * 0.22, r * 0.2, r * 0.34);
      ctx.fillStyle = '#8d6e63';
      roundRectPath(ctx, -r * 0.36, r * 0.52, r * 0.72, r * 0.2, r * 0.06);
      ctx.fill();
      break;
    }
    case 47:
    default: {
      // Cheerful Snowman
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#607d8b';
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.arc(0, r * 0.34, r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Red scarf
      ctx.fillStyle = '#e53935';
      roundRectPath(ctx, -r * 0.3, r * 0.04, r * 0.6, r * 0.14, r * 0.06);
      ctx.fill();
      // Top hat
      ctx.fillStyle = '#263238';
      ctx.fillRect(-r * 0.32, -r * 0.48, r * 0.64, r * 0.09);
      ctx.fillRect(-r * 0.2, -r * 0.78, r * 0.4, r * 0.32);
      // Carrot nose + eyes
      ctx.fillStyle = '#ff7043';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.2);
      ctx.lineTo(r * 0.22, -r * 0.14);
      ctx.lineTo(0, -r * 0.1);
      ctx.fill();
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(-r * 0.11, -r * 0.28, r * 0.045, 0, Math.PI * 2);
      ctx.arc(r * 0.11, -r * 0.28, r * 0.045, 0, Math.PI * 2);
      ctx.fill();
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
  if (theme === 'mahjong' || kind >= MJ_OFFSET) {
    const mjKind = kind >= MJ_OFFSET ? kind - MJ_OFFSET : kind;
    drawMahjongTile(ctx, x, y, w, h, mjKind, selected, dimmed);
    return;
  }

  ctx.save();
  const radius = Math.max(5, Math.min(11, w * 0.18));
  const lip = Math.max(3.5, h * 0.1);

  // Soft elevation drop shadow
  roundRectPath(ctx, x + 1.5, y + 3, w, h, radius);
  ctx.fillStyle = selected ? 'rgba(255, 213, 79, 0.45)' : 'rgba(0, 0, 0, 0.36)';
  ctx.fill();

  // Warm honey-wood 3D bottom lip
  roundRectPath(ctx, x, y, w, h, radius);
  const lipGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (selected) {
    lipGrad.addColorStop(0, '#ffdf6b');
    lipGrad.addColorStop(1, '#c4890d');
  } else {
    lipGrad.addColorStop(0, '#c89f68');
    lipGrad.addColorStop(1, '#8d6a3c');
  }
  ctx.fillStyle = lipGrad;
  ctx.fill();

  // Ceramic-ivory face with balanced sheen
  const faceH = Math.max(10, h - lip);
  const grad = ctx.createLinearGradient(x, y, x, y + faceH);
  if (selected) {
    grad.addColorStop(0, '#fffef0');
    grad.addColorStop(1, '#ffe680');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#f4ecdc');
  }
  roundRectPath(ctx, x + 0.9, y + 0.9, Math.max(4, w - 1.8), Math.max(4, faceH - 0.9), Math.max(4, radius - 1));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = selected ? '#f59f00' : '#c9b185';
  ctx.lineWidth = selected ? 2.2 : 1.15;
  ctx.stroke();

  // Subtle top glossy highlight band
  if (w >= 22 && faceH >= 22) {
    ctx.save();
    roundRectPath(ctx, x + 2, y + 2, Math.max(4, w - 4), Math.max(4, faceH * 0.36), Math.max(3, radius - 2));
    const gloss = ctx.createLinearGradient(x, y + 2, x, y + 2 + faceH * 0.36);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fill();
    ctx.restore();
  }

  // Harmonious circular pastel medallion behind the icon so every motif pops clearly
  const cx = x + w / 2;
  const cy = y + faceH * 0.51;
  const medR = Math.min(w * 0.41, faceH * 0.41);
  ctx.fillStyle = ICON_HALO_TINTS[((kind % 48) + 48) % 48];
  ctx.beginPath();
  ctx.arc(cx, cy, medR, 0, Math.PI * 2);
  ctx.fill();

  // Generous icon radius for instant visual recognition
  const iconR = Math.min(w * 0.42, faceH * 0.43);
  drawPatternVector(ctx, kind, cx, cy, iconR);

  // Clean cool slate veil for covered lower-layer tiles
  if (dimmed) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = 'rgba(10, 22, 18, 0.54)';
    ctx.fill();
  }
  ctx.restore();
}
