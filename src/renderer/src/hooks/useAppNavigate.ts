import { useCallback } from 'react';
import { useNavigate, type NavigateOptions, type To } from 'react-router';
import { canUseViewTransition } from '../lib/viewTransition';

/**
 * 带路由级 View Transition 的导航函数：
 * - 支持且未开启减少动态效果时，交给 React Router 在 startViewTransition 中同步提交
 * - 不支持时自动退回普通导航（由 AnimatedOutlet 的 motion 降级）
 */
export function useAppNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: To, options?: NavigateOptions) => {
      const viewTransition = canUseViewTransition() && (options?.viewTransition ?? true);
      return navigate(to, { ...options, viewTransition });
    },
    [navigate],
  );
}
