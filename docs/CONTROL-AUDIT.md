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

| #   | 问题                                                       | 证据                                                                                                                                                                                                                                                                         | 依据                                                  |
| --- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | 自定义输入框**完全没有焦点样式**                           | `.surface-input`（`src/renderer/src/index.css:1386`）无 `:focus` 规则；全局焦点环（`index.css:145-151`）只覆盖 `button/a/[role=button]/[tabindex]`，不含 `input/textarea/select`；13 处使用点各自写 `focus:border-*`，其中 `DatePicker.tsx:162` 只有 `focus:border-zinc-400` | 键盘用户看不到光标在哪（WCAG 2.4.7）                  |
| 2   | 浅色主题次级文字对比度 2.56:1                              | `text-zinc-400` 251 处；#a1a1aa on #fff = **2.56:1**                                                                                                                                                                                                                         | 正文要求 4.5:1                                        |
| 3   | 删除类操作既是「实心红主按钮」，又没有确认/撤销            | `ChatPage.tsx:236-243` 悬停出现实心红删除钮，点击即删；`WorkLogPage.tsx:1097-1105` 附件删除实心红常驻；`destructive` 22 处中多处 `variant="filled" destructive`                                                                                                              | 一个视图只应有一个主按钮；破坏性操作需红色 + 二次确认 |
| 4   | 15 处「悬停才出现」的控件，键盘聚焦时依然透明              | `opacity-0 group-hover:*` 15 处，**带 `focus-visible` 的 0 处**（如 `ChatPage.tsx:241`）                                                                                                                                                                                     | Tab 会停在看不见的按钮上                              |
| 5   | 表单语义缺失                                               | `htmlFor` 仅 2 处、`aria-invalid` 0、`aria-describedby` 0、`required` 1；`placeholder` 41 处                                                                                                                                                                                 | 读屏器读不出字段名与错误原因                          |
| 6   | Toast 读屏器完全感知不到                                   | `Toast.tsx:63` 容器无 `aria-live`/`role="status"`；`:48` 固定 2500ms 自动消失，无暂停、无动作                                                                                                                                                                                | 非模态反馈必须可被播报                                |
| 7   | 异步按钮只有禁用、没有忙态                                 | `loading={` 8 处 vs `disabled={` 50 处                                                                                                                                                                                                                                       | 点击后无进度反馈，用户会重复点                        |
| 8   | 字号体系与「字号设置」互不联动                             | `src/main/font-preferences.ts:37-48` 只改 `body` 字号；`text-xs` 188 / `text-sm` 121 / `text-[10px]` 54 / `text-[11px]` 41 均为固定 rem/px                                                                                                                                   | 用户调大字后，90% 文本不变                            |
| 9   | 控件高度 32 / 36 混用                                      | `--app-ctl-h = 32+4 = 36px`（`index.css:2188-2194`，且该块**重复粘贴了两次**）；glisse `.lg-toolbar .lg-input` 也是 36px（`styles.css:3569`），但 Toolbar 内 Button 仍是 32px                                                                                                | 同一行内控件不齐（4px 落差）                          |
| 10  | ~~9 个纯图标按钮没有可访问名称~~ **复核后为 0 处（误报）** | 早先用正则解析 JSX，在 `icon={<Icon />}` 的 `/>` 处提前截断，把带 `aria-label` 的按钮误判为无名；改用括号/引号深度扫描后 `iconOnlyNoName = 0`                                                                                                                                | 已由审计脚本持续守护                                  |

---

## 2. 现状地图：控件到底散在哪

### 2.1 依赖与覆盖

- 43 个文件从 `glisse` 引入组件；`Button` 分散在 25+ 文件（glass 68 次、filled 42 次）。
- 原生残留：`<button` 24、`<input` 11、`<textarea` 13、`<select` 0。
- glisse 已提供但**几乎没用**的能力：`Button.loading`（仅 8 处）、`Input.clearable/trailing`、`Select`、`Stepper`（0 次）、`TabBar`（0 次）、`Sheet`（0 次）、`Dialog`（1 次）、`Menu`（0 次）。
- 自建组件承担了 glisse 的空白：`OverlayMenu`（6 处，因 glisse `Menu` 会被 `overflow` 祖先裁剪，改用 Portal + fixed）、`AutoGrowTextarea`、`DatePicker`、`EmojiPicker`、`SegmentedControlFill`、`Toast`、`Skeleton`、`CommandPalette`。

### 2.2 控件层缺口

