import React, { useEffect, useRef } from 'react';

export type WebGLSceneTheme =
  | 'hall'
  | 'room'
  | 'blackjack'
  | 'casino_green'
  | 'casino_crimson'
  | 'card_felt'
  | 'mahjong_cloth'
  | 'wood_desk'
  | 'classic_baize';

interface WebGLAmbientStageProps {
  theme: WebGLSceneTheme;
  mode?: 'backdrop' | 'overlay';
  className?: string;
}

interface Palette {
  bgDeep: [number, number, number];
  bgMid: [number, number, number];
  glow: [number, number, number];
  particleA: [number, number, number];
  particleB: [number, number, number];
  intensity: number;
}

const PALETTES: Record<WebGLSceneTheme, Palette> = {
  hall: {
    bgDeep: [0.025, 0.075, 0.165],
    bgMid: [0.085, 0.22, 0.43],
    glow: [1.0, 0.84, 0.42],
    particleA: [1.0, 0.88, 0.48],
    particleB: [0.46, 0.78, 1.0],
    intensity: 0.95,
  },
  room: {
    bgDeep: [0.025, 0.08, 0.175],
    bgMid: [0.095, 0.24, 0.46],
    glow: [1.0, 0.86, 0.46],
    particleA: [1.0, 0.9, 0.52],
    particleB: [0.5, 0.84, 1.0],
    intensity: 0.95,
  },
  blackjack: {
    bgDeep: [0.04, 0.16, 0.1],
    bgMid: [0.1, 0.35, 0.21],
    glow: [1.0, 0.85, 0.44],
    particleA: [1.0, 0.88, 0.48],
    particleB: [0.45, 0.92, 0.65],
    intensity: 0.36,
  },
  casino_green: {
    bgDeep: [0.04, 0.16, 0.1],
    bgMid: [0.1, 0.36, 0.22],
    glow: [1.0, 0.86, 0.46],
    particleA: [1.0, 0.88, 0.48],
    particleB: [0.46, 0.92, 0.66],
    intensity: 0.34,
  },
  casino_crimson: {
    bgDeep: [0.18, 0.04, 0.06],
    bgMid: [0.42, 0.09, 0.14],
    glow: [1.0, 0.8, 0.42],
    particleA: [1.0, 0.86, 0.45],
    particleB: [1.0, 0.55, 0.62],
    intensity: 0.36,
  },
  card_felt: {
    bgDeep: [0.04, 0.15, 0.09],
    bgMid: [0.11, 0.35, 0.22],
    glow: [1.0, 0.86, 0.46],
    particleA: [1.0, 0.88, 0.48],
    particleB: [0.55, 0.94, 0.68],
    intensity: 0.3,
  },
  mahjong_cloth: {
    bgDeep: [0.03, 0.16, 0.12],
    bgMid: [0.09, 0.38, 0.26],
    glow: [0.98, 0.86, 0.48],
    particleA: [1.0, 0.9, 0.52],
    particleB: [0.45, 0.95, 0.78],
    intensity: 0.32,
  },
  wood_desk: {
    bgDeep: [0.12, 0.07, 0.03],
    bgMid: [0.28, 0.16, 0.08],
    glow: [1.0, 0.82, 0.48],
    particleA: [1.0, 0.86, 0.52],
    particleB: [0.96, 0.7, 0.42],
    intensity: 0.3,
  },
  classic_baize: {
    bgDeep: [0.02, 0.14, 0.08],
    bgMid: [0.07, 0.32, 0.18],
    glow: [0.85, 0.96, 0.75],
    particleA: [0.96, 0.95, 0.65],
    particleB: [0.56, 0.92, 0.72],
    intensity: 0.2,
  },
};

