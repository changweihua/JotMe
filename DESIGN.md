# JotMe 设计规范（DESIGN.md）

> 本文档描述 JotMe 的视觉设计体系：色彩、材质、层级、组件规范。
> 修改任何视觉样式前请先阅读本文档，保持设计语言一致。

---

## 1. 设计原则

1. **材质优先**：Windows 11 原生 Mica / Acrylic 作为全局背景层，应用内容悬浮其上
2. **单一强调色**：全应用交互色只有一套语言 —— 蓝 = 可交互/激活，zinc = 中性，红 = 危险，绿 = 成功
3. **暗色即默认公民**：每个组件编写时必须同时考虑 `dark:` 变体，禁止只写浅色样式
4. **半透明有度**：所有表面使用低不透明度叠加，但必须保证文字对比度（WCAG AA）

---

## 2. 材质与透明度层级

窗口通过 Electron 原生 API 启用材质（`backgroundMaterial`，设置页可切换 mica / tabbed / acrylic）：

```
┌─────────────────────────────────────┐
│ DWM 材质（Mica / Tabbed / Acrylic） │  ← 窗口最底层，壁纸染色
├─────────────────────────────────────┤
│ Chrome 带（55% 色调 + 毛玻璃）       │  ← 标题栏、导航栏：直接透出材质
├─────────────────────────────────────┤
│ 内容区基础层（88% 色调）             │  ← 保证正文对比度的稳定暗底
├─────────────────────────────────────┤
│ 卡片表面（60% 色调）                │  ← surface-card 等 token
└─────────────────────────────────────┘
```

### 关键规则

| 层                           | 浅色                           | 暗色                                    | 说明                                   |
| ---------------------------- | ------------------------------ | --------------------------------------- | -------------------------------------- |
| 标题栏 / 导航栏 / 页面操作栏 | `bg-white/50 backdrop-blur-md` | `dark:bg-[#28282b]/55 backdrop-blur-md` | 直接叠在材质上，**根容器不得再铺背景** |
| 内容区基础层                 | `bg-white/50`                  | `dark:bg-[#28282b]/88`                  | 只铺在 `<main>` / outlet 容器          |
| 卡片                         | `--color-surface-card`         | 自动切换                                | 见下方 token                           |

> ⚠️ **历史教训**：基础层曾铺在布局根容器上，导致导航栏实际透光率仅 ~7%，Mica 完全不可见。
> 基础层必须下移到内容区容器，chrome 带直接接触材质。

---

## 3. 色彩系统

### 3.1 Design Tokens（`src/renderer/src/index.css`）

所有颜色通过 CSS 变量定义，组件通过 Tailwind 类（如 `surface-card`）或 `var(--color-*)` 消费，**禁止硬编码十六进制色值**。

#### 表面（Surface）

| Token                      | 浅色                      | 暗色                    | 用途             |
| -------------------------- | ------------------------- | ----------------------- | ---------------- |
| `--color-surface-card`     | `rgb(255 255 255 / 0.72)` | `rgb(40 40 43 / 0.72)`  | 卡片（毛玻璃）   |
| `--color-surface-elevated` | `rgb(255 255 255 / 0.65)` | `rgb(40 40 43 / 0.75)`  | 浮层 / 下拉      |
| `--color-surface-input`    | `rgb(255 255 255 / 0.72)` | `rgb(40 40 43 / 0.72)`  | 输入框（毛玻璃） |
| `--color-surface-inset`    | `rgb(0 0 0 / 4%)`         | `rgb(255 255 255 / 5%)` | 内嵌区域         |

对应工具类：`.surface-card` `.surface-elevated` `.surface-input` `.surface-inset`

> **毛玻璃（glassmorphism）**：`.surface-card` / `.surface-input` / `.stat-card` 均叠加 `backdrop-filter: blur(16px) saturate(180%)`，背景走 `--color-surface-card` / `--color-surface-input` 半透明 token，边框走 `--glass-border`、阴影走 `--glass-shadow`（均在 `:root` / `.dark` 定义，**禁止在规则里硬编码 rgba**）。卡片暗色用 zinc-800（`rgb(40 40 43)`），须比浮层 `.surface-elevated` 更亮，以维持「浮层 > 卡片」的层级关系。

#### 文字（Text）

