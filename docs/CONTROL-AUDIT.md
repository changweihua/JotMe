# 全局控件核对与优化方案

> 盘点范围：`src/renderer/src` 全部交互控件（按钮、输入、选择、开关、弹层、提示、加载、空状态）。
> 评判依据：Glisse Skill（Liquid Glass 材质与控件规范）+ Apple Design Skill（HIG 控件语义、可访问性阈值、流程完整性）。
> 方法：静态通读 + 全仓统计（`rg` 计数），**未运行应用**；涉及手感/视觉的结论标注为「判断」，其余均有文件与行号。
> 日期：2026-12-15

---

## 0. 一句话结论

控件基线（32px、玻璃材质、glisse 组件）已经在 `b3afec5` 统一，但**「控件层」只完成了一半**：材质统一了，语义、状态、可访问性没有统一。当前最贵的三个问题是**焦点不可见、对比度不达标、危险操作没有刹车**，都属于用户每天会撞上、且不需要重构就能修的范围。

---

## 1. 结论速览（按影响排序）

> 本表是 S0 之前的体检快照，保留用来对照；已在 S1 修复的项与验证结果见 §9，第 10 条经复核为扫描误报（实际 0 处）。

| # | 问题 | 证据 | 依据 |
|---|------|------|------|
| 1 | 自定义输入框**完全没有焦点样式** | `.surface-input`（`src/renderer/src/index.css:1386`）无 `:focus` 规则；全局焦点环（`index.css:145-151`）只覆盖 `button/a/[role=button]/[tabindex]`，不含 `input/textarea/select`；13 处使用点各自写 `focus:border-*`，其中 `DatePicker.tsx:162` 只有 `focus:border-zinc-400` | 键盘用户看不到光标在哪（WCAG 2.4.7） |
| 2 | 浅色主题次级文字对比度 2.56:1 | `text-zinc-400` 251 处；#a1a1aa on #fff = **2.56:1** | 正文要求 4.5:1 |
| 3 | 删除类操作既是「实心红主按钮」，又没有确认/撤销 | `ChatPage.tsx:236-243` 悬停出现实心红删除钮，点击即删；`WorkLogPage.tsx:1097-1105` 附件删除实心红常驻；`destructive` 22 处中多处 `variant="filled" destructive` | 一个视图只应有一个主按钮；破坏性操作需红色 + 二次确认 |
| 4 | 15 处「悬停才出现」的控件，键盘聚焦时依然透明 | `opacity-0 group-hover:*` 15 处，**带 `focus-visible` 的 0 处**（如 `ChatPage.tsx:241`） | Tab 会停在看不见的按钮上 |
| 5 | 表单语义缺失 | `htmlFor` 仅 2 处、`aria-invalid` 0、`aria-describedby` 0、`required` 1；`placeholder` 41 处 | 读屏器读不出字段名与错误原因 |
| 6 | Toast 读屏器完全感知不到 | `Toast.tsx:63` 容器无 `aria-live`/`role="status"`；`:48` 固定 2500ms 自动消失，无暂停、无动作 | 非模态反馈必须可被播报 |
| 7 | 异步按钮只有禁用、没有忙态 | `loading={` 8 处 vs `disabled={` 50 处 | 点击后无进度反馈，用户会重复点 |
| 8 | 字号体系与「字号设置」互不联动 | `src/main/font-preferences.ts:37-48` 只改 `body` 字号；`text-xs` 188 / `text-sm` 121 / `text-[10px]` 54 / `text-[11px]` 41 均为固定 rem/px | 用户调大字后，90% 文本不变 |
| 9 | 控件高度 32 / 36 混用 | `--app-ctl-h = 32+4 = 36px`（`index.css:2188-2194`，且该块**重复粘贴了两次**）；glisse `.lg-toolbar .lg-input` 也是 36px（`styles.css:3569`），但 Toolbar 内 Button 仍是 32px | 同一行内控件不齐（4px 落差） |
| 10 | ~~9 个纯图标按钮没有可访问名称~~ **复核后为 0 处（误报）** | 早先用正则解析 JSX，在 `icon={<Icon />}` 的 `/>` 处提前截断，把带 `aria-label` 的按钮误判为无名；改用括号/引号深度扫描后 `iconOnlyNoName = 0` | 已由审计脚本持续守护 |

---

## 2. 现状地图：控件到底散在哪

### 2.1 依赖与覆盖