const BG_VERT = `#version 300 es
precision mediump float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BG_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform float uModeOverlay;
uniform vec2 uRes;
uniform vec3 uBgDeep;
uniform vec3 uBgMid;
uniform vec3 uGlow;
uniform float uIntensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 aspect = vec2(uRes.x / max(1.0, uRes.y), 1.0);
  vec2 p = (vUv - vec2(0.5, 0.42)) * aspect;
  float dist = length(p);

  // Volumetric chandelier light cone + subtle silk caustic ripples
  float n1 = noise(vUv * 3.4 + vec2(uTime * 0.035, -uTime * 0.02));
  float n2 = noise(vUv * 6.8 - vec2(uTime * 0.025, uTime * 0.03));
  float caustic = (n1 * 0.6 + n2 * 0.4);

  float centerCone = exp(-dist * dist * 2.25);
  float topLamp = exp(-length((vUv - vec2(0.5, 0.92)) * aspect) * 2.4);
  float rimSheen = smoothstep(0.32, 0.88, dist) * 0.35;

  if (uModeOverlay > 0.5) {
    // Transparent additive parlor light veil over active game table
    float lightAlpha = (centerCone * 0.14 + topLamp * 0.12 + caustic * centerCone * 0.07) * uIntensity;
    float edgeVignette = smoothstep(0.45, 0.98, dist) * 0.14;
    vec3 col = uGlow * lightAlpha + uBgMid * (caustic * 0.04 * uIntensity);
    fragColor = vec4(col, clamp(lightAlpha + edgeVignette * 0.25, 0.0, 0.28));
  } else {
    // Rich deep parlor backdrop behind lobby & room
    float radial = smoothstep(1.05, 0.05, dist);
    vec3 baseCol = mix(uBgDeep, uBgMid, radial * 0.78 + caustic * 0.16);
    baseCol += uGlow * (centerCone * 0.11 + topLamp * 0.14 + caustic * centerCone * 0.06) * uIntensity;
    baseCol -= vec3(rimSheen * 0.08);
    fragColor = vec4(baseCol, 1.0);
  }
}`;

const PARTICLE_VERT = `#version 300 es
precision mediump float;
layout(location = 0) in vec3 aSeed; // x in -1..1, y in -1..1, phase 0..6.28
layout(location = 1) in float aScale;

uniform float uTime;
uniform float uAspect;
uniform float uPointBase;

out float vAlpha;
out float vMix;

void main() {
  float t = uTime * (0.045 + aScale * 0.025) + aSeed.z;
  float x = aSeed.x + sin(t * 1.15 + aSeed.y * 2.5) * 0.09;
  float y = mod(aSeed.y + uTime * (0.022 + aScale * 0.014) + 1.15, 2.3) - 1.15;
  float z = 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 0.9 + aSeed.x * 3.1));

  // Perspective projection
  float invZ = 1.0 / (0.65 + z * 0.85);
  gl_Position = vec4((x * invZ) / max(0.8, sqrt(uAspect)), y * invZ, 0.0, 1.0);
  gl_PointSize = clamp(uPointBase * (0.55 + aScale * 1.15) * invZ, 2.0, 14.0);

  float edgeFade = smoothstep(-1.05, -0.55, y) * smoothstep(1.05, 0.55, y);
  float twinkle = 0.45 + 0.55 * sin(uTime * 1.4 + aSeed.z * 2.0);
  vAlpha = edgeFade * twinkle * (0.28 + 0.52 * (1.0 - z * 0.45));
  vMix = fract(aSeed.z * 0.3183);
}`;

