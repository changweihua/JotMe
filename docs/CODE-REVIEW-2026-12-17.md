# JotMe 全项目代码审查报告（2026-12-17）

> 审查方式：5 个只读子代理并行审查，覆盖 `src/main`、`src/renderer`（components + pages/stores/hooks）、`src/preload` + `src/shared` + `Bridge`、`scripts` + `tests` + CI 配置，全部代码均已覆盖。
> 审查基准：AGENTS.md（中文注释/提交强制）、RULES.md（技术栈规则）、DESIGN.md（设计规范）。

## 一、模块健康度总览

| 模块                              | 健康度      | 严重   | 建议   | 提示   |
| --------------------------------- | ----------- | ------ | ------ | ------ |
| 主进程 `src/main`                 | 6.5/10      | 5      | 29     | 10     |
| 渲染组件 `components/`            | 7/10        | 5      | 21     | 7      |
| 页面与逻辑层                      | 7/10        | 4      | 19     | 8      |
| 安全边界（preload/shared/Bridge） | 6.5/10      | 3      | 10     | 9      |
| 脚本·测试·CI 配置                 | 6/10        | 6      | 10     | 11     |
| **合计**                          | **≈6.6/10** | **23** | **89** | **45** |

## 二、严重问题（23 项，按危害排序）

### 🔴 安全类（9 项）

1. **SQL 注入（列名位置）** — `src/main/db.ts:913-920`：`updateFeed()` 把入参键名拼进 SQL，IPC 入口 `src/main/ipc/feed.ipc.ts:55-57` 用 `as any` 绕过类型，`updates` 是 `z.record` 任意键 → 渲染层可控键名注入。修复：白名单过滤 + `z.strictObject`
2. **11 个裸 `ipcMain.on` 通道无 sender 校验** — `src/main/radial-window.ts:420-484`（5 个）、`src/main/touchbar-window.ts:407-582`（6 个）、`src/main/ipc/settings.ipc.ts:401`；其中 `radial:segment-click` / `touchbar:item-click` 把渲染层传入的 `programPath` 直接交给 `shell.openPath`（`src/main/ipc-schemas.ts:430-432` 仅 `min(1)` 无白名单）→ 任意程序启动
3. **四个非主窗口缺导航锁** — radial/touchbar/screenshot/splash 未注册 `setWindowOpenHandler` / `will-navigate`（对照 `src/main/index.ts:309-323`），子窗口被诱导导航可继承全量 `window.api` 提权
4. **radial 悬浮窗零 CSP** — 独立 partition `radial-isolated`（`src/main/radial-window.ts:308`）绕过 `defaultSession` 的 CSP 注入（`src/main/index.ts:472-483`），4 个 HTML 均无 meta CSP 兜底
5. **外链白名单被绕过** — `src/main/index.ts:315-323`：`will-navigate` 里 `shell.openExternal` 未过 `isUrlAllowed`，且 `file:` URL 一律放行导航
6. **截图 crop 双层 Result 未解包** — `src/main/screenshot.ts:659` 返回 `{ok:true, data:{ok:false,...}}`，`src/preload/screenshot-overlay.ts:90-96` 不解包 → 所有失败被误报「✓ 已复制并保存」
7. **`computeFileHash` 任意文件 oracle** — `Bridge/Bridge.cs:386-408` + 白名单内（`src/main/index.ts:345-353`），可探测/指纹任意磁盘文件
8. **feed 导出 PDF HTML 未转义** — `src/main/ipc/feed.ipc.ts:245-256` 远程文章 HTML 直接拼 `data:` URL 加载
9. **`window.open(article.url)` 未校验 scheme** — `src/renderer/src/components/rss/ArticleList.tsx:74`、`src/renderer/src/components/rss/ArticleReader.tsx:453`，RSS 源可携带 `javascript:` URL

### 🔴 功能缺陷类（8 项）

10. **i18n 单花括号占位符永不替换** — `src/renderer/src/lib/i18n.ts:2290` 只认 `{{}}`，`{error}` 等 15+ 条 key 会把字面量展示给用户（`src/renderer/src/stores/rssStore.ts:6-7`、`src/renderer/src/hooks/usePPOCR.ts:298`）
11. **截图功能永久卡死** — `src/main/screenshot.ts:496-589`：`clipboard.write` / `writeFile` 抛错时 `screenshotBusy = false` 不执行（finally 未复位），直到重启才恢复
12. **WebGLFluid hover 动画永不重启** — `src/renderer/src/components/WebGLFluid.tsx:245-291` rAF 停机后无重启路径，背景流光整体失效
13. **AIChatPanel 流式每 token 全量写 IndexedDB** — `src/renderer/src/components/AIChatPanel.tsx:303-310` 1000 token = 1000 次序列化写库
14. **usePPOCR 语言切换销毁重建 Worker 竞态** — `src/renderer/src/hooks/usePPOCR.ts:426-443` `status` 未重置，向未初始化 Worker 发消息
15. **OCR Promise 永不 settle** — `src/renderer/src/hooks/usePPOCR.ts:436-442`、`src/renderer/src/hooks/useHuggingFaceModel.ts:168-185` 卸载/取消后 `await` 永久挂起
16. **worklogStore 预取缓存脏数据** — `src/renderer/src/stores/worklogStore.ts:35-89` 切列表后 `loadMore` 追加错位数据
17. **`will-quit` 潜在崩溃** — `src/main/index.ts:697-701` `getDatabase()` 未初始化时 `.close()` 抛 TypeError