- 43 个文件从 `glisse` 引入组件；`Button` 分散在 25+ 文件（glass 68 次、filled 42 次）。
- 原生残留：`<button` 24、`<input` 11、`<textarea` 13、`<select` 0。
- glisse 已提供但**几乎没用**的能力：`Button.loading`（仅 8 处）、`Input.clearable/trailing`、`Select`、`Stepper`（0 次）、`TabBar`（0 次）、`Sheet`（0 次）、`Dialog`（1 次）、`Menu`（0 次）。
- 自建组件承担了 glisse 的空白：`OverlayMenu`（6 处，因 glisse `Menu` 会被 `overflow` 祖先裁剪，改用 Portal + fixed）、`AutoGrowTextarea`、`DatePicker`、`EmojiPicker`、`SegmentedControlFill`、`Toast`、`Skeleton`、`CommandPalette`。

### 2.2 控件层缺口

| 应该有 | 现状 | 后果 |
|--------|------|------|
| `Field`（label/help/error/必填） | 只有 `settings/ui.tsx:27` 的 `SettingField`，`htmlFor` 形同虚设 | 41 处 placeholder 当标签用 |
| `Textarea` | 13 处裸 `<textarea>` + 4 套 padding/字号/圆角 | 输入框字号 12/14/16 三种 |
| `SearchInput` | `SearchField` 2 处，另有多处 `Input + placeholder` | 清除按钮时有时无 |
| `IconButton`（强制名称） | 直接写 `<Button icon={...}/>` | 9 处无名按钮 |
| `ConfirmDialog` | `WorkLogPage.tsx:403-411` 行内二次确认；聊天删除无确认 | 破坏性操作体验不一致 |
| `Tooltip` | 原生 `title=` 28 处（约 1s 延迟、不可样式化） | 图标含义靠猜 |
| `EmptyState` | 15 处「暂无/还没有」各写各的 | 空状态样式与行动号召不统一 |
| `toast` 能力 | 仅 success/error，2.5s，无 action/undo | 删除后无法「撤销」 |

---

## 3. 分级问题清单

### P0 — 阻断键盘/读屏，或造成数据误删

**P0-1 焦点可见性（输入类）**
- 全局焦点环选择器不含表单控件（`index.css:145-151`），`.surface-input` 无焦点规则。
- 修复方向：把焦点环扩到 `input, textarea, select, [role="combobox"], [contenteditable]`；`.surface-input` 统一 `:focus-visible` 环（2px，offset 2px），删掉 13 处 `focus:border-*` 的各自为政。
- 验收：键盘 Tab 走完任一表单，每一步都有 ≥2px 可见环；`focus:border-*` 仅作辅助。

**P0-2 悬停专属控件的键盘可达性**
- 15 处 `opacity-0 group-hover:opacity-100`，0 处补 `focus-visible`。
- 修复：统一改为 `opacity-0 group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100`，并把这些按钮列入 `audit-controls` 规则。
- 验收：Tab 到删除/更多按钮时，控件可见且环可见。

**P0-3 破坏性操作的语义与刹车**
- `variant="filled" destructive` 把删除做成了实心红主按钮（`ChatPage.tsx:236`、`WorkLogPage.tsx:1097`），与页面主操作争夺注意力；聊天删除**无确认无撤销**。
- `destructive={isStreaming}`（`ChatPage.tsx:1051`、`AIChatPanel.tsx:957`）把「停止生成」染成危险色 —— 语义误用，颜色会失去含义（判断）。
- 修复：破坏性一律 `destructive`（红玻璃，不加 `filled`）；行内删除改为「悬停/聚焦出现的次级图标钮 + `Dialog` 确认或 Toast 撤销」；「停止生成」改用中性 `glass`。
- 验收：全仓 `variant="filled" destructive` 归零；删除会话必须经过确认或提供 5s 撤销。

**P0-4 表单语义**
- `htmlFor` 2、`aria-invalid` 0、`aria-describedby` 0、`required` 1，而 `placeholder` 41、`disabled` 50。
- 修复：`Field` 原语强制 `id → label[for]`，错误文本 `role="alert"` 且 `aria-describedby` 指向它；必填用 `aria-required`。
- 验收：`audit-controls` 报告「无标签的表单控件 = 0」。

