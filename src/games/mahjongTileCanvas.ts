import { roundRectPath } from './pokerCardCanvas';

const WAN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WIND_CHARS = ['東', '南', '西', '北'];

const JADE = '#157a3f';
const JADE_LIGHT = '#2eb366';
const CRIMSON = '#c62828';
const CRIMSON_LIGHT = '#ef5350';
const NAVY = '#183a6e';
const NAVY_LIGHT = '#3969b2';
const GOLD = '#d49a1a';

function drawBambooStalk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  thick: number,
  color: string,
  angle = 0,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (angle !== 0) ctx.rotate(angle);

  const hw = thick * 0.5;
  const hh = len * 0.5;

  // Main green/red bamboo body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.75, -hh);
  ctx.lineTo(hw * 0.75, -hh);
  ctx.quadraticCurveTo(hw * 1.25, -hh + thick * 0.45, hw * 0.62, -hh + thick * 0.9);
  ctx.lineTo(hw * 0.62, -thick * 0.25);
  ctx.quadraticCurveTo(hw * 1.22, 0, hw * 0.62, thick * 0.25);
  ctx.lineTo(hw * 0.62, hh - thick * 0.9);
  ctx.quadraticCurveTo(hw * 1.25, hh - thick * 0.45, hw * 0.75, hh);
  ctx.lineTo(-hw * 0.75, hh);
  ctx.quadraticCurveTo(-hw * 1.25, hh - thick * 0.45, -hw * 0.62, hh - thick * 0.9);
  ctx.lineTo(-hw * 0.62, thick * 0.25);
  ctx.quadraticCurveTo(-hw * 1.22, 0, -hw * 0.62, -thick * 0.25);
  ctx.lineTo(-hw * 0.62, -hh + thick * 0.9);
  ctx.quadraticCurveTo(-hw * 1.25, -hh + thick * 0.45, -hw * 0.75, -hh);
  ctx.closePath();
  ctx.fill();

  // Inner highlight ridge
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = Math.max(0.8, thick * 0.22);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.12, -hh * 0.68);
  ctx.lineTo(-hw * 0.12, -thick * 0.38);
  ctx.moveTo(-hw * 0.12, thick * 0.38);
  ctx.lineTo(-hw * 0.12, hh * 0.68);
  ctx.stroke();

  // Middle joint band
  ctx.strokeStyle = '#fbf6e9';
  ctx.lineWidth = Math.max(0.8, thick * 0.2);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.85, 0);
  ctx.lineTo(hw * 0.85, 0);
  ctx.stroke();

  ctx.restore();
}

