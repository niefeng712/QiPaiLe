import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export interface FxLayerHandle {
  celebrate: (win: boolean, text: string) => void;
  banner: (text: string) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  omega: number;
  size: number;
  color: string;
}

const COLORS = ['#ffd54f', '#ff6b6b', '#4fc3f7', '#81c784', '#ba68c8', '#ffb74d'];

function easeBack(t: number): number {
  const c = 1.7;
  const clamped = Math.max(0, Math.min(1, t)) - 1.0;
  return 1.0 + (c + 1.0) * clamped * clamped * clamped + c * clamped * clamped;
}

export const FxLayer = forwardRef<FxLayerHandle>(function FxLayer(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef<{
    mode: '' | 'win' | 'lose';
    text: string;
    startMs: number;
    dur: number;
    parts: Particle[];
    bannerText: string;
    bannerMs: number;
    lastFrameMs: number;
  }>({
    mode: '',
    text: '',
    startMs: 0,
    dur: 2.8,
    parts: [],
    bannerText: '',
    bannerMs: -10000,
    lastFrameMs: 0,
  });

  const startLoop = () => {
    if (rafRef.current !== null) return;
    stateRef.current.lastFrameMs = performance.now();

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const st = stateRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - st.lastFrameMs) / 1000));
      st.lastFrameMs = now;

      let busy = false;
      const w = window.innerWidth;
      const h = window.innerHeight;

      if (st.mode !== '') {
        const elapsed = (now - st.startMs) / 1000;
        if (elapsed > st.dur) {
          st.mode = '';
          st.parts = [];
        } else {
          busy = true;
          for (const p of st.parts) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 60 * dt;
            p.rot += p.omega * dt;
          }
        }
      }

      const bt = (now - st.bannerMs) / 1000;
      if (bt >= 0 && bt < 1.1) {
        busy = true;
      }

      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          if (st.mode !== '') {
            const elapsed = (now - st.startMs) / 1000;
            const alpha = Math.max(0, Math.min(1, Math.min(elapsed / 0.2, (st.dur - elapsed) / 0.5)));

            if (st.mode === 'lose') {
              ctx.fillStyle = `rgba(13, 20, 38, ${(0.35 * alpha).toFixed(3)})`;
              ctx.fillRect(0, 0, w, h);
            }

            for (const p of st.parts) {
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              ctx.globalAlpha = alpha;
              ctx.fillStyle = p.color;
              ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
              ctx.restore();
            }

            const sc = easeBack(elapsed / 0.45);
            const fs = Math.min(84, Math.max(44, Math.round(w * 0.065)));
            ctx.save();
            ctx.translate(w / 2, h / 2 - h * 0.08);
            ctx.scale(sc, sc);
            ctx.font = `700 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillText(st.text, 4, 4);
            ctx.fillStyle = st.mode === 'win' ? '#ffd54f' : '#cfd8dc';
            ctx.fillText(st.text, 0, 0);
            ctx.restore();
          }

          if (bt >= 0 && bt < 1.1) {
            const a = Math.max(0, Math.min(1, Math.min(bt / 0.12, (1.1 - bt) / 0.3)));
            const sc2 = easeBack(bt / 0.3);
            ctx.save();
            ctx.translate(w / 2, h * 0.42);
            ctx.scale(sc2, sc2);
            ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            ctx.fillRect(-170, -42, 340, 84);
            ctx.strokeStyle = 'rgba(255, 214, 77, 0.95)';
            ctx.lineWidth = 3;
            ctx.strokeRect(-170, -42, 340, 84);
            ctx.font = '700 40px "Microsoft YaHei", "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffe066';
            ctx.fillText(st.bannerText, 0, 2);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      if (busy) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useImperativeHandle(ref, () => ({
    celebrate: (win: boolean, text: string) => {
      const st = stateRef.current;
      st.mode = win ? 'win' : 'lose';
      st.text = text;
      st.startMs = performance.now();
      st.parts = [];
      if (win) {
        const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const h = typeof window !== 'undefined' ? window.innerHeight : 720;
        for (let i = 0; i < 110; i++) {
          st.parts.push({
            x: Math.random() * w,
            y: -Math.random() * h * 0.5 - 20,
            vx: -60 + Math.random() * 120,
            vy: 160 + Math.random() * 260,
            rot: Math.random() * Math.PI * 2,
            omega: -6 + Math.random() * 12,
            size: 6 + Math.random() * 7,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
          });
        }
      }
      startLoop();
    },
    banner: (text: string) => {
      const st = stateRef.current;
      st.bannerText = text;
      st.bannerMs = performance.now();
      startLoop();
    },
  }));

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-40"
    />
  );
});
