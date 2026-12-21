import { useEffect, useRef, useCallback } from 'react';

interface WebGLFluidProps {
  className?: string;
  opacity?: number;
  speed?: number;
}

// ── 顶点着色器 ───────────────────────────────────────────────────────────
const VERT = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// ── 片元着色器 ─────────────────────────────────────────────────────────
// 基于噪声的流体：hash → 值噪声 → FBM → 有机缓慢流动
const FRAG = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_hover;       // 0–1 悬停强度
uniform float u_opacity;
uniform float u_speed;

// ── Hash：逐格伪随机 ──
vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)),
           dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

// ── 梯度噪声 + 平滑插值 ──
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);  // smoothstep

  return mix(mix(dot(hash(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
                 dot(hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
                 dot(hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
}

// ── FBM：分层噪声营造有机流动 ──
float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;
  // 5 个倍频程 —— 细节足够且不给 GPU 增加负担
  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p * frequency);
    frequency *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / u_resolution.y;

  // 归一化坐标（已按宽高比校正）
  vec2 p = uv;
  p.x *= aspect;

  float t = u_time * u_speed;

  // 域扭曲：让 UV 经过 FBM 偏移，产生流体形变
  float n1 = fbm(p * 2.0 + vec2(t * 0.17, t * 0.09));
  float n2 = fbm(p * 2.4 + vec2(-t * 0.12, t * 0.14) + n1 * 1.6);

  // 第三层扭曲 —— 细微的有机卷曲
  float n3 = fbm(p * 1.8 + vec2(t * 0.08, -t * 0.06) + n2 * 1.2);

  // 将噪声映射为柔和的冷色调（蓝 / 紫）
  float v = n3 * 0.5 + 0.5;  // 重映射到 0–1

  // 蓝 → 紫渐变，随噪声变化
  // 注：GLSL 无法读取 CSS 变量，且 index.css 中没有与 #6382FF / #A864FF 对应的
  // 主题 token（blue-500 为 #3b82f6，且无紫色阶），故此装饰性渐变保留字面色值。
  vec3 colA = vec3(0.38, 0.51, 1.0);  // 蓝色 (#6382FF)
  vec3 colB = vec3(0.66, 0.39, 1.0);  // 紫色 (#A864FF)
  vec3 col  = mix(colA, colB, smoothstep(0.2, 0.8, v));

  // 亮度随噪声脉动
  float brightness = 0.6 + 0.4 * v;

  // 悬停激活：悬停时增强
  float hoverBoost = 1.0 + u_hover * 1.5;

  // 最终 alpha：极低，仅作环境氛围效果
  float alpha = u_opacity * hoverBoost * brightness;

  gl_FragColor = vec4(col * brightness, alpha);
}
`;

// ── 辅助函数 ─────────────────────────────────────────────────────────────────

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('WebGLFluid: 着色器编译失败', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('WebGLFluid: 程序链接失败', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }

  // 着色器已链接进程序，原始着色器对象可以释放
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

// ── 组件 ───────────────────────────────────────────────────────────────────────

export default function WebGLFluid({ className, opacity = 0.05, speed = 0.3 }: WebGLFluidProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stateRef = useRef({
    gl: null as WebGLRenderingContext | null,
    program: null as WebGLProgram | null,
    uniforms: {
      u_resolution: null as WebGLUniformLocation | null,
      u_time: null as WebGLUniformLocation | null,
      u_hover: null as WebGLUniformLocation | null,
      u_opacity: null as WebGLUniformLocation | null,
      u_speed: null as WebGLUniformLocation | null,
    },
    hoverT: 0, // 当前悬停强度 0→1
    hoverDir: 0, // +1 进入，-1 离开
    running: false,
    rafId: 0,
    startTime: 0,
    propsRef: { opacity, speed },
  });

  // 让 rAF 循环内能读到最新 props，而无需重建循环
  // 渲染期间禁止写 ref，改为在提交后的 effect 中同步
  useEffect(() => {
    stateRef.current.propsRef = { opacity, speed };
  }, [opacity, speed]);

  const resize = useCallback(() => {
    const s = stateRef.current;
    const canvas = canvasRef.current;
    const gl = s.gl;
    if (!canvas || !gl) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1); // 为性能封顶 1×
    const w = window.innerWidth;
    const h = window.innerHeight;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // ── WebGL 初始化 ──
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      // 故意不设 preserveDrawingBuffer（默认 false，性能更好）
    });
    if (!gl) {
      console.warn('WebGLFluid: 当前环境不可用 WebGL');
      return;
    }

    const program = createProgram(gl, VERT, FRAG);
    if (!program) return;

    gl.useProgram(program);

    // 全屏四边形（两个三角形）
    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    // 两个三角形覆盖整个裁剪空间
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Uniform 变量
    const uniforms = {
      u_resolution: gl.getUniformLocation(program, 'u_resolution'),
      u_time: gl.getUniformLocation(program, 'u_time'),
      u_hover: gl.getUniformLocation(program, 'u_hover'),
      u_opacity: gl.getUniformLocation(program, 'u_opacity'),
      u_speed: gl.getUniformLocation(program, 'u_speed'),
    };

    const s = stateRef.current;
    s.gl = gl;
    s.program = program;
    s.uniforms = uniforms;
    s.startTime = performance.now() / 1000;

    resize();
    window.addEventListener('resize', resize);

    // ── 渲染循环（仅在悬停或淡出期间运行）──
    const tick = () => {
      const now = performance.now() / 1000;
      const { gl: g, uniforms: u, propsRef } = s;
      if (!g) return;

      // 让 hoverT 向目标值缓动
      const target = s.hoverDir > 0 ? 1 : 0;
      s.hoverT += (target - s.hoverT) * 0.04;
      if (s.hoverT < 0.001) s.hoverT = 0;

      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);

      g.uniform2f(u.u_resolution, g.canvas.width, g.canvas.height);
      g.uniform1f(u.u_time, now - s.startTime);
      g.uniform1f(u.u_hover, s.hoverT);
      g.uniform1f(u.u_opacity, propsRef.opacity);
      g.uniform1f(u.u_speed, propsRef.speed);

      g.drawArrays(g.TRIANGLES, 0, 6);

      // hoverT > 0（进入中、完全悬停或淡出中）期间保持 rAF 存活
      if (s.hoverT > 0.001) {
        s.rafId = requestAnimationFrame(tick);
        s.running = true;
      } else {
        s.running = false;
      }
    };

    // rAF 停机（hoverT 衰减到 0）后的重启入口：再次 hover 时重新拉起循环
    const ensureRunning = () => {
      if (s.running) return;
      s.running = true;
      s.rafId = requestAnimationFrame(tick);
    };

    // ── 悬停跟踪 ──
    const onEnter = () => {
      s.hoverDir = 1;
      ensureRunning();
    };
    const onLeave = () => {
      s.hoverDir = -1;
    };

    // 挂在 window 上，无需额外的包裹 div 来捕获事件
    window.addEventListener('mouseenter', onEnter);
    window.addEventListener('mouseleave', onLeave);

    // 初始保持空闲 —— 尚未启动 rAF，首次悬停时才拉起。
    // 但先渲染一帧，准备一张基线图像。
    s.running = true;
    s.hoverT = 0;
    s.rafId = requestAnimationFrame(tick);

    // ── 清理 ──
    return () => {
      cancelAnimationFrame(s.rafId);
      s.running = false;
      window.removeEventListener('resize', resize);
      window.removeEventListener('mouseenter', onEnter);
      window.removeEventListener('mouseleave', onLeave);
      if (s.program) {
        gl.deleteProgram(s.program);
        s.program = null;
      }
    };
  }, [resize]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 0,
      }}
      aria-hidden="true"
    />
  );
}
