#!/usr/bin/env node
/**
 * 控件规范守卫（CI 静态扫描，无第三方依赖）
 *
 * 用途：扫描 src/renderer 下的 .tsx，核对控件层的可访问性、焦点可见性、
 * 破坏性语义与排版下限。与 audit-glass-budget.mjs 同一套「预算 + 退出码」思路：
 *
 *   - strict 规则：必须为 0，超出即 exit 1（对应 docs/CONTROL-AUDIT.md 的 P0）
 *   - budget 规则：不得超过基线数量，超出即 exit 1（存量债务棘轮，只许降不许升）
 *
 * 用法：
 *   node scripts/audit-controls.mjs            # 校验
 *   node scripts/audit-controls.mjs --update   # 用当前实测值重写基线（收敛后执行）
 *   node scripts/audit-controls.mjs --list     # 打印每条规则的命中明细
 */

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN_ROOT = join(ROOT, 'src', 'renderer');
const BASELINE = join(ROOT, 'scripts', 'audit-controls.baseline.json');

// ===== 规则表 =====
// strict: true 表示「目标为零」，任何命中都会失败；false 表示走基线棘轮
const RULES = {
  hoverOnlyNoFocus: {
    strict: true,
    title: '悬停专属控件缺少键盘聚焦揭示',
    hint: 'opacity-0 group-hover:* 必须同时带 focus-visible:opacity-100（否则 Tab 会停在看不见的按钮上）',
  },
  filledDestructive: {
    strict: true,
    title: '破坏性操作被渲染成实心主按钮',
    hint: 'variant="filled" 与 destructive 不可同时出现，破坏性操作只用红玻璃（destructive）',
  },
  iconOnlyNoName: {
    strict: true,
    title: '纯图标按钮缺少可访问名称',
    hint: '给 aria-label（或 title），或改用 components/ui/IconButton',
  },
  ariaInvalidNoDescribedby: {
    strict: true,
    title: 'aria-invalid 缺少 aria-describedby',
    hint: '错误文本必须有 id，并由 aria-describedby 指向，否则读屏器读不出原因',
  },
  windowConfirm: {
    strict: false,
    title: '浏览器原生确认框（window.confirm / confirm）',
    hint: 'S2 迁移到组件化 ConfirmDialog；存量基线只许下降',
  },
  nativeSelect: {
    strict: true,
    title: '使用原生 <select>',
    hint: '改用 glisse Select / Combobox',
  },
  textZinc400: {
    strict: true,
    title: '浅色主题使用 text-zinc-400 作为文字色',
    hint: '#a1a1aa 在白底仅 2.56:1，文字请用 text-text-tertiary（浅色 #71717a，4.83:1）',
  },
  arbitraryFontSize: {
    strict: true,
    title: '硬编码字号（text-[Npx]）',
    hint: '改用字号档位：text-caption(11) / text-body(13) / text-lead(15) / text-title(17)；text-micro(10) 只给 kbd 与日历角标',
  },
  defaultTailwindFontSize: {
    strict: true,
    title: '未映射语义档位的默认字号（text-xs / text-sm）',
    hint: 'text-xs → text-caption(11)、text-sm → text-body(13)；h1-h6 内的 text-sm → text-lead(15)。阶梯见 index.css @theme 与 DESIGN.md §4.4',
  },
  formControlNoName: {
    strict: false,
    title: '表单控件缺少可访问名称（无 aria-label / id / label）',
    hint: '迁移到 components/ui/Field 后归零',
  },
  divClickable: {
    strict: false,
    title: '<div onClick> 可点击区域（键盘不可达）',
    hint: '改用 Button，或补 role/tabIndex/onKeyDown',
  },
  disabledNoLoading: {
    strict: false,
    title: '异步按钮只有 disabled、没有 loading',
    hint: 'glisse Button 支持 loading，忙态期间保持焦点并拒绝重复点击',
  },
  dragNoKeyboard: {
    strict: true,
    title: '可排序/拖拽区域没有键盘传感器',
    hint: 'useSortable + PointerSensor 必须同时注册 KeyboardSensor（WCAG 2.5.7 / 2.1.1）',
  },
  ariaKeyshortcuts: {
    strict: true,
    min: 1,
    title: '没有任何 aria-keyshortcuts 声明',
    hint: '全局快捷键的入口按钮要用 aria-keyshortcuts 暴露（如命令面板 ⌘K）',
  },
  ariaBusy: {
    strict: true,
    min: 1,
    title: '没有任何 aria-busy 声明',
    hint: '异步区域/按钮要用 aria-busy 让读屏器知道正在忙',
  },
  forcedColorsBranch: {
    strict: true,
    min: 1,
    title: 'index.css 缺少 forced-colors 分支',
    hint: 'Windows 高对比主题下背景/阴影被丢弃，必须补 CanvasText 边框与 Highlight 焦点',
  },
  contrastMoreBranch: {
    strict: true,
    min: 1,
    title: 'index.css 缺少 prefers-contrast: more 分支',
    hint: 'macOS「增强对比度」下需抬升 --color-border / --color-border-control',
  },
  focusScrollMargin: {
    strict: true,
    min: 1,
    title: '焦点滚动没有净空规则',
    hint: 'SC 2.4.11：给 :focus-visible 加 scroll-margin-block，避免被吸顶栏遮挡',
  },
  nativeTooltip: {
    strict: true,
    title: '控件同时用了 title 与 aria-label（原生提示与自定义提示重叠）',
    hint: '去掉 title，改用 components/common/Tooltip（悬停 350ms / 键盘聚焦显示）',
  },
  compactTarget: {
    strict: false,
    title: '按钮高度低于 24px（WCAG 2.5.8 目标尺寸下限）',
    hint: '图标按钮至少 24×24：className 加 min-h-6，或改用 glisse size="sm"（28px）',
  },
  textInFixedBox: {
    strict: true,
    title: '文字放在固定矮盒子（h-6 / h-7 / h-8）里',
    hint: '固定高度只留给图标与骨架；含文字的容器改 min-h-*，否则英文文案变长会被截断',
  },
  rawPaletteColor: {
    strict: true,
    title: '普通背景上用调色板色值（text-zinc-*）而不是语义令牌',
    hint: '浅色→text-text / text-text-secondary / text-text-tertiary，深色由令牌自动切换；仅同色实底（反色胶囊）可保留',
  },
  liveRegionMounted: {
    strict: true,
    min: 1,
    title: '全局读屏播报区（LiveRegion）没有挂载',
    hint: 'NavLayout 根部渲染一次 <LiveRegion />，异步流程节点通过 announce() 播报',
  },
  emptyStatePrimitive: {
    strict: true,
    min: 3,
    title: '空态原语（EmptyState）使用不足',
    hint: '「暂无数据 / 没有内容」统一用 components/common/EmptyState，至少 3 处页面接入',
  },
  dialogFocusTrap: {
    strict: true,
    title: '自绘模态（role="dialog" + aria-modal）没有焦点陷阱',
    hint: '容器 onKeyDown 接 lib/focusTrap 的 trapFocusKeyDown，把 Tab 循环限制在面板内（glisse Modal 自带原生 dialog 陷阱，无需标注）',
  },
  focusRingDouble: {
    strict: true,
    title: '全局焦点环未排除 glisse 自带 outline 的控件（双层焦点环）',
    hint: 'index.css 全局 :focus-visible 规则必须用 :not(.lg-button) 等排除 styles.css 里有 :focus-visible outline 的 .lg-* 类，否则 box-shadow + outline 叠成 4px',
  },
};

