# 变更说明：日程页日志集成与每日摘要清理

> 日期：2026-11-30（2026-12-01 更新日历视觉方案）
> 范围：日程页日志胶囊功能、设置项新增与修复、原生每日摘要死代码清理、iOS 27 Liquid Glass 日历视觉

---

## 一、背景与目标

日程页此前只展示待办与会议，日志数据虽然存在，却无法在日历视图中直观看到每天的记录情况。本次改动把日志按自然日聚合后画进日期格子，参照 iOS 日历的视觉规范呈现，并把统计口径的切换收拢到设置页统一管理。过程中顺带修复了两个实际使用中的 bug，并清理了一条从未被调用的死链路。

---

## 二、功能实现

### 2.0 日历毛玻璃（iOS 27 Liquid Glass）

- **方向修正**：iOS 27 的 Liquid Glass 是「折射更均匀、对比度更高、层次更立体、透明度可调」，不是把底层灰色 Mica 直接透出来，也不是给容器描一圈彩虹。最终方案用一层浅冷色渐变玻璃底 + 单处 `blur(18px) saturate(135%)`；色散 `--flg-dispersion` 由 0.9 降到 0.34、高光/焦散同步收敛，去掉廉价彩边与发灰脏感。遵守 C2 禁止嵌套、C4/C5 单表面单 blur ≤24px。
- **格子区分**：不再画任何表格线（横线、竖线都删除）。每个日期是独立的圆角玻璃片：14px 圆角、半透明白底、顶部内高光、1px 低对比投影；格子间留 6px gap，周末用更冷的淡蓝底、非本月整体降到 0.34 透明度。悬停只抬升 1px 并略微提亮，选中日期加系统蓝柔环，今天用 iOS 红圆 + 暖色玻璃片。每层都是 paint，没有任何新增 backdrop-filter。
- **行高与密度**：日历保持 `self-start`，网格不 `flex-1`；格子高 86px，5 行月份约 470px，桌面端既不会每行拉到 100px+ 导致上下空旷，也不会挤成一团。头部留白加大，月份用 38px 粗体左对齐，「今天」改成胶囊按钮。
- **数字与农历布局**：公历数字与农历固定放在格子顶部、同一个 `flex-col gap-[3px]` 小组内；`justify-between` 已彻底移除，不会出现农历被推到格底、与下一行日期误读的情况。日志胶囊与事件条用 `mt-auto` 贴底对齐，中间留白只作呼吸。
- **配色**：年份/箭头/「今天」用 iOS 系统蓝（`#007aff` / 暗 `#0a84ff`），今天用 iOS 系统红实心圆白字（`#ff3b30` / 暗 `#ff453a`），农历与周末字色保持 zinc-500/600 以上保证对比度。
- **高光饰面**：主窗口引入 `floating-liquid-glass.css`，复用 `.flg-glass` 的色散彩边、折射高光带、fresnel 高光与鼠标跟随镜面高光；日历自身的 fresnel 由 `.flg-glass--rimless` 关掉避免过曝。跟随走 `useLiquidGlass` 的 ref 直写 CSS 变量，零 setState、零新增 filter。流光保持「鼠标进入才流动、离开暂停在当前相位」的既有节奏。
- **深色与降级**：`.dark .calendar-glass` 与 `.dark .calendar-day` 换成深色玻璃层次并收敛高光（`prefers-reduced-transparency: reduce` 时退实心底并关闭 blur 与饰面）。
- **验证**：`typecheck`、`format:check`、玻璃预算审计全部通过；审计 17 处 blur 声明、0 违规，日历新增声明 radius=18px、函数数=2，估算读取量 2,130,048 < 3,000,000。

### 2.1 日程页日志胶囊

- **数据获取**：复用现有 `worklog.byDateRange` 按当月范围一次性读取日志，在渲染层按 `YYYY-MM-DD` 聚合进 `EventMark.logCount` / `EventMark.logTags`。事件与日志两路并行加载、各自容错，任一失败不拖垮另一路。
- **视觉样式**：严格对照 iOS 日历原生语义——**一条日志一根 5px 高、约 40px 宽的全圆角纯色短胶囊**（iOS 事件条是短条而非满宽），按当日条数逐根居中堆叠；无轨道底槽、无进度填充，不显示数字与标签文字，悬停可看明细。
- **溢出处理**：每个日期格最多渲染 3 根胶囊，超出折叠为 `+N`，避免挤占农历与事件条的排版空间。
- **当日概览**：日程页右侧面板保留「日志 N」，显示选中日期的日志总数。

### 2.2 按标签分类（设置项）

