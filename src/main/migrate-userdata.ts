/**
 * 品牌改名 WorkPulse → JotMe 的 userData 迁移
 *
 * 背景：package.json 的 productName 从 WorkPulse 改为 JotMe 后，Electron 的
 * userData 目录会从 `%APPDATA%\WorkPulse` 变成 `%APPDATA%\JotMe`（dev 模式还会带
 * `-dev` 后缀，见 dev-userdata.ts）。如果不迁移，老用户会看到「数据丢失」。
 *
 * 策略：
 * 1. 目标目录 = app.getPath('userData')（此时 dev-userdata.ts 已执行完路径隔离）
 * 2. 目标目录已有 workpulse.db → 视为已迁移，直接返回
 * 3. 旧目录存在 → 递归复制全部内容到目标目录；失败只记录，不阻断启动
 * 4. 旧目录绝不删除，保留回滚能力
 * 5. E2E 模式（WORKPULSE_E2E / WORKPULSE_E2E_USER_DATA）跳过迁移
 *
 * 求值时机：本模块必须在 index.ts 中于 `import './dev-userdata'` 之后、
 * initDatabase() 之前调用（同步执行，保证打开数据库前文件已就位）。
 */
import { app } from 'electron';
import { cpSync, existsSync, mkdirSync, readdirSync } from 'fs';
import { join, resolve } from 'path';

/** 与 db/index.ts 保持一致：数据库文件名不随品牌改名变化 */
const DB_NAME = 'workpulse.db';

/** 旧品牌目录名候选（dev 下 electron 可能用 package.json 的小写 name） */
const LEGACY_APP_NAMES = ['WorkPulse', 'workpulse'] as const;

export type UserDataMigrationStatus =
  | 'skipped-e2e'
  | 'skipped-same-dir'
  | 'skipped-already-migrated'
  | 'skipped-no-legacy'
  | 'migrated'
  | 'failed';

export interface UserDataMigrationResult {
  status: UserDataMigrationStatus;
  /** 新品牌 userData 目录 */
  targetDir: string;
  /** 旧品牌 userData 目录（未找到则为 null） */
  legacyDir: string | null;
  /** 复制的文件/目录条目数量（仅用于日志） */
  copiedEntries: number;
  /** 失败原因 */
  error?: string;
}

/** 递归统计目录条目数，仅用于日志展示 */
function countEntries(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += 1;
    if (entry.isDirectory()) {
      total += countEntries(join(dir, entry.name));
    }
  }
  return total;
}

/** 定位旧品牌 userData 目录：打包版无后缀，dev 模式带 `-dev` 后缀 */
function resolveLegacyDir(): string | null {
  const appData = app.getPath('appData');
  const suffix = app.isPackaged ? '' : '-dev';
  for (const name of LEGACY_APP_NAMES) {
    const dir = join(appData, `${name}${suffix}`);
    if (existsSync(dir)) return dir;
  }
  return null;
}

/**
 * 执行 userData 迁移（同步）。
 * 不抛异常：任何失败都收敛到返回值的 `failed` 状态，避免阻断启动。
 */
export function migrateUserData(): UserDataMigrationResult {
  const targetDir = app.getPath('userData');
  const base: UserDataMigrationResult = {
    status: 'skipped-no-legacy',
    targetDir,
    legacyDir: null,
    copiedEntries: 0,
  };

  // E2E 使用临时 userData，不能把真实用户数据搬进去
  if (process.env.WORKPULSE_E2E || process.env.WORKPULSE_E2E_USER_DATA) {
    return { ...base, status: 'skipped-e2e' };
  }

  // 目标目录已有数据库 → 之前已迁移完成
  if (existsSync(join(targetDir, DB_NAME))) {
    return { ...base, status: 'skipped-already-migrated' };
  }

  const legacyDir = resolveLegacyDir();
  if (!legacyDir) return base;

  // dev 下新旧目录可能同名（productName 未生效时），无需自复制
  if (resolve(legacyDir).toLowerCase() === resolve(targetDir).toLowerCase()) {
    return { ...base, status: 'skipped-same-dir', legacyDir };
  }

  try {
    const copiedEntries = countEntries(legacyDir);
    mkdirSync(targetDir, { recursive: true });
    // force: 覆盖目标目录中可能已存在的同名文件（如 splash 等早期产物）
    // errorOnExist: false 避免同名文件直接报错；旧目录保持只读不删除
    cpSync(legacyDir, targetDir, {
      recursive: true,
      force: true,
      errorOnExist: false,
      preserveTimestamps: true,
    });
    return { status: 'migrated', targetDir, legacyDir, copiedEntries };
  } catch (err) {
    return {
      ...base,
      status: 'failed',
      legacyDir,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
