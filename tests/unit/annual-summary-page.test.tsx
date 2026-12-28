import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aggregateAnnual, isBlankAnnual, type AnnualSummaryPayload } from '../../src/shared/annual';

const h = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  searchParams: '',
  startMock: vi.fn(),
  disposeMock: vi.fn(),
  ctxMock: vi.fn(),
  instances: [] as Array<{ arts: Array<{ kind: string }>; onState: (s: unknown) => void }>,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => h.navigateMock,
  useSearchParams: () => [new URLSearchParams(h.searchParams), vi.fn()],
}));

vi.mock('../../src/renderer/src/stores/languageStore', () => ({
  useI18n: () => ({ resolvedLanguage: 'zh', t: (key: string) => key, language: 'zh' }),
}));

vi.mock('../../src/renderer/src/features/annual-summary/engine', () => {
  const KINDS = [
    'cover',
    'logs',
    'months',
    'categories',
    'streak',
    'tasks',
    'side',
    'keyword',
    'finale',
  ];
  class MockSandEngine {
    opts: { arts: Array<{ kind: string }>; onState: (s: unknown) => void };
    constructor(opts: { arts: Array<{ kind: string }>; onState: (s: unknown) => void }) {
      this.opts = opts;
      h.instances.push(opts);
    }
    start(): void {
      h.startMock();
      this.opts.onState({ current: 0, phase: 'ready', revealed: false });
    }
    next = vi.fn();
    prev = vi.fn();
    goTo = vi.fn();
    replay = vi.fn();
    revealKeyword = vi.fn();
    setArtContext = h.ctxMock;
    dispose = h.disposeMock;
    state = () => ({ current: 0, phase: 'ready', revealed: false });
  }
  return {
    SandEngine: MockSandEngine,
    selectAnnualArts: (includeSide: boolean) =>
      KINDS.filter((k) => includeSide || k !== 'side').map((kind) => ({ kind })),
  };
});

import AnnualSummaryPage, {
  resolvePageYear,
} from '../../src/renderer/src/features/annual-summary/AnnualSummaryPage';
import { getAnnualCopy } from '../../src/renderer/src/features/annual-summary/copy';

const copy = getAnnualCopy('zh');

function makePayload(withSide = false): AnnualSummaryPayload {
  const logs = Array.from({ length: 12 }, (_, i) => ({
    dayIndex: i * 9,
    category: i % 2 === 0 ? '开发' : '会议',
  }));
  return aggregateAnnual({
    year: 2025,
    logs,
    prevTotal: 6,
    tasks: { created: 8, completed: 6, inProgress: 2 },
    side: withSide
      ? { meetings: 10, readArticles: 4, aiChats: 3 }
      : { meetings: 0, readArticles: 0, aiChats: 0 },
    through: null,
  });
}

const getSummaryMock = vi.fn();

