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
  tinyText: {
    strict: false,
    title: '低于 11px 的字号（text-[10px] / text-[11px]）',
    hint: '10px 低于 macOS 11pt 下限；只允许 kbd 角标保留',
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
      if (/focus-visible|group-focus-within/.test(value)) continue;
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
    const confirmRe = /(^|[^.\w])confirm\s*\(/m;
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

    // 7. 排版下限
    const tinyRe = /text-\[(?:10|11)px\]/g;
    let tinyMatch;
    while ((tinyMatch = tinyRe.exec(src))) {
      hits.tinyText.push(`${rel}:${lineOf(src, tinyMatch.index)}`);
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
      if (/role=|tabIndex/.test(tag)) continue;
      hits.divClickable.push(`${rel}:${lineOf(src, start)}`);
    }

    // 10. 只有 disabled 没有 loading 的按钮
    for (const { start, tag } of scanTags(src, 'Button')) {
      if (!/\bdisabled[=}]/.test(tag)) continue;
      if (!/\bonClick[=}]/.test(tag)) continue;
      if (/\bloading[=}]/.test(tag)) continue;
      hits.disabledNoLoading.push(`${rel}:${lineOf(src, start)}`);
    }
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
  const budget = rule.strict ? 0 : (baseline?.counts?.[key] ?? actual);
  const ok = actual <= budget;
  if (!ok) failed = true;
  rows.push({ key, strict: rule.strict, actual, budget, ok, hint: rule.hint });
}

const pad = (s, n) => String(s).padEnd(n);
console.log('控件规范核对（docs/CONTROL-AUDIT.md）');
console.log(`${pad('规则', 30)}${pad('当前', 6)}${pad('预算', 6)}结果`);
console.log('-'.repeat(56));
for (const row of rows) {
  console.log(
    `${pad(row.key, 30)}${pad(row.actual, 6)}${pad(row.strict ? '0' : row.budget, 6)}${
      row.ok ? '通过' : '超限'
    }`,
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
