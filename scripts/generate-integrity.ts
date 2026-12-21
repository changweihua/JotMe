/**
 * generate-integrity.ts
 *
 * 打包完成后脚本：读取 electron-builder 产物中的 app.asar 与 native/ 目录下的 DLL，
 * 计算各自 SHA-256，写入 `dist/integrity.txt`（JSON 清单），供发布核对与人工验证。
 *
 * 时序：必须在 electron-builder 之后运行（dist / dist:win / dist:mac / dist:linux
 * 已在打包命令后串联，release 工作流在打包步骤后单独调用）。打包前运行读不到产物，
 * 只会得到缺失/陈旧的清单 —— 旧的 postbuild 挂钩即因此成为死链路，已移除。
 *
 * 用法：
 *   npx tsx scripts/generate-integrity.ts
 */
import { createHash } from 'crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const DIST_DIR = join(ROOT, 'dist');
const OUT_FILE = join(DIST_DIR, 'integrity.txt');

/** 各平台 electron-builder 产物的 resources 目录候选（按实际存在的产物探测） */
function findResourcesDir(): string | null {
  const candidates = [
    join(DIST_DIR, 'win-unpacked', 'resources'),
    join(DIST_DIR, 'linux-unpacked', 'resources'),
  ];
  // mac 产物目录随架构变化（mac、mac-arm64、mac-universal 等）
  if (existsSync(DIST_DIR)) {
    for (const name of readdirSync(DIST_DIR)) {
      if (name.startsWith('mac')) {
        candidates.push(join(DIST_DIR, name, 'JotMe.app', 'Contents', 'Resources'));
      }
    }
  }
  return candidates.find((dir) => existsSync(join(dir, 'app.asar'))) ?? null;
}

function sha256(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function main(): void {
  const resourcesDir = findResourcesDir();
  if (!resourcesDir) {
    console.warn('[integrity] 未找到打包产物（app.asar）— 跳过。请先执行 electron-builder 打包。');
    process.exit(0);
  }

  const files: Record<string, string> = {};

  // app.asar 本体
  files['app.asar'] = sha256(join(resourcesDir, 'app.asar'));

  // native/ 下的 DLL（Bridge 等原生组件同属被篡改面，必须纳入清单）
  const nativeDir = join(resourcesDir, 'native');
  if (existsSync(nativeDir)) {
    for (const name of readdirSync(nativeDir)) {
      if (name.toLowerCase().endsWith('.dll')) {
        files[`native/${name}`] = sha256(join(nativeDir, name));
      }
    }
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    files,
  };

  mkdirSync(DIST_DIR, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

  console.log(`[integrity] 清单已写入 ${OUT_FILE}`);
  for (const [key, value] of Object.entries(files)) {
    console.log(`[integrity]   ${key}: ${value}`);
  }
}

main();