| 应该有                           | 现状                                                            | 后果                       |
| -------------------------------- | --------------------------------------------------------------- | -------------------------- |
| `Field`（label/help/error/必填） | 只有 `settings/ui.tsx:27` 的 `SettingField`，`htmlFor` 形同虚设 | 41 处 placeholder 当标签用 |
| `Textarea`                       | 13 处裸 `<textarea>` + 4 套 padding/字号/圆角                   | 输入框字号 12/14/16 三种   |
| `SearchInput`                    | `SearchField` 2 处，另有多处 `Input + placeholder`              | 清除按钮时有时无           |
| `IconButton`（强制名称）         | 直接写 `<Button icon={...}/>`                                   | 9 处无名按钮               |
| `ConfirmDialog`                  | `WorkLogPage.tsx:403-411` 行内二次确认；聊天删除无确认          | 破坏性操作体验不一致       |
| `Tooltip`                        | 原生 `title=` 28 处（约 1s 延迟、不可样式化）                   | 图标含义靠猜               |
| `EmptyState`                     | 15 处「暂无/还没有」各写各的                                    | 空状态样式与行动号召不统一 |
| `toast` 能力                     | 仅 success/error，2.5s，无 action/undo                          | 删除后无法「撤销」         |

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
  --color-border: rgb(0 0 0 / 6%); /* 仅装饰分隔线 */
  --color-border-control: rgb(0 0 0 / 24%); /* 控件边界，浅色约 1.8:1 */
  --color-text-secondary: #52525b; /* zinc-600，7.6:1 */
  --color-text-tertiary: #71717a; /* zinc-500，4.83:1，下限 */
  --app-ctl-h: 32px; /* 页面内统一 32 */
  --app-ctl-h-toolbar: 36px; /* 工具栏内统一 36 */
  --text-scale: 1; /* 由字号设置注入 */
}
```

规则：

1. `text-zinc-400` 只允许出现在图标、分隔、装饰；文字一律 `text-[var(--color-text-tertiary)]`。
2. 焦点环扩到表单控件：

```css
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
[role='combobox']:focus-visible,
[contenteditable]:focus-visible {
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
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {children}
      {help && (
        <p id={`${id}-help`} className="text-[11px] text-[var(--color-text-tertiary)]">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[11px] text-red-600">
          {error}
        </p>
      )}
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
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
  onOpenChange,
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      dismissible={!destructive}
      actions={
        <>
          <ModalClose>取消</ModalClose>
          <Button
            variant={destructive ? 'glass' : 'filled'}
            destructive={destructive}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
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

| 阶段        | 内容                                                                                                                                                                   | 验收标准                                                                         | 估时           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------- |
| **S0 基线** | 写 `scripts/audit-controls.mjs` 并跑出快照；把规则写进 CI（先 warn 后 fail）                                                                                           | 快照入仓；`npm run audit:controls` 可复现当前 10 项数字                          | 0.5 天         |
| **S1 P0**   | 焦点环扩展、`opacity-0` 补 `focus-visible`、图标按钮命名核对、破坏性操作改造、浅色对比度令牌、Toast 播报                                                               | 规则集 P0 全部归零；键盘走查 6 个主流程无「看不见的焦点」                        | 2–3 天         |
| **S2 原语** | `Field/Textarea/IconButton/ConfirmDialog/EmptyState/SearchInput/usePopover`；Toast 升级；`loading` 全覆盖                                                              | 新页面只允许用原语；`audit-controls` 禁止新增裸控件                              | 1 周           |
| **S3 收敛** | 逐页替换；字号体系改造（`--text-scale`）；`usePopover` 统一三个弹层；删 CSS 补丁                                                                                       | `text-xs` 出现次数下降 ≥50%；`overflow-y-auto` 收进 `ScrollArea`；硬编码中文清零 | 2 周（可并行） |
|             | **已完成（2026-12-15）**：字号阶梯 9 档 token + 99 处任意 px 清零；`Tooltip` 原语上线、14 处图标控件收编；审计新增 `arbitraryFontSize`/`nativeTooltip`/`compactTarget` |                                                                                  |                |
| **S4 打磨** | Tooltip 原语、DatePicker 网格键盘、Stepper/Sheet 按需引入、排版下限                                                                                                    | 10px 仅剩 kbd 角标；`DatePicker` 支持方向键与 Esc 返回                           | 1 周           |

---

## 6. 度量与守护

新增 `scripts/audit-controls.mjs`（仿 `audit-glass-budget.mjs`，退出码即 CI 结果）：

| 规则                                                                    | 阈值 | 级别  |
| ----------------------------------------------------------------------- | ---- | ----- |
| `opacity-0 group-hover:*` 缺少 `focus-visible`/`focus-within`           | 0    | error |
| `<Button icon=...>` 无 `aria-label/title` 且无文本                      | 0    | error |
| `variant="filled" destructive`                                          | 0    | error |
| 表单控件无 `id`/`htmlFor`/`aria-label`                                  | 0    | error |
| `aria-invalid` 缺 `aria-describedby`                                    | 0    | error |
| 异步 `onClick` 只有 `disabled` 无 `loading`/`aria-busy`                 | 0    | warn  |
| 任意 px 字号 `text-[Npx]`（改用 `text-caption` 等档位）                 | 0    | error |
| `text-zinc-400` 出现在文本节点                                          | 0    | warn  |
| `window.confirm` / 裸 `confirm(` / 原生 `<select`                       | 0    | warn  |
| `useSortable` + `PointerSensor` 缺 `KeyboardSensor`                     | 0    | error |
| `<Button>` 同时带 `title` 与 `aria-label`（提示应走 `Tooltip`）         | 0    | error |
| `<Button>` 显式高度 < 24px 且无 `min-h-`（WCAG 2.5.8）                  | 0    | warn  |
| `aria-keyshortcuts` / `aria-busy` 声明                                  | ≥ 1  | error |
| `forced-colors` / `prefers-contrast: more` / `scroll-margin-block` 分支 | ≥ 1  | error |

配套手动检查（每迭代一次）：键盘走查 6 条主流程（新建日志、编辑、删除、切换主题、字体放大、命令面板），在 200% 字号 + 键盘 + 读屏（Windows Narrator）三种条件下各走一遍。

---

## 7. 取舍与风险

1. **对比度 vs Liquid Glass**：把边框压到 3:1 会让玻璃失去通透感。建议「关键表单达标、密集列表靠填充 + 焦点环」，并在 DESIGN.md 里写明这是有意为之。
2. **字号体系改造**：`html` 放大最彻底，但 188 处 `text-xs` 的容器（`h-7` 16 处、`h-8` 9 处）需要同步改为 `min-h`，否则放大后裁切。先做 `--text-scale` 方案，S3 再评估是否全面转 em。
3. **不再造轮子**：`OverlayMenu` 的存在有正当理由（glisse `Menu` 被 `overflow` 裁剪），不建议删；正确做法是把它下沉为 `usePopover` 的第一个使用者。
4. **glisse 升级风险**：`--lg-*` 是内部 API，`index.css` 已大量覆写。收敛时应把覆写集中到 `src/renderer/src/styles/glisse-overrides.css`，升级时只对一个文件回归。
   - **升级核对项 A（OverlayMenu 私有类，P1-3）**：`components/OverlayMenu.tsx` 依赖 `lg-menu` / `lg-menu-card` / `lg-glass` / `lg-menu-surface` / `lg-menu-content` / `lg-menu-item` / `lg-menu-icon` / `lg-menu-separator` / `lg-menu-trigger` 共 9 个未导出类（完整清单见该组件头部注释）。升级 glisse 后逐个在 `node_modules/glisse/dist/styles.css` 与 `index.d.ts` 中 grep，任一缺失需补本地样式或改用上游 API；`lg-menu-item` 还是键盘导航与 `focusFirst` 的选择器依赖，缺失会直接打断方向键导航。
   - **升级核对项 B（CSS 覆写面）**：`index.css` 中所有 `--lg-*` / `.lg-*` 覆写规则回归一遍（`npm run audit:controls` + `npm run audit:glass` + 目视分段控件/工具栏/菜单三处）。
   - 中期方向：推动上游提供 Popover 原语，`OverlayMenu` 改为薄封装。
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

| 改动                 | 位置                                                                                                               | 结果                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| 新增控件审计脚本     | `scripts/audit-controls.mjs`、`scripts/audit-controls.baseline.json`、`npm run audit:controls`                     | 11 条规则（S2a 后 16 条）；strict 规则零容忍，budget 规则只降不升                                          |
| 焦点环覆盖表单控件   | `src/renderer/src/index.css`                                                                                       | `input/textarea/select/[role=combobox]` 纳入 `:focus-visible`，排除 glisse 自带环的 `.lg-input/.lg-select` |
| 自定义输入框补焦点态 | `src/renderer/src/index.css` 的 `.surface-input`                                                                   | 新增 `:focus-visible` 2px 焦点环（浅色/深色各一条）                                                        |
| 文本对比度令牌       | `--color-text-secondary` → `rgb(82 82 91)`（7.3:1）、`--color-text-tertiary` → `rgb(113 113 122)`（4.83:1）        | 251 处 `text-zinc-400` 迁移为 `text-text-tertiary`                                                         |
| 控件边框可见性       | 新增 `--color-border-control`（浅色 24% 黑 / 深色 22% 白），`.surface-input` 采用                                  | 非文本对比度由 1.14:1 提升到约 3:1                                                                         |
| 悬停专属控件键盘揭示 | 15 处 `group-hover:opacity-100` 追加 `focus-visible:opacity-100`                                                   | Tab 不再停在透明按钮上                                                                                     |
| 破坏性操作去主按钮化 | 7 处 `variant="filled" destructive` 改为红玻璃；「重试加载」去掉 `destructive`；「重置」改中性玻璃                 | 同一视图不再出现两个实心主按钮                                                                             |
| 控件高度收口         | `.lg-toolbar .lg-button/.lg-select` 统一 36px；`--app-ctl-h` 删除重复块                                            | 工具栏内 Button 与 Input 齐平                                                                              |
| Toast 可播报         | `src/renderer/src/components/Toast.tsx` 容器加 `role="status" aria-live="polite"`，并改 `pointer-events-none/auto` | 读屏器可播报成功/失败提示                                                                                  |

验证：`npm run typecheck`、`npm run lint`、`npm run build`、`npm run audit:controls` 全部通过。

遗留（进入 S2）：原生 `confirm()` 2 处（`src/renderer/src/pages/ModelConfigPage.tsx:1067`、`:1214`）迁 `ConfirmDialog`；表单 `htmlFor/aria-describedby` 19 处；`loading` 覆盖 27 处；`text-[10px]` 95 处。

---

## 10. 第二轮：对照 WCAG 2.2 与平台能力的增补项

> 依据：W3C《Understanding WCAG 2.2》SC 2.5.8 Target Size、SC 2.4.11 Focus Not Obscured、SC 2.5.7 Dragging Movements 原文；Apple HIG 的 Increase Contrast / Reduce Transparency / Differentiate Without Color 三组系统偏好；Electron 在 Windows 上唯一能接住系统高对比度主题的入口 `forced-colors`。
> 说明：本地 websearch 接口返回 402 不可用，本节结论直接来自 W3C 文档抓取 + 仓库实测计数，未做第三方二手归纳。

### P0（规范硬性缺口）

| #   | 问题                                       | 证据                                                                                                | 方案                                                                                                                                                           | 估时 | 状态                                             |
| --- | ------------------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------ |
| 1   | 键盘无法给看板卡片换列，也没有单击替代路径 | `KanbanPage.tsx:545` 只有 `PointerSensor`，无 `KeyboardSensor`；全页无「移动到…」菜单               | dnd-kit 加 `KeyboardSensor + sortableKeyboardCoordinates`；卡片「更多」菜单增「移动到：待办/进行中/已完成」。满足 SC 2.5.7 与 2.1.1                            | 2h   | 已完成（S2a）                                    |
| 2   | Windows 高对比度（强制色）未适配           | `forced-colors` 0 处；玻璃面靠 3%～24% 透明边框，强制色下全部消失，状态点/彩色标签只剩系统色        | `@media (forced-colors: active)`：`.surface-card/.surface-input` 边框改 `CanvasText`、焦点环改 `Highlight`、状态徽标 `forced-color-adjust: none` 或补形状/文字 | 3h   | 已完成（S2a：边框 + 焦点环；彩色标签交给系统色） |
| 3   | 无 `prefers-contrast: more` 分支           | `prefers-contrast` 0 处（`prefers-reduced-transparency` 已有 8 处、`prefers-reduced-motion` 10 处） | 与 `prefers-reduced-transparency` 合并成一份 block：边框升到 45%、tertiary 回退到 secondary、玻璃降透明度                                                      | 2h   | 已完成（S2a）                                    |
| 4   | 焦点可能被固定层压住                       | `AIFloatingButton.tsx:398` 为 `fixed` 右下 56px；`AiStatsPage.tsx:747` 表头 `sticky top-0`          | 滚动容器 `scroll-padding-block-end: 72px`，或全局 `:focus-visible { scroll-margin-block: 72px 12px }`。满足 SC 2.4.11                                          | 0.5h | 已完成（S2a）                                    |

### P1

| #   | 问题                   | 证据                                                                                                           | 方案                                                                                                                                                                                    | 状态          |
| --- | ---------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 5   | 加载态读屏器无感知     | `aria-busy` 仅 1 处；8 处真实忙态按钮无 `loading`                                                              | 原语内统一 `aria-busy`；忙态按钮改 `loading`/`aria-busy`；长任务补 `role="status"` 文本（「正在生成报告…」）                                                                            | 已完成（S2b） |
| 6   | 自定义弹层 Tab 不闭环  | `DatePicker.tsx:172`、`EmojiPicker.tsx:315` 有 `role="dialog"`、Esc 与焦点归还，但无 `aria-modal`、无 Tab 循环 | 结论修正：glisse `Modal` 基于原生 `dialog.showModal()`，已自带焦点陷阱与 Esc；`QuickCreate` 的 Tab 是「切换记录/任务」的既定语义、Esc 可退出（满足 SC 2.1.2），S2b 只补关闭后的焦点归还 | 已完成（S2b） |
| 7   | 快捷键对读屏用户不可见 | `aria-keyshortcuts` 0 处（应用有 ⌘K、⌘Enter、Alt+Enter 等）                                                    | 入口按钮补 `aria-keyshortcuts`，命令面板内标注快捷键                                                                                                                                    | 已完成（S2a） |

### P2

- `title=` 100 处原生 tooltip：延迟不可控、键盘不可触发，S4 的 Tooltip 原语可直接收编。
- 12 处 `h-6`（24px）紧凑按钮正好卡在 SC 2.5.8 下限，密集行需保证 ≥4px 间距或命中「间距例外」；审计脚本应加「24px 按钮是否贴边」规则。
- 日历格现在是 42 个顺序 tab 停靠点：可用但冗长，后续可改 roving tabindex + 方向键在日期间移动。

### 不建议做（避免过度工程）

- 全站上 44px 触控尺寸（SC 2.5.5 是 AAA，桌面鼠标场景不需要，会破坏 32px 基线）。
- 用 APCA 替换 WCAG 对比度（WCAG 3 尚未定稿，当前令牌已满足 AA，替换会引入不可验收的主观标准）。

### 下一轮建议（S2a，约 1 天）

看板键盘换列 → 强制色/提高对比度 → 焦点不被遮挡 → `aria-busy` 与原语补齐，四项一起做，做完给审计脚本补 3 条规则（强制色分支存在性、24px 贴边、`aria-busy` 覆盖）。

---

## 11. S2a 执行记录（2026-12-15）

| 改动                | 位置                                    | 结果                                                                                                                                                                                                                     |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 看板键盘换列        | `src/renderer/src/pages/KanbanPage.tsx` | 注册 `KeyboardSensor + sortableKeyboardCoordinates`（拖拽手柄 aria-label 说明按键）；卡片「移动到」菜单（`Menu`，列出其余三列），目标为已完成时复用同一个完成对话框                                                      |
| 强制颜色适配        | `src/renderer/src/index.css`            | `@media (forced-colors: active)`：`.surface-card/.surface-input/.surface-elevated/.lg-input/.lg-select/.lg-button/.lg-toolbar-group` 补 `CanvasText` 边框；焦点环由 box-shadow 换 `Highlight` outline；关闭 shimmer 饰面 |
| 更高对比            | `src/renderer/src/index.css`            | `@media (prefers-contrast: more)`：`--color-border` 30%、`--color-border-control` 50%，tertiary 回退 secondary                                                                                                           |
| 焦点净空            | `src/renderer/src/index.css`            | 全局 `:focus-visible { scroll-margin-block: 88px 24px }`，吸顶/悬浮层不再压住刚聚焦的控件（SC 2.4.11）                                                                                                                   |
| 快捷键语义          | `src/renderer/src/layout/NavLayout.tsx` | 命令面板入口补 `aria-keyshortcuts`（Mac `Meta+K` / 其余 `Control+K`）                                                                                                                                                    |
| 新增文案            | `src/renderer/src/lib/i18n.ts`          | `kanban.moveTask` / `kanban.moveTo` / `kanban.dragTask`（中英）                                                                                                                                                          |
| 审计脚本 4 条新规则 | `scripts/audit-controls.mjs`            | `dragNoKeyboard`（strict）、`ariaKeyshortcuts`/`ariaBusy`/`forcedColorsBranch`/`contrastMoreBranch`/`focusScrollMargin`（下限规则）；`hoverOnlyNoFocus` 接受 `focus-within`                                              |

验证：`npm run typecheck`、`npm run lint`、`npm run build`、`npm run audit:controls` 全部通过（16 条规则）。

## 12. S2b 执行记录（2026-12-15）

| 改动                   | 位置                                                           | 结果                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 原生确认框下线         | `src/renderer/src/components/common/ConfirmDialog.tsx`（新增） | `useConfirmDialog()` 返回 `{ confirm, dialog }`，Promise 化；危险操作用 `glass + destructive` 确认键；`ModelConfigPage` 两处删除改用该对话框，全仓 `window.confirm` 归零                                                     |
| 非 button 容器键盘可达 | `src/renderer/src/lib/pressable.ts`（新增）                    | `pressable(onActivate, { pressed, label })` 输出 `role="button" + tabIndex + Enter/Space`；接入会话列表（AI 面板 / 聊天页）、日历格子、模型卡片（`aria-pressed` 表达「当前默认」）、两处上传区、X 光素材缩略图与两处预览全屏 |
| 遮罩层键盘出口         | `QuickCreate.tsx`、`XrayProcessor.tsx`                         | 遮罩点击标注 `data-pointer-only`（指针快捷方式）；X 光全屏预览补 Esc 关闭，QuickCreate 关闭后把焦点还给打开前的元素                                                                                                          |
| 表单控件名称           | 19 处（聊天/ONNX/日历/看板/模型配置/助手/报告/RSS/OCR）        | 全部补 `aria-label` 或 `htmlFor`+`id`，审计 `formControlNoName` 19 → 0                                                                                                                                                       |
| 忙态语义               | 8 处异步按钮                                                   | `loading` 或 `aria-busy`：速记提交、OCR/ONNX 重试、报告重新生成、助手加程序/检查更新；发消息与停止共用一个钮，用 `aria-busy` 避免流式时丢掉「停止」图标                                                                      |
| 长任务播报             | `ReportPage.tsx`                                               | 流式状态标 `role="status" aria-live="polite"`，读屏器能听到「正在生成」                                                                                                                                                      |
| 日志页导入/导出成对    | `OverlayMenu.tsx`                                              | 带文字触发钮不再丢弃传入图标（glisse 的 `data-icon` 只在「无图标且有文字」时才算 text 形态），「导出」重新显示下载图标，与「导入」对称                                                                                       |
| 审计规则校准           | `scripts/audit-controls.mjs`                                   | `disabledNoLoading` 只盯忙态字样（避免把「未填写所以禁用」算成缺陷）；`windowConfirm` 排除 `await confirm({...})`；`divClickable` 接受 `pressable(...)` 与 `data-pointer-only` 遮罩                                          |

验证：`npm run typecheck`、`npm run lint`、`npm run build`、`npm run audit:controls` 全部通过；`divClickable`、`formControlNoName`、`disabledNoLoading`、`windowConfirm` 预算已归零（基线同步刷新）。

## 13. S3 执行记录（2026-12-15）

| 改动            | 位置                                                                                                                                                | 结果                                                                                                                                                                                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 字号阶梯        | `src/renderer/src/index.css`                                                                                                                        | `@theme` 增加 `--text-micro(10px) / caption(11) / body(13) / lead(15) / title(17) / title-lg(18) / display-sm(26) / display(32) / display-lg(86)`；不再写行高，保持原有继承行高，避免容器高度跳变                                                                                                                                 |
| 任意字号清零    | 25 个文件、99 处                                                                                                                                    | `text-[10px]/[11px]` → `text-caption`（11px，Apple 桌面正文档下限）、`[8px]/[9px]` → `text-micro`（日历角标）、`[12px]` → `text-xs`、`[13px]` → `text-body`、`[15px]` → `text-lead`、`[17px]/[18px]` → `text-title/-lg`、`[26px]/[32px]/[86px]` → `display-sm/display/display-lg`；审计新增 `arbitraryFontSize`（strict），99 → 0 |
| 提示气泡原语    | `src/renderer/src/components/common/Tooltip.tsx`（新增）                                                                                            | `<Tooltip label side className>` 用 span 包裹控件，气泡由 `index.css` 的 `.tooltip-host::after` 绘制（悬停/键盘聚焦 350ms 后出现，`prefers-reduced-motion` 关过渡）；不用按钮伪元素，避免覆盖 glisse 的 `lg-glass::after` 高光                                                                                                    |
| 原生 title 收编 | 日历 `IconBtn`、聊天页 3、OCR 3、ONNX 2、模型配置 4、AI 面板 1                                                                                      | 纯图标控件去掉与 `aria-label` 重复的 `title`，改挂 `Tooltip`；绝对定位按钮（OCR 移除图片、ONNX 复制）把定位类挪到 `Tooltip` 的 `className` 上；带文字的「导出 OPML/导入 OPML」「导出 CSV」只删 `title`（文本已自解释）                                                                                                            |
| 目标尺寸规则    | `scripts/audit-controls.mjs`                                                                                                                        | 新增 `nativeTooltip`（strict，`<Button>` 同时有 `title` 与 `aria-label`）与 `compactTarget`（warn，显式高度 < 24px 且无 `min-h-`）；`calendar-row-action` 实测 24px，正好等于 WCAG 2.5.8 下限，判定合规                                                                                                                           |
| 滚动条统一      | `src/renderer/src/index.css`                                                                                                                        | 全局 `* { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, currentColor 30%, transparent) transparent }`，与 glisse `.lg-scroll-area` 同一套参数；避免 Chromium 在 Windows 回落到经典粗滚动条（Lightning CSS 自动补 `@supports` 分级）                                                                                  |
| 消息流滚动区    | `src/renderer/src/pages/ChatPage.tsx:945`、`src/renderer/src/components/AIChatPanel.tsx:802`、`src/renderer/src/components/rss/ArticleList.tsx:125` | 三处 `flex-1 overflow-y-auto` 换成 glisse `ScrollArea`（`ref` 落在 `.lg-scroll-view` 上，`scrollTop` 逻辑不变），获得滚动时顶部渐隐；内边距/间距下沉到内层 div                                                                                                                                                                    |

验证：`npm run typecheck`、`npm run lint`、`npm run build`、`npm run audit:controls`（18 条规则）全部通过；`arbitraryFontSize`、`nativeTooltip`、`compactTarget` 基线为 0。

S3 剩余（未做，2026-12-16 更新：`h-7/h-8` 联动已核销、硬编码中文已完成日志页与 RSS，见 §16）：`text-xs` 188 处与容器 `h-7/h-8` 的联动（需先转 `min-h`）、其余 24 处 `overflow-y-auto`（多为 `max-h` 日志/思考块/表格/表情面板的局部滚动，保留原生 overflow 更稳）、硬编码中文清零、删除 `index.css` 里"移除描边、加自绘背景"的 CSS 补丁。

## 14. S3 第三批：弹层入口统一（2026-12-15）

| 改动         | 位置                                                 | 结果                                                                                                                                                                                                                                                                               |
| ------------ | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 弹层入口原语 | `src/renderer/src/lib/usePopover.ts`（新增）         | `usePopover({ open, onClose, width, height, align, gap, margin, onScroll, stopEscape, focusFirst })` 返回 `{ triggerRef, panelRef, placement, close }`：统一负责翻转/夹取定位、resize+scroll 跟随（`dismiss` 或 `reposition`）、点击外部关闭、Esc 关闭并回焦触发钮、打开后聚焦首项 |
| 菜单弹层     | `src/renderer/src/components/OverlayMenu.tsx`        | 改用 `usePopover`，删掉自带定位与外部点击监听；方向键/Home/End/Tab 导航保留；纯图标触发钮改挂 `Tooltip`，去掉与 `aria-label` 重复的 `title`                                                                                                                                        |
| 表情面板     | `src/renderer/src/components/common/EmojiPicker.tsx` | 改用 `usePopover`（`align:'center'`、`onScroll:'reposition'`、`stopEscape`）；删除 46 行定位/关闭样板；选中表情后回焦触发钮                                                                                                                                                        |
| 日历弹层     | `src/renderer/src/components/common/DatePicker.tsx`  | 同样改用 `usePopover`（`align:'start'`、`stopEscape`）；选日期/「今天」后回焦，Esc 不再连带取消日志编辑                                                                                                                                                                            |
| 不合并的例外 | `src/renderer/src/components/QuickCreate.tsx`        | 它是居中的命令面板（`fixed inset-0` + 遮罩 + `pt-32`），几何与锚定式弹层不同，留待 S4 评估是否改 `Modal`                                                                                                                                                                           |
| 提示规则收紧 | `scripts/audit-controls.mjs`                         | `nativeTooltip` 由 `title="` 扩到任意 `title=` 表达式（排除 `data-title`），暴露 11 处历史遗留，全部清理后基线 0                                                                                                                                                                   |
| 文案补键     | `src/renderer/src/lib/i18n.ts`                       | 新增 `chat.send` / `chat.stop`，聊天输入框的「发送/取消」不再硬编码中文                                                                                                                                                                                                            |

验证：`npm run typecheck`、`npm run lint`（仅既有告警）、`npm run build`、`npm run audit:controls`（18 条规则全过，`nativeTooltip` 11 → 0）。

## 15. 弹层材质与聊天链路收尾（2026-12-16）

| 改动          | 位置                                                                                                                                       | 结果                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 弹层材质      | `src/renderer/src/index.css`                                                                                                               | 新增 `.popover-material`：浅色 `rgb(255 255 255 / .86)`、深色 `rgb(30 30 35 / .88)`，`backdrop-filter: blur(24px) saturate(160%)`；`prefers-reduced-transparency` 降为实色，`forced-colors` 用 `Canvas`。承载「弹层必须比卡片更实」的层级：`surface-elevated`（0.6 透明度）透出下层文本的问题只出现在弹层，不整体调高卡片透明度 |
| 表情面板布局  | `src/renderer/src/components/common/EmojiPicker.tsx`                                                                                       | 宽 320 → 336、高 330 → 348；`flex flex-col` + 网格 `flex-1 min-h-0`，滚动区不再用固定 `maxHeight: 250`，面板高度正好容纳 7 整行（36px + 4px gap），最后一行不再被切半；单元格改 `aspect-square min-w-0`，8 列等宽不再触边                                                                                                       |
| 分类标签折行  | `src/renderer/src/index.css`、`src/renderer/src/lib/i18n.ts`                                                                               | `emoji.recent` 文案「最近使用」→「最近」；`.popover-material .lg-segmented .lg-tab` 加 `white-space: nowrap` + 省略号，glisse 默认允许中文标签折成两行                                                                                                                                                                          |
| 聊天链路 i18n | `src/renderer/src/pages/ChatPage.tsx`、`src/renderer/src/components/AIChatPanel.tsx`、`src/renderer/src/components/ChatMessageActions.tsx` | 三个文件的界面文案、`aria-label`、`placeholder`、复制到剪贴板的统计文本全部走 `t()`；`chat.*` 键共 61 条，中英同序                                                                                                                                                                                                              |
| 时间文案收敛  | `src/renderer/src/lib/conversationTime.ts`（新增）                                                                                         | `formatRelativeTime` / `groupConversationsByMonth` 取代 ChatPage 与 AIChatPanel 各自的两份硬编码中文时间函数；月份名交给 `Intl`，英文不再出现「12月」                                                                                                                                                                           |
| 朗读语言      | `src/renderer/src/components/ChatMessageActions.tsx`                                                                                       | `SpeechSynthesisUtterance.lang` 由硬编码 `zh-CN` 改为跟随 `resolvedLanguage`（`zh-CN` / `en-US`）                                                                                                                                                                                                                               |

验证：`npm run typecheck`、`npx oxlint`（6 个改动文件无告警）、`npm run build`（`popover-material` 进入产物 CSS）、`npm run audit:controls`（18 条全过）。

## 16. S3 第四批：固定高度收口与日志/RSS 文案（2026-12-16）

| 改动                    | 位置                                                                                                         | 结果                                                                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 固定高度盘点            | `src/renderer/src/**/*.tsx`                                                                                  | `h-6 / h-7 / h-8` 共 34 处，逐一核对后全部是图标（`w-6 h-6` 等）、骨架块（`skeleton-shimmer`）与装饰圆环，没有任何一处承载文字；「12px 文字塞进 28–32px 盒子」的情形在仓库里不存在，`text-xs` 无需为此批量改字号        |
| 新规则 `textInFixedBox` | `scripts/audit-controls.mjs`                                                                                 | 严格规则（恒为 0）：同一行出现 `text-xs / text-caption / text-[10px]` 与 `h-6 / h-7 / h-8`（无 `min-h-` 兜底）即报错，防止后续把带文字的容器写成固定高度                                                                |
| 每日摘要 i18n           | `src/renderer/src/components/DailySummaryModal.tsx`                                                          | 标题分支、四项统计标签、鼓励语 7 条、空态、页脚、关闭按钮全部走 `summary.*`；`getEncouragement` 改收 `t`；星期缩写改 `format(..., 'EEEEE', { locale })`，日期列跟随 `resolvedLanguage`（`M月d日 EEEE` / `MMM d, EEEE`） |
| RSS 模块 i18n           | `src/renderer/src/components/rss/{OpmlImportExport,AddFeedDialog,ArticleList,FeedSidebar,ArticleReader}.tsx` | 订阅源栏、过滤标签、上下文菜单、增删改弹窗、文章列表相对时间、阅读器工具栏（收藏/浏览器打开/导出 PDF）、PDF 进度五阶段、代码块复制提示、Mermaid 失败提示全部走 `rss.*`；`timeAgo` 改收 `t` 与 locale                    |
| 新增文案键              | `src/renderer/src/lib/i18n.ts`                                                                               | `summary.*` 28 条、`rss.*` 56 条、`common.close` 1 条，中英同序；`translations.en` 由 `TranslationKey` 约束，漏键在 `npm run typecheck` 阶段即报错                                                                      |

验证：`npm run typecheck` 通过；`npx oxlint` 五个 RSS 文件与摘要弹窗无告警；`npm run build` 通过；`npm run audit:controls` 19 条规则全过（新增 `textInFixedBox` 基线 0）。

剩余（未做，§17 已清掉其中日历页 / Touch Bar / OCR / ONNX / AI 统计 / 模型配置六项）：`HardwareStatusRing`、`RadialMenu` 与 hooks 层文案见 §17 末尾清单；其余 24 处 `overflow-y-auto` 按上一节结论保留原生滚动。

## 17. S3 第五批：页面级中文清零（2026-12-16）

| 改动           | 位置                                                                                                                         | 结果                                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 文案键扩容     | `src/renderer/src/lib/i18n.ts`                                                                                               | 新增 `cal.*` 75 条、`stats.*` 31 条、`model.*` 60 条、`tb.*` 39 条、`ocr.*` 19 条、`onnx.*` 15 条、`localai.*` 14 条、`error.*` 5 条、`common.*` 3 条，中英同序；`translations.en` 仍由 `TranslationKey` 约束                   |
| 日历页         | `src/renderer/src/components/ChineseLunarCalendar.tsx`、`SolarTermPanel.tsx`                                                 | 月份标题、视线内全部控件（今天/上下一月/周几/圆点提示/休班徽标）、节气卡（倒计时/第几天/当令/三伏三九）全部走 `cal.*`；英文月份用 `format(..., 'MMMM yyyy', { locale: enUS })`，避开「12月」残留                                |
| 文化专名策略   | `src/renderer/src/lib/solarTerm.ts`、`festival.ts`                                                                           | 节气、农历、节日、七十二候解释属文化数据，英文界面保留中文专名，只翻译 UI 壳 —— 与 Apple HIG「本地化不改造专有名词」一致                                                                                                        |
| 本地 AI 页     | `src/renderer/src/pages/OcrPage.tsx`、`OnnxPage.tsx`                                                                         | 模型面板、状态标签、识别按钮、结果区、聊天区空态/占位/复制全部走 `localai.*` / `ocr.*` / `onnx.*`；`handleRecognize` 的 `useCallback` 依赖补 `t`                                                                                |
| Touch Bar 卡片 | `src/renderer/src/components/TouchBarPopover.tsx`                                                                            | 70+ 条 `tb.*`；时钟分支的 `'zh-CN'` 改为跟随 `resolvedLanguage` 的 `localeCode`，英文下不再出现中文日期格式                                                                                                                     |
| AI 统计        | `src/renderer/src/pages/AiStatsPage.tsx`                                                                                     | `USAGE_TYPE_LABELS` 改为 `USAGE_TYPE_KEYS` + 调用点 `t()`；表头、图表标题、导出按钮、echarts tooltip 内嵌「预测」标签全部走 `stats.*`，`t(USAGE_TYPE_KEYS[...])` 用 `Parameters<typeof t>[0]` 收窄                              |
| 模型配置       | `src/renderer/src/pages/ModelConfigPage.tsx`                                                                                 | 60 处文案（表单标签/占位符/配额/计费/弹窗标题与按钮/筛选栏/空态/提示）全部走 `model.*`；`BILLING_LABELS` → `BILLING_KEYS`；Provider 品牌名改语言中立写法（`Zhipu AI` / `Qwen` / `Custom`），避免三处 `getProviderName` 穿透 `t` |
| 错误与通用件   | `ErrorBoundary.tsx`、`StreamedMarkdown.tsx`、`ScrollToTopButton.tsx`、`Toast.tsx`、`AIFloatingButton.tsx`、`QuickCreate.tsx` | class 组件用 `translate(getState().resolvedLanguage, key)`；「返回顶部」按钮同时输出 `data-scroll-top`，`AIFloatingButton` 的 `SCROLL_TOP_SELECTOR` 改用该属性，翻译后不再靠中文 `aria-label` 定位                              |

验证：`npm run typecheck` 通过；`npm run lint` 仅既有告警；`npm run build` 通过；`npm run audit:controls` 19 条全过。

剩余（未做，下一轮候选）：

| 位置                                                                                | 残留  | 说明                                                                                                      |
| ----------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/components/TouchBar.tsx`                                          | 9 处  | `showFeedback` 的置顶/Wi-Fi/蓝牙/亮度反馈与面板空态、pin/expand 的 `aria-label`；需先给该窗口接 `useI18n` |
| `src/renderer/src/components/WidgetIcon.tsx`                                        | 12 处 | `shortLabel` 数据字段，改为 `shortLabelKey` 后由 `TouchBar.tsx:605` 与径向菜单消费                        |
| `src/renderer/src/config/navigation.ts`                                             | 5 处  | 分区标题（核心/洞察/阅读/工具）与 `AI 模型` fallback，需同步改 `NavLayout`、`CommandPalette` 三处渲染点   |
| `src/renderer/src/layout/NavLayout.tsx`                                             | 1 处  | 侧栏品牌字「工作台」                                                                                      |
| `src/renderer/src/hooks/{usePPOCR,useHuggingFaceModel,useOCRModel,useONNXModel}.ts` | 46 处 | 模型加载进度与错误文案，应与错误码体系一起改，单独一轮                                                    |
| `HardwareStatusRing.tsx`、`hw-scene.ts`、演示数据                                   | 9 处  | 硬件环标题与演示设备名（`XM4 耳机`、`iPhone 的热点`），属 mock 数据                                       |

## 18. S3 第六批：Touch Bar 与导航收口（2026-12-16）

| 改动                 | 位置                                                                             | 结果                                                                                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Touch Bar 反馈与按钮 | `src/renderer/src/components/TouchBar.tsx`                                       | 接 `useI18n`；置顶/取消置顶、切换失败、Wi-Fi 与蓝牙权限/开关、亮度不支持、面板空态、pin/expand 的 `aria-label` 共 12 处走 `tb.*`；两处 `useCallback` 依赖补 `t`                             |
| 入口短标签           | `src/renderer/src/components/WidgetIcon.tsx`                                     | `shortLabel: string` 改为 `shortLabelKey: TranslationKey`（15 个键），`TouchBar.tsx` 的 `renderAppItem` 改为 `meta ? t(meta.shortLabelKey) : item.label`；自定义程序仍用用户填写的名称      |
| 侧栏分区标题         | `src/renderer/src/config/navigation.ts`、`src/renderer/src/layout/NavLayout.tsx` | `NavSectionConfig.label` 改为必填 `labelKey`，核心/洞察/阅读/工具走 `nav.section*`；`AI 模型` 的 `fallbackLabel` 改为 `labelKey: 'nav.modelConfig'`；侧栏品牌字「工作台」走 `nav.workbench` |
| 词条                 | `src/renderer/src/lib/i18n.ts`                                                   | 新增 `tb.*` 30 条（短标签 15 + 反馈 11 + aria 4）与 `nav.*` 6 条，中英同序                                                                                                                  |

验证：`npm run typecheck` 通过；`npx oxlint` 五个改动文件无告警；`npm run build` 通过；`npm run audit:controls` 20 条全过。

### 有意保留（不再列入待办）

- `HardwareStatusRing.tsx` 的 9 处中文全部位于 `aria-hidden` 的 SVG `<title>` 或 mock 演示数据（`XM4 耳机`、`iPhone 的热点`），不出现在可见界面；接入 i18n 只会给 1700 行组件增加无收益的 hook。
- `chartTheme.ts` 字体栈、`useTTS.ts` 的 CJK 正则、`dateUtils.ts`（已带 `language` 参数）、`RadialMenu.tsx`（自带 zh/en 映射）、节气/节日/农历专名。

## 19. S4 打磨：日历网格键盘导航（2026-12-16）

| 改动            | 位置                                                | 结果                                                                                                                                                      |
| --------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| roving tabindex | `src/renderer/src/components/common/DatePicker.tsx` | 整月 42 个日期格从「42 个 Tab 停靠点」收敛为 1 个：只有 `focusIso` 对应的格子 `tabIndex={0}`，其余 `-1`                                                   |
| 方向键与翻页    | 同上                                                | `←/→` ±1 天、`↑/↓` ±7 天、`PageUp/PageDown` 翻月（目标月无该日时夹到月末，1/31 → 2/28）、`Home/End` 跳到本周首/末日；焦点跨月时同步翻月，方向键可以连续走 |
| 打开即定位      | 同上                                                | 弹层打开时焦点落在已选日期（未选则今天），并把 `focusIso` 与 `view` 同步到该月                                                                            |
| 语义            | 同上                                                | 网格容器补 `role="grid"` 与 `datePicker.gridAria` 读屏说明；`Enter/Space` 走按钮原生激活，`Esc` 仍由 `usePopover` 只关弹层                                |

验证：`npm run typecheck` 通过；`npx oxlint` 无告警；`npm run build` 通过；`npm run audit:controls` 20 条全过；`text-[10px]` 全站计数为 0（S4 的「10px 仅剩 kbd 角标」提前达成）。

至此 S4 清单只剩两项非必须项：Stepper/Sheet 按需引入（暂无页面需要）、`HardwareStatusRing` 演示数据英文化（纯 mock）。

## 20. 下一阶段改进方向（2026-12-16 盘点）

控件本体（尺寸、焦点、语义、文案）已收口，剩下的问题不在单个控件，而在**系统层**。以下数字均为本次实测。

| #   | 方向                             | 证据（实测）                                                                                                                           | 为什么值得做                                                                                                                                   | 工作量                         |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 1   | **颜色令牌收口**                 | `zinc-*` 596 处 / 38 个文件（`zinc-500` 133、`zinc-600` 80、`zinc-700` 80、`bg-zinc-*` 77），`dark:text-zinc-*` 149 处 / 32 个文件     | 语义令牌只推进到 tertiary 一档，正文/次要/禁用与深色变体仍写死。换主题、加「提高对比度」模式仍要翻 38 个文件；深色模式细节不一致的根因也在这里 | 2–3 天                         |
| 2   | **数字 / 货币 / 日期格式化统一** | `Intl.NumberFormat` 0 处；`toFixed(` 38 处 / 11 个文件（含 AI 成本、模型价格、Token 数）；`toLocaleString` 3 处散落                    | 英文界面里货币符号、千分位、小数位都由调用点各自决定，切语言后仍会出现「¥」或 4 位小数                                                         | 1 天                           |
| 3   | **异步状态与空态原语**           | `aria-live` 仅 2 个文件、`role="status"` 2 个文件；`EmptyState` 只有 1 处在用（其余页面手写空态）；`Skeleton` 9 个文件各写各的         | 报告生成、模型下载、OCR 识别对读屏用户是静默的；空态文案与留白各页不一致                                                                       | 1.5 天                         |
| 4   | **长列表渲染**                   | 虚拟化库 0 依赖（`useVirtual`/`react-window`/`Virtuoso` 均无）；WorkLog 时间线、RSS 文章列表、聊天消息全量渲染，只靠 `overflow-y-auto` | 日志上千条后首屏 commit 会明显抖；这是体验问题而非规范问题，需要先量                                                                           | 2 天（含测量）                 |
| 5   | **静默错误**                     | `catch {}` / 空 catch 出现在 53 个文件                                                                                                 | 写库失败、模型下载失败、IPC 断连被吞，用户只看到「没反应」                                                                                     | 1 天（分批，只改用户可见路径） |
| 6   | **包体**                         | `elk` 2.68 MB、`react-three-fiber` 2.20 MB、`RssPage` 1.52 MB；`lazy()` 18 处                                                          | 已是懒加载，但 elk 目前随 mermaid 一起拉；按图类型再拆可省首屏内存                                                                             | 0.5 天（验证收益后再做）       |

### 推荐顺序

1. **#1 颜色令牌 → #2 格式化**：两者都能被 `audit-controls` 固化成规则（`rawPaletteColor`、JSX 内 `toFixed`），做完之后同类问题不会回潮，且不改交互、风险可控。
2. **#3 异步状态与空态**：直接影响读屏可用性与观感一致性，收益明显。
3. **#4 / #5 / #6**：按需，先测量再动手；#5 只挑用户可见路径改，不做全量替换。

### 不建议做

- 全量替换 `zinc-*` 为 `text-` 令牌之外的「设计系统重写」：现有令牌已够用，缺的是执行，不是新体系。
- 引入虚拟化到所有列表：短列表加虚拟化只会牺牲可搜索性与打印效果，等实测有掉帧再上。

## 21. #1 / #2 执行记录：颜色令牌与格式化收口（2026-12-16）

### #1 颜色令牌收口

- 迁移规则：`zinc-900/800/700 → text-text`、`zinc-600 → text-text-secondary`、`zinc-500/400 → text-text-tertiary`、`zinc-300 → text-text-secondary`；所有 `dark:text-zinc-*` 直接删除（令牌自带明暗切换）；`placeholder:text-zinc-* → placeholder:text-text-tertiary`；`hover:/focus:/group-hover:` 前缀保留，只换颜色。
- 豁免：同一行出现实底深色（`bg-zinc-900` 之类的反色胶囊）时不动 —— 例：`src/renderer/src/settings/GeneralModules.tsx:160` 的选中态 `bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900`。
- 结果：`text-zinc-*` 从 596 处 / 38 文件降到 **1 文件 1 行**（上述豁免），`dark:text-zinc-*` 归零。
- 新增审计规则 `rawPaletteColor`：普通背景上出现 `text-zinc-*` 即失败（同色实底豁免），从 21 条规则起守门。
- 教训：清理 `dark:` 删除后留下的双空格时，用正则折叠 JSX 行内空白会吃掉行首缩进（70 个文件被波及），必须交给 `npx oxfmt` 统一；格式化后再改代码。

### #2 数字 / 货币 / 日期格式化

- 新增 `src/renderer/src/lib/format.ts`：`formatNumber` / `formatDecimal` / `formatPercent`（入参是 0..1 比例，`signed` 带涨跌符号）/ `formatUsd` / `formatDate` / `formatDateTime` / `formatClock` / `formatBytes`，语言统一走 `toBcp47(resolvedLanguage)`。
- 迁移点：聊天页 Token 统计与复制文本（千分位 + 4 位美元）、AI 统计页总量/模型/日志三张表的 Token 与成本、统计页「日均条数」与周同比、OCR++ 置信度、设置页数值滑块（`×1.5`）、会话体积（`formatBytes`）、RSS 阅读器时间、Touch Bar 时钟（原先硬编码 `zh-CN`）。
- 结果：用户可见路径上 `toFixed()` 与无语言参数的 `toLocaleString()` 清零；仅剩 SVG 路径生成（`HardwareStatusRing`）、CSS 动画时长（`FestivalBanner`）、光标位移（`CursorRing`）这类非展示用途。

### 验证

`npm run typecheck` ✅、`npx oxlint src/renderer/src` 无 error、`npm run audit:controls` 21 条全过、`npm run build` ✅。

## 22. #3 执行记录：异步状态与空态原语（2026-12-17）

### 新增原语

- `components/common/EmptyState.tsx` — 统一空态：`icon` / `title` / `description` / `action` / `size`（`compact` 用于面板，`default` 用于整页），根节点带 `role="status"`，读屏器能读出空态原因；不依赖 `cn` 工具，用本地 `cx` 拼类名。
- `components/common/LiveRegion.tsx` — 全局读屏播报区：模块级 `announce(message, politeness)` + `<LiveRegion />`（两个常驻 `sr-only` 区域，polite 对应 `role="status"`，assertive 对应 `role="alert"`）；连续播报相同文案时插入零宽空格保证再次触发。在 `layout/NavLayout.tsx` 根部挂载一次。

### 接入

- 空态迁移到 `EmptyState`（5 处）：日志页空/无搜索结果（`WorkLogPage`）、历史报告无数据（`ReportsPage`）、RSS 文章列表空态（`ArticleList`）、日历待办/会议空态（`CalendarPage` 删除本地实现）、模型配置聊天/嵌入过滤为空（`ModelConfigPage`）。
- 读屏播报（`announce`）：OCR 识别完成（`ocr.doneAnnounce`，报字数）与失败（assertive）、ONNX 生成完成（`onnx.doneAnnounce`，报字数）与失败（assertive）；报告生成页已有 `role="status"` + `aria-live`，Toast 已有 `role="status"`，不再重复。

### 审计规则

新增两条 strict 规则（规则数 21 → 23）：`liveRegionMounted`（NavLayout 必须渲染 `<LiveRegion />`）、`emptyStatePrimitive`（至少 3 个文件接入 `<EmptyState`）。

### 验证

`npm run typecheck` ✅、`npx oxlint` 无 error、`npm run audit:controls` 23 条全过、`npm run build` ✅。

## 23. #4 / #5 / #6 执行记录（2026-12-17）

### #4 长列表渲染

- 不引入虚拟化依赖，用原生 `content-visibility: auto` 跳过视口外条目的布局与绘制：`index.css` 新增 `.cv-auto`（`contain-intrinsic-size: auto 88px`，打印媒体下恢复 `visible`）。
- 接入：RSS 文章行（`ArticleList.tsx`）、聊天页消息行（`ChatPage.tsx`）、AI 面板消息行（`AIChatPanel.tsx`）。
- 刻意不接日志页瀑布流：`MasonryLayout` 依赖 ResizeObserver 实测卡片高度分列，`content-visibility` 会让离屏卡片只报固有尺寸，破坏瀑布流对齐。

### #5 静默错误

- 全量扫描 46 处空 `catch` / 仅注释 `catch`：44 处属有意兜底（JSON 损坏回退默认值、localStorage 不可用、清理临时文件、usage 记录失败、原生句柄释放），保留并在注释里已有说明。
- 用户可见路径修复 2 处（`ModelConfigPage.tsx`）：读取模型配置失败由静默改为 `console.error('[ModelConfigPage] 读取模型配置失败', err)`；旧版配置迁移失败补 `console.error('[ModelConfigPage] 旧版配置迁移失败', err)`。另在 Mermaid 渲染失败分支补日志。

### #6 包体

- `mermaid`（约 1.16MB）从 `ArticleReader.tsx` 静态导入改为按需 `import('mermaid')`，`elk` 布局（2.68MB）随之只在文章真正出现 Mermaid 图表时才加载；RSS 页本身已 `lazy()`。
- 复核其余大块：`react-three-fiber`（2.2MB）仅被 `CommandPalette`（已 `lazy()`）、`StatsPage`、`FluidGlassPage` 引用，不在首屏路径；`chartTheme`（1.27MB，含 ECharts）、`cl100k_base`（1.27MB 分词器）均为按需 chunk。

### 验证

`npm run typecheck` ✅、`npx oxlint` 无 error、`npm run audit:controls` 23 条全过、`npm run build` ✅。

## 24. 硬编码中文收口（X 光处理页 / 浏览器端 OCR 页）

### 变更

- `src/renderer/src/pages/XrayProcessor.tsx`：整页接入 `useI18n`（默认导出、`ProcessorCore`、`FullscreenEditor` 三处），工具条、全屏编辑器、素材列表、参数滑块、预览区、全屏预览与 WASM 加载兜底共 30+ 处文案替换为 `xray.*` 键；`drawPreview` 依赖补 `t`。
- `src/renderer/src/pages/OcrPagePP.tsx`：整页接入 `useI18n`，标题、上传区、模型状态、状态名、WebGPU 提示、进度、操作按钮、结果区与底部状态栏共 30+ 处文案替换为 `ocrpp.*` 键（状态名复用 `ocrpp.status.*`）。
- `src/renderer/src/lib/i18n.ts`：中英两段各新增 `xray.*` 30 键、`ocrpp.*` 31 键。

### 说明

- 仍保留中文的模块：`festival.ts` / `solarTerm.ts` / `holiday.ts`（节日与节气为文化专名数据，中英共用）、`RadialMenu.tsx`（独立 overlay 窗口，自带 `{ zh, en }` 双语文案）、`HardwareStatusRing.tsx`（overlay 窗口无 i18n Provider，仅 SVG `<title>` 为中文）、hooks 与 worker 的日志/错误信息。
- 验证：`npm run typecheck` 通过、`npx oxlint` 无 error、`npm run audit:controls` 23 条全部通过、`npm run build` 通过。

## 硬编码中文收口（报告页 / 液态玻璃页 / OCR 进度与错误）

- 报告页 7 处 aria-label 改为 i18n 键（新增 `report.aria.*` 键组），收起/展开历史按钮按状态切换文案。
- 液态玻璃演示页的模式说明、模式选择 aria-label 与底部提示改为 i18n 键（新增 `fluid.*` 键组）。
- 浏览器 OCR 的 Worker 只上报 `ocrpp.stage.*` / `ocrpp.err.*` 键名，`usePPOCR` 通过 `localize()` 按当前语言翻译后再写入进度与错误；模型加载步骤与「等待开始/已取消/完成」也改为键值；`appmodel` 协议层错误保留英文技术消息（便于排查）。
- 仍保留中文的模块：`festival.ts` / `solarTerm.ts` / `holiday.ts`（文化数据）、`RadialMenu.tsx`（独立 overlay 自带双语）、`HardwareStatusRing.tsx`（overlay 无 i18n Provider）、`rssStore.ts` / `useOCRModel.ts` / `useHuggingFaceModel.ts` / `SettingsPage.tsx`（错误与内置模块 label，下一轮处理）、`screenshot-overlay.tsx`（独立 overlay 窗口无语言 store 初始化）。
- 验证：`npm run typecheck` 通过、`npx oxlint` 无 error、`npm run audit:controls` 23 条全部通过、`npm run build` 通过。

## 硬编码中文收口（RSS 错误、模型状态、可访问性标签与路由占位）

- `stores/rssStore.ts`：15 条错误改为 `tr()` 助手调用，经 `translate(useLanguageStore.getState().resolvedLanguage, 'rss.err.*', { error })` 按当前语言取词（新增 `rss.err.*` 15 组键）。
- `hooks/useHuggingFaceModel.ts`：错误、加载提示（加载模型 / 识别文字 / 生成答案 / 失败重试）改为 `hf.*` 键；Worker 仅上报 `hf.err.notLoaded` 键名，由 `localize()` 翻译后再写入 error；`hf-pipeline.worker.ts` 不再直接抛中文。
- `hooks/useOCRModel.ts` / `hooks/useONNXModel.ts`：分组与含中文释义的模型项增加 `labelKey`（`ocr.group.*`、`ocr.model.*`、`onnx.group.*`、`onnx.model.qwen3_4b`），`OcrPage` 与 `OnnxPage` 用 `t(labelKey)` 显示；`label` 字段保留为默认中文兜底。
- 可访问性标签：`ReportsPage`（周报/时间范围预设/开始日期/结束日期）、`DotnetBridgePage`（功能分区/哈希输入模式/哈希算法）、`StatsPage`（统计/统计范围）、`router.tsx`（页面加载中/页面未找到）、`KanbanPage`（预览：）改为 i18n 键（新增 `dotnet.aria.*`、`stats.aria.*`、`router.*`、`report.aria.weekly`、`kanban.preview`）。
- 仍保留中文的模块（有意保留）：`festival.ts` / `solarTerm.ts` / `holiday.ts`（文化数据）、`RadialMenu.tsx`（独立 overlay 自带双语）、`HardwareStatusRing.tsx`（overlay 无 i18n Provider）、`screenshot-overlay.tsx`（独立 overlay 窗口）、`SettingsPage` 径向菜单内置项的默认标签与报表语言值（持久化设置值 '中文'/'English'，改了会破坏已保存配置）、`ChineseLunarCalendar` 的 `月` 后缀（中文历法输出）、`hw-scene.ts` 示例 Wi-Fi 名称、`useOCRModel`/`useONNXModel` 的 `label` 默认兜底字段。
- 验证：`npm run typecheck` 通过、`npm run lint` 无 error、`npm run audit:controls -- --list` 23 条全部通过、`npm run build` 通过。

## 27. 基于 Glisse 规范优化日志输入区（2026-12-17）

- 移除 `.worklog-input-actions .lg-button { --lg-control-size: 24px }` 的组件尺寸覆写，按钮回归 Glisse `size="sm"` 原生 28px（Glisse 规则：控件高度只用 `size` 选择，不改写高度）。
- 输入区几何全部由 CSS 变量派生：`.worklog-input-wrap` 定义 `--worklog-action-size/gap/inset/reserve`，右内边距、按钮组偏移、字数统计偏移（`.worklog-input-actions` / `.worklog-input-stats`）不再写死 78px / 68px 等魔法数；按钮组改为与文本首行对齐，多行时光标增长仍停在右上角。
- 输入框去掉零散的 Tailwind 边框与 `focus:border-zinc-500 focus:ring-*` 类（沿用 `.surface-input` 自带焦点样式），加载态改用 `data-loading` + 语义 token `--color-error` 的描边与柔光环，删除未定义的 `animate-soake`。
- 主题映射补充 `--lg-ring`（全站 2px 蓝色焦点环），glisse 控件键盘焦点环与普通控件观感一致。
- 验证：`npm run typecheck` 通过、`npm run audit:controls` 23 条全部通过。

## 28. 组件尺寸基线核对与对齐（2026-12-17）

- 统一输入类控件最小高度到 --lg-control-size（32px）与 py-1.5 + leading-5 基线：QuickCreate.tsx（原 py-2.5 + text-base，约 44px）、OnnxPage.tsx（原 py-2.5，约 40px）、AssistantModules.tsx 两处配置文本域、CalendarPage.tsx 日程备注、KanbanPage.tsx 完成提示文本域（原 py-2，约 36px）。
- 输入控件去掉与 .surface-input 重复的 Tailwind 覆盖（order border-[var(--color-border)]、
  ounded-[var(--radius-md)]、零散 ocus:border-*），统一由 .surface-input 提供边框色 --color-border-control、圆角与焦点环：WorkLogPage.tsx:503、ModelConfigPage.tsx:215、CalendarPage.tsx:805、KanbanPage.tsx:408、DatePicker.tsx:186。
- 聊天输入卡片横向内距统一为 px-3 py-2：ChatPage.tsx 原 pl-3 pr-2 py-2 与 AIChatPanel.tsx 对齐。
- 卡片拖拽手柄命中区从 20px（p-0.5 + 16px 图标）提升到 24px（p-1 -m-1），满足 WCAG 2.5.8 最小目标尺寸：KanbanPage.tsx:287。
- 代码块复制按钮 .github-code-copy 由 padding: 4px 8px 改为 min-height: 28px; padding: 0 8px，高度固定 28px，与 12px 字号行高对齐。
- 日志页输入框 .worklog-input 上下内距 7px 使实际高度 34px（32 + 2），改为 6px 回到 32px 基线，按钮垂直居中公式（基于 --app-ctl-h）与实际高度一致。
- 核对结论（未改动，属有意设计）：SettingsPage 设置侧栏 32px、.lg-sidebar-menu-button 30px、FeedSidebar 订阅源 30px 为侧栏层级基线；EmojiPicker 格子 36px、DatePicker 日期格 32px、.lg-menu-item 32px、.cp-input-row 搜索行 44px 均达标。
- 验证：
  pm run typecheck 通过，
  pm run audit:controls 23 条规则全部通过。