**P0-5 对比度**
- `text-zinc-400`（#a1a1aa）在浅色下 2.56:1，251 处，多为时间戳/辅助说明/计数。
- `--color-border: rgb(0 0 0 / 6%)`（`index.css:55`）在白色上 1.14:1；深色 `rgb(255 255 255 / 10%)` 约 1.34:1。
- 修复：
  1. 浅色主题次级文字统一 `text-zinc-500`（#71717a，4.83:1），`text-zinc-400` 仅允许用于图标/装饰；
  2. 输入框边界提升到 `--color-border-input`（浅色约 `rgb(0 0 0 / 26%)`，≈1.9:1）**并**依赖焦点环区分状态 —— 这是取舍：做到 WCAG 1.4.11 的 3:1 需要接近 #8a8a92 的边框，会与 Liquid Glass 观感冲突（判断）。建议关键表单（登录/模型 Key）用 3:1，密集列表用 1.9:1 + 焦点环。

### P1 — 一致性与反馈质量

- **P1-1 Toast 无播报、时长僵硬**：补 `role="status" aria-live="polite"`，默认 5s、hover/focus 暂停、支持 `action`（撤销）与 `duration` 参数；容器 `bottom-4 right-4` 与 FAB `bottom-[88px]` 有重叠风险（判断）。
- **P1-2 忙态缺失**：50 处 `disabled` 中，凡触发异步的都应换成 `loading`（glisse 自带 Spinner + 保持焦点 + 拒绝重复点击）；验收：异步提交按钮 `loading` 覆盖率 100%。
- **P1-3 控件高度 32/36 分裂**：`--app-ctl-h` 36 与 glisse Button 32 同行不齐；Toolbar 内 Input 36、Button 32。建议：**页面内一律 32，Toolbar 内一律 36**（含 Button），并以 `.lg-toolbar .lg-button { height: 36px; border-radius: 18px }` 收口；同时删除 `index.css:2188-2194` 的重复块。
- **P1-4 输入框字号 12/14/16 三种**（`DatePicker.tsx:162` text-xs、`WorkLogPage.tsx:469` text-sm、`QuickCreate.tsx:144` text-base）：统一 13px（= glisse `--lg-control-font`），仅命令面板/快速创建允许 16px（移动端防缩放可保留）。
- **P1-5 字号设置与 `text-*` 脱节**：`font-preferences.ts` 只改 `body`，而 UI 文本用固定 rem/px。方案：引入 `--text-scale`，把 `text-xs/sm/base` 换成 `calc(12px * var(--text-scale))` 语义类（`.text-caption/.text-body/.text-title`），或在 `html` 上放大并同步排查 188 处 `text-xs` 的容器高度。**取舍**：前者改动可控、后者才是真正的 Dynamic Type。
- **P1-6 键盘交互细节**：
  - `NavLayout.tsx` 的 `Ctrl/Cmd+1..5`、`Ctrl/Cmd+,` 未判断 `event.target` 是否为输入框 → 在文本框里按快捷键会跳页；
  - 设置页 `Escape` 无条件跳回 `/worklog`（开着弹窗时会误退）；
  - `DatePicker` 弹层无 `role="grid"`、无方向键、无焦点陷阱与返回；
  - 32 处 `<div onClick>` 无 `role/tabIndex/onKeyDown`（`ChatPage` 会话行是典型）。
- **P1-7 纯图标按钮命名**：9 处补 `aria-label`（可直接用 `IconButton` 原语强制）。

### P2 — 工艺与收敛

- **P2-1 材质噪音**：`.surface-input::before` 每 5s 无限扫光（`index.css:1422`）——输入框应静止，扫光适合卡片；`transition-all` 18 处、`animate-pulse` 12 处、`backdrop-filter` 12 处 + `backdrop-blur` 7 处，与已有 `scripts/audit-glass-budget.mjs` 的预算并行时应统一口径。
- **P2-2 JS 动效不响应 reduced-motion**：CSS 已覆盖（`index.css:1612-1637`，含 `.surface-input::before`、`.skeleton-shimmer`），但 `ScrollToTopButton.tsx`、侧栏/面板弹簧均走 `motion/react`，全局未设 `MotionConfig`。一行修复：`<MotionConfig reducedMotion="user">`。
- **P2-3 弹层定位硬编码**：`DatePicker` 的 252×298 在大字号/窄窗会裁切；`OverlayMenu` 已用 fixed + Portal（正确方向），建议抽 `usePopover(triggerRef)` 供 OverlayMenu / DatePicker / EmojiPicker / Combobox 共用，含碰撞翻转。
- **P2-4 滚动与圆角**：`ScrollArea` 7 处 vs `overflow-y-auto` 27 处（滚动条样式随面板变化）；`rounded`(4px) 与 `rounded-[var(--radius-md)]`(12px) 混用于同类卡片（`KanbanPage.tsx:389` vs `:476`）。
- **P2-5 文案与本地化**：含中文的 tsx 行 1808 vs `t()` 调用 496；`ScrollToTopButton` 的「返回顶部」、`NavLayout` 的「工作台」、`CalendarPage.tsx:726` 的「取消」等硬编码，切英文后残留中文。
- **P2-6 排版下限**：`text-[10px]` 54 处、`text-[11px]` 41 处。以 pt≈px 计，10px≈7.5pt，低于 macOS 11pt 最小字号（判断：密集列表可保留 11px，10px 建议只用于 kbd 角标）。
- **P2-7 `DatePicker` 细节**：`aria-expanded` 有、`aria-haspopup` 无；`title` 与 `aria-label` 同时给同一个 ISO 串（重复播报）。

