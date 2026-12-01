# 变更说明：日程页日志集成与每日摘要清理

> 日期：2026-11-30
> 范围：日程页日志胶囊功能、设置项新增与修复、原生每日摘要死代码清理

---

## 一、背景与目标

日程页此前只展示待办与会议，日志数据虽然存在，却无法在日历视图中直观看到每天的记录情况。本次改动把日志按自然日聚合后画进日期格子，参照 iOS 日历的视觉规范呈现，并把统计口径的切换收拢到设置页统一管理。过程中顺带修复了两个实际使用中的 bug，并清理了一条从未被调用的死链路。

---

## 二、功能实现

### 2.1 日程页日志胶囊

- **数据获取**：复用现有 `worklog.byDateRange` 按当月范围一次性读取日志，在渲染层按 `YYYY-MM-DD` 聚合进 `EventMark.logCount` / `EventMark.logTags`。事件与日志两路并行加载、各自容错，任一失败不拖垮另一路。
- **视觉样式**：严格对照 iOS 日历原生语义——**一条日志一根 5px 高、全圆角纯色细胶囊**，长度固定不随数量变化，按当日条数逐根堆叠；无轨道底槽、无进度填充，不显示数字与标签文字，悬停可看明细。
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
- 本次未执行 git 提交。