| Token                    | 浅色               | 暗色               | 用途     |
| ------------------------ | ------------------ | ------------------ | -------- |
| `--color-text`           | `rgb(9 9 11)`      | `rgb(250 250 250)` | 主文字   |
| `--color-text-secondary` | `rgb(113 113 122)` | `rgb(212 212 216)` | 次级文字 |
| `--color-text-tertiary`  | `rgb(161 161 170)` | `rgb(161 161 170)` | 辅助文字 |

Tailwind 等价写法：主文字 `text-zinc-800 dark:text-zinc-100`，次级 `text-zinc-500 dark:text-zinc-400`。

#### 边框（Border）

| Token                   | 浅色               | 暗色                     |
| ----------------------- | ------------------ | ------------------------ |
| `--color-border`        | `rgb(0 0 0 / 6%)`  | `rgb(255 255 255 / 10%)` |
| `--color-border-subtle` | `rgb(0 0 0 / 5%)`  | `rgb(255 255 255 / 6%)`  |
| `--color-border-strong` | `rgb(0 0 0 / 12%)` | `rgb(255 255 255 / 16%)` |

#### 语义色（Semantic）

| 语义 | 主色                  | 浅底           |
| ---- | --------------------- | -------------- |
| 成功 | `#22c55e` (green-500) | 10%/15% 透明底 |
| 警告 | `#f59e0b` (amber-500) | 同上           |
| 错误 | `#ef4444` (red-500)   | 同上           |
| 信息 | `#3b82f6` (blue-500)  | 同上           |

### 3.2 强调色（Accent）

- **主交互色**：`blue-500`（`#3b82f6`）/ hover `blue-600`
- 用于：主按钮、开关开启态、焦点环、激活标签页指示条、链接
- **焦点环统一规格**：容器 `focus-within:ring-blue-400/70`（环）+ `ring-blue-400/55`（`--color-border-focus`），控件自身走 `index.css` 全局规则 `.surface-input:focus-visible`。禁止组件自行写 `focus:ring-blue-100` / `ring-blue-400/20` 等低浓度旧值（浓度 70%/55% 是全站唯一合法值）
- **中性激活态**（导航胶囊）：浅色 `bg-zinc-900 text-white`，暗色 `dark:bg-white/15 dark:text-zinc-50`。分段选择器不再走此态，见 4.5
- **禁止混用** indigo / sky / violet 作为通用交互色（violet 仅限会议预约等特定语义场景）

### 3.3 分类色板（CATEGORY_COLORS）

统计图表的分类柱条使用固定循环色板（`StatsPage.tsx`），按数据排名取色：

```
蓝 #3b82f6 → 紫 #8b5cf6 → 青 #06b6d4 → 绿 #10b981 → 琥珀 #f59e0b → 玫红 #f43f5e
```

### 3.4 字号阶梯（`index.css` @theme）

全站字号只允许使用语义档位工具类，禁止 `text-xs` / `text-sm`（默认 Tailwind 字号，与字号设置脱节）与 `text-[Npx]`（审计 strict 规则 `defaultTailwindFontSize` / `arbitraryFontSize` 防回潮）：

| 工具类                                                 | px           | 用途                                                      |
| ------------------------------------------------------ | ------------ | --------------------------------------------------------- |
| `text-micro`                                           | 10           | 仅日历角标与 `kbd`                                        |
| `text-caption`                                         | 11           | 次级信息、辅助说明（桌面端最小正文，Apple HIG mini 下限） |
| `text-body`                                            | 13           | 正文（macOS 正文基准），原 `text-sm` 的去处               |
| `text-lead`                                            | 15           | 强调正文、`h1-h6` 标题（原标题内 `text-sm` 的去处）       |
| `text-title`                                           | 17           | 卡片标题                                                  |
| `text-title-lg`                                        | 18           | 页面大标题                                                |
| `text-display-sm` / `text-display` / `text-display-lg` | 26 / 32 / 86 | 装饰性大数字                                              |

---

## 4. 组件规范

### 4.1 按钮

统一使用 glisse `Button`（`import { Button } from 'glisse'`，`variant?: "glass" | "filled"`），**禁止手写 Tailwind 按钮配色**。glisse 负责胶囊圆角、焦点环、hover 与深浅色；变体选择：

| 类型     | 用法                                        |
| -------- | ------------------------------------------- |
| 常规按钮 | `<Button>`（默认 glass，玻璃底 + 描边）     |
| 主按钮   | `<Button variant="filled">`                 |
| 危险操作 | glisse 玻璃破坏性按钮（destructive 红玻璃） |