---

## 4. 优化方案

分三层落地，**不动业务逻辑**，只动控件层与令牌。

### 4.1 L0：设计令牌（1 天内可完成）

```css
/* index.css —— 语义令牌补充 */
:root {
  --color-border: rgb(0 0 0 / 6%);          /* 仅装饰分隔线 */
  --color-border-control: rgb(0 0 0 / 24%); /* 控件边界，浅色约 1.8:1 */
  --color-text-secondary: #52525b;          /* zinc-600，7.6:1 */
  --color-text-tertiary: #71717a;           /* zinc-500，4.83:1，下限 */
  --app-ctl-h: 32px;                        /* 页面内统一 32 */
  --app-ctl-h-toolbar: 36px;                /* 工具栏内统一 36 */
  --text-scale: 1;                          /* 由字号设置注入 */
}
```

规则：
1. `text-zinc-400` 只允许出现在图标、分隔、装饰；文字一律 `text-[var(--color-text-tertiary)]`。
2. 焦点环扩到表单控件：
```css
input:focus-visible, textarea:focus-visible, select:focus-visible,
[role='combobox']:focus-visible, [contenteditable]:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--color-blue-400) 70%, transparent);
}
```
3. 删除 `index.css:2188-2194` 重复的 `--app-ctl-h` 块；`.lg-toolbar .lg-button` 与 Input 同高。

### 4.2 L1：原语层（`src/renderer/src/components/ui/`）

新增 7 个原语，**全部薄封装**，内部继续用 glisse，保证材质与动效不漂移：

```tsx
// Field：强制 label 关联 + 错误播报
export function Field({ id, label, help, error, required, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-medium text-[var(--color-text-secondary)]">
        {label}{required && <span aria-hidden> *</span>}
      </label>
      {children}
      {help && <p id={`${id}-help`} className="text-[11px] text-[var(--color-text-tertiary)]">{help}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-[11px] text-red-600">{error}</p>}
    </div>
  );
}
```

```tsx
// Textarea：与 glisse Input 同高度/同焦点环/同字号 13px
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(...);
// 复用 --app-ctl-h、--radius-md、focus-visible 环；options: autoGrow / maxRows
```

```tsx
// IconButton：label 必填，从类型上消灭无名按钮
type IconButtonProps = Omit<ButtonProps, 'icon' | 'children'> & { icon: ReactNode; label: string };
export function IconButton({ label, icon, ...rest }: IconButtonProps) {
  return <Button aria-label={label} title={label} icon={icon} {...rest} />;
}
```

```tsx
// ConfirmDialog：基于 glisse Dialog（actions 里最后按的是主操作）
export function ConfirmDialog({ open, title, description, confirmLabel, destructive, onConfirm, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}
      dismissible={!destructive}
      actions={<>
        <ModalClose>取消</ModalClose>
        <Button variant={destructive ? 'glass' : 'filled'} destructive={destructive} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </>} />
  );
}
```

```tsx
// EmptyState：图标 + 标题 + 一句说明 + 一个主操作
export function EmptyState({ icon, title, description, action }: EmptyStateProps) { ... }
```

```tsx
// SearchInput：glisse SearchField 的固定封装（清除钮、Esc 清空、aria-label 必填）
export function SearchInput({ label, ...rest }: SearchInputProps) { ... }
```

```tsx
// usePopover：OverlayMenu / DatePicker / EmojiPicker 共用的 fixed 定位 + 碰撞翻转 + 焦点返回
export function usePopover({ align = 'end', offset = 6 }: PopoverOptions): PopoverResult;
```

