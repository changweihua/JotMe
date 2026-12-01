/**
 * 悬浮窗硬件状态环截图（临时联调脚本）。
 * 用 E2E 隔离环境启动 Electron，手动建一个 radial 窗口，逐个导航到带 MOCK 参数的
 * radial.html 截图。放大渲染 + 白底，便于观察淡墨衬边细节。
 * 产物落到 test-results/hw-ring-*.png。
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const electronExecutable = require('electron');

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const appPath = projectRoot.replace(/\\/g, '/');
const outDir = process.env.HW_OUT_DIR === 'verify' ? 'out-verify' : 'out';
const mainEntry = join(projectRoot, outDir, 'main', 'index.js');
const htmlPath = join(projectRoot, outDir, 'renderer', 'radial.html');
const preloadPath = join(projectRoot, outDir, 'preload', 'radial.js');
const resultsDir = join(projectRoot, 'test-results');

if (!existsSync(mainEntry) || !existsSync(htmlPath) || !existsSync(preloadPath)) {
  console.error(`缺少 ${outDir} 构建产物，请先构建`);
  process.exit(1);
}
mkdirSync(resultsDir, { recursive: true });

const userDataDir = mkdtempSync(join(tmpdir(), 'hwring-shot-'));
const childEnv = {
  ...process.env,
  WORKPULSE_E2E: '1',
  WORKPULSE_E2E_USER_DATA: userDataDir,
  NODE_ENV: 'production',
};
delete childEnv.ELECTRON_RUN_AS_NODE;
delete childEnv.NODE_OPTIONS;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [
  ['hw-ring-charging', { hwmock: '1', hwcharge: '1' }],
  ['hw-ring-plug', { hwmock: '1', hwplug: '1' }],
  ['hw-ring-percent', { hwmock: '1' }],
  ['hw-ring-no-internet', { hwmock: '1', hwinternet: '0' }],
  ['hw-ring-hotspot', { hwmock: '1', hwhotspot: '1' }],
  ['hw-ring-hotspot-off', { hwmock: '1', hwhotspot: '1', hwinternet: '0' }],
];

const htmlUrl = pathToFileURL(htmlPath).href;
let app;
try {
  app = await _electron.launch({
    executablePath: electronExecutable,
    args: [appPath],
    cwd: projectRoot,
    env: childEnv,
    timeout: 60_000,
  });

  await app.evaluate(
    ({ BrowserWindow }, { preload }) => {
      const win = new BrowserWindow({
        width: 536,
        height: 536,
        frame: false,
        transparent: true,
        alwaysOnTop: false,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        focusable: false,
        hasShadow: false,
        backgroundColor: '#00000000',
        show: true,
        webPreferences: {
          partition: 'radial-isolated',
          preload,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
          webviewTag: false,
          webSecurity: true,
        },
      });
      win.webContents.setZoomFactor(2.6);
    },
    { preload: preloadPath },
  );

  let page;
  for (let i = 0; i < 80 && !page; i++) {
    page = app
      .context()
      .pages()
      .find((p) => p.url().includes('radial.html'));
    if (!page) await wait(250);
  }
  if (!page) throw new Error('未找到 radial 页面');

  for (const [name, query] of cases) {
    const qs = new URLSearchParams(query).toString();
    await page.goto(`${htmlUrl}?${qs}`, { waitUntil: 'load', timeout: 40_000 });
    await page.waitForFunction(
      () => document.querySelector('#radial-root')?.children.length > 0,
      null,
      { timeout: 40_000 },
    );
    await wait(1800);
    try {
      await page.screenshot({
        path: join(resultsDir, `${name}.png`),
        animations: 'disabled',
        omitBackground: false,
        timeout: 10_000,
      });
      console.log(`✔ ${name}.png`);
    } catch (error) {
      console.warn(`✘ ${name}.png: ${String(error).split('\n')[0]}`);
    }
  }
} finally {
  if (app) {
    try {
      await app.close();
    } catch {
      // 关闭失败不阻塞清理
    }
  }
  rmSync(userDataDir, { recursive: true, force: true });
}
