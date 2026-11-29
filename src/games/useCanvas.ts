import { useEffect, useRef } from 'react';

export function useHiDpiCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, nowMs: number) => boolean | void,
  deps: unknown[],
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let cancelled = false;

    const render = () => {
      if (cancelled) return;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const keepAnimating = drawRef.current(ctx, w, h, performance.now());
      ctx.restore();
      if (keepAnimating) {
        rafId = requestAnimationFrame(render);
      }
    };

    const triggerRedraw = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(render);
    };
    const observer = new ResizeObserver(triggerRedraw);
    observer.observe(canvas);
    window.addEventListener('qipaile:card-color', triggerRedraw);
    rafId = requestAnimationFrame(render);

    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('qipaile:card-color', triggerRedraw);
      cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return canvasRef;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    size?: number;
    color?: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    bold?: boolean;
    maxWidth?: number;
  } = {},
): void {
  const {
    size = 16,
    color = '#ffffff',
    align = 'left',
    baseline = 'alphabetic',
    bold = false,
    maxWidth,
  } = opts;
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.font = `${bold ? '700' : '500'} ${size}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif`;
  if (maxWidth && maxWidth > 0) {
    ctx.fillText(text, x, y, maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}