> 历史规格（`bg-blue-600 hover:bg-blue-700 text-white rounded-md` 等手写表格）已随 glisse 迁移废弃。

### 4.2 开关（Toggle）

- 使用 glisse `Switch`
- 开启态：`bg-blue-500`（禁止用近白色轨道）
- 焦点环：随 glisse 内建，浓度遵循 3.2 统一规格

### 4.3 卡片

统一使用 `.surface-card rounded-xl p-5`；浮层（下拉、模态）用 `.surface-elevated` + `backdrop-blur-md` + `shadow-lg`。

### 4.4 空状态

居中图标 + 一句话引导（如「当天暂无待办，点击 + 添加」），文字用语义字号 `text-caption`（compact）/ `text-body`（常规）配 `text-text-secondary` / `text-text-tertiary`。

### 4.5 分段选择器（SegmentedControl）

- **全站单一形态**：一律渲染 glisse `<SegmentedControl>` 玻璃轨道（`.lg-segmented` + thumb），**禁止** `flg-seg-fill--plain` 无轨道变体（该 CSS 覆写已删除）与任何组件级轨道覆写
- 外层不再包 plain 填充 div；需要间距时直接在 SegmentedControl 上加 class 或用外层 `flex items-center gap-2`
- 选中态：glisse thumb + 内联 `box-shadow` 微光，无自绘

### 4.6 输入框（自绘补充）

- glisse `Input` / `Textarea` / `Select` 优先；无法覆盖时用 `.surface-input`
- **胶囊圆角**：`border-radius: calc(var(--lg-control-size, 32px) / 2)`（=16px，与 glisse `.lg-input` 同一公式）——`.surface-input`、全局 `input`/`textarea`/`select` 三处统一，组件上**禁止**再写 `rounded-[var(--radius-md)]`（会被 utility 类盖过胶囊）
- 焦点态走 3.2 统一规格，组件内禁止手写 `focus:ring-*` 浓度

### 4.7 液体玻璃悬浮按钮（liquid glass）

- **适用**：返回顶部按钮 `ScrollToTopButton`、AI 悬浮球 `AIFloatingButton` 等脱离文档流的悬浮控件
- **结构**：`className` 加 `.flg-glass`（变量与 `::before/::after` 毛玻璃体，本身不含 `backdrop-filter`）+ inline `backdropFilter: 'blur(16px) saturate(150%)'`
- **交互**：`useLiquidGlass` hook（`src/renderer/src/hooks/useLiquidGlass.ts`）提供 `ref` / `onMouseMove` / `onMouseLeave`，驱动 `--flg-mx/--flg-my/--flg-glow` 指针跟随光斑；`ref` 与其他用途共用时写合并回调（如 `setButtonRef` 同时挂 `buttonRef` 与 `glassRef`）
- **transition 注意**：inline `transition` 会覆盖 `.flg-glass` 类的过渡，须把 `--flg-mx/--flg-my 0.12s var(--flg-follow-pos)` 与 `--flg-glow 0.32s var(--flg-follow-glow)` 一并写入 inline
- 底色用半透明渐变（如 `rgba(59,130,246,0.62) → rgba(147,51,234,0.5)`），保证玻璃透出背景

---

## 5. 图标与图形

### 5.1 两套图标语言（品牌位 vs 操作位）

图标分两套，风格统一于主程序图标，分工明确：

- **品牌图标**（多色填充）：`src/renderer/src/components/icons/BrandIcons.tsx` 为唯一数据源，含应用 Logo + 全部导航功能图标 + 悬浮窗应用快捷入口图标。`BrandLogo` 与主程序图标 `resources/icon.svg` 完全同源——亮蓝紫圆角底 `#59A2FF → #7D53F5` + 白色隶书「记」+ 青红短脉搏下划线；其余导航图标同色系——亮蓝紫主体 `#4F6BF0 / #7D53F5`（主图标底色加深一档，保证浅底可读）、冷蓝灰结构 `#8C96B8 / #D5DBEE`、青色点缀 `#22D3EE / #A5F3FC`、玫红点缀 `#FF4D6D / #FFB3C7`；圆角、扁平、实心。用于侧栏导航、顶部导航、命令面板、启动屏、路由加载态、设置，以及悬浮窗 / Touch Bar / 径向菜单的**应用快捷入口**（日志/任务/会议/AI/截图/设置，与侧栏同源）等「关键位置」。尺寸由外部 className（导航 18px / 命令面板 16px）或 `width`/`height`（悬浮窗 17px / 径向 24px）控制；深色主题下由 `.dark .brand-icon`（主窗口）或 `.hw-dark .brand-icon`（Touch Bar / 径向独立窗口）滤镜轻微提亮。
- **操作图标**（品牌色线性）：lucide-react，统一 `strokeWidth=1.9` 圆润线性，默认 14–16px（行内）/ 24px（空状态）。用于按钮、状态，以及悬浮窗 / Touch Bar 的**系统状态项**（时钟/Wi-Fi/蓝牙/电池/CPU/内存/音量/亮度）等「操作位」——这些位置依赖 `currentColor` 表达动态状态（WifiOff / 充电 / 静音 / 加载中），故不用多色图标；其 tint 收敛到品牌色系（深蓝紫/青/灰紫，电池/亮度保留绿/琥珀语义色）。

