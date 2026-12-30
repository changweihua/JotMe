# JotMe / 记了么 图标风格规范与生成指南

> 本文档替代旧版手工 ImageMagick / sips / Pillow 替换流程。旧流程会在 Windows 下给 SVG 透明区填白底，并产出与品牌脱节的旧显示器图标。

## 1. 一句话规则

**只改规格源，跑一条命令；不要手改二进制，不要用 ImageMagick 渲染 SVG，不要单独跑旧图标脚本。**

```bash
npm run icons:gen     # 生成全套 SVG/PNG/ICO/ICNS/BMP + 同步内嵌 SVG + 自检 + 更新总览预览图
npm run icons:check   # 只校验不写入（CI 在 ubuntu-latest 上执行，跨平台零字体依赖）
```

- **唯一视觉规格源**：`src/shared/brand.ts`（色板、隶书「记/了/么」轮廓、几何构图、各场景 SVG 构造函数）。
- **唯一生成与校验脚本**：`scripts/gen-brand-icons.ts`（内部用 `sharp` / libvips 渲染，SVG 透明底原生保留）。
- **视觉总览验收图**：`docs/brand-icon-sheet.png`（每次 `icons:gen` 自动重绘）。

## 2. 品牌风格体系

### 2.1 核心视觉语义

- 中文名「记了么」取自每天那句「今天记了么？」；英文名 `JotMe` 承担英文环境与产品代号展示。
- **识别母体**：阿里妈妈刀隶体（SIL OFL 1.1）提取的隶书轮廓，非运行时字体，任何平台渲染一致。
- **脉搏波形**：青 `#22D3EE` 与玫红 `#FF4D6D` 双色硬切，象征「工作脉搏 / 一次记录一份看得见的努力」。青红切点固定落在**水平中线段**上（两侧笔画切线均为水平），避免圆头描边在尖角重叠成十字结。
- 旧版「灰紫显示器」「四色任务点」已从所有应用/安装器/Logo 资产中移除，不再复活。

### 2.2 标准色板

| 角色             | 色值                  | 用途                                         |
| ---------------- | --------------------- | -------------------------------------------- |
| 主渐变起点       | `#4A8BFF`             | 应用圆角底座左上（白字对比优于旧 `#59A2FF`） |
| 主渐变终点       | `#6D3CF2`             | 应用圆角底座右下                             |
| 品牌青           | `#22D3EE`             | 脉搏左段、数据/AI 点缀                       |
| 深青（功能徽标） | `#0891B2`             | 菜单加号圆底（保证白色加号对比度）           |
| 品牌玫红         | `#FF4D6D`             | 脉搏右段、重点/退出提示                      |
| 字标墨色         | `#2E3357`             | 三字隶书主字标（浅底大字标位）               |
| 次级墨色         | `#4E5580`             | JOTME 矢量字母副标                           |
| UI 品牌靛蓝      | `#4F6BF0` / `#7D53F5` | `BrandIcons.tsx` 多色填充主体                |
| UI 冷蓝灰        | `#8C96B8` / `#D5DBEE` | 结构背板；蓝底上的文字线一律用 `#EEF2FF`     |

### 2.3 尺寸分档与圆角（核心策略）

- **所有方形品牌底座圆角统一为边长的 21%**（`ICON_CORNER_RATIO = 0.21`），消除旧版 180 / 224 / 4.4 三套圆角并存。
- **大字标位用三字隶书「记了么」**：README、横版 Logo、启动屏、安装/卸载侧栏、`wordmark`、方形头像 Logo。
- **小图标位用单字隶书「记」**：应用图标、托盘、安装头图、favicon。
  - **≥64px**：白色「记」+ 青红短脉搏。
  - **<64px（16/24/32/40/48）**：去掉亚像素脉搏线，改为**加粗光学放大**的纯「记」（按目标像素直接矢量光栅化，不从 1024 位图硬缩）。
- **macOS 安全边距**：`icon.icns` 各档位在 1024 坐标系内缩进 96px，内部圆角块为 832×832（贴合 Apple 824 图标网格），避免在 Dock 中显大。
- **macOS 菜单栏模板图标**：只使用纯黑路径 + 透明底（alpha 承载「记」轮廓），代码里 `setTemplateImage(true)` 由系统自动反色；切勿用彩色底图开启模板模式。

### 2.4 品牌位 vs 操作位（UI 内部分工）

