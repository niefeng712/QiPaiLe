import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface ViewportMetrics {
  w: number;
  h: number;
  vw: number;
  vh: number;
  scale: number;
}

export function computeVirtualViewport(
  w: number,
  h: number,
  minW = 0,
  minH = 0,
): ViewportMetrics {
  const cw = Math.max(1, w);
  const ch = Math.max(1, h);
  const sx = minW > 0 ? cw / minW : 1;
  const sy = minH > 0 ? ch / minH : 1;
  const scale = Math.min(1, sx, sy);
  return {
    w: cw,
    h: ch,
    vw: cw / scale,
    vh: ch / scale,
    scale,
  };
}

export function useScaledHiDpiCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, nowMs: number) => boolean | void,
  deps: unknown[],
  minSize: { minW?: number; minH?: number } = {},
) {
  const minW = minSize.minW ?? 0;
  const minH = minSize.minH ?? 0;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const scaleRef = useRef(1);
  const [viewport, setViewport] = useState<ViewportMetrics>({
    w: minW || 1200,
    h: minH || 720,
    vw: minW || 1200,
    vh: minH || 720,
    scale: 1,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let cancelled = false;

    const render = () => {
      if (cancelled) return;
      const rect = canvas.getBoundingClientRect();
      const vp = computeVirtualViewport(rect.width, rect.height, minW, minH);
      scaleRef.current = vp.scale;
      setViewport((prev) =>
        Math.abs(prev.w - vp.w) < 0.5 &&
        Math.abs(prev.h - vp.h) < 0.5 &&
        Math.abs(prev.scale - vp.scale) < 0.001
          ? prev
          : vp,
      );
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const targetW = Math.max(1, Math.round(vp.w * dpr));
      const targetH = Math.max(1, Math.round(vp.h * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr * vp.scale, 0, 0, dpr * vp.scale, 0, 0);
      ctx.clearRect(0, 0, vp.vw, vp.vh);
      const keepAnimating = drawRef.current(ctx, vp.vw, vp.vh, performance.now());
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
    rafId = requestAnimationFrame(render);

    return () => {
      cancelled = true;
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, minW, minH]);

  const toPoint = useCallback(
    (e: { clientX: number; clientY: number; currentTarget: EventTarget & Element }) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const s = scaleRef.current || 1;
      return {
        x: (e.clientX - rect.left) / s,
        y: (e.clientY - rect.top) / s,
      };
    },
    [],
  );

  return { canvasRef, viewport, scaleRef, toPoint };
}

export const ScaledOverlay: React.FC<{
  viewport: ViewportMetrics;
  children: React.ReactNode;
  className?: string;
}> = ({ viewport, children, className = '' }) =>
  React.createElement(
    'div',
    {
      className: `pointer-events-none absolute top-0 left-0 z-10 overflow-hidden ${className}`,
      style:
        viewport.scale < 0.999
          ? {
              width: `${viewport.vw}px`,
              height: `${viewport.vh}px`,
              transform: `scale(${viewport.scale})`,
              transformOrigin: 'top left',
            }
          : {
              inset: 0,
            },
    },
    children,
  );

export function useHiDpiCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, nowMs: number) => boolean | void,
  deps: unknown[],
) {
  const { canvasRef } = useScaledHiDpiCanvas(draw, deps);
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