悬浮窗 / Touch Bar / 径向菜单图标统一走 `components/WidgetIcon.tsx` 单一数据源（`WIDGET_ICON_META`）：同一 key 在 Touch Bar 展开面板、设置页两列、径向扇区显示同一图标。应用快捷入口用 `brandIcon` 多色品牌图标 + 统一灰紫底座；系统状态项用 `icon` 单色 lucide，Touch Bar 底栏 `sysIcon` 直接取用。

导航项图标统一走 `config/navigation.ts` 单一数据源（`renderNavIcon` 渲染）：侧栏 `NavLayout`、顶部 `Layout`、命令面板 `CommandPalette` 三处共用，禁止在组件内另行硬编码图标。

### 5.2 应用级图标

- **主程序图标**：`resources/icon.svg` 为矢量源（亮蓝紫圆角底 `#59A2FF → #7D53F5` + 白色隶书「记」单字放大居中 + 青 `#22D3EE` / 玫红 `#FF4D6D` 双色短脉搏下划线；四色任务点已移除——曾与脉搏线重叠成小尺寸噪点），派生 `icon.png`（1024×1024）、`icon.ico`（16~256 共 10 档 PNG 条目）、`icon.icns`（7 块 PNG）。
- **启动屏**：`resources/splash.html` 内嵌单字图标（与主图标同源），亮蓝紫圆角底 + 呼吸动画；背景两团模糊光晕为青（`#91EDF8 → #11CBE5`）/ 玫红（`#FDB8BF → #FA4659`）。
- **窗口控制按钮**（TitleBar）：macOS 式红绿灯，降饱和配色 `#f87171 / #fbbf24 / #4ade80`，hover 提亮一档
- **托盘图标**：亮蓝紫圆角底 `#59A2FF → #7D53F5` + 放大白色隶书「记」单字（与主图标同源，去掉脉搏以适配 16px 物理尺寸），`resources/tray-icon.svg` 为源图，正方形 base 16×16 + 8 档 @Nx 变体（20/21/22/24/29/32/40/48px），Electron 按屏幕 DPI 自动选原生像素，全程不重采样
- **系统托盘菜单图标**：`build/gen-menu-icons.js` 为唯一生成源（`sharp`），产出 `menu-{new-log,new-task,show,quit}.png` + @2x 供主进程 `tray.ts` 加载。配色与主图标同源——线条主色亮蓝紫 `#5B63D8`，新建日志用青色加号、新建任务用深青勾 + 玫红加号、显示应用为亮蓝紫圆角底 + 白色「记」单字（与托盘图标完全同源）、退出为品牌玫红电源。改动后需运行 `node build/gen-menu-icons.js` 重生成（脚本会顺带重写 `wordmark.png`，若未改字标需还原）。
- **品牌 wordmark**：`resources/wordmark.png`（1408×768），同样由 `build/gen-menu-icons.js` 生成——深蓝紫圆角底座 + 灰紫显示器 + 青红脉搏 + JotMe 字标，替代旧版「记事本 + 黄点」Logo。
- **图标生成铁律**：主图标 / Logo / 托盘二进制一律由 `scripts/gen-brand-icons.ts`（`npm run icons:gen`，sharp 渲染 SVG 默认透明底）生成，生成后自动校验圆角透明底与 ICO/ICNS 结构；CI 跑 `npm run icons:check` 防白底回潮。**禁止用 ImageMagick 渲染 SVG**——Windows 下会给画布空白处填不透明白底（2026-12 已出过事故），`generate-icons.ps1` 已废弃。libvips 默认 72 DPI，自定义 density 按「72 × 目标尺寸 / SVG 声明宽度」换算，直写 96 会放大画布。

