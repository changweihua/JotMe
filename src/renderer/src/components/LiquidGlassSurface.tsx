/**
 * LiquidGlassSurface —— 轻量强调层，将 CSS 玻璃拟态与小尺寸动画画布
 * 结合，实现动态光效（焦散/折射）。
 * 它**不是**像 FluidGlass.tsx 那样完整的 WebGL FBO 组件 —— 它包裹任意
 * DOM 内容，在不承担沉重 GPU 开销的前提下提供“液态玻璃”质感。
 *
 * 阶段三（L2 导航层）性能纪律：
 * - 每个挂载的 <Canvas> = 1 个 WebGL context，全局常驻实例预算 ≤2（侧栏 + 命令面板）。
 * - Page Visibility 停环：窗口隐藏时 frameloop='never'（C7），context 保留不销毁。
 * - 屏外停渲染：IntersectionObserver 离屏即卸载 Canvas，释放 context。
 * - 降级：prefers-reduced-transparency / prefers-reduced-motion 命中则不挂 caustic，
 *   frosted 层退化为不透明实心底（C6），只保留布局不保留玻璃。
 */

import { memo, useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  useDocumentVisibility,
  useIntersectionObserver,
  useMediaQuery,
  useReducedMotion,
} from '@reactuses/core';
import * as THREE from 'three';
import type { CSSProperties, ReactNode } from 'react';

/* ─── Props ──────────────────────────────────────────────────── */

export interface LiquidGlassSurfaceProps {
  /** 玻璃表面内部渲染的内容 */
  children: ReactNode;
  /** 追加的 CSS class */
  className?: string;
  /** 追加的内联样式 */
  style?: CSSProperties;
  /** 光强 0-1（默认 0.5） */
  intensity?: number;
  /** 着色颜色（默认 'rgba(180,210,255,0.08)'） */
  tintColor?: string;
  /** 是否让焦散图案动起来（默认 true） */
  animated?: boolean;
  /** 是否显示 CSS 毛玻璃背景（默认 true） */
  frosted?: boolean;
}

/* ─── 停环与降级 hooks（阶段三 C6/C7） ─────────────────────────── */

/** C6：用户开启「减少透明度」→ 退化为不透明实心 surface，关闭 backdrop 玻璃 */
function useReducedTransparency(): boolean {
  return useMediaQuery('(prefers-reduced-transparency: reduce)');
}

/** IntersectionObserver：元素离开视口时卸载 Canvas（屏外玻璃不渲染，省电近似）。
 *  尚未回调前保持 true，保证正常渲染不被误杀。 */
function useInView(ref: { current: HTMLElement | null }): boolean {
  const [inView, setInView] = useState(true);

  useIntersectionObserver(ref, (entries) => {
    // 仅观察单个根节点，取首个条目即可
    setInView(entries[0]?.isIntersecting ?? true);
  });

  return inView;
}

/* ─── 焦散着色器 ──────────────────────────────────────────────── */

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec2 uResolution;

  varying vec2 vUv;

  float caustic(vec2 uv, float t) {
    float c = 0.0;
    // 第 1 层：大波浪
    c += sin(uv.x * 3.0 + t * 0.7) * sin(uv.y * 2.5 - t * 0.5) * 0.5;
    // 第 2 层：中波浪
    c += sin(uv.x * 5.5 - t * 1.1 + 1.3) * sin(uv.y * 4.8 + t * 0.8) * 0.3;
    // 第 3 层：细节
    c += sin(uv.x * 8.2 + t * 1.5 + 2.7) * sin(uv.y * 7.1 - t * 1.2 + 0.5) * 0.2;
    return c;
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * 0.3;

    float c = caustic(uv, t);
    c = c * 0.5 + 0.5; // 重映射到 0-1

    // 柔和的白蓝色焦散色
    vec3 color = mix(
      vec3(0.95, 0.97, 1.0),
      vec3(0.85, 0.90, 1.0),
      c
    );

    // 透明度：非常克制 —— 刚好够营造微光
    float alpha = c * uIntensity * 0.15;

    gl_FragColor = vec4(color, alpha);
  }
`;

/* ─── 内部 R3F 场景 ──────────────────────────────────────────── */

function CausticPlane({ intensity }: { intensity: number }) {
  const matRef = useRef<THREE.ShaderMaterial>(null!);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: intensity },
      uResolution: { value: new THREE.Vector2(1, 1) },
    }),
    [intensity],
  );

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += delta;
    }
  });

  return (
    <mesh>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/* ─── 主组件 ──────────────────────────────────────────────────── */

export const LiquidGlassSurface = memo(function LiquidGlassSurface({
  children,
  className = '',
  style,
  intensity = 0.5,
  tintColor = 'rgba(180,210,255,0.08)',
  animated = true,
  frosted = true,
}: LiquidGlassSurfaceProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  // —— 性能门控（阶段三）——
  // 1) 屏外停渲染：IntersectionObserver 离屏即卸载 Canvas，释放 WebGL context
  const inView = useInView(rootRef);
  // 2) Page Visibility 停环：窗口隐藏时 frameloop='never'（context 保留，避免重建）
  const pageVisible = useDocumentVisibility() === 'visible';
  // 3) 降级：减少透明度 / 减少动态 → caustic 完全不挂载
  const reducedTransparency = useReducedTransparency();
  const reducedMotion = useReducedMotion();

  // Canvas 挂载意图：调用方 animated=false（面板关闭/侧栏折叠）或降级命中 → 不挂载
  const showCaustic = animated && inView && !reducedTransparency && !reducedMotion;
  // 挂载期间的停环开关：仅窗口隐藏时停
  const frameloop = pageVisible ? 'always' : 'never';

  return (
    <div ref={rootRef} className={`relative overflow-hidden ${className}`} style={style}>
      {/* 第 1 层：children（DOM 内容） */}
      <div className="relative z-[1]">{children}</div>

      {/* Layer 2: CSS 毛玻璃背景；减少透明度时退化为不透明实心底（C6 降级） */}
      {frosted && (
        <div
          className="absolute inset-0 z-0 pointer-events-none"
          style={
            reducedTransparency
              ? {
                  // 不透明实心 surface：关闭 backdrop blur，仅保留布局。
                  // 颜色取 --color-surface-elevated；集成层（命令面板/侧栏）另有
                  // @media (prefers-reduced-transparency: reduce) 实心底保证整体不透明。
                  background: 'var(--color-surface-elevated, rgb(255 255 255))',
                }
              : {
                  background: `linear-gradient(135deg, ${tintColor} 0%, transparent 40%, ${tintColor} 100%)`,
                  backdropFilter: 'blur(12px) saturate(150%)',
                  WebkitBackdropFilter: 'blur(12px) saturate(150%)',
                }
          }
        />
      )}

      {/* Layer 3: 动态 caustic 画布 —— 每实例 1 个 WebGL context。
          仅 showCaustic 时挂载；挂载期间窗口隐藏则 frameloop='never' 停环（C7）。
          保留 dpr={[0.5,1]} 与 powerPreference:'low-power' 硬约束。 */}
      {showCaustic && (
        <div
          className="absolute inset-0 z-[2] pointer-events-none"
          style={{ mixBlendMode: 'overlay' }}
        >
          <Canvas
            gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
            camera={{ position: [0, 0, 1], fov: 50 }}
            dpr={[0.5, 1]}
            frameloop={frameloop}
            style={{ background: 'transparent' }}
          >
            <CausticPlane intensity={intensity} />
          </Canvas>
        </div>
      )}
    </div>
  );
});

export default LiquidGlassSurface;
