import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { roundRectPath } from '../games/pokerCardCanvas';

export interface FxLayerHandle {
  celebrate: (win: boolean, text: string) => void;
  banner: (text: string) => void;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  omega: number;
  size: number;
  color: [number, number, number];
  hex: string;
  isCoin: boolean;
}

const PALETTE: Array<{ hex: string; rgb: [number, number, number] }> = [
  { hex: '#ffd54f', rgb: [1.0, 0.84, 0.31] },
  { hex: '#ff6b6b', rgb: [1.0, 0.42, 0.42] },
  { hex: '#4fc3f7', rgb: [0.31, 0.76, 0.97] },
  { hex: '#81c784', rgb: [0.51, 0.78, 0.52] },
  { hex: '#ffb74d', rgb: [1.0, 0.72, 0.3] },
  { hex: '#ba68c8', rgb: [0.73, 0.41, 0.78] },
];

const FX_VERT = `#version 300 es
precision mediump float;
layout(location = 0) in vec2 aPos;   // NDC -1..1
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aSize;
layout(location = 3) in float aRot;
layout(location = 4) in float aIsCoin;

out vec3 vColor;
out float vRot;
out float vIsCoin;

void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
  gl_PointSize = aSize;
  vColor = aColor;
  vRot = aRot;
  vIsCoin = aIsCoin;
}`;

const FX_FRAG = `#version 300 es
precision mediump float;
in vec3 vColor;
in float vRot;
in float vIsCoin;
out vec4 fragColor;

uniform float uAlpha;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vRot);
  float s = sin(vRot);
  vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);

  if (vIsCoin > 0.5) {
    // Tumbling 3D gold coin / medal disc
    float spinWidth = max(0.22, abs(cos(vRot * 1.4)));
    float d = length(vec2(rp.x / spinWidth, rp.y));
    if (d > 1.0) discard;
    float rim = smoothstep(0.68, 0.94, d);
    float spec = pow(max(0.0, 1.0 - length(rp - vec2(-0.25, -0.3))), 3.0);
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.85), spec * 0.65) * (1.0 - rim * 0.25);
    fragColor = vec4(col, uAlpha * (1.0 - smoothstep(0.88, 1.0, d)));
  } else {
    // Fluttering celebratory ribbon confetti
    float tumble = max(0.25, abs(sin(vRot * 1.7)));
    if (abs(rp.x) > 0.82 || abs(rp.y) > 0.42 * tumble) discard;
    float glint = 0.8 + 0.2 * cos(vRot * 2.0);
    fragColor = vec4(vColor * glint, uAlpha);
  }
}`;

function easeBack(t: number): number {
  const c = 1.7;
  const clamped = Math.max(0, Math.min(1, t)) - 1.0;
  return 1.0 + (c + 1.0) * clamped * clamped * clamped + c * clamped * clamped;
}