- **品牌多色填充图标**：`src/renderer/src/components/icons/BrandIcons.tsx` 为唯一数据源，侧栏/顶部导航、命令面板、悬浮窗快捷入口统一使用；全部 21 个导航项 + 设置入口均为品牌图标（`BrandLogo` 与 `icon.svg` 同源）。深色主题由 CSS 滤镜统一提亮。
- **单色线性操作图标**：`lucide-react`，`strokeWidth=1.9`，用于按钮、动态系统状态（Wi-Fi 断开、充电、静音等）与行内操作，依赖 `currentColor` 表达状态。

## 3. 完整产物清单

| 产物                                                                      | 尺寸 / 结构                       | 用途                                   |
| ------------------------------------------------------------------------- | --------------------------------- | -------------------------------------- |
| `resources/icon.svg`                                                      | 1024 viewBox 矢量                 | 主图标母版                             |
| `resources/icon.png`                                                      | 1024×1024 透明 PNG                | Linux 图标、通知/资源目录、窗口图标    |
| `resources/icon.ico`                                                      | 16~256 共 10 档 PNG 条目          | Windows EXE / 快捷方式 / NSIS 图标     |
| `resources/icon.icns`                                                     | 10 块（含 ic11~ic14 Retina 块）   | macOS 应用图标                         |
| `resources/tray-icon.svg` + `.png` 及 8 档 `@Nx`                          | 16 基准 + 20/21/22/24/29/32/40/48 | Win / Linux 彩色托盘                   |
| `resources/tray-icon-template.svg` + `tray-iconTemplate*.png`             | 9 档纯 alpha 模板 PNG             | macOS 菜单栏模板图标                   |
| `resources/menu-{new-log,new-task,show,quit}.png` 及 `@2x`                | 16×16 与 32×32                    | 托盘右键菜单（打包包含 @2x）           |
| `resources/logo/logo-horizontal.{svg,png}`                                | SVG 2400×900 / PNG 1600×600       | 横版主标（三字 + 脉搏 + 矢量 JOTME）   |
| `resources/logo/logo-square.{svg,png}`                                    | SVG 1024 / PNG 800                | 三字方形头像 Logo                      |
| `resources/logo/logo-wordmark.{svg,png}`                                  | SVG 3200×940 / PNG 1600×470       | 纯三字隶书字标（透明底）               |
| `resources/wordmark.png`                                                  | 1408×768 透明 PNG                 | 品牌锁定字标图（不再白底留白或盖旧标） |
| `public/favicon.svg`                                                      | 单字「记」矢量                    | 渲染层页面 favicon                     |
| `resources/splash.html` 内嵌 SVG                                          | `brand-lockup:start/end` 标记块   | 启动屏三字字标 + 脉搏                  |
| `RadialMenu.tsx` `ICON_SVG`                                               | base64 data URI                   | 径向菜单中心图标（自动同步）           |
| `build/installer{Header,Sidebar}.png/.bmp`、`uninstallerSidebar.png/.bmp` | 150×57、164×314；BMP 24 位无压缩  | NSIS 安装/卸载界面（脚本直接编码 BMP） |
| `docs/brand-icon-sheet.png`                                               | 1600×1240                         | 风格与尺寸验收总览图                   |

## 4. 常见坑（均已踩过，禁止回退）

1. **禁用 ImageMagick 渲染 SVG**：Windows 下会给画布空白处填不透明白底。根目录 `generate-icons.ps1` 已废弃并主动报错。
2. **macOS 托盘模板图标不能用彩色底**：`setTemplateImage(true)` 只读 alpha。彩色圆角底 alpha=255、白字 alpha 也=255，整块会被涂成实心黑/白方块。`tray.ts` 在 darwin 下单独加载 `tray-iconTemplate.png`。
3. **不要对托盘 PNG 再 `.resize()`**：`tray.ts` 直接 `nativeImage.createFromPath`，让 Electron 读取 `@Nx` 高分屏变体，避免重采样发虚。
4. **旧生成脚本不要单独维护**：`build/gen-menu-icons.js` 与 `build/gen-installer-assets.js` 已改为转发 `npm run icons:gen` 的兼容入口；`build/gen-installer-assets.ps1` 已废弃报错。菜单 PNG 的 `@2x` 已通过 `extraResources` 的 `menu-*.png` 通配打进安装包。
5. **启动屏/径向内嵌图由脚本同步**：改图形只改 `src/shared/brand.ts` 后跑 `npm run icons:gen`。`icons:check` 会校验 `splash.html` 的 `data-brand-hash` 与 `RadialMenu.tsx` 的 base64 是否同步，手改不同步会导致 CI 失败。
6. **非 Windows 窗口图标不要传 `.ico`**：`src/main/index.ts` 的 `APP_ICON_PATH` 按平台选择 `.ico`（Win）与 `.png`（其他平台）。
