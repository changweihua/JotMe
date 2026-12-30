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

- **品牌图标**（多色填充）：`src/renderer/src/components/icons/BrandIcons.tsx` 为唯一数据源，含应用 Logo（`BrandLogo`）+ 全部导航功能图标（含年度总结 `BrandSparkles`、交互 `BrandPointer`、打字 `BrandKeyboard`）+ 悬浮窗应用快捷入口图标。`BrandLogo` 直接引用 `src/shared/brand.ts` 的几何与色板常量，与 `resources/icon.svg` 完全同源——蓝紫圆角底 `#4A8BFF → #6D3CF2`（圆角统一为边长 21%）+ 白色隶书「记」+ 青红短脉搏下划线；其余导航图标同色系——靛蓝/紫主体 `#4F6BF0 / #7D53F5`、冷蓝灰结构 `#8C96B8 / #D5DBEE`、青色点缀 `#22D3EE / #A5F3FC`、玫红点缀 `#FF4D6D / #FFB3C7`，蓝底上的内部文字线统一用高对比 `#EEF2FF`；圆角、扁平、实心。用于侧栏导航、顶部导航、命令面板、设置，以及悬浮窗 / Touch Bar / 径向菜单的**应用快捷入口**。尺寸由外部 className（导航 18px / 命令面板 16px）或 `width`/`height`（悬浮窗 17px / 径向 24px）控制；深色主题下由 `.dark .brand-icon` 或 `.hw-dark .brand-icon` 滤镜轻微提亮。
- **操作图标**（品牌色线性）：lucide-react，统一 `strokeWidth=1.9` 圆润线性，默认 14–16px（行内）/ 24px（空状态）。仅用于按钮、操作行，以及悬浮窗 / Touch Bar 的**系统状态项**（时钟/Wi-Fi/蓝牙/电池/CPU/内存/音量/亮度）——这些位置依赖 `currentColor` 表达动态状态，不用多色图标；其 tint 收敛到品牌色系（电池/亮度保留绿/琥珀语义色）。

悬浮窗 / Touch Bar / 径向菜单图标统一走 `components/WidgetIcon.tsx` 单一数据源（`WIDGET_ICON_META`）：同一 key 在 Touch Bar 展开面板、设置页两列、径向扇区显示同一图标。应用快捷入口用 `brandIcon` 多色品牌图标 + 统一灰紫底座；系统状态项用 `icon` 单色 lucide。

导航项图标统一走 `config/navigation.ts` 单一数据源（`renderNavIcon` 渲染）：侧栏 `NavLayout`、顶部 `Layout`、命令面板 `CommandPalette` 三处共用，全部为 `BrandIcons` 多色图标，禁止在组件内硬编码混用线性图标。

### 5.2 应用级图标（统一规格源 `src/shared/brand.ts`，完整规范见 `docs/icon-replacement-guide.md`）

- **双尺寸策略与尺寸分档**：大字标位（README、横版 Logo、启动屏、安装/卸载侧栏、wordmark）用三字隶书「记了么」+ 青红双拍脉搏；小图标位用单字隶书「记」。单字应用图标在 **≥64px** 显示「白「记」+ 青红硬切脉搏」（青红切点位于水平中线段，避免尖角圆帽打结），在 **<64px（16~48px）** 去掉亚像素脉搏线，改为加粗光学放大的纯「记」，每个尺寸直接由对应档位 SVG 矢量光栅化。
- **主程序图标**：`resources/icon.svg` 为母版（蓝紫渐变 `#4A8BFF → #6D3CF2`，圆角为边长 21%），派生 `icon.png`（1024×1024，Linux 与窗口图标）、`icon.ico`（16~256 共 10 档直渲 PNG 条目）、`icon.icns`（10 块含 ic11~ic14 Retina 块，内缩 96px 采用 832×832 安全区圆角块）。非 Windows 平台的窗口 `icon` 传 `icon.png` 而非 `.ico`。
- **启动屏**：`resources/splash.html` 内嵌三字隶书字标 + 青红脉搏（`brand-lockup:start/end` 标记块由脚本自动同步），下方依次显示版本号与 `JotMe · 让每一份努力被看见`，不再用无衬线大字重复品牌名；背景两团模糊光晕为青（`#a5f3fc → #22d3ee`）/ 玫红（`#ffb3c7 → #ff4d6d`）。
- **窗口控制按钮**（TitleBar）：macOS 式红绿灯，降饱和配色 `#f87171 / #fbbf24 / #4ade80`，hover 提亮一档。
- **托盘图标**：Windows / Linux 用彩色满画布蓝紫圆角块 + 纯「记」（`tray-icon.png` 16px 基准 + 8 档 `@Nx`）；macOS 菜单栏单独加载纯 alpha 模板 `tray-iconTemplate.png`（黑色「记」+ 透明底 + `setTemplateImage(true)`，避免彩色底 alpha=255 被模板模式涂成实心方块）。代码中一律不调用 `resize()`，保留 Electron 按 DPI 选择原生像素的链路。
- **系统托盘菜单图标**：`menu-{new-log,new-task,show,quit}.png`（16px）+ `@2x`（32px）由统一脚本生成，靛蓝线条 `#4F6BF0`、深青徽标 `#0891B2`（白加号高对比）、玫红 `#FF4D6D`，「显示应用」为蓝紫底白「记」。`extraResources` 用 `menu-*.png` 将 `@2x` 一并打包。
- **NSIS 安装/卸载素材**：安装/卸载侧栏（164×314）为三字隶书字标 + 小振幅青红脉搏 + 矢量 JOTME + 中文标语与底部渐变条；安装头图（150×57）为 33px「记+脉搏」小图标 + `JotMe / 记了么 · 效率伙伴`。PNG 与 24 位无压缩 BMP 同源输出（脚本直接编码 BGR 像素，无需 Python Pillow），旧版灰紫显示器与四色点已彻底移除。
- **品牌 Logo 与 wordmark**：`resources/logo/` 下 `logo-horizontal`（三字 + 脉搏 + 纯矢量路径 JOTME，零字体依赖）、`logo-square`（三字方形头像标）、`logo-wordmark`（纯三字，墨 `#2E3357` 或自定义色）及 `resources/wordmark.png`（1408×768 透明底锁定图）全部由共享规格生成。
- **图标生成铁律**：所有矢量源、位图、ICO/ICNS/BMP、启动屏与径向内嵌 SVG 一律由 `src/shared/brand.ts` + `scripts/gen-brand-icons.ts`（`npm run icons:gen`）统一产出，生成后自动校验；CI 跑 `npm run icons:check` 防白底与内嵌漂移。**禁止用 ImageMagick 渲染 SVG**，`generate-icons.ps1` 与 `build/gen-installer-assets.ps1` 已废弃报错；`build/gen-menu-icons.js`、`build/gen-installer-assets.js` 仅作兼容转发到 `npm run icons:gen`。渲染器页面 favicon 为 `public/favicon.svg`。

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