export const FxLayer = forwardRef<FxLayerHandle>(function FxLayer(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  const glStateRef = useRef<{
    gl: WebGL2RenderingContext | null;
    prog: WebGLProgram | null;
    vao: WebGLVertexArrayObject | null;
    vbo: WebGLBuffer | null;
    ready: boolean;
  }>({ gl: null, prog: null, vao: null, vbo: null, ready: false });

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    if (!glCanvas) return;
    const gl = glCanvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: false,
      powerPreference: 'low-power',
      premultipliedAlpha: false,
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, FX_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FX_FRAG);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 28);
    // Stride is 8 floats -> let's match 8 floats cleanly!
    gl.bindVertexArray(null);

    const stride8 = 8 * 4;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride8, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride8, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride8, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride8, 24);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride8, 28);
    gl.bindVertexArray(null);

    glStateRef.current = { gl, prog, vao, vbo, ready: true };

    return () => {
      const g = glStateRef.current;
      if (g.gl) {
        if (g.prog) g.gl.deleteProgram(g.prog);
        if (g.vao) g.gl.deleteVertexArray(g.vao);
        if (g.vbo) g.gl.deleteBuffer(g.vbo);
      }
      glStateRef.current = { gl: null, prog: null, vao: null, vbo: null, ready: false };
    };
  }, []);

  const startLoop = () => {
    if (rafRef.current !== null) return;
    stateRef.current.lastFrameMs = performance.now();

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const glCanvas = glCanvasRef.current;
      const st = stateRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - st.lastFrameMs) / 1000));
      st.lastFrameMs = now;

      let busy = false;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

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
            p.z += p.vz * dt;
            p.vy += (p.isCoin ? 240 : 120) * dt;
            p.vx *= 0.992;
            p.rot += p.omega * dt;
          }
        }
      }

      const bt = (now - st.bannerMs) / 1000;
      if (bt >= 0 && bt < 1.1) {
        busy = true;
      }

      // 1) WebGL2 3D Gold Coin & Confetti Burst Layer
      const glSt = glStateRef.current;
      if (glCanvas && glSt.ready && glSt.gl && glSt.prog && glSt.vao && glSt.vbo) {
        const gl = glSt.gl;
        const tw = Math.max(1, Math.floor(w * dpr));
        const th = Math.max(1, Math.floor(h * dpr));
        if (glCanvas.width !== tw || glCanvas.height !== th) {
          glCanvas.width = tw;
          glCanvas.height = th;
        }
        gl.viewport(0, 0, tw, th);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (st.mode === 'win' && st.parts.length > 0) {
          const elapsed = (now - st.startMs) / 1000;
          const alpha = Math.max(0, Math.min(1, Math.min(elapsed / 0.16, (st.dur - elapsed) / 0.55)));
          const data = new Float32Array(st.parts.length * 8);
          for (let i = 0; i < st.parts.length; i++) {
            const p = st.parts[i];
            const persp = 1 / Math.max(0.5, 1 + p.z * 0.4);
            const sx = w / 2 + (p.x - w / 2) * persp;
            const sy = h / 2 + (p.y - h / 2) * persp;
            const ndcX = (sx / w) * 2 - 1;
            const ndcY = 1 - (sy / h) * 2;
            const base = i * 8;
            data[base] = ndcX;
            data[base + 1] = ndcY;
            data[base + 2] = p.color[0];
            data[base + 3] = p.color[1];
            data[base + 4] = p.color[2];
            data[base + 5] = Math.min(28, p.size * dpr * persp);
            data[base + 6] = p.rot;
            data[base + 7] = p.isCoin ? 1 : 0;
          }

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(glSt.prog);
          gl.bindVertexArray(glSt.vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, glSt.vbo);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
          gl.uniform1f(gl.getUniformLocation(glSt.prog, 'uAlpha'), alpha);
          gl.drawArrays(gl.POINTS, 0, st.parts.length);
          gl.bindVertexArray(null);
        }
      }

      // 2) Crisp 2D Canvas Victory/Defeat & Kinetic Banner Layer
      if (canvas) {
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
              ctx.fillStyle = `rgba(10, 18, 34, ${(0.38 * alpha).toFixed(3)})`;
              ctx.fillRect(0, 0, w, h);
            } else if (!glSt.ready) {
              // Graceful 2D fallback if WebGL2 isn't available
              for (const p of st.parts) {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.hex;
                if (p.isCoin) {
                  ctx.beginPath();
                  ctx.arc(0, 0, p.size * 0.4, 0, Math.PI * 2);
                  ctx.fill();
                } else {
                  ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                }
                ctx.restore();
              }
            }

            const sc = easeBack(elapsed / 0.45);
            const fs = Math.min(82, Math.max(42, Math.round(w * 0.062)));
            ctx.save();
            ctx.translate(w / 2, h / 2 - h * 0.08);
            ctx.scale(sc, sc);
            ctx.globalAlpha = alpha;

            if (st.mode === 'win') {
              // Subtle golden burst halo behind title
              const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, fs * 2.8);
              halo.addColorStop(0, 'rgba(255, 213, 79, 0.34)');
              halo.addColorStop(1, 'rgba(255, 213, 79, 0)');
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(0, 0, fs * 2.8, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.font = `900 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = Math.max(4, fs * 0.09);
            ctx.strokeStyle = 'rgba(12, 18, 28, 0.85)';
            ctx.strokeText(st.text, 0, 0);

            if (st.mode === 'win') {
              const tGrad = ctx.createLinearGradient(0, -fs * 0.5, 0, fs * 0.5);
              tGrad.addColorStop(0, '#fff7cc');
              tGrad.addColorStop(0.5, '#ffd54f');
              tGrad.addColorStop(1, '#e69500');
              ctx.fillStyle = tGrad;
            } else {
              ctx.fillStyle = '#d4dde6';
            }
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

            roundRectPath(ctx, -182, -45, 364, 90, 14);
            const bGrad = ctx.createLinearGradient(0, -45, 0, 45);
            bGrad.addColorStop(0, 'rgba(18, 43, 86, 0.94)');
            bGrad.addColorStop(1, 'rgba(8, 21, 45, 0.96)');
            ctx.fillStyle = bGrad;
            ctx.fill();
            ctx.strokeStyle = '#ffd54f';
            ctx.lineWidth = 2.6;
            ctx.stroke();

            roundRectPath(ctx, -177, -40, 354, 80, 11);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.font = '800 38px "Microsoft YaHei", "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillText(st.bannerText, 0, 4);
            ctx.fillStyle = '#ffe066';
            ctx.fillText(st.bannerText, 0, 1);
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
        for (let i = 0; i < 130; i++) {
          const isCoin = i % 3 === 0;
          const pick = isCoin
            ? PALETTE[0]
            : PALETTE[Math.floor(Math.random() * PALETTE.length)];
          st.parts.push({
            x: w * (0.15 + Math.random() * 0.7),
            y: h * (0.28 + Math.random() * 0.2),
            z: -0.3 + Math.random() * 1.1,
            vx: (-1 + Math.random() * 2) * 320,
            vy: -360 + Math.random() * 180,
            vz: -0.4 + Math.random() * 0.8,
            rot: Math.random() * Math.PI * 2,
            omega: -9 + Math.random() * 18,
            size: isCoin ? 11 + Math.random() * 6 : 8 + Math.random() * 7,
            color: pick.rgb,
            hex: pick.hex,
            isCoin,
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
    <>
      <canvas
        ref={glCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-40"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-40"
      />
    </>
  );
});