const PARTICLE_FRAG = `#version 300 es
precision mediump float;
in float vAlpha;
in float vMix;
out vec4 fragColor;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uAlphaScale;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float soft = exp(-r * r * 3.2);
  vec3 col = mix(uColorA, uColorB, vMix);
  fragColor = vec4(col * soft, soft * vAlpha * uAlphaScale);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export const WebGLAmbientStage: React.FC<WebGLAmbientStageProps> = ({
  theme,
  mode = 'backdrop',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<WebGLSceneTheme>(theme);
  const modeRef = useRef<'backdrop' | 'overlay'>(mode);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      premultipliedAlpha: false,
    });
    if (!gl) return;

    let bgProg: WebGLProgram | null = null;
    let ptProg: WebGLProgram | null = null;
    let quadVao: WebGLVertexArrayObject | null = null;
    let quadBuf: WebGLBuffer | null = null;
    let ptVao: WebGLVertexArrayObject | null = null;
    let ptSeedBuf: WebGLBuffer | null = null;
    let ptScaleBuf: WebGLBuffer | null = null;
    let rafId: number | null = null;
    let lost = false;

    const PARTICLE_COUNT = 44;

    const initResources = () => {
      bgProg = linkProgram(gl, BG_VERT, BG_FRAG);
      ptProg = linkProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
      if (!bgProg || !ptProg) return false;

      quadVao = gl.createVertexArray();
      quadBuf = gl.createBuffer();
      gl.bindVertexArray(quadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const seeds = new Float32Array(PARTICLE_COUNT * 3);
      const scales = new Float32Array(PARTICLE_COUNT);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Deterministic pseudo-random spread
        const s1 = Math.sin(i * 12.9898 + 1.2) * 43758.5453;
        const s2 = Math.sin(i * 78.233 + 3.4) * 43758.5453;
        const s3 = Math.sin(i * 45.164 + 5.6) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const r2 = s2 - Math.floor(s2);
        const r3 = s3 - Math.floor(s3);
        seeds[i * 3] = r1 * 2.1 - 1.05;
        seeds[i * 3 + 1] = r2 * 2.1 - 1.05;
        seeds[i * 3 + 2] = r3 * Math.PI * 2;
        scales[i] = 0.25 + (i % 7) * 0.12;
      }

      ptVao = gl.createVertexArray();
      ptSeedBuf = gl.createBuffer();
      ptScaleBuf = gl.createBuffer();
      gl.bindVertexArray(ptVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, ptSeedBuf);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, ptScaleBuf);
      gl.bufferData(gl.ARRAY_BUFFER, scales, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);

      gl.bindVertexArray(null);
      return true;
    };

    const cleanup = () => {
      if (bgProg) gl.deleteProgram(bgProg);
      if (ptProg) gl.deleteProgram(ptProg);
      if (quadVao) gl.deleteVertexArray(quadVao);
      if (quadBuf) gl.deleteBuffer(quadBuf);
      if (ptVao) gl.deleteVertexArray(ptVao);
      if (ptSeedBuf) gl.deleteBuffer(ptSeedBuf);
      if (ptScaleBuf) gl.deleteBuffer(ptScaleBuf);
      bgProg = null;
      ptProg = null;
      quadVao = null;
      quadBuf = null;
      ptVao = null;
      ptSeedBuf = null;
      ptScaleBuf = null;
    };

    if (!initResources()) {
      cleanup();
      return;
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      // Capped DPR for sharp, fast ambient GL rendering
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const startMs = performance.now();
    let lastDraw = 0;

    const renderFrame = (now: number) => {
      if (lost || !bgProg || !ptProg) return;
      // Smooth 30fps cap for ambient background/overlay to leave 100% GPU headroom for 2D game action
      if (!reduceMotion && now - lastDraw < 32) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      lastDraw = now;

      const t = reduceMotion ? 1.5 : (now - startMs) / 1000;
      const pal = PALETTES[themeRef.current] ?? PALETTES.hall;
      const isOverlay = modeRef.current === 'overlay';

      gl.clearColor(0, 0, 0, isOverlay ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);

      // 1) Volumetric parlor spotlight / ambient gradient pass
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(bgProg);
      gl.bindVertexArray(quadVao);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uTime'), t);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uModeOverlay'), isOverlay ? 1.0 : 0.0);
      gl.uniform2f(gl.getUniformLocation(bgProg, 'uRes'), canvas.width, canvas.height);
      gl.uniform3fv(gl.getUniformLocation(bgProg, 'uBgDeep'), pal.bgDeep);
      gl.uniform3fv(gl.getUniformLocation(bgProg, 'uBgMid'), pal.bgMid);
      gl.uniform3fv(gl.getUniformLocation(bgProg, 'uGlow'), pal.glow);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uIntensity'), pal.intensity);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2) 3D perspective drifting parlor dust motes
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(ptProg);
      gl.bindVertexArray(ptVao);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uTime'), t);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uAspect'), canvas.width / Math.max(1, canvas.height));
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uPointBase'), Math.max(4, Math.min(10, canvas.height * 0.011)));
      gl.uniform3fv(gl.getUniformLocation(ptProg, 'uColorA'), pal.particleA);
      gl.uniform3fv(gl.getUniformLocation(ptProg, 'uColorB'), pal.particleB);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uAlphaScale'), isOverlay ? 0.36 : 0.72);
      gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);

      gl.bindVertexArray(null);

      if (!reduceMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const onContextRestored = () => {
      lost = false;
      cleanup();
      if (initResources()) {
        resize();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      cleanup();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block ${className}`}
    />
  );
};