### 🔴 工程闭环类（6 项）

18. **CI 不跑测试与审计** — `.github/workflows/ci.yml:23-34` 无 `npm test`；`scripts/audit-controls.mjs` / `scripts/audit-glass-budget.mjs` 自称 CI 扫描但从未接线
19. **Windows 签名链路整体断裂** — `scripts/win-sign.js` 是死代码（`build.win` 无 `sign` 字段），release.yml 无证书 secret → 发布的安装包实际未签名，`scripts/check-signing.ts` 只 warn 不阻断
20. **integrity 生成时序错误（死链路）** — `scripts/generate-integrity.ts` 在打包前跑旧 asar，产物陈旧且 `src/main/integrityCheck.ts:33` 明确不读它；且 `native/` 下的 Bridge.dll 完全不在完整性校验范围
21. **CHANGELOG 生成正则 `\z` 无效** — `scripts/generate-changelog.ts:215` JS 无 `\z` 锚，会在首个字母 `z` 处截断，逐步损坏 CHANGELOG
22. **scripts/tests 游离在类型检查外** — `tsconfig.scripts.json` 无任何引用，`typecheck` 不覆盖 scripts、tests、drizzle.config
23. **release.ts 无前置校验与回滚** — 任一步 `execSync` 失败即留半成品（已改未提交、tag 缺失等），不查工作区/分支/tag 重名

## 三、跨模块共性问题

- **`as any` 约 70+ 处**（main 18、pages 36、components 15+、preload 5），RULES.md 明令禁止；重灾区 `src/renderer/src/hooks/useVectorSearch.ts`（8 处）、`src/renderer/src/pages/ModelConfigPage.tsx`（11 处）
- **英文注释/英文日志成片违规**（AGENTS.md 中文强制）：`src/main/urlWhitelist.ts`、`src/main/logSanitizer.ts`、`src/main/updater.ts`、`src/renderer/src/components/WebGLFluid.tsx`、`src/renderer/src/components/AIChatPanel.tsx`、`src/renderer/src/components/MouseReactiveTitle.tsx` 等 10+ 文件；`src/main/integrityCheck.ts` 等处运行日志为英文
- **i18n 最后一公里**：截图浮层 toast/按钮、径向菜单内置项（持久化中文 label）、`src/renderer/src/lib/dateUtils.ts` 自实现双语、SVG `<title>` 读屏播报、`ReportPage` 用中文文案匹配判断语义
- **IPC 无超时机制**：渲染层 `window.api.*` 调用普遍无超时，主进程卡死即永久 loading
- **`forwardRef` 残留**：`src/renderer/src/components/common/AutoGrowTextarea.tsx:2`（React 19 明令弃用）
- **`t` 进 useEffect 依赖** 3 处（`AIChatPanel.tsx:498`、`TouchBar.tsx:412`、`rss/ArticleReader.tsx:80`），违反 DESIGN.md tRef 模式禁令

## 四、亮点（审查确认无问题的领域）

- ✅ IPC 三层防御（`assertValidSender` + Zod + guard）、settings 键白名单、路径 `isPathInside`、DOTNET 方法双白名单——架构中上水准
- ✅ i18n 词典 1097×2 key 双语完全对账一致，静态引用 966 个 key 零缺失
- ✅ 事件监听 34 对 add/remove 全部成对清理；worker 取消用代数守卫设计成熟
- ✅ 零 `dangerouslySetInnerHTML`；Mermaid `securityLevel: 'strict'`；CI 无密钥泄漏风险
- ✅ commit 规则三方一致（AGENTS/commitlint/.cz-config）、BOM 坑已正确规避、发布顺序正确

## 五、修复优先级路线图

| 优先级 | 事项                                                                                                                                     | 预估   |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **P0** | SQL 注入白名单（#1）、裸 IPC 通道补 sender 校验 + programPath 白名单（#2）、四窗口导航锁（#3）、radial CSP（#4）、crop Result 解包（#6） | 1 天内 |
| **P1** | 截图 busy 卡死（#11）、i18n 占位符（#10）、will-quit 崩溃（#17）、外链白名单（#5）、CHANGELOG 正则（#21）                                | 1 天内 |
| **P2** | CI 接测试与审计（#18）、签名链路（#19）、integrity 时序（#20）、类型检查覆盖（#22）、release 回滚（#23）                                 | 2-3 天 |
| **P3** | `as any` 批量消除、英文注释/日志清理、i18n 遗漏清单、`forwardRef`/tRef 规范项                                                            | 批处理 |