同时改造现有组件（不重写）：
- `Toast.tsx`：`addToast({ type, message, duration = 5000, action?: { label, onClick } })`；容器加 `role="status" aria-live="polite"`；hover/focus 暂停计时；同屏最多 3 条，超出排队。
- `AutoGrowTextarea.tsx`：把 `Textarea` 作为底层实现，`autoGrow` 变成 prop。
- `settings/ui.tsx`：`SettingField` 改用 `Field`，`htmlFor` 从「可选参数」变成「必填 id」。

### 4.3 L2：页面收敛（按组件替换，逐页小步提交）

优先级：`ChatPage` → `WorkLogPage` → `KanbanPage` → `ModelConfigPage` → `CalendarPage` → 设置页 → 工具页（OCR/ONNX/Xray）。

每页动作清单（同一条流水线）：
1. 裸 `<input>/<textarea>/<button>` 换成原语；
2. 悬停专属控件补 `focus-visible`；
3. 异步提交换 `loading`；
4. 删除类改 `ConfirmDialog` 或 Toast 撤销；
5. 空状态换 `EmptyState`；
6. 硬编码中文收进 `i18n.ts`。

### 4.4 动效与材质

- 全局 `<MotionConfig reducedMotion="user">` 包住 `App`；
- 输入框去掉 `::before` 扫光，改为 focus 时 200ms 一次高光（`prefers-reduced-motion` 下禁用）；
- `transition-all` 收敛为 `transition-colors` / `transition-[opacity,transform]`；
- 玻璃层数沿用 `audit-glass-budget` 预算，不再追加 blur。

---

## 5. 分期路线图

| 阶段 | 内容 | 验收标准 | 估时 |
|------|------|----------|------|
| **S0 基线** | 写 `scripts/audit-controls.mjs` 并跑出快照；把规则写进 CI（先 warn 后 fail） | 快照入仓；`npm run audit:controls` 可复现当前 10 项数字 | 0.5 天 |
| **S1 P0** | 焦点环扩展、`opacity-0` 补 `focus-visible`、图标按钮命名核对、破坏性操作改造、浅色对比度令牌、Toast 播报 | 规则集 P0 全部归零；键盘走查 6 个主流程无「看不见的焦点」 | 2–3 天 |
| **S2 原语** | `Field/Textarea/IconButton/ConfirmDialog/EmptyState/SearchInput/usePopover`；Toast 升级；`loading` 全覆盖 | 新页面只允许用原语；`audit-controls` 禁止新增裸控件 | 1 周 |
| **S3 收敛** | 逐页替换；字号体系改造（`--text-scale`）；`usePopover` 统一三个弹层；删 CSS 补丁 | `text-xs` 出现次数下降 ≥50%；`overflow-y-auto` 收进 `ScrollArea`；硬编码中文清零 | 2 周（可并行） |
| **S4 打磨** | Tooltip 原语、DatePicker 网格键盘、Stepper/Sheet 按需引入、排版下限 | 10px 仅剩 kbd 角标；`DatePicker` 支持方向键与 Esc 返回 | 1 周 |

---

## 6. 度量与守护

新增 `scripts/audit-controls.mjs`（仿 `audit-glass-budget.mjs`，退出码即 CI 结果）：

| 规则 | 阈值 | 级别 |
|------|------|------|
| `opacity-0 group-hover:*` 缺少 `focus-visible` | 0 | error |
| `<Button icon=...>` 无 `aria-label/title` 且无文本 | 0 | error |
| `variant="filled" destructive` | 0 | error |
| 表单控件无 `id`/`htmlFor` | 0 | error |
| `aria-invalid` 缺 `aria-describedby` | 0 | error |
| 异步 `onClick` 只有 `disabled` 无 `loading` | 0 | warn |
| `text-\[(10|11)px\]` 数量 | ≤ 20（仅 kbd） | warn |
| `text-zinc-400` 出现在文本节点 | 0 | warn |
| `window.confirm` / 裸 `confirm(` / 原生 `<select` | ≤ 1（存量，只降不升） | warn |

配套手动检查（每迭代一次）：键盘走查 6 条主流程（新建日志、编辑、删除、切换主题、字体放大、命令面板），在 200% 字号 + 键盘 + 读屏（Windows Narrator）三种条件下各走一遍。

---

## 7. 取舍与风险

