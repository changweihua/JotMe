/**
 * 一键发布脚本
 * 自动完成：预检 → 版本更新 → 文件同步 → 提交 → 打 tag → 推送
 *
 * 用法：
 *   npx tsx scripts/release.ts          # 自动递增 patch 版本
 *   npx tsx scripts/release.ts 0.4.0    # 指定版本号
 *   npx tsx scripts/release.ts minor    # 递增 minor 版本
 *
 * 安全设计：
 *  - 预检（preflight）在任何修改之前执行：工作区必须干净、必须在分支上、
 *    本地/远端不得已有目标 tag、显式版本号必须大于当前版本。预检失败直接退出，
 *    不进入主流程、绝不执行回滚（避免 reset --hard 丢弃用户已有的未提交改动）。
 *  - 主流程按阶段推进（files → commit → tag → pushed），失败时按当前阶段回滚：
 *    files/commit/tag 阶段自动 git reset --hard / 删 tag 恢复；
 *    pushed 阶段不自动改写远端历史，改为打印手动处理指引。
 *  - .env 不在 git 跟踪内，回滚时用内存中保留的原文恢复。
 */
import { execSync } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

const ROOT = resolve(__dirname, '..');
const PKG_PATH = join(ROOT, 'package.json');
const ENV_PATH = join(ROOT, '.env');
const SPLASH_PATH = join(ROOT, 'resources', 'splash.html');
const TMP_MSG = join(tmpdir(), 'OPENSECODE_COMMIT_MSG');

/** 主流程已推进到的阶段（决定失败时的回滚动作） */
type Stage = 'files' | 'commit' | 'tag' | 'pushed';