function drawBirdOneBamboo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  const s = Math.min(w, h) * 0.38;
  ctx.save();
  ctx.translate(cx, cy);

  // Perch branch
  ctx.strokeStyle = JADE;
  ctx.lineWidth = Math.max(1.5, s * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, s * 0.74);
  ctx.lineTo(s * 0.75, s * 0.56);
  ctx.stroke();

  // Tail feathers (green + red + gold fan)
  const tailCols = [JADE, CRIMSON, JADE_LIGHT];
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(s * 0.18, s * 0.36);
    ctx.rotate(-0.35 + i * 0.32);
    ctx.fillStyle = tailCols[i];
    ctx.beginPath();
    ctx.ellipse(s * 0.26, s * 0.42, s * 0.12, s * 0.42, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Body (emerald & crimson breast)
  ctx.fillStyle = JADE;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.12, s * 0.38, s * 0.52, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Crimson breast patch
  ctx.fillStyle = CRIMSON;
  ctx.beginPath();
  ctx.ellipse(-s * 0.12, s * 0.08, s * 0.2, s * 0.32, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Wing feather arcs
  ctx.fillStyle = JADE_LIGHT;
  ctx.beginPath();
  ctx.ellipse(s * 0.16, s * 0.05, s * 0.24, s * 0.38, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbf6e9';
  ctx.lineWidth = Math.max(0.8, s * 0.06);
  ctx.stroke();

  // Head + crown crest
  ctx.fillStyle = JADE;
  ctx.beginPath();
  ctx.arc(-s * 0.16, -s * 0.48, s * 0.26, 0, Math.PI * 2);
  ctx.fill();

  // Crest plumes
  ctx.strokeStyle = CRIMSON;
  ctx.lineWidth = Math.max(1.2, s * 0.1);
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.7);
  ctx.quadraticCurveTo(s * 0.08, -s * 0.96, s * 0.26, -s * 0.85);
  ctx.moveTo(-s * 0.18, -s * 0.68);
  ctx.quadraticCurveTo(-s * 0.05, -s * 0.92, s * 0.1, -s * 0.95);
  ctx.stroke();

  // Gold beak
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(-s * 0.38, -s * 0.52);
  ctx.lineTo(-s * 0.68, -s * 0.42);
  ctx.lineTo(-s * 0.38, -s * 0.34);
  ctx.closePath();
  ctx.fill();

  // Crisp eye
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-s * 0.24, -s * 0.5, Math.max(1.5, s * 0.09), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(-s * 0.25, -s * 0.5, Math.max(0.9, s * 0.045), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDotPin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  outerColor: string,
  innerColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = outerColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = '#fbf6e9';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.54, 0, Math.PI * 2);
  ctx.fillStyle = innerColor;
  ctx.fill();

  // Decorative cross petal / center glint
  if (r >= 4.5) {
    ctx.strokeStyle = '#fbf6e9';
    ctx.lineWidth = Math.max(0.8, r * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOnePinMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save();
  // Outer deep navy rim
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = NAVY;
  ctx.fill();

  // Ivory ring
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
  ctx.fillStyle = '#fbf6e9';
  ctx.fill();

  // Jade ring
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
  ctx.fillStyle = JADE;
  ctx.fill();

  // 8 scalloped flower petals around center
  const petals = 8;
  for (let i = 0; i < petals; i++) {
    const a = (Math.PI * 2 * i) / petals;
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(a) * r * 0.44,
      cy + Math.sin(a) * r * 0.44,
      r * 0.17,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = '#fbf6e9';
    ctx.fill();
  }

  // Crimson blossom center
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = CRIMSON;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = '#fff5d6';
  ctx.fill();
  ctx.restore();
}

function drawSuitWan(
  ctx: CanvasRenderingContext2D,
  numIdx: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const cx = x + w / 2;
  const charSize = Math.max(9, Math.round(Math.min(w * 0.5, h * 0.34)));
  const wanSize = Math.max(9, Math.round(Math.min(w * 0.52, h * 0.36)));

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Upper traditional Chinese numeral (一..九)
  ctx.fillStyle = '#182433';
  ctx.font = `900 ${charSize}px "STKaiti", "KaiTi", "PingFang SC", "Microsoft YaHei", serif`;
  ctx.fillText(WAN_NUMS[numIdx], cx, y + h * 0.31);

  // Lower crimson 萬 character
  ctx.fillStyle = CRIMSON;
  ctx.font = `900 ${wanSize}px "STKaiti", "KaiTi", "PingFang SC", "Microsoft YaHei", serif`;
  ctx.fillText('萬', cx, y + h * 0.71);
  ctx.restore();
}

function drawSuitTiao(
  ctx: CanvasRenderingContext2D,
  count: number, // 1..9
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (count === 1) {
    drawBirdOneBamboo(ctx, cx, cy, w, h);
    return;
  }

  const areaW = w * 0.68;
  const areaH = h * 0.74;
  const thick = Math.max(2.4, Math.min(w * 0.14, 7.5));

  const put = (nx: number, ny: number, lenRatio: number, col = JADE, ang = 0) => {
    drawBambooStalk(
      ctx,
      cx + nx * (areaW * 0.5),
      cy + ny * (areaH * 0.5),
      areaH * lenRatio,
      thick,
      col,
      ang,
    );
  };

  switch (count) {
    case 2:
      put(0, -0.52, 0.42, JADE);
      put(0, 0.52, 0.42, JADE);
      break;
    case 3:
      put(0, -0.52, 0.4, JADE);
      put(-0.48, 0.52, 0.4, JADE);
      put(0.48, 0.52, 0.4, JADE);
      break;
    case 4:
      put(-0.48, -0.52, 0.4, JADE);
      put(0.48, -0.52, 0.4, JADE);
      put(-0.48, 0.52, 0.4, JADE);
      put(0.48, 0.52, 0.4, JADE);
      break;
    case 5:
      put(-0.58, -0.52, 0.38, JADE);
      put(0.58, -0.52, 0.38, JADE);
      put(0, 0, 0.38, CRIMSON);
      put(-0.58, 0.52, 0.38, JADE);
      put(0.58, 0.52, 0.38, JADE);
      break;
    case 6:
      for (const nx of [-0.58, 0, 0.58]) {
        put(nx, -0.5, 0.4, JADE);
        put(nx, 0.5, 0.4, JADE);
      }
      break;
    case 7:
      put(0, -0.68, 0.28, CRIMSON);
      for (const nx of [-0.58, 0, 0.58]) {
        put(nx, 0, 0.28, JADE);
        put(nx, 0.68, 0.28, JADE);
      }
      break;
    case 8:
      // Classic 8-bamboo W/M symmetric formation
      put(-0.72, -0.52, 0.38, JADE);
      put(-0.26, -0.52, 0.36, JADE, 0.34);
      put(0.26, -0.52, 0.36, JADE, -0.34);
      put(0.72, -0.52, 0.38, JADE);
      put(-0.72, 0.52, 0.38, JADE);
      put(-0.26, 0.52, 0.36, JADE, -0.34);
      put(0.26, 0.52, 0.36, JADE, 0.34);
      put(0.72, 0.52, 0.38, JADE);
      break;
    case 9:
      for (const ny of [-0.68, 0, 0.68]) {
        put(-0.58, ny, 0.28, JADE);
        put(0, ny, 0.28, CRIMSON);
        put(0.58, ny, 0.28, JADE);
      }
      break;
  }
}

function drawSuitTong(
  ctx: CanvasRenderingContext2D,
  count: number, // 1..9
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (count === 1) {
    drawOnePinMedallion(ctx, cx, cy, Math.min(w * 0.36, h * 0.27));
    return;
  }

  const areaW = w * 0.66;
  const areaH = h * 0.72;
  const dot = (
    nx: number,
    ny: number,
    r: number,
    outerCol: string,
    innerCol: string,
  ) => {
    drawDotPin(
      ctx,
      cx + nx * (areaW * 0.5),
      cy + ny * (areaH * 0.5),
      r,
      outerCol,
      innerCol,
    );
  };

  if (count === 2) {
    const r = Math.min(w * 0.22, h * 0.16);
    dot(0, -0.5, r, JADE, JADE_LIGHT);
    dot(0, 0.5, r, NAVY, NAVY_LIGHT);
  } else if (count === 3) {
    const r = Math.min(w * 0.175, h * 0.13);
    dot(-0.56, -0.58, r, JADE, JADE_LIGHT);
    dot(0, 0, r, CRIMSON, CRIMSON_LIGHT);
    dot(0.56, 0.58, r, NAVY, NAVY_LIGHT);
  } else if (count === 4) {
    const r = Math.min(w * 0.18, h * 0.135);
    dot(-0.5, -0.5, r, NAVY, NAVY_LIGHT);
    dot(0.5, -0.5, r, JADE, JADE_LIGHT);
    dot(-0.5, 0.5, r, JADE, JADE_LIGHT);
    dot(0.5, 0.5, r, NAVY, NAVY_LIGHT);
  } else if (count === 5) {
    const r = Math.min(w * 0.165, h * 0.12);
    dot(-0.56, -0.56, r, NAVY, NAVY_LIGHT);
    dot(0.56, -0.56, r, JADE, JADE_LIGHT);
    dot(0, 0, r, CRIMSON, CRIMSON_LIGHT);
    dot(-0.56, 0.56, r, JADE, JADE_LIGHT);
    dot(0.56, 0.56, r, NAVY, NAVY_LIGHT);
  } else if (count === 6) {
    const r = Math.min(w * 0.16, h * 0.115);
    dot(-0.48, -0.62, r, JADE, JADE_LIGHT);
    dot(0.48, -0.62, r, JADE, JADE_LIGHT);
    dot(-0.48, 0.12, r, CRIMSON, CRIMSON_LIGHT);
    dot(0.48, 0.12, r, CRIMSON, CRIMSON_LIGHT);
    dot(-0.48, 0.68, r, CRIMSON, CRIMSON_LIGHT);
    dot(0.48, 0.68, r, CRIMSON, CRIMSON_LIGHT);
  } else if (count === 7) {
    const r = Math.min(w * 0.145, h * 0.105);
    dot(-0.54, -0.74, r, JADE, JADE_LIGHT);
    dot(0, -0.56, r, JADE, JADE_LIGHT);
    dot(0.54, -0.38, r, JADE, JADE_LIGHT);
    dot(-0.46, 0.22, r, CRIMSON, CRIMSON_LIGHT);
    dot(0.46, 0.22, r, CRIMSON, CRIMSON_LIGHT);
    dot(-0.46, 0.72, r, CRIMSON, CRIMSON_LIGHT);
    dot(0.46, 0.72, r, CRIMSON, CRIMSON_LIGHT);
  } else if (count === 8) {
    const r = Math.min(w * 0.145, h * 0.095);
    for (const ny of [-0.72, -0.24, 0.24, 0.72]) {
      dot(-0.48, ny, r, NAVY, NAVY_LIGHT);
      dot(0.48, ny, r, NAVY, NAVY_LIGHT);
    }
  } else if (count === 9) {
    const r = Math.min(w * 0.145, h * 0.1);
    for (const nx of [-0.58, 0, 0.58]) {
      dot(nx, -0.66, r, JADE, JADE_LIGHT);
      dot(nx, 0, r, CRIMSON, CRIMSON_LIGHT);
      dot(nx, 0.66, r, NAVY, NAVY_LIGHT);
    }
  }
}

function drawFlowerTile(
  ctx: CanvasRenderingContext2D,
  idx: number, // 0..7 => 春夏秋冬 梅兰竹菊
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const cx = x + w / 2;
  const cy = y + h * 0.54;
  const r = Math.min(w, h) * 0.27;
  const isSeason = idx < 4;
  const sealChar = ['春', '夏', '秋', '冬', '梅', '兰', '竹', '菊'][idx] ?? '花';
  const badgeCol = isSeason ? CRIMSON : NAVY;

  ctx.save();
  // Corner carved traditional seal (top-left)
  if (w >= 24) {
    const bw = Math.max(10, Math.min(16, w * 0.34));
    roundRectPath(ctx, x + 3, y + 3, bw, bw, 2.5);
    ctx.fillStyle = badgeCol;
    ctx.fill();
    ctx.fillStyle = '#fff9e6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.max(8, Math.round(bw * 0.72))}px "STKaiti", "KaiTi", "PingFang SC", serif`;
    ctx.fillText(sealChar, x + 3 + bw / 2, y + 3 + bw * 0.54);
  }

  // Botanical / seasonal emblem
  if (idx === 0 || idx === 4) {
    // 春 (Peach blossom) / 梅 (Plum blossom): 5-petal pink/crimson blossom
    const petalCol = idx === 0 ? '#f06292' : CRIMSON;
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = petalCol;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
  } else if (idx === 1 || idx === 5) {
    // 夏 (Lotus) / 兰 (Orchid): layered jade & rose/violet petals
    const col = idx === 1 ? '#ec407a' : '#7e57c2';
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.translate(cx, cy + r * 0.25);
      ctx.rotate(i * 0.32);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.45, r * 0.26, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? col : '#f48fb1';
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.55, r * 0.75, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = JADE;
    ctx.fill();
  } else if (idx === 2 || idx === 7) {
    // 秋 (Maple/Amber Sun) / 菊 (Golden Chrysanthemum): 10-petal radial bloom
    const col = idx === 2 ? '#e65100' : '#f9a825';
    const inner = idx === 2 ? '#ffb300' : '#fff176';
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.56, r * 0.18, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = inner;
    ctx.fill();
  } else if (idx === 3) {
    // 冬 (Snowflake crystal)
    ctx.strokeStyle = '#1565c0';
    ctx.lineWidth = Math.max(1.6, r * 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * i) / 3;
      const dx = Math.cos(a) * r * 0.9;
      const dy = Math.sin(a) * r * 0.9;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#90caf9';
    ctx.fill();
  } else {
    // 竹 (Twin jade bamboo sprigs)
    drawBambooStalk(ctx, cx - r * 0.35, cy, r * 1.65, Math.max(2.2, r * 0.28), JADE, -0.15);
    drawBambooStalk(ctx, cx + r * 0.35, cy + r * 0.1, r * 1.4, Math.max(2.0, r * 0.25), JADE_LIGHT, 0.18);
  }
  ctx.restore();
}

export function drawMahjongTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tileType: number,
  highlight = false,
  dimmed = false,
): void {
  const rx = Math.max(3, Math.min(w * 0.14, 7));
  const depth = Math.max(2.5, h * 0.075);

  ctx.save();
  // Drop shadow
  ctx.fillStyle = highlight ? 'rgba(255, 213, 79, 0.52)' : 'rgba(0, 0, 0, 0.38)';
  roundRectPath(ctx, x + 1.2, y + depth + 2.2, w, h, rx);
  ctx.fill();

  // Jade bamboo 3D backing edge (rich multi-stop cylinder bevel)
  roundRectPath(ctx, x, y + depth, w, h, rx);
  const jadeGrad = ctx.createLinearGradient(x, y + depth, x + w, y + depth + h);
  jadeGrad.addColorStop(0, '#299459');
  jadeGrad.addColorStop(0.55, '#19643b');
  jadeGrad.addColorStop(1, '#0f4226');
  ctx.fillStyle = jadeGrad;
  ctx.fill();
  ctx.strokeStyle = '#0c361f';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Ivory tile body
  roundRectPath(ctx, x, y, w, h, rx);
  const grad = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#fdfaf1');
  grad.addColorStop(1, '#efe4cb');
  ctx.fillStyle = grad;
  ctx.fill();

  // Glossy top-left sheen
  if (w >= 20) {
    ctx.save();
    roundRectPath(ctx, x + 1, y + 1, Math.max(4, w - 2), Math.max(4, h * 0.42), Math.max(2, rx - 1));
    const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.42);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.restore();
  }

  roundRectPath(ctx, x, y, w, h, rx);
  ctx.strokeStyle = highlight ? '#ffd54f' : 'rgba(84, 72, 54, 0.78)';
  ctx.lineWidth = highlight ? Math.max(2.2, w * 0.068) : 1.1;
  ctx.stroke();

  // Subtle carved bevel line
  if (w >= 26) {
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(2, rx - 1.5));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (tileType >= 0) {
    if (tileType < 9) {
      drawSuitWan(ctx, tileType, x, y, w, h);
    } else if (tileType < 18) {
      drawSuitTiao(ctx, (tileType % 9) + 1, x, y, w, h);
    } else if (tileType < 27) {
      drawSuitTong(ctx, (tileType % 9) + 1, x, y, w, h);
    } else if (tileType === 33) {
      // 白板: double carved azure frame
      const p = w * 0.18;
      const py = h * 0.16;
      const iw = w - p * 2;
      const ih = h - py * 2;
      roundRectPath(ctx, x + p, y + py, iw, ih, 3);
      ctx.strokeStyle = NAVY;
      ctx.lineWidth = Math.max(1.8, w * 0.065);
      ctx.stroke();
      if (iw > 10 && ih > 12) {
        roundRectPath(ctx, x + p + iw * 0.14, y + py + ih * 0.14, iw * 0.72, ih * 0.72, 2);
        ctx.strokeStyle = 'rgba(24, 58, 110, 0.45)';
        ctx.lineWidth = Math.max(1, w * 0.025);
        ctx.stroke();
      }
    } else if (tileType >= 34 && tileType <= 41) {
      drawFlowerTile(ctx, tileType - 34, x, y, w, h);
    } else {
      // Winds & Dragons (東 南 西 北 中 發)
      const cx = x + w / 2;
      const cy = y + h / 2 + 1;
      let ch = WIND_CHARS[tileType - 27] ?? '';
      let col = '#182433';
      if (tileType === 31) {
        ch = '中';
        col = CRIMSON;
      } else if (tileType === 32) {
        ch = '發';
        col = JADE;
      }
      const fs = Math.max(10, Math.round(Math.min(w * 0.62, h * 0.48)));
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${fs}px "STKaiti", "KaiTi", "PingFang SC", "Microsoft YaHei", serif`;
      ctx.fillText(ch, cx, cy);
    }
  }

  if (dimmed) {
    roundRectPath(ctx, x, y, w, h, rx);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();
  }

  ctx.restore();
}

export function drawMahjongBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const rx = Math.max(3, Math.min(w * 0.14, 7));
  const depth = Math.max(2, h * 0.065);
  ctx.save();
  roundRectPath(ctx, x + 0.8, y + depth + 1.5, w, h, rx);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fill();

  roundRectPath(ctx, x, y + depth, w, h, rx);
  ctx.fillStyle = '#0f3c23';
  ctx.fill();

  roundRectPath(ctx, x, y, w, h, rx);
  const backGrad = ctx.createLinearGradient(x, y, x, y + h);
  backGrad.addColorStop(0, '#2e9158');
  backGrad.addColorStop(1, '#1c633b');
  ctx.fillStyle = backGrad;
  ctx.fill();
  ctx.strokeStyle = '#56bf7f';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  roundRectPath(ctx, x + 2.5, y + 2.5, Math.max(2, w - 5), Math.max(2, h - 5), Math.max(1.5, rx - 1.5));
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
