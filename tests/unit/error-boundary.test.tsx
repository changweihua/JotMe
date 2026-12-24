import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../src/renderer/src/components/ErrorBoundary';

function Bomb(): never {
  throw new Error('页面渲染失败');
}

describe('ErrorBoundary 路由切换恢复', () => {
  it('resetKey 变化后清除错误状态并渲染新页面', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/fluid-glass" fallback={<div>错误态</div>}>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByText('错误态')).toBeTruthy();

    rerender(
      <ErrorBoundary resetKey="/worklog" fallback={<div>错误态</div>}>
        <div>工作日志</div>
      </ErrorBoundary>,
    );

    expect(screen.queryByText('错误态')).toBeNull();
    expect(screen.getByText('工作日志')).toBeTruthy();
    consoleError.mockRestore();
  });
});
