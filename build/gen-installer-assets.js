// 已废弃独立生成逻辑：安装器 PNG/BMP 统一由 scripts/gen-brand-icons.ts 生成（不再画旧显示器/四色点）。
// 保留本入口仅为兼容旧命令，内部直接转发统一品牌脚本。
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
console.log('ℹ️ 安装器素材已收口到统一品牌脚本（npm run icons:gen），正在转发...');
const res = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules/tsx/dist/cli.mjs'), path.join(root, 'scripts/gen-brand-icons.ts')],
  { cwd: root, stdio: 'inherit' },
);
process.exit(res.status ?? 1);