---

## 6. 图表

- **柱状图 / 折线图**：ECharts，堆叠柱 + `echarts.graphic.LinearGradient` 渐变填充
- **主题响应**：MutationObserver 监听 `.dark` 类切换重建图表；字体统一走 `FONT_FAMILY` 常量
- **3D 贡献图**：@react-three/fiber InstancedMesh，时间渐变色 gray→pink→yellow→green→yellow→gray
- **环形图**：SVG 手绘（teal `#2dd4bf` + yellow `#facc15`）

---

## 7. 动效

| 名称              | 规格                                                                                  | 用途                       |
| ----------------- | ------------------------------------------------------------------------------------- | -------------------------- |
| `FadeIn` / `Fade` | motion opacity 0→1；`FadeIn` 可带上浮 12px，0.35s `MOTION_EASE`                       | 卡片、面板入场             |
| 路由切换          | `AnimatePresence mode="wait"`：退场 opacity 0.12s，入场 y 弹簧 180/28 + opacity 0.18s | `AnimatedOutlet`           |
| 主题切换          | View Transition：新快照 `clip-path: circle()` 420ms，从点击点扩散                     | 设置页主题按钮             |
| 持续装饰          | CSS keyframes（shimmer / glass / spin），`prefers-reduced-motion` 统一关闭            | 骨架屏、玻璃流光、加载指示 |
| 悬浮窗揭示        | motion 弹簧 scale + opacity（不用逐帧 clip-path），跟随系统减少动态偏好               | `RadialMenu`               |

参数统一放在 `components/Motion.tsx` 的命名 token（`MOTION_EASE`、`SPRING_*`），不要内联裸弹簧/裸缓动。

**禁令**：不要给列表项加 scale/hover 位移动画（历史教训：抖动、不稳重）；不要用逐帧 `clip-path` 做活 DOM 揭示（按半径平方重栅格化会掉帧）；不要在 useEffect 依赖里放每次渲染都变化的引用（如 `useI18n()` 返回的 `t`，需用 tRef 模式，否则无限循环闪烁）。

---

## 8. 深浅色适配检查清单

新增/修改页面时逐项核对：

- [ ] 无裸写的 `bg-white` / `text-gray-*` / `border-gray-*`（必须带 `dark:` 或换 token 类）
- [ ] 彩色按钮（green/red/blue 等 600 系）确认深浅通用，无需变体
- [ ] 次级文字至少 `dark:text-zinc-400`，标签类用 `dark:text-zinc-300`
- [ ] 边框用 `dark:border-zinc-700/70` 系或 `var(--color-border)`
- [ ] 图片 / 画布区域在暗色下有中性深色底
- [ ] Markdown 内容（`prose` 类）：`dark:prose-invert` 对 tw-prose 独立包**无效**，必须依赖 `index.css` 中 `.dark .prose` 的 `--tw-prose-*` 变量覆盖（已内置，新增排版元素时检查该块是否覆盖到）
- [ ] 在亮色壁纸 + Acrylic 材质下目视检查文字对比度
- [ ] `npx tsc --noEmit -p tsconfig.web.json` 通过

---

## 9. 相关文件索引

| 文件                                       | 职责                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `src/renderer/src/index.css`               | 全部 design tokens + 工具类 + 动画关键帧                                                                           |
| `src/renderer/src/layout/*.tsx`            | 三套布局（NavLayout / TitleBarLayout / Layout）与透明度层级                                                        |
| `src/renderer/src/components/TitleBar.tsx` | 自绘标题栏（拖拽区、红绿灯、tooltip）                                                                              |
| `src/renderer/src/hooks/useLiquidGlass.ts` | 液体玻璃指针跟随 hook（`--flg-mx/my/glow`，供 4.7 悬浮按钮）                                                       |
| `src/main/index.ts`                        | 窗口创建、`backgroundMaterial` 材质设置                                                                            |
| `resources/splash.html`                    | 启动屏（浅色渐变风格，版本号由 sync-version.ts 同步）                                                              |
| `scripts/audit-controls.mjs`               | 控件规范审计（strict 规则含 `defaultTailwindFontSize` 字号档位、`arbitraryFontSize` 等，见 docs/CONTROL-AUDIT.md） |