describe('年度总结页面', () => {
  beforeEach(() => {
    h.navigateMock.mockReset();
    h.searchParams = '';
    h.startMock.mockReset();
    h.disposeMock.mockReset();
    h.ctxMock.mockReset();
    h.instances.length = 0;
    getSummaryMock.mockReset();
    Object.defineProperty(window, 'api', {
      configurable: true,
      writable: true,
      value: { annual: { getSummary: getSummaryMock } },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('有数据时展示封面并启动沙画引擎，无副业数据时跳过「另一面」', async () => {
    const payload = makePayload(false);
    expect(isBlankAnnual(payload)).toBe(false);
    getSummaryMock.mockResolvedValue(payload);

    render(<AnnualSummaryPage />);

    const startBtn = await screen.findByRole('button', { name: copy.cover.start });
    expect(startBtn).toBeTruthy();
    expect(getSummaryMock).toHaveBeenCalledWith({ year: resolvePageYear(null), refresh: false });
    await waitFor(() => expect(h.startMock).toHaveBeenCalledTimes(1));
    expect(h.instances[0].arts.map((a) => a.kind)).not.toContain('side');
  });

  it('有副业数据时「另一面」保留在幕序中', async () => {
    getSummaryMock.mockResolvedValue(makePayload(true));

    render(<AnnualSummaryPage />);

    await screen.findByRole('button', { name: copy.cover.start });
    await waitFor(() => expect(h.instances.length).toBe(1));
    expect(h.instances[0].arts.map((a) => a.kind)).toContain('side');
  });

  it('空数据展示留白页，主按钮跳转工作日志', async () => {
    const blankPayload = aggregateAnnual({
      year: 2025,
      logs: [],
      prevTotal: 0,
      tasks: { created: 0, completed: 0, inProgress: 0 },
      side: { meetings: 0, readArticles: 0, aiChats: 0 },
      through: null,
    });
    getSummaryMock.mockResolvedValue(blankPayload);

    render(<AnnualSummaryPage />);

    expect(await screen.findByText(copy.blank.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.blank.action }));
    expect(h.navigateMock).toHaveBeenCalledWith('/worklog');
    expect(h.startMock).not.toHaveBeenCalled();
  });

  it('显式 ?year= 优先，并收敛到合法且不晚于当前年的年份', async () => {
    // 12 月默认看当年；显式指定 2025 时按 2025 请求
    h.searchParams = 'year=2025';
    getSummaryMock.mockResolvedValue(makePayload(false));
    const { unmount } = render(<AnnualSummaryPage />);
    expect(await screen.findByRole('button', { name: copy.cover.start })).toBeTruthy();
    expect(getSummaryMock).toHaveBeenCalledWith({ year: 2025, refresh: false });
    unmount();

    // 非法值与越界值回退默认规则，未来年份收敛到当前年
    const now = new Date();
    const current = now.getFullYear();
    expect(resolvePageYear(null, new Date(2026, 4, 15))).toBe(2025);
    expect(resolvePageYear(null, new Date(2026, 11, 25))).toBe(2026);
    expect(resolvePageYear('2024', new Date(2026, 4, 15))).toBe(2024);
    expect(resolvePageYear(String(current + 5), now)).toBe(current);
    expect(resolvePageYear('1999', new Date(2026, 4, 15))).toBe(2025);
    expect(resolvePageYear('abcd', new Date(2026, 4, 15))).toBe(2025);
    expect(resolvePageYear('2025-01', new Date(2026, 11, 25))).toBe(2026);
  });

  it('主题切换时只更新配色上下文，不重建引擎、不回到封面', async () => {
    getSummaryMock.mockResolvedValue(makePayload(false));
    const { container } = render(<AnnualSummaryPage />);
    await screen.findByRole('button', { name: copy.cover.start });
    await waitFor(() => expect(h.instances.length).toBe(1));
    const callsBefore = h.ctxMock.mock.calls.length;

    document.documentElement.classList.add('dark');
    try {
      await waitFor(() => expect(h.ctxMock.mock.calls.length).toBeGreaterThan(callsBefore));
      expect(h.instances.length).toBe(1);
      expect(h.disposeMock).not.toHaveBeenCalled();
      expect(container.querySelector('.annual-sand')?.getAttribute('data-theme')).toBe('dark');
      expect(h.ctxMock.mock.calls.at(-1)?.[0]).toMatchObject({ palette: { mode: 'dark' } });
    } finally {
      document.documentElement.classList.remove('dark');
    }
  });

  it('读取失败展示错误页，点击重试后带 refresh 重新请求并进入封面', async () => {
    getSummaryMock.mockRejectedValueOnce(new Error('IPC 调用失败'));
    getSummaryMock.mockResolvedValueOnce(makePayload(false));

    render(<AnnualSummaryPage />);

    expect(await screen.findByText(copy.state.errorTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.state.retry }));

    expect(await screen.findByRole('button', { name: copy.cover.start })).toBeTruthy();
    expect(getSummaryMock).toHaveBeenCalledTimes(2);
    expect(getSummaryMock.mock.calls[1][0]).toMatchObject({ refresh: true });
  });
});
