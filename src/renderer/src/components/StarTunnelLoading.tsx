/**
 * 独立全屏「星际隧道」加载组件。
 *
 * 视觉由纯 CSS 3D 完成：
 * - 42 个领域关键词在透视空间里从靠近观察者的位置飞向屏幕深处
 * - 中心光晕 + 环形轨道淡入，承载 kicker / message 文案
 * - 支持深浅主题（data-theme）与 prefers-reduced-motion 静态降级
 *
 * 适合年度总结等真正需要等待的全屏场景；路由级短加载继续使用骨架屏。
 */
import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  buildTunnelKeywords,
  TUNNEL_DEFAULT_SEED,
  TUNNEL_KEYWORD_COUNT,
  TUNNEL_KEYWORDS_EN,
  TUNNEL_KEYWORDS_ZH,
} from './starTunnelWords';
import './StarTunnelLoading.css';

export type TunnelTheme = 'dark' | 'light';
export type TunnelLang = 'zh' | 'en';

export interface StarTunnelLoadingProps {
  /** 跟随应用深浅主题，默认深色沉浸风 */
  theme?: TunnelTheme;
  /** 内置词云语言，默认中文 */
  lang?: TunnelLang;
  /** 顶部小标题（如 JOTME · 2026 年度总结） */
  kicker?: string;
  /** 中心提示文案 */
  message?: string;
  /** 自定义词云标签；缺省按 lang 使用内置 JotMe 领域词 */
  keywords?: string[];
  /** 词云数量，默认 42 */
  count?: number;
  /** 布局随机种子，同一种子生成一致布局 */
  seed?: number;
  className?: string;
  children?: ReactNode;
}

export default function StarTunnelLoading({
  theme = 'dark',
  lang = 'zh',
  kicker,
  message,
  keywords,
  count = TUNNEL_KEYWORD_COUNT,
  seed = TUNNEL_DEFAULT_SEED,
  className,
  children,
}: StarTunnelLoadingProps) {
  const words = useMemo(() => {
    const labels = keywords ?? (lang === 'en' ? TUNNEL_KEYWORDS_EN : TUNNEL_KEYWORDS_ZH);
    return buildTunnelKeywords(labels, count, seed);
  }, [keywords, lang, count, seed]);

  return (
    <div
      className={`star-tunnel${className ? ` ${className}` : ''}`}
      data-theme={theme}
      lang={lang}
      role="status"
      aria-live="polite"
    >
      <div className="st-stage" aria-hidden="true">
        <div className="st-wordfield">
          {words.map((word, index) => (
            <span
              key={`${word.label}-${index}`}
              className="st-kw"
              style={
                {
                  '--kw-x': `${word.x}vw`,
                  '--kw-y': `${word.y}vh`,
                  '--kw-z0': `${word.z0}px`,
                  '--kw-z1': `${word.z1}px`,
                  '--kw-op': word.opacity,
                  '--kw-size': `${word.size}px`,
                  '--kw-duration': `${word.duration}s`,
                  '--kw-delay': `${word.delay}s`,
                } as CSSProperties
              }
            >
              {word.label}
            </span>
          ))}
        </div>
        <div className="st-halo" />
        <div className="st-rings">
          <span className="st-ring st-ring-outer" />
          <span className="st-ring st-ring-inner" />
        </div>
        <div className="st-vignette" />
      </div>

      <div className="st-content">
        {kicker && <p className="st-kicker">{kicker}</p>}
        {message && <p className="st-message">{message}</p>}
        {children}
      </div>
    </div>
  );
}