- **入口**：设置 →「启动与行为」新增开关 **「日程日志按标签分类」**，默认关闭（合并显示）。
- **效果**：开启后每个标签一条胶囊，颜色按标签名稳定哈希映射到固定色板；空分类归入「未分类」。
- **即时生效**：新增 `stores/calendarSettingsStore.ts` 作为设置页与日程页的共享状态，切换后无需重新进入页面。
- **配置持久化**：键 `calendar_log_group_by_tag`， `'1'`/`'0'` 存储，读写失败时回滚 UI 状态。

---

## 三、问题修复

| #   | 问题                                   | 根因                                                                                                                                               | 修复                                                                                                                             |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 设置页「日程日志按标签分类」开关点不动 | 主进程 `settings.ipc.ts` 有 `ALLOWED_SETTINGS_KEYS` 白名单，新键未登记，写入被拒后 store 回滚 UI                                                   | 新增 `src/shared/calendar-settings.ts` 导出共用键常量，主进程白名单与渲染层 store 共用，杜绝键名漂移                             |
| 2   | 关闭「每日工作摘要」后日志页仍弹窗     | 项目内有两套摘要弹窗。主进程那套检查了开关，但真正生效的是日志页内的 `DailySummaryModal`，它只看 `localStorage` 当天标记，开发模式下每次进页面都弹 | `WorkLogPage` 触发逻辑先异步读 `daily_summary_enabled`，值为 `'0'` 或读取失败直接不弹；补取消标志与定时器清理，防止卸载后弹出    |
| 3   | 设置说明与实际行为不符                 | 文案写「每天启动时弹窗」，实际是打开日志页时弹                                                                                                     | 中英文案改为「打开日志页时展示当日工作统计（每天一次）」/ "Show today's work stats when you open the work log page (once a day)" |

---

## 四、死代码清理

### 4.1 原生每日摘要链路（5 个文件删除）

`src/main/daily-summary.ts`、`src/main/ipc/daily-summary.ipc.ts`、`src/preload/daily-summary.ts`、`src/renderer/src/daily-summary.tsx`、`src/renderer/daily-summary.html`

这套窗口从未被任何代码 import，`showDailySummary` / `triggerDailySummary` 从未调用，`daily-summary:get` IPC 也无渲染层调用。同步移除了 IPC 注册、`DailySummarySchema` 声明，并把 `font-preferences.ts` 注释中的渲染入口数从 5 改为 4。仍在使用的日志页内 `DailySummaryModal` 保留不动。

### 4.2 设置白名单残留键

移除 `ai_provider`、`ai_base_url`、`ai_model`、`api_key`、`daily_summary_last_shown`——这些键只有白名单声明，无任何实际读写。`ai_embedding_*` 保留（旧配置迁移仍读取）；`api_key` 在 `logSanitizer.ts` 的脱敏名单中保留。

---

## 五、涉及文件

**新增（2）**

- `src/shared/calendar-settings.ts`
- `src/renderer/src/stores/calendarSettingsStore.ts`

**删除（5）**

- `src/main/daily-summary.ts`
- `src/main/ipc/daily-summary.ipc.ts`
- `src/preload/daily-summary.ts`
- `src/renderer/src/daily-summary.tsx`
- `src/renderer/daily-summary.html`

**修改（12）**

- `src/renderer/src/components/ChineseLunarCalendar.tsx` — 胶囊渲染、标签着色、溢出折叠
- `src/renderer/src/pages/CalendarPage.tsx` — 日志聚合、当日概览、移除旧目标配置 UI
- `src/renderer/src/pages/SettingsPage.tsx` — 新增开关状态接线
- `src/renderer/src/settings/GeneralModules.tsx` — 开关 UI
- `src/renderer/src/settings/types.ts` — controller 类型
- `src/renderer/src/lib/i18n.ts` — 中英文案
- `src/renderer/src/pages/WorkLogPage.tsx` — 摘要弹窗开关检查
- `src/main/ipc/settings.ipc.ts` — 白名单增删
- `src/main/ipc/index.ts` — 移除 IPC 注册
- `src/main/ipc-schemas.ts` — 移除 schema
- `src/main/font-preferences.ts` — 注释更新
- `CHANGELOG.md` — 变更记录

合计：**+229 / -918 行**。

---

## 六、验证与注意事项

- `npm run typecheck`、`npm run format:check` 均通过。
- 全量构建通过（main / preload / renderer）。常规 `npm run build` 在本环境因沙箱无法清理旧 `out/renderer` 产物而中断，改用全新输出目录验证，构建成功后已清理验证产物。
- **主进程改动需重启应用生效**（开发模式热重载通常不重启主进程）。涉及设置白名单与 IPC 注册移除。
- 旧的三个配置键 `calendar_log_goal`、`calendar_log_group_mode`、`calendar_log_tag_goals` 已不再读写，留在用户配置中不影响运行。
- 日志与设置相关改动已随 `c0113ad`、`c5874c9` 提交；本次日历视觉重做单独提交。