// ─── 工具函数 ───────────────────────────────────────────
function run(cmd: string): string {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function runLive(cmd: string): void {
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function replaceInFile(filePath: string, pattern: RegExp, replacement: string): void {
  const content = readFileSync(filePath, 'utf-8');
  if (!pattern.test(content)) {
    // 不匹配即失败：静默跳过会造成版本号三处不一致，无法发出可追溯的版本
    throw new Error(`未找到匹配，无法同步版本号: ${filePath}（模式 ${pattern}）`);
  }
  writeFileSync(filePath, content.replace(pattern, replacement), 'utf-8');
}

function incrementVersion(current: string, type: 'major' | 'minor' | 'patch'): string {
  const [major, minor, patch] = current.split('.').map(Number);
  switch (type) {
    case 'major':
      return `${major + 1}.0.0`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
  }
}

/** 数值比较 semver：a < b 返回负数，a > b 返回正数，相等返回 0 */
function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function parseVersionArg(arg: string): 'major' | 'minor' | 'patch' | string {
  if (['major', 'minor', 'patch'].includes(arg)) return arg;
  if (/^\d+\.\d+\.\d+$/.test(arg)) return arg;
  console.error(`无效版本参数: "${arg}"`);
  console.error('用法: npx tsx scripts/release.ts [patch|minor|major|X.Y.Z]');
  process.exit(1);
}

// ─── 预检（失败直接退出，不进入主流程、不执行回滚） ─────
function preflight(currentVersion: string, targetVersion: string, explicit: boolean): void {
  const problems: string[] = [];

  // 1. 工作区必须干净 —— 回滚依赖 git reset --hard，脏树会被连带丢弃
  if (run('git status --porcelain')) {
    problems.push('工作区有未提交的改动（发布回滚需要干净的工作区，请先提交或暂存处理）');
  }

  // 2. 必须在分支上（detached HEAD 无法正常推送）
  try {
    run('git symbolic-ref --short HEAD');
  } catch {
    problems.push('当前处于 detached HEAD，不在分支上');
  }

  // 3. 本地不得已存在目标 tag
  if (run(`git tag -l "v${targetVersion}"`)) {
    problems.push(`本地已存在 tag v${targetVersion}`);
  }

  // 4. 远端不得已存在目标 tag；ls-remote 失败（网络/远端异常）同样中止，
  //    无法确认远端状态就不发布
  let remoteTag = '';
  try {
    remoteTag = run(`git ls-remote --tags origin "refs/tags/v${targetVersion}"`);
  } catch {
    problems.push('无法访问远程仓库（git ls-remote 失败），无法确认远端 tag 状态');
  }
  if (remoteTag) {
    problems.push(`远端已存在 tag v${targetVersion}`);
  }

  // 5. 显式指定的版本号必须大于当前版本（防止降级/重复发布）
  if (explicit && compareVersion(targetVersion, currentVersion) <= 0) {
    problems.push(`目标版本 v${targetVersion} 未高于当前版本 v${currentVersion}（拒绝降级发布）`);
  }

  if (problems.length > 0) {
    console.error('\n❌ 发布预检未通过：');
    for (const p of problems) console.error(`  - ${p}`);
    console.error('\n未做任何修改，已退出。');
    process.exit(1);
  }
  console.log('✅ 预检通过（工作区干净 / 分支正常 / tag 无冲突 / 版本递增合法）');
}

// ─── 回滚（按阶段恢复，绝不用于预检失败） ───────────────
function rollback(stage: Stage, targetVersion: string, envOriginal: string | null): void {
  console.error('\n❌ 发布失败，开始回滚...');
  try {
    if (stage === 'pushed') {
      // 分支已推送 —— 自动 reset 会改写远端历史，只给手动指引
      console.error('  ⚠ 分支已推送，未自动回滚。请手动处理：');
      console.error(`    git revert HEAD                     # 撤销发布提交（推荐）`);
      console.error(`    git push origin --delete v${targetVersion}   # 删除远程 tag`);
      console.error(`    git tag -d v${targetVersion}                  # 删除本地 tag`);
    } else {
      if (stage === 'tag') {
        run(`git tag -d v${targetVersion}`);
        console.log('  ✅ 已删除本地 tag');
      }
      if (stage === 'tag' || stage === 'commit') {
        runLive('git reset --hard HEAD~1');
        console.log('  ✅ 已撤销发布提交');
      } else {
        runLive('git reset --hard');
        console.log('  ✅ 已恢复工作区文件');
      }
    }
  } catch (err) {
    console.error('  ⚠ 自动回滚失败，请手动执行：');
    console.error('    git reset --hard HEAD   （或 HEAD~1，视提交是否已创建）');
    console.error(`    git tag -d v${targetVersion}  （若 tag 已创建）`);
  }
  // .env 已解除 git 跟踪，reset 管不到 —— 用内存原文恢复
  if (envOriginal !== null) {
    try {
      writeFileSync(ENV_PATH, envOriginal, 'utf-8');
      console.log('  ✅ 已恢复 .env 原文');
    } catch {
      console.error(`  ⚠ .env 恢复失败，请手动检查: ${ENV_PATH}`);
    }
  }
}

// ─── 主流程 ─────────────────────────────────────────────
function main(): void {
  // 1. 读取当前版本
  const pkg = JSON.parse(readFileSync(PKG_PATH, 'utf-8'));
  const currentVersion: string = pkg.version;
  console.log(`\n📦 当前版本: v${currentVersion}\n`);

  // 2. 计算新版本
  const arg = process.argv[2] || 'patch';
  const newVersion = parseVersionArg(arg);
  const explicit = typeof newVersion === 'string' && /^\d+\.\d+\.\d+$/.test(newVersion);
  const targetVersion = explicit
    ? (newVersion as string)
    : incrementVersion(currentVersion, newVersion as 'major' | 'minor' | 'patch');

  console.log(`🎯 目标版本: v${targetVersion}\n`);

  // 3. 预检（任何文件修改之前；失败直接退出，不回滚）
  preflight(currentVersion, targetVersion, explicit);

  // .env 不在 git 跟踪内，先在内存留存原文供回滚恢复
  const envOriginal = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, 'utf-8') : null;

  let stage: Stage = 'files';
  try {
    // 4. 更新 package.json
    pkg.version = targetVersion;
    writeFileSync(PKG_PATH, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
    console.log('\n  ✅ package.json');

    // 5. 运行 npm install 更新 lock file
    console.log('  ⏳ 更新 package-lock.json...');
    runLive('npm install --ignore-scripts --legacy-peer-deps');
    console.log('  ✅ package-lock.json');

    // 6. 同步版本到其他文件（不匹配会抛错触发回滚）
    console.log('\n📁 同步版本号...');
    replaceInFile(ENV_PATH, /^VITE_APP_VERSION=.*/m, `VITE_APP_VERSION=${targetVersion}`);
    console.log('  ✅ .env');

    replaceInFile(
      SPLASH_PATH,
      /const\s+version\s*=\s*env\.APP_VERSION\s*\|\|\s*'[\d.]+'/,
      `const version = env.APP_VERSION || '${targetVersion}'`,
    );
    console.log('  ✅ resources/splash.html');

    // 7. 暂存所有版本文件（.env 含本地密钥已解除 git 跟踪，仅同步本地版本号，不入库）
    console.log('\n📝 暂存文件...');
    run('git add package.json package-lock.json resources/splash.html');
    console.log('  ✅ 已暂存 package.json, package-lock.json, resources/splash.html');

    // 8. 提交（使用 Node.js 写入临时文件避免 Windows 编码问题）
    console.log('\n💾 提交...');
    const commitMsg = `🐳 chore: 发布 v${targetVersion}`;
    writeFileSync(TMP_MSG, commitMsg, 'utf-8');
    runLive(`git commit -F "${TMP_MSG}"`);
    stage = 'commit';
    console.log(`  ✅ ${commitMsg}`);

    // 9. 创建 tag
    console.log('\n🏷️  创建 tag...');
    run(`git tag v${targetVersion}`);
    stage = 'tag';
    console.log(`  ✅ v${targetVersion}`);

    // 10. 推送（先分支后 tag；分支推送成功即进入 pushed 阶段）
    console.log('\n🚀 推送...');
    runLive('git push');
    stage = 'pushed';
    runLive('git push --tags');

    // 11. 完成
    console.log(`\n🎉 v${targetVersion} 发布完成！`);
    console.log('📌 GitHub Actions 将自动触发构建\n');
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    rollback(stage, targetVersion, envOriginal);
    process.exit(1);
  }
}

main();
