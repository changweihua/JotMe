/**
 * View Transitions 可用性判定（路由切换与主题扩散共用）。
 * 同时检查浏览器能力、页面可见性与系统“减少动态效果”偏好，
 * 任一条件不满足时调用方必须走无动画降级路径。
 */
export function canUseViewTransition(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (typeof document.startViewTransition !== 'function') return false;
  if (document.visibilityState === 'hidden') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
