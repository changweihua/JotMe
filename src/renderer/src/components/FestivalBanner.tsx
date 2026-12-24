import { useMemo } from 'react';
import type { FestivalInfo } from '../lib/festival';

interface FestivalBannerProps {
  info: FestivalInfo;
  /** 用来做伪随机种子：同一天特效位置稳定，切换日期才重新播放 */
  seed: string;
}

const CONFETTI_COUNT = 14;

/** 由字符串生成稳定伪随机数（xorshift），避免每次渲染粒子乱跳 */
function createRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1000) / 1000;
  };
}

/**
 * 节日 / 节气介绍卡：渐变宣传图 + 节日由来 + 一次性的庆祝粒子。
 * 粒子只用 CSS 动画，切换日期由父级 key 重新挂载触发。
 */
export function FestivalBanner({ info, seed }: FestivalBannerProps) {
  // 纪念日（含与节日同日的纪念日，如平安夜与长津湖战役胜利纪念日）以铭记致敬为主，不播放庆祝粒子
  const pieces = useMemo(() => {
    if (info.kind === 'memorial') return [];
    const rand = createRandom(seed + info.name);
    return Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
      id: i,
      left: `${Math.round(rand() * 96)}%`,
      dx: `${Math.round((rand() - 0.5) * 40)}px`,
      delay: `${(rand() * 0.5).toFixed(2)}s`,
      duration: `${(1.5 + rand() * 0.9).toFixed(2)}s`,
      rotate: `${Math.round(rand() * 160)}deg`,
      size: rand() > 0.5 ? 6 : 4,
      color: info.colors[Math.floor(rand() * info.colors.length)],
    }));
  }, [seed, info.name, info.colors, info.kind]);

  return (
    <div
      className={`festival-banner relative mt-3 overflow-hidden rounded-md bg-gradient-to-br ${info.gradient} shadow-sm`}
    >
      {/* 背景装饰：大号节日符号作水印，充当轻量宣传图 */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-1 -bottom-5 select-none text-display-lg leading-none opacity-20"
      >
        {info.emoji}
      </span>

      <div className="relative z-[1] flex items-center gap-2.5 px-3.5 pt-3">
        <span className="text-display-sm leading-none drop-shadow-sm">{info.emoji}</span>
        <div className="min-w-0">
          <p className="truncate text-lead font-semibold text-white">{info.name}</p>
          <p className="truncate text-caption text-white/85">{info.tagline}</p>
        </div>
      </div>
      <p className="relative z-[1] px-3.5 pt-1.5 pb-3 text-caption leading-relaxed text-white/85">
        {info.desc}
      </p>

      {/* 庆祝粒子：仅在首次挂载时播放一轮 */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[2] overflow-hidden">
        {pieces.map((p) => (
          <span
            key={p.id}
            className="festival-confetti"
            style={{
              left: p.left,
              width: p.size,
              height: p.size * 1.6,
              background: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
              ['--festival-dx' as string]: p.dx,
              ['--festival-rotate' as string]: p.rotate,
            }}
          />
        ))}
      </div>
    </div>
  );
}
