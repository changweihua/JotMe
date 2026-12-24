# Navigation API 技术归档与 JotMe 路由评估

> 日期：2026-12-24  
> 参考文章：[`https://juejin.cn/post/7694972872188985398`](https://juejin.cn/post/7694972872188985398)（Navigation API 导航拦截）  
> 关联实现：`src/renderer/src/hooks/useUnsavedChangesGuard.tsx`

## 1. 结论

**JotMe 不将现有路由迁移到 Navigation API。**

Navigation API 本身在 Electron 45 中可用，但当前应用使用 React Router 7.18.8 + `createHashRouter`，业务侧所有页面跳转都经过 React Router 的 `history.pushState / replaceState + popstate`。Navigation API 的 `navigate` 事件不会被 `pushState / replaceState` 触发，因此直接监听 `window.navigation` 无法拦截 JotMe 的页面导航。

项目真正需要的是「未保存内容离开提醒」，该问题使用 React Router 内置的 `useBlocker` + `useBeforeUnload` 即可解决，无需引入 Navigation API 或修改路由底座。

## 2. Navigation API 能力与边界

Navigation API 的核心能力：

- `window.navigation`：统一访问浏览器会话历史与导航状态
- `navigation.addEventListener('navigate', handler)`：监听导航事件
- `event.intercept({ handler, focusReset, scroll })`：接管导航并自行更新页面
- `event.preventDefault()`：在导航发生前取消
- `navigation.entries()`：完整历史条目列表
- `navigation.updateCurrentEntry()`：更新当前历史条目状态
- `NavigationHistoryEntry` 的 `key / id / url / index`：精确识别历史位置

关键限制：

1. **只覆盖 Navigation API 管理的导航**：`history.pushState()` 与 `history.replaceState()` 不会触发 `navigate` 事件。
2. **SPA 路由通常不接入该 API**：React Router 等框架的 `<Link>`、`navigate()`、`Navigate` 组件最终都是 history API 调用。
3. **浏览器兼容不是问题**：Electron 45 内置 Chromium 版本远高于 Chrome 102 基线，但兼容性不等于框架集成。
4. **取消导航必须调用 `event.preventDefault()`**：依赖事件处理器抛异常取消并不可靠，且异常会改变错误流。

## 3. JotMe 路由现状评估

| 导航入口 | 实际执行路径 | Navigation API `navigate` 事件 | 当前处理方式 |
| --- | --- | --- | --- |
| 侧栏 `<Link>` | React Router → `pushState` | 不触发 | `useBlocker` |
| `useAppNavigate()` | React Router navigate → `pushState` | 不触发 | `useBlocker` |
| 快捷键 `Ctrl+1~5`、`Ctrl+,`、`Esc` | `useAppNavigate()` / React Router | 不触发 | `useBlocker` |
| 托盘、径向菜单、菜单栏导航 IPC | 主进程发消息 → 渲染层 `useAppNavigate()` | 不触发 | `useBlocker` |
| 应用内前进 / 后退 | React Router history 监听 `popstate` | 不构成统一拦截面 | `useBlocker` + 路由变化 |
| 真实页面刷新 / 卸载 | 浏览器文档级导航 | 可触发 | `useBeforeUnload` |
| 外部 URL / 非应用本地文件 | 主进程 `will-navigate`、`setWindowOpenHandler` | 不进入渲染层 | 主进程拦截，外部链接交系统浏览器 |

补充事实：

- `src/renderer/src/router.tsx` 使用 `createHashRouter` 注册一级路由；当前没有嵌套路由、多步表单或复杂历史栈需求。
- `react-router` 与 `react-router-dom` 7.18.8 源码中未使用 `window.navigation`。
- Electron 主窗口在 Windows 上点击关闭按钮默认只是隐藏窗口（`close_action !== 'quit'` 时 `event.preventDefault()` 后调用 `window.hide()`），渲染进程不卸载，草稿不会丢失；仅真正退出或刷新才涉及文档卸载。
- 主进程的 `will-navigate` 已经阻止应用主窗口跳转到外部 URL 或任意本地文件。

## 4. 方案对比

| 方案 | 覆盖范围 | 改动成本 | 风险 | 结论 |
| --- | --- | --- | --- | --- |
| 监听 `window.navigation.navigate` | 仅真实文档导航；拦截不到 React Router 跳转 | 低 | 看似全局实则漏拦截，误导维护者 | 不采用 |
| 改写 React Router history 接入 Navigation API | 理论可覆盖应用内跳转 | 高 | 可能破坏 lazy route、redirect、view transition、阻塞机制，需自维护适配层 | 不采用 |
| React Router `useBlocker` + `useBeforeUnload` | 覆盖应用内全部路由出口与页面卸载 | 低 | 使用框架标准能力，风险可控 | 采用 |

## 5. 已落地方案

新增公共 Hook：`src/renderer/src/hooks/useUnsavedChangesGuard.tsx`。

实现要点：

- `useBlocker(shouldBlock)`：仅当 `dirty === true` 且路由 `pathname` 或 `search` 发生变化时拦截；同页状态切换不打扰。
- `useBeforeUnload`：`dirty === true` 时阻止刷新 / 真实卸载，避免误关。
- 返回可直接渲染的 glisse `Modal`：
  - 标题：`common.unsavedTitle`
  - 说明：`common.unsavedDesc`
  - 安全操作：`common.keepEditing`（`Modal.Close`）
  - 危险操作：`common.discardChanges`（`variant="glass" destructive`）
  - Esc、点击遮罩、关闭按钮均视为「继续编辑」，调用 `blocker.reset()`
  - 确认放弃调用 `blocker.proceed()`
- 中英文文案已加入 `src/renderer/src/lib/i18n.ts`。

已接入页面与脏状态判定：

| 页面 | 判定条件 |
| --- | --- |
| `src/renderer/src/pages/ModelConfigPage.tsx` | Chat 或 Embedding 新增/编辑弹窗中的字段与原配置（新增对比默认配置）存在差异 |
| `src/renderer/src/pages/CalendarPage.tsx` | 日程/待办新增或编辑弹窗中的字段与初始值/原事件存在差异（仅会议校验起止时间与地点） |
| `src/renderer/src/pages/ReportPage.tsx` | `activeReport` 存在且 `reportContent` 与其已保存 `content` 不一致；切回预览后仍视为未保存 |

## 6. 边界与后续

当前 `useBlocker` 方案覆盖的是**路由离开**，不覆盖：

- 页内切换：如报告页在编辑未保存时点击历史列表中的另一篇报告、点击「返回生成」或重新生成；
- 页面内弹窗关闭：如日程编辑 Modal 的取消、模型编辑 Modal 的取消；
- 应用真正退出：需主进程与渲染进程握手处理，不能只依赖 `beforeunload`；
- 其他可选页面：`KanbanPage` 行内编辑、`ImageToolPage` 内存中的已处理图片列表。

后续按需演进：

1. 若用户反馈页内切换也会丢草稿，优先为 `ReportPage` 的历史切换/返回生成/重新生成接入 `useConfirmDialog`。
2. 第二阶段再将 `KanbanPage`、`ImageToolPage` 接入 `useUnsavedChangesGuard`。
3. 若未来 React Router 官方底层迁移到 Navigation API，本实现可自然受益，无需业务改造。
4. 仅当出现多步表单、复杂历史条目恢复、跨文档导航统一编排等明确需求时，再重新评估 Navigation API。

## 7. 验证记录

- `npm run typecheck` 通过。
- `npm run build` 通过。
- `npm run audit:controls`：仓库仍存在既有的非本次改动超限项（`arbitraryFontSize`、`defaultTailwindFontSize`、`formControlNoName`、`disabledNoLoading`），未刷新基线。
- 待人工走查：三个接入页面产生未保存修改后点击侧栏、快捷键或菜单导航，确认弹出「放弃未保存的修改？」；选择「继续编辑」停留在当前页，选择「放弃修改」完成跳转；未修改内容时不弹窗。