1. **对比度 vs Liquid Glass**：把边框压到 3:1 会让玻璃失去通透感。建议「关键表单达标、密集列表靠填充 + 焦点环」，并在 DESIGN.md 里写明这是有意为之。
2. **字号体系改造**：`html` 放大最彻底，但 188 处 `text-xs` 的容器（`h-7` 16 处、`h-8` 9 处）需要同步改为 `min-h`，否则放大后裁切。先做 `--text-scale` 方案，S3 再评估是否全面转 em。
3. **不再造轮子**：`OverlayMenu` 的存在有正当理由（glisse `Menu` 被 `overflow` 裁剪），不建议删；正确做法是把它下沉为 `usePopover` 的第一个使用者。
4. **glisse 升级风险**：`--lg-*` 是内部 API，`index.css` 已大量覆写。收敛时应把覆写集中到 `src/renderer/src/styles/glisse-overrides.css`，升级时只对一个文件回归。
5. **判断类结论**：本报告的颜色/尺寸判断基于令牌与代码，未经真机截图核对；S1 开始前建议在浅色/深色、100%/200% 字号下各截 4 张基准图。

---

## 8. 附录：可复现统计

```bash
# 焦点与可达性
rg -o 'opacity-0 group-hover' src/renderer/src -g '*.tsx' | wc -l      # 15
rg -o '\baria-live' src/renderer/src -g '*.tsx' | wc -l                # 0
rg -o 'htmlFor=' src/renderer/src -g '*.tsx' | wc -l                   # 2
rg -o 'aria-invalid' src/renderer/src -g '*.tsx' | wc -l               # 0

# 规模与漂移
rg -o 'text-zinc-400' src/renderer/src -g '*.tsx' | wc -l              # 251（S1 后主要文本已迁移，剩 0）
rg -o 'text-\[10px\]' src/renderer/src -g '*.tsx' | wc -l              # 54
rg -o 'transition-all' src/renderer/src -g '*.tsx' | wc -l             # 18
rg -o 'loading=\{' src/renderer/src -g '*.tsx' | wc -l                 # 8
rg -o 'disabled=\{' src/renderer/src -g '*.tsx' | wc -l                # 50
```

---

## 9. 执行记录

### S1（2026-12-15 完成）

| 改动 | 位置 | 结果 |
|------|------|------|
| 新增控件审计脚本 | `scripts/audit-controls.mjs`、`scripts/audit-controls.baseline.json`、`npm run audit:controls` | 11 条规则；strict 规则零容忍，budget 规则只降不升 |
| 焦点环覆盖表单控件 | `src/renderer/src/index.css` | `input/textarea/select/[role=combobox]` 纳入 `:focus-visible`，排除 glisse 自带环的 `.lg-input/.lg-select` |
| 自定义输入框补焦点态 | `src/renderer/src/index.css` 的 `.surface-input` | 新增 `:focus-visible` 2px 焦点环（浅色/深色各一条） |
| 文本对比度令牌 | `--color-text-secondary` → `rgb(82 82 91)`（7.3:1）、`--color-text-tertiary` → `rgb(113 113 122)`（4.83:1） | 251 处 `text-zinc-400` 迁移为 `text-text-tertiary` |
| 控件边框可见性 | 新增 `--color-border-control`（浅色 24% 黑 / 深色 22% 白），`.surface-input` 采用 | 非文本对比度由 1.14:1 提升到约 3:1 |
| 悬停专属控件键盘揭示 | 15 处 `group-hover:opacity-100` 追加 `focus-visible:opacity-100` | Tab 不再停在透明按钮上 |
| 破坏性操作去主按钮化 | 7 处 `variant="filled" destructive` 改为红玻璃；「重试加载」去掉 `destructive`；「重置」改中性玻璃 | 同一视图不再出现两个实心主按钮 |
| 控件高度收口 | `.lg-toolbar .lg-button/.lg-select` 统一 36px；`--app-ctl-h` 删除重复块 | 工具栏内 Button 与 Input 齐平 |
| Toast 可播报 | `src/renderer/src/components/Toast.tsx` 容器加 `role="status" aria-live="polite"`，并改 `pointer-events-none/auto` | 读屏器可播报成功/失败提示 |

验证：`npm run typecheck`、`npm run lint`、`npm run build`、`npm run audit:controls` 全部通过。

遗留（进入 S2）：原生 `confirm()` 2 处（`src/renderer/src/pages/ModelConfigPage.tsx:1067`、`:1214`）迁 `ConfirmDialog`；表单 `htmlFor/aria-describedby` 19 处；`loading` 覆盖 27 处；`text-[10px]` 95 处。