// ===== 工具：提取字符串字面量 =====
function extractStrings(src) {
  const out = [];
  const re = /(['"])((?:\\.|(?!\1)[^\\])*)\1/g;
  let m;
  while ((m = re.exec(src))) out.push({ start: m.index, value: m[2] });
  const reTick = /`([^`]*)`/g;
  while ((m = reTick.exec(src))) out.push({ start: m.index, value: m[1] });
  return out;
}

// ===== 工具：提取 JSX 起始标签（正确处理引号、花括号与箭头函数里的 >） =====
function scanTags(src, name) {
  const open = `<${name}`;
  const out = [];
  let i = 0;
  while ((i = src.indexOf(open, i)) !== -1) {
    const nextChar = src[i + open.length];
    if (nextChar && /[\w-]/.test(nextChar)) {
      i += open.length;
      continue;
    }
    let j = i + open.length;
    let quote = null;
    let braces = 0;
    let tag = '';
    for (; j < src.length; j++) {
      const c = src[j];
      tag += c;
      if (quote) {
        if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') braces++;
      else if (c === '}') braces = Math.max(0, braces - 1);
      else if (c === '>' && braces === 0) break;
    }
    out.push({ start: i, tag });
    i = j + 1;
  }
  return out;
}

function lineOf(src, index) {
  return src.slice(0, index).split('\n').length;
}

// ===== 扫描 =====
function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else if (/\.(tsx|ts)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function audit() {
  const hits = Object.fromEntries(Object.keys(RULES).map((k) => [k, []]));
  const files = listFiles(SCAN_ROOT);

  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const rel = relative(ROOT, file).replaceAll('\\', '/');

    // 1. 悬停专属控件：同一段 className 里 opacity-0 + group-hover，却没有 focus-visible
    for (const { start, value } of extractStrings(src)) {
      if (!/\bopacity-0\b/.test(value)) continue;
      if (!/group-hover/.test(value)) continue;
      if (/focus-visible|focus-within|group-focus-within/.test(value)) continue;
      hits.hoverOnlyNoFocus.push(`${rel}:${lineOf(src, start)}`);
    }

    // 2. 纯图标按钮没有名称
    for (const { start, tag } of scanTags(src, 'Button')) {
      if (!/\bicon=/.test(tag)) continue;
      if (/aria-label|aria-labelledby|\btitle=/.test(tag)) continue;
      const after = src.slice(start + tag.length, start + tag.length + 600);
      const close = after.indexOf('</Button>');
      let inner = close === -1 ? '' : after.slice(0, close);
      inner = inner
        .replace(/<[^>]*>/g, ' ')
        .replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, ' ')
        .replace(/&nbsp;|&#\d+;/g, ' ')
        .trim();
      if (inner.length === 0) hits.iconOnlyNoName.push(`${rel}:${lineOf(src, start)}`);
    }

    // 3. 实心 + 破坏性
    for (const { start, tag } of scanTags(src, 'Button')) {
      if (/variant="filled"/.test(tag) && /\b(destructive)(\s*=|\s|$)/.test(tag)) {
        hits.filledDestructive.push(`${rel}:${lineOf(src, start)}`);
      }
    }

    // 4. aria-invalid 没有 aria-describedby
    for (const { start, tag } of scanTags(src, 'input')) {
      if (/aria-invalid/.test(tag) && !/aria-describedby/.test(tag)) {
        hits.ariaInvalidNoDescribedby.push(`${rel}:${lineOf(src, start)}`);
      }
    }

    // 5. 原生确认框 / 原生 select（confirm( 前面不能是字母或点，排除 onConfirm( / api.confirm(）
    // 只认原生确认框：window.confirm(...) 或裸 confirm("...")；
    // 排除 useConfirmDialog 的 `await confirm({ ... })`（组件化确认框）。
    const confirmRe = /window\.confirm\s*\(|(?<!await\s)(?<![.\w])confirm\s*\(\s*['"`]/m;
    if (confirmRe.test(src)) {
      const idx = src.search(confirmRe);
      hits.windowConfirm.push(`${rel}:${lineOf(src, idx)}`);
    }
    for (const { start } of scanTags(src, 'select')) {
      hits.nativeSelect.push(`${rel}:${lineOf(src, start)}`);
    }

    // 6. 浅色文字色
    for (const { start, value } of extractStrings(src)) {
      if (/(^|\s)(!?text-zinc-400)(\s|$)/.test(value)) {
        hits.textZinc400.push(`${rel}:${lineOf(src, start)}`);
      }
    }

    // 6b. 调色板色值：普通背景上不允许出现 text-zinc-*（语义令牌已覆盖明暗）
    //     同色实底（反色胶囊，如 bg-zinc-900 text-white）豁免。
    src.split('\n').forEach((line, i) => {
      if (!/\btext-zinc-\d+/.test(line)) return;
      if (/\bbg-zinc-\d+/.test(line)) return;
      hits.rawPaletteColor.push(`${rel}:${i + 1}`);
    });

    // 7. 排版下限：任意 px 字号一律改用语义档位
    const tinyRe = /text-\[\d+px\]/g;
    let tinyMatch;
    while ((tinyMatch = tinyRe.exec(src))) {
      hits.arbitraryFontSize.push(`${rel}:${lineOf(src, tinyMatch.index)}`);
    }

    // 7b. 默认 Tailwind 字号（text-xs / text-sm）未映射到语义档位
    const defaultSizeRe = /\btext-(?:xs|sm)\b/g;
    let defaultSizeMatch;
    while ((defaultSizeMatch = defaultSizeRe.exec(src))) {
      hits.defaultTailwindFontSize.push(`${rel}:${lineOf(src, defaultSizeMatch.index)}`);
    }

    // 8. 表单控件没有名称
    for (const name of ['input', 'textarea', 'select']) {
      for (const { start, tag } of scanTags(src, name)) {
        if (/aria-label|aria-labelledby|\bid=/.test(tag)) continue;
        hits.formControlNoName.push(`${rel}:${lineOf(src, start)}`);
      }
    }

    // 9. div 可点击
    for (const { start, tag } of scanTags(src, 'div')) {
      if (!/\bonClick=/.test(tag)) continue;
      if (/role=|tabIndex|pressable\(/.test(tag)) continue;
      // 遮罩层：指针快捷关闭，键盘有 Esc / 关闭按钮，显式标注后豁免
      if (/data-pointer-only/.test(tag)) continue;
      hits.divClickable.push(`${rel}:${lineOf(src, start)}`);
    }

    // 10. 只有 disabled 没有 loading 的按钮
    // 只盯「忙态」：disabled 表达式里出现 submitting/saving/loading/… 才算异步任务，
    // 单纯「没填内容所以禁用」的按钮不需要转圈。
    const busyStateRe =
      /submitting|saving|loading|busy|running|sending|generating|streaming|uploading|importing|exporting|adding|checking|processing|installing|downloading|recognizing/i;
    for (const { start, tag } of scanTags(src, 'Button')) {
      if (!/\bdisabled[=}]/.test(tag)) continue;
      if (!/\bonClick[=}]/.test(tag)) continue;
      if (/\bloading[=}]|aria-busy[=}]/.test(tag)) continue;
      if (!busyStateRe.test(tag)) continue;
      hits.disabledNoLoading.push(`${rel}:${lineOf(src, start)}`);
    }

    // 11. 可排序列表只有指针传感器
    if (
      /useSortable\(/.test(src) &&
      /\bPointerSensor\b/.test(src) &&
      !/\bKeyboardSensor\b/.test(src)
    ) {
      hits.dragNoKeyboard.push(`${rel}:${lineOf(src, src.indexOf('PointerSensor'))}`);
    }

    // 15. 原生 title 与 aria-label 并存：提示走 Tooltip 原语，避免两套气泡打架
    for (const { start, tag } of scanTags(src, 'Button')) {
      if (/[\s{]title=(?:"|'|\{)/.test(tag) && /aria-label/.test(tag)) {
        hits.nativeTooltip.push(`${rel}:${lineOf(src, start)}`);
      }
    }

    // 16. 目标尺寸下限：按钮显式高度低于 24px 且没有 min-h- 兜底
    for (const { start, tag } of scanTags(src, 'Button')) {
      const cls = tag.match(/className=(?:"([^"]*)"|'([^']*)')/);
      if (!cls) continue;
      const value = cls[1] ?? cls[2] ?? '';
      if (/min-h-/.test(value)) continue;
      let tooSmall = false;
      for (const m of value.matchAll(/(?:^|\s)!?h-(\d+(?:\.\d+)?)/g)) {
        if (Number(m[1]) * 4 < 24) tooSmall = true;
      }
      if (/size="(?:xs|mini)"/.test(tag)) tooSmall = true;
      if (tooSmall) hits.compactTarget.push(`${rel}:${lineOf(src, start)}`);
    }

    // 17. 文字落在固定矮盒子里：i18n 文案变长时会被截断
    src.split('\n').forEach((line, idx) => {
      if (/min-h-/.test(line)) return;
      if (!/text-(?:xs|caption|\[10px\])/.test(line)) return;
      if (!/(?:^|[\s"'`])h-(?:6|7|8)\b/.test(line)) return;
      if (/^\s*(\{?\/\*|\/\/)/.test(line)) return;
      hits.textInFixedBox.push(`${rel}:${idx + 1}`);
    });

    // 12/13. 快捷键与忙态语义声明
    const ksRe = /aria-keyshortcuts=/g;
    let ksMatch;
    while ((ksMatch = ksRe.exec(src))) {
      hits.ariaKeyshortcuts.push(`${rel}:${lineOf(src, ksMatch.index)}`);
    }
    const busyRe = /aria-busy=/g;
    let busyMatch;
    while ((busyMatch = busyRe.exec(src))) {
      hits.ariaBusy.push(`${rel}:${lineOf(src, busyMatch.index)}`);
    }

    // 20. 自绘模态必须有焦点陷阱：aria-modal="true" 的容器要接 trapFocusKeyDown
    //     （只认显式 aria-modal 声明；DatePicker/EmojiPicker 等非模态 popover 不在此列）
    if (
      /<(?:[a-z][a-z0-9-]*\s+)*(?:[a-z][a-z0-9-]*\s+)*aria-modal=["']true["']/i.test(src) &&
      !/trapFocusKeyDown\(/.test(src)
    ) {
      const idx = src.indexOf('aria-modal');
      hits.dialogFocusTrap.push(`${rel}:${lineOf(src, idx)}`);
    }
  }

  // 14~16. 全局降级分支：只看主样式表
  const cssFile = join(SCAN_ROOT, 'src', 'index.css');
  if (existsSync(cssFile)) {
    const css = readFileSync(cssFile, 'utf8');
    const cssRel = relative(ROOT, cssFile).replaceAll('\\', '/');
    if (/forced-colors:\s*active/.test(css)) hits.forcedColorsBranch.push(`${cssRel}:1`);
    if (/prefers-contrast:\s*more/.test(css)) hits.contrastMoreBranch.push(`${cssRel}:1`);
    if (/scroll-margin-block/.test(css)) hits.focusScrollMargin.push(`${cssRel}:1`);
    // 21. 双层焦点环：全局 :focus-visible 规则必须排除 glisse 自带 outline 的控件
    const focusRuleRe = /button:focus-visible[^{]*\{/g;
    let frMatch;
    while ((frMatch = focusRuleRe.exec(css))) {
      if (!/\.lg-button/.test(frMatch[0])) {
        hits.focusRingDouble.push(`${cssRel}:${lineOf(css, frMatch.index)}`);
      }
    }
  }

  // 18/19. 异步状态与空态原语：挂载点 + 页面接入数
  const navFile = join(SCAN_ROOT, 'src', 'layout', 'NavLayout.tsx');
  if (existsSync(navFile) && readFileSync(navFile, 'utf8').includes('<LiveRegion')) {
    hits.liveRegionMounted.push('src/layout/NavLayout.tsx:1');
  }
  let emptyStateUses = 0;
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    if (!/<EmptyState\b/.test(src)) continue;
    emptyStateUses++;
    hits.emptyStatePrimitive.push(relative(ROOT, file).replaceAll('\\', '/') + ':1');
  }

  return hits;
}

// ===== 基线读写 =====
function loadBaseline() {
  if (!existsSync(BASELINE)) return null;
  return JSON.parse(readFileSync(BASELINE, 'utf8'));
}

function saveBaseline(counts) {
  const payload = {
    updatedAt: new Date().toISOString().slice(0, 10),
    note: '控件规范基线：strict 规则恒为 0；budget 规则只许下降。收敛后运行 --update 刷新。',
    counts,
  };
  writeFileSync(BASELINE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

// ===== 主流程 =====
const args = new Set(process.argv.slice(2));
const hits = audit();
const counts = Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, v.length]));
const baseline = loadBaseline();

if (args.has('--update')) {
  saveBaseline(counts);
  console.log('已更新基线：scripts/audit-controls.baseline.json');
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}`);
  process.exit(0);
}

const rows = [];
let failed = false;

for (const [key, rule] of Object.entries(RULES)) {
  const actual = counts[key] ?? 0;
  const budget = rule.strict ? (rule.min ?? 0) : (baseline?.counts?.[key] ?? actual);
  const ok = rule.min ? actual >= rule.min : actual <= budget;
  if (!ok) failed = true;
  rows.push({ key, strict: rule.strict, min: rule.min, actual, budget, ok, hint: rule.hint });
}

const pad = (s, n) => String(s).padEnd(n);
console.log('控件规范核对（docs/CONTROL-AUDIT.md）');
console.log(`${pad('规则', 30)}${pad('当前', 6)}${pad('预算', 6)}结果`);
console.log('-'.repeat(56));
for (const row of rows) {
  console.log(
    `${pad(row.key, 30)}${pad(row.actual, 6)}${pad(
      row.min ? `≥${row.min}` : row.strict ? '0' : row.budget,
      6,
    )}${row.ok ? '通过' : '超限'}`,
  );
}

if (args.has('--list')) {
  for (const [key, list] of Object.entries(hits)) {
    if (list.length === 0) continue;
    console.log(`\n[${key}] ${RULES[key].title}`);
    for (const item of list.slice(0, 40)) console.log(`  ${item}`);
    if (list.length > 40) console.log(`  … 另有 ${list.length - 40} 处`);
  }
}

if (failed) {
  console.error('\n以下规则超限：');
  for (const row of rows) {
    if (!row.ok) console.error(`- ${row.key}（${RULES[row.key].title}）：${row.hint}`);
  }
  console.error('\n修复后运行 node scripts/audit-controls.mjs --update 刷新基线（仅允许下降）。');
  process.exit(1);
}

console.log('\n全部通过。');
