// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fromWebContents: vi.fn(),
  warn: vi.fn(),
  appState: {
    appPath: 'D:\\Github\\JotMe',
    isPackaged: false,
  },
}));

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  BrowserWindow: { fromWebContents: mocks.fromWebContents },
  app: {
    getAppPath: () => mocks.appState.appPath,
    get isPackaged() {
      return mocks.appState.isPackaged;
    },
  },
}));
vi.mock('electron-log/main', () => ({
  default: { warn: mocks.warn, error: vi.fn(), info: vi.fn() },
}));

import { assertValidSender, isMainFrameSender, isTrustedSenderUrl } from '../../src/main/ipc-guard';

const RENDERER_URL = 'file:///D:/Github/JotMe/out/renderer/index.html';

function mainFrame(): { top?: unknown } {
  const frame: { top?: unknown } = {};
  frame.top = frame;
  return frame;
}

function makeEvent(options: {
  url?: string;
  frame?: { top?: unknown } | null;
  senderDestroyed?: boolean;
  windowAlive?: boolean;
  getUrlThrows?: boolean;
}) {
  const sender = {
    isDestroyed: () => !!options.senderDestroyed,
    getURL: () => {
      if (options.getUrlThrows) throw new Error('getURL failed');
      return options.url ?? RENDERER_URL;
    },
  };
  mocks.fromWebContents.mockReturnValue(
    options.windowAlive === false ? null : { isDestroyed: () => false },
  );
  return {
    sender,
    senderFrame: options.frame === undefined ? mainFrame() : options.frame,
  } as unknown as Parameters<typeof assertValidSender>[0];
}

describe('isTrustedSenderUrl', () => {
  const originalDevUrl = process.env['ELECTRON_RENDERER_URL'];

  afterEach(() => {
    if (originalDevUrl === undefined) delete process.env['ELECTRON_RENDERER_URL'];
    else process.env['ELECTRON_RENDERER_URL'] = originalDevUrl;
  });

  it('仅放行应用自身渲染产物与启动页', () => {
    expect(isTrustedSenderUrl(RENDERER_URL)).toBe(true);
    expect(isTrustedSenderUrl('file:///D:/Github/JotMe/out/renderer/assets/index.js')).toBe(true);
    expect(isTrustedSenderUrl('file:///d:/github/jotme/OUT/renderer/index.html')).toBe(true);
    expect(isTrustedSenderUrl('file:///D:/Github/JotMe/resources/splash.html')).toBe(true);
  });

  it('打包后以 resources/splash.html 与 app.asar 内渲染产物为白名单', () => {
    const originalResourcesPath = process.resourcesPath;
    Object.defineProperty(process, 'resourcesPath', {
      value: 'C:\\Program Files\\JotMe\\resources',
      configurable: true,
    });
    mocks.appState.appPath = 'C:\\Program Files\\JotMe\\resources\\app.asar';
    mocks.appState.isPackaged = true;
    try {
      expect(
        isTrustedSenderUrl(
          'file:///C:/Program%20Files/JotMe/resources/app.asar/out/renderer/index.html',
        ),
      ).toBe(true);
      expect(isTrustedSenderUrl('file:///C:/Program%20Files/JotMe/resources/splash.html')).toBe(
        true,
      );
      expect(
        isTrustedSenderUrl('file:///C:/Program%20Files/JotMe/resources/evil/splash.html'),
      ).toBe(false);
      expect(isTrustedSenderUrl('file:///D:/Github/JotMe/out/renderer/index.html')).toBe(false);
    } finally {
      mocks.appState.appPath = 'D:\\Github\\JotMe';
      mocks.appState.isPackaged = false;
      if (originalResourcesPath === undefined) {
        delete (process as { resourcesPath?: string }).resourcesPath;
      } else {
        Object.defineProperty(process, 'resourcesPath', {
          value: originalResourcesPath,
          configurable: true,
        });
      }
    }
  });

  it.each([
    '',
    'about:blank',
    'data:text/html,<script>alert(1)</script>',
    'javascript:alert(1)',
    'devtools://devtools/bundled/inspector.html',
    'chrome-extension://abcdef/page.html',
    'chrome://settings',
    'view-source:file:///D:/Github/JotMe/out/renderer/index.html',
    'file:///C:/Users/Public/evil.html',
    'file:///C:/evil/out/renderer/index.html',
    'file:///D:/evil/out/renderer/index.html',
    'file:///D:/Github/JotMe/out/renderer-evil/index.html',
    'file:///D:/Github/JotMe/out/renderer/../main/index.js',
    'file:///D:/Github/JotMe/resources/fake/splash.html',
    'file://evil-host/share/out/renderer/index.html',
    'file://evil-host/D:/Github/JotMe/resources/splash.html',
    'not a url',
  ])('拒绝危险或非应用来源: %s', (url) => {
    expect(isTrustedSenderUrl(url)).toBe(false);
  });

  it('http 仅在开发服务器同源时放行', () => {
    delete process.env['ELECTRON_RENDERER_URL'];
    expect(isTrustedSenderUrl('http://localhost:5173/')).toBe(false);

    process.env['ELECTRON_RENDERER_URL'] = 'http://localhost:5173';
    expect(isTrustedSenderUrl('http://localhost:5173/settings')).toBe(true);
    expect(isTrustedSenderUrl('http://localhost:5174/')).toBe(false);
    expect(isTrustedSenderUrl('http://127.0.0.1:5173/')).toBe(false);
    expect(isTrustedSenderUrl('https://localhost:5173/')).toBe(false);
  });
});

describe('isMainFrameSender', () => {
  it('仅接受自引用的主框架', () => {
    expect(isMainFrameSender(mainFrame())).toBe(true);
    expect(isMainFrameSender(null)).toBe(false);
    expect(isMainFrameSender(undefined)).toBe(false);
    const top = mainFrame();
    expect(isMainFrameSender({ top })).toBe(false);
  });
});

describe('assertValidSender', () => {
  beforeEach(() => {
    delete process.env['ELECTRON_RENDERER_URL'];
  });

  it('主框架 + 受信任渲染 URL 时通过', () => {
    expect(assertValidSender(makeEvent({}), 'test:ok')).toBe(true);
  });

  it('拒绝已销毁 sender、非窗口 sender、取 URL 异常', () => {
    expect(assertValidSender(makeEvent({ senderDestroyed: true }), 'test')).toBe(false);
    expect(assertValidSender(makeEvent({ windowAlive: false }), 'test')).toBe(false);
    expect(assertValidSender(makeEvent({ getUrlThrows: true }), 'test')).toBe(false);
  });

  it('拒绝子框架或缺失 senderFrame', () => {
    const parent = mainFrame();
    expect(assertValidSender(makeEvent({ frame: { top: parent } }), 'test')).toBe(false);
    expect(assertValidSender(makeEvent({ frame: null }), 'test')).toBe(false);
  });

  it('拒绝非受信任 URL', () => {
    expect(assertValidSender(makeEvent({ url: 'data:text/html,evil' }), 'test')).toBe(false);
    expect(assertValidSender(makeEvent({ url: 'file:///C:/temp/evil.html' }), 'test')).toBe(false);
  });
});
