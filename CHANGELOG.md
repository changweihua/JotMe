# 更新日志

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。每次发布（`npm run release` 或手动打 `v*` 标签）时同步更新本文件。

## [未发布]

### 新增

- 统一品牌图标规格源 `src/shared/brand.ts` 与三字隶书横版 Logo、纯字标 PNG、`public/favicon.svg`、macOS 纯 alpha 模板托盘 `tray-iconTemplate*.png`，并新增自动生成的品牌图标总览验收图 `docs/brand-icon-sheet.png`
- 品牌导航补齐 `BrandSparkles`（年度总结）、`BrandPointer`（交互实验室）、`BrandKeyboard`（打字练习）三枚多色图标，侧栏/顶部/命令面板导航不再混用线性 lucide

### 变更

- 📦 deps: 升级 npm 依赖到最新版 — electron 45.8.2→45.8.3、lucide-react 1.96.0→1.97.0、lunar-typescript 1.9.0→1.9.1、ts-morph 29.1.0→29.1.1、tsx 4.23.16→4.23.18、tw-prose 0.0.10→0.0.11，同步 package.json 与 package-lock.json
- 年度总结（沙画）标题、沙书、导出海报与界面字体统一跟随全局字体偏好（默认 MiSans），不再使用独立的衬线、楷体与 UI 字体栈
- 品牌图标体系统一收口 `npm run icons:gen`：主色渐变更新为 `#4A8BFF → #6D3CF2`、方形圆角统一为边长 21%、青红脉搏切点固定在水平线段消除十字结；应用图标按尺寸分档（≥64px「记 + 脉搏」、<64px 加粗放大纯「记」）逐档矢量直渲；ICNS 扩充为 10 块（含 Retina 块并预留 macOS 安全边距）；启动屏改为三字隶书字标 + 青红脉搏；NSIS 安装/卸载侧栏改用三字字标、安装头图改用单字图标，24 位 BMP 由脚本直接编码（移除旧显示器/四色点与 Python Pillow 依赖）；`BrandLogo` 与主图标同源

### 修复

- 报告页生成态同屏重复提示：顶部生成按钮已显示「AI 正在生成报告…」，移除下方工具栏的绿色状态文案与「重新生成」按钮的加载态切换，仅保留图标轻量旋转与读屏器播报
- GLM-OCR 等拆分式 VLM 因上游 `config.json` 缺少 q4f16/quantized 的 external data 声明，浏览器端加载时找不到 `.onnx_data` 权重而失败并触发整份 q8 权重重新下载的问题：Worker 按本地文件清单显式传入 external data 分片映射；同时将下载流空闲超时由 30s 放宽到 90s、每源重试次数增至 3 次
- macOS 菜单栏托盘开启 `setTemplateImage(true)` 却加载不透明蓝底白字图导致显示为实心方块的问题，改为加载纯 alpha 模板 `tray-iconTemplate.png`
- 安装器图标与字标生成脚本各自为政导致旧显示器/四色点、旧版无脉搏白底 `wordmark.png` 回流的问题：`menu-*`、`wordmark.png`、安装器素材全部并入 `npm run icons:gen`，旧 `build/gen-menu-icons.js`、`build/gen-installer-assets.js` 改为兼容转发入口，`gen-installer-assets.ps1` 废弃报错
- 打包配置遗漏菜单图标 `@2x` 文件、非 Windows 平台窗口图标误用 `.ico` 的问题（`extraResources` 改用 `menu-*.png` 通配并纳入模板托盘变体，`APP_ICON_PATH` 按平台选择 `.ico`/`.png`）

### 变更

- 优化本地 AI 模型下载 —— 按 hf-mirror（支持 `HF_ENDPOINT` 自定义）→ ModelScope → HuggingFace 自动回退；基于 HTTP Range 的断点续传与指数退避重试；校验 Content-Range / Content-Length 文件大小；元数据小文件并行、权重文件单连接顺序下载；支持通过 `JOTME_MODELS_DIR` 将模型缓存目录迁移到非系统盘
- 本地 AI 模型升级与清单驱动加载 —— 文本模型精简为 Qwen3.5 0.8B（默认）/ 2B / SmolLM2 135M / LFM2.5 350M，OCR 精简为 GLM-OCR（默认）与 LightOnOCR-3 1B，PP-OCRv6 默认使用 small 模型；每个模型按 dtype 精确声明必需与可选文件（含外部权重 `.onnx_data`）及大小，下载前校验并重下大小不符的缓存，同模型下载串行加锁
- 修复 OCR 视觉语言模型推理 —— 拆分式 VLM 改由 Worker 使用 AutoProcessor + AutoModelForImageTextToText 加载，构建带图像占位符的对话模板并关闭思考模式；文本生成同样按对话模板注入并关闭思考模式，提升本地识别与回答可用性
- 本地向量嵌入升级为 EmbeddingGemma 2 —— 768 维 q4 模型，查询与文档分别使用任务前缀，旧本地索引在新模型下自动重建

### 新增

- ✨ feat: 优化路由切换加载体验 — 路由骨架屏加入主题感知柔光与分排景深上浮；侧栏导航在指针悬停 / 键盘聚焦时预取对应页面懒加载 chunk，路由与预取共用统一的 chunk 注册表
- ✨ feat: 新增独立全屏「星际隧道」加载组件 `StarTunnelLoading` — 42 个 JotMe 领域关键词按确定性布局做 CSS 3D 穿梭，支持深浅主题与减少动态效果降级，接入年度总结加载态并保证最短展示时长，避免缓存命中时动画闪一帧
- ✨ feat: 新增打字游戏页 — 参考金山打字通提供指法练习（8 课键位渐进）、单词练习、文章练习与 15/30/60 秒速度测试；实时 WPM / 字符每分 / 准确率 / 用时统计与本地最佳成绩纪录，内置虚拟键盘与指法、Shift 键位提示，支持按键音效、主题跟随/彩色/深色切换，以及「单词陨落」小游戏（限时 60 秒、3 条生命、连击计分与最高分）
- ✨ feat: 新增通用动态数字组件 `AnimatedNumber` — 基于 `useAnimatedNumber` 扩展小数位与千分位格式化，数值变化时平滑滚动且读屏器读取最终值，接入打字练习与单词陨落的统计卡片
- ✨ feat: 为按钮与表单控件补充无障碍提示 — 图标按钮改用统一的 Tooltip 与 `aria-label`，滑块、输入框、下拉框、文本域补充 `aria-label`，可切换按钮补充 `aria-pressed` 状态，标题锚点补充可读名称
- ✨ feat: 新增「年度总结 · 沙画」页面 — 主进程聚合全年日志、月份分布、分类占比、连续记录、任务完成率、会议/阅读/AI 对话与年度关键词，按年度持久化缓存并以数据指纹自动失效；渲染层以九幕交互沙画呈现（落沙转场、手绘沙粒图形、关键词刮沙揭晓），支持中英文切换、键盘/滚轮操作、减少动态效果与 1080×1920 海报导出，入口位于侧边栏「洞察」分组；视觉随 JotMe 浅色/深色主题与主题色实时切换（沙画与玻璃界面同步换肤、不打断播放），内置 WebAudio 合成的五声音阶背景音乐（手势启动、可暂停），年度关键词升级为数据驱动的「人格主词 + 最多 4 枚规则副词」并同步展示于画面与海报
- 📃 docs: 新增年度总结沙画设计文档 `docs/SPECS/annual-summary-sand-design.md`（v1.1 已按实现修订：主题适配、背景音乐、数据驱动关键词）与可交互原型 `docs/prototypes/annual-summary-sand.html`
- ✨ feat: 新增交互实验室页 — 基于 `@reactuses/core` 集成 `useMouse` 聚光灯跟随、`useMousePressed` 按压与长按确认、`useElementBounding` 滚动跟随气泡、`useScratch` 刮刮卡、`useEyeDropper` 屏幕取色，以及共享调色板的综合交互画布
- ✨ feat: 日程页扩充特殊纪念日与主题日 — 公历纪念日与主题日扩充至 48 条，新增建党节、建军节、抗美援朝纪念日、台湾光复纪念日、日本宣布无条件投降纪念日、九一八、七七事变、一二·九运动、长征胜利、毛泽东诞辰、孙中山诞辰/逝世纪念日、周恩来诞辰/逝世纪念日、香港回归、澳门回归、长津湖战役胜利等红色纪念日，以及全国科技工作者日、全国生态日、中国医师节、国家扶贫日、中华慈善日、全国消防日、全国交通安全日、世界无烟日、世界艾滋病日、国际残疾人日、国际志愿者日、国际和平日、世界地球日等主题日；纪念日不播放庆祝粒子并补充中英文文案
- ✨ feat: 日程页同日多个节日全部展示 — 日历格与选中日状态行展示当天全部农历节日、公历节日、纪念日与节气，选中日按节日逐一展示介绍卡片；平安夜与长津湖战役胜利纪念日、抗美援朝纪念日与台湾光复纪念日、建党节与香港回归纪念日、七夕节与中国医师节等同日节日均完整呈现
- ✨ feat: 新增画布页 — 基于 Canvas 2D 的无限画布白板，支持节点拖拽/多选/对齐吸附、双击新建与行内编辑、以指针为锚点缩放、撤销重做、节点检查器、本地自动保存与主题自适应渲染
- ✨ feat: 新增图片工具页 — 支持 JPEG / PNG / WebP 格式转换、质量调节、最长边缩放、目标体积二分压缩与 PNG OxiPNG 二次优化；支持多选、拖拽与粘贴添加，Web Worker 内离线处理并提供前后体积对比、批量处理与下载；卡片整合渐变 L 形描边与角落柔光效果
- ✨ feat: 路由切换接入原生 View Transition — 新增 `useAppNavigate` 统一显式开启 React Router 的 `viewTransition`，支持时由 CSS 完成 120/180ms 淡入并暂停 `AnimatedOutlet` 的 motion 动画，减少动态效果时退回原有弹簧淡入
- 🔒 security: 加固主进程 IPC 发送方校验与 API Key 存储 — `assertValidSender` 仅放行主框架内的受信任应用页面（精确匹配应用 `out/renderer` 产物目录、启动页，以及开发服务器同源），拒绝 `data:`/外部 `file:` 路径等来源；API Key 加密值改用 `enc:v1:`/`plain:v1:` 版本前缀，解密失败只返回空值并告警，避免密文被当明文使用；preload 不再暴露 `electronAPI`

- ✨ feat: 品牌名跟随界面语言 — 中文环境显示「记了么」，英文环境显示 JotMe：托盘悬停提示（语言切换时随菜单实时重建）、标题栏回退标题、设置页关于版本行、字体预览文案、液态玻璃页 3D 大标题、径向菜单 logo 读屏描述与导出 OPML 订阅标题；RSS User-Agent、截图目录、更新仓库等协议/路径标识保持 JotMe
- ✨ feat: 新增图标配色优化方案设计文件 `优化图配资色方案.miora`
- ✨ feat: 新增图标统一生成与校验脚本 `scripts/gen-brand-icons.ts` — sharp 渲染替代 ImageMagick（Windows 下渲染 SVG 会填白底，白底事故根因），主图标 / Logo / 托盘二进制收口到 `npm run icons:gen`，生成后自动校验圆角透明底、ICO 10 档与 ICNS 7 块结构；`npm run icons:check` 供 CI 拦截白底回潮；`generate-icons.ps1` 废弃转发
- ✨ feat: 组件尺寸基线统一 — QuickCreate/ONNX 输入框、配置与日历文本域从 36–44px 收敛到 32px 基线，.surface-input 去重边框/圆角覆盖，Kanban 拖拽手柄命中区提到 24px
- ✨ feat: RSS 错误、HF 模型状态/错误、模型分组标签与多处无障碍标签接入中英文切换 — 新增 `rss.err.*`、`hf.*`、`ocr.group.*`、`ocr.model.*`、`onnx.group.*`、`onnx.model.*`、`dotnet.aria.*`、`stats.aria.*`、`router.*` 等键组；Worker 只上报键名，由 Hook 翻译后展示
- ✨ feat: 报告页、液态玻璃页与浏览器 OCR 进度/错误接入中英文切换 — 无障碍标签与模式说明改为 i18n 键（新增 `report.aria.*` 与 `fluid.*` 键组）；OCR Worker 只上报键名，由 `usePPOCR` 按当前语言翻译进度与错误
- ✨ feat: X 光图像处理页与浏览器端 OCR 页接入中英文切换 — 工具条、参数滑块、全屏编辑器、上传区、状态与结果面板等硬编码文案改为 i18n 键（新增 `xray.*` 与 `ocrpp.*` 键组），英文界面不再残留中文
- 📃 docs: `docs/CONTROL-AUDIT.md` 追加 §24 硬编码中文收口记录
- 📃 docs: 新增 `docs/SPECS/navigation-api-research.md` — 归档 Navigation API 能力边界、JotMe 路由接入评估、`useBlocker + useBeforeUnload` 替代方案与后续边界
- ✨ feat: 新增空态原语 `EmptyState` — 统一图标、标题、说明与可选操作按钮，带 `role="status"` 供读屏器读出空态原因；日志页、历史报告、RSS 列表、日历待办/会议、模型配置过滤为空 5 处迁移接入
- ✨ feat: 新增全局读屏播报区 `LiveRegion` — 提供 `announce(message, politeness)` 写入常驻 `sr-only` 区域，在 NavLayout 挂载一次；OCR 识别与 ONNX 生成完成/失败接入播报
- ✨ feat: 日历弹层支持键盘导航 — 日期网格改用 roving tabindex，整月只占一个 Tab 停靠点；方向键按天移动、PageUp/PageDown 翻月、Home/End 跳周首末，跨月自动翻页，打开即聚焦已选日期
- ✨ feat: 弹层入口统一到 usePopover — 新增 `usePopover` 原语，统一负责翻转/夹取定位、滚动跟随、点击外部与 Esc 关闭、关闭后回焦触发钮；菜单弹层、表情面板、日历弹层三处样板代码合并，选中后焦点不再丢失
- ✨ feat: 滚动条与应用视觉统一 — 全局 `scrollbar-width: thin` + 30% 前景色滑块（与 glisse 同一套参数），消除 Windows 经典粗滚动条；聊天页与会话面板的消息流、RSS 文章列表改用 glisse `ScrollArea`，滚动时顶部内容渐隐
- ✨ feat: 新增提示气泡原语 — `Tooltip` 用 span 包裹控件、气泡由 CSS 伪元素绘制（悬停或键盘聚焦 350ms 后出现，`prefers-reduced-motion` 下关闭过渡），不覆盖 glisse 玻璃高光；日历、聊天、OCR、ONNX、模型配置与 AI 面板的纯图标按钮去掉重复的原生 `title`，统一挂 `Tooltip`
- ✨ feat: 字号阶梯统一为语义档位 — `index.css` 新增 `text-micro/caption/body/lead/title/title-lg/display-sm/display/display-lg` 九档 token，25 个文件 99 处 `text-[Npx]` 任意值全部替换；正文下限 11px（`text-caption`），10px 仅留给日历角标
- ✨ feat: 删除确认改用组件化弹窗 — 新增 `useConfirmDialog` 与 `ConfirmDialog`（glisse Modal，Promise 化、危险操作走 `glass + destructive` 确认键），模型配置页删除模型不再弹浏览器原生确认框
- ✨ feat: 整块可点区域支持键盘操作 — 新增 `pressable()` 工具（`role="button" + tabIndex + Enter/Space`），会话列表、日历格子、模型卡片（`aria-pressed` 标出当前默认）、OCR 上传区、X 光素材缩略图与预览全屏均可键盘触发；遮罩层标注为指针快捷方式，X 光全屏预览补 Esc 退出
- ✨ feat: 新增控件规范审计脚本 — `npm run audit:controls` 检查焦点揭示、破坏性实心按钮、图标按钮命名、表单语义、原生控件等 11 条规则，strict 规则零容忍，budget 规则只降不升，基线存于 `scripts/audit-controls.baseline.json`
- 📃 docs: 新增 `docs/CONTROL-AUDIT.md` 控件盘点报告 — 基于 Glisse 与 Apple Design 规范核对全站控件，含 10 条结论、P0/P1/P2 清单、L0/L1/L2 三层方案与 S0–S4 路线图
- ✨ feat: 日程页新增节气物候与数九三伏 — 选中日期后展示当前节气、三候名称与候应解释、距下一节气天数，并标注数九/三伏进度与「九九歌」；日历格在每个九、每一伏首日显示「一九」「初伏」等标记
- ✨ feat: 报告页与周报页头部统一为 Toolbar — 报告页保留 AI 生成与历史，预设新增「自定义」（选中后才展开起止日期，1920 宽屏不再换行）；周报页保留独立页面，头部改为「标题 + 刷新」工具条，默认自动加载本周数据，切换预设或日期即重新聚合，不再需要手动点「生成报告」
- ✨ feat: 报告页生成条件与正文排版 — 生成前预检所选区间的日志与任务并显示「N 条日志 · N 个任务」，区间无记录或起始晚于结束则禁用按钮并给出原因；「报告风格」（简洁专业 / 详细展开 / 要点清单）改为图标菜单并记忆到设置；正文改为 Apple 文档式排版（限宽 720px、分级标题与分隔线），预览与编辑宽度一致，复制/播报/导出/预览切换/保存/重新生成收进正文上方工具条
- ✨ feat: 日程页选中日状态识别农历节气 — 法定节假日、调休上班之外，节气日显示「🍃 节气 · 名称」、其他传统节日显示「🎉 节日 · 名称」，均为节日数据源中的真实条目，而非任意农历日期
- ✨ feat: 日程日历铺满面板高度 — 日历卡改为 `flex-1` 自适应，网格按可用高度均分行高、日期内容垂直居中，底部不再留大片空白；非本月日期保留隐藏的农历行与圆点槽位，保证同排数字基线对齐
- ✨ feat: `OverlayMenu` 支持纯文字触发钮 — 传入 `label` 时按文字胶囊渲染，不再强制叠加图标；日程页「新增」因此恢复为「＋ 新增」完整文案
- ✨ feat: RSS 顶部改用 glisse Toolbar + 「更多」菜单 — 「订阅源」标题、刷新全部、添加订阅与「导入 / 导出 OPML」收进同一条玻璃工具条（OPML 两项合并为 ⋯ 菜单），文章列表标题也改为 Toolbar 并显示篇数、移除与工具栏重复的刷新钮；页面图标统一描边 1.8，工具条 18px、行内 14px，侧栏页脚不再保留整行「添加订阅」
- ✨ feat: AI 聊天消息操作栏改用 glisse Toolbar 并扩展「更多」菜单 — 复制/有帮助/没帮助收进同一块玻璃工具条（`pressed` 反馈选中态），右侧「更多」菜单新增复制 Markdown、复制纯文本与朗读这条回复（再点即停止，切换消息或卸载自动取消）；聊天页与 AI 助手面板共用 `ChatMessageActions`，删除两份重复的 `MessageActionBar` 与未使用的 `PanelCopyButton`
- ✨ feat: 设置页新增「玻璃质感」面板 — 引入 `glisse` 玻璃质感设置模块（`ui_glisse` 单键持久化，主进程白名单与中英文 26 键同步），提供玻璃模糊/边缘光/色散/折射强度四滑块、形状与交互参数（圆角、按压拉伸、固定折射）、侧栏宽度与图标宽度调整及恢复默认
- ✨ feat: 统计与日程页顶栏接入 glisse Toolbar — AI 统计页标题栏（时间范围分段控件+导出）、日程页面板工具行（视图切换+新增）改用 `Toolbar` 结构，标题、控件与操作钮按玻璃分组与 `spacer` 排布
- ✨ feat: 日程页待办与会议支持列表/网格双视图与搜索 — 右侧工具栏在新增按钮前加「列表 / 网格」分组切换（glisse `pressed` 态，`icon` 内含文字），后接 `SearchField` 按标题/描述/地点过滤；网格视图用 glisse `Glass` 卡片承载待办与会议，搜索无结果时给出「无匹配」空态
- ✨ feat: 日程页工具区重排 — 左上方新增独立 `Toolbar`（列表/网格分组 + 新增 + `SearchField` 合并入列），右面板待办/会议切换改 glisse `SegmentedControl` 回到原位（避免同页第二个 Toolbar）；右侧恢复纯展示（内联表单移除），空态文案指向左上「新增」
- ✨ feat: 日程页新增/编辑改用 glisse Modal 并加类型选项 — 内联表单改 `Modal`（`title`/`size="sm"`/`footer` 承载取消与 `variant="filled"` 保存，Enter 保存保留），表单顶部加待办/会议 `SegmentedControl`，字段随类型动态区分（会议才显示时间与地点），保存成功后自动切到该类型列表使新增项立即可见
- ✨ feat: 日程页日历格接入日志胶囊 — 按月读取日志并按自然日聚合，以 iOS 日历原生风格在日期下方逐条显示固定长度的全圆角细胶囊（一条日志一根），最多 3 根、超出折叠为 `+N`；在设置页「启动与行为」中可开启「日程日志按标签分类」，开启后按标签用不同颜色区分胶囊，默认关闭即合并显示
- ✨ feat: 看板任务编辑改用 glisse Modal — 卡片行内编辑（双击/铅笔进入的内联输入）改为 `Modal` 弹窗（title「编辑任务」、`size="sm"`、footer 取消 + `filled` 保存，Enter/Cmd+Enter 与 Esc 快捷键保留），卡片恢复纯展示；快速新增「添加」按钮文字并入 `icon` 节点使文字可见
- ✨ feat: 模型配置页自研弹窗替换为 glisse Modal — Chat/Embedding 的新增与编辑原为自写 `fixed inset-0 z-50` + `backdrop-blur` 遮罩面板（违反 glisse overlays 走原生 top-layer 的规则），改用 `Modal`（`title`/`size="sm"`/footer 取消 + `filled` 保存），表单头尾按钮条移入 footer，遮罩与层叠交给 glisse
- ✨ feat: 日志页条目编辑改用 glisse Modal — 日志行内编辑（内容/标签/日期的三行内联输入）改为 `Modal`（「操作」菜单进入，footer 取消 + `filled` 保存，Enter 保存/Alt+Enter 换行/Esc 取消保留），日志行恢复纯展示
- ✨ feat: 日志页顶部工具区接入 glisse Toolbar — 搜索框、导入、导出合并为一行 `Toolbar`（`SearchField` 入列 + `spacer` 推按钮靠右），输入框挂 `worklog-input` 统一为 36px 高 / 18px 圆角，与搜索框同尺寸同圆角；`AutoGrowTextarea` 自适应高度补上边框厚度，消除单行 2px 裁切
- ✨ feat: AI 助手悬浮按钮改为 TabBar 入口 — 右下角圆形悬浮按钮换成 glisse `TabBar`（对话/会话两枚 tab，点击直接打开面板并进入对应视图），面板内顶栏 `TabBar` 保留，两处选中态通过 `aiPanelStore.tab` 共享联动；面板关闭时入口无选中态，原按钮的拖拽、避让、呼吸动画与 tooltip 随之移除
- ✨ feat: 报告页编辑态按钮主次对齐 — 编辑态「保存修改」升为 `filled` 主按钮、「复制到剪贴板」降为 `glass`，保证同屏每组唯一 filled
- ✨ feat: 看板顶部三件套合并为一行 Toolbar — 快速新增输入框、「添加」按钮与草稿箱折叠钮收进同一 glisse `Toolbar`（输入入列 + `spacer` 推按钮靠右，草稿折叠钮为末位分组项，折叠态标签同步更新），草稿面板收进 Toolbar 下方的横排容器，不再各自为政
- ✨ feat: 日程页新增按钮改用 Menu 选择类型 — Toolbar 中的「新增」改为图标下拉菜单，弹出「新增待办 / 新增会议」，选中后直接打开对应类型的表单（待办只填内容与备注，会议另含起止时间与地点），弹窗内不再需要类型切换
- ✨ feat: 日程日历改版为 Calendr 风格 — 日期格去掉逐格玻璃底、格高提升到 84px 并拉开公历与农历间距；选中日为实心主题色胶囊（数字与农历转白）、今天为浅底描边，事件从胶囊条改为数字下方最多 3 个彩色圆点（日志按标签着色、待办、会议，溢出显示 `+N`）
- ✨ feat: 全站卡片、弹层与输入控件圆角对齐设计 token — 表面卡片统一继承 `--radius-lg`（16px），快速创建面板与浮层改用 `--radius-popover`（20px），嵌套小卡、附件瓦片与聊天气泡归到 12px 档，输入框统一 `--radius-md`；Toast、骨架屏与看板拖影同步
- ✨ feat: AI 悬浮入口恢复圆形按钮并支持开关 — 恢复右下角可拖拽 AI 悬浮按钮（玻璃渐变、位置记忆、与「返回顶部」避让、呼吸动画），外观设置新增「AI 悬浮入口」开关，切换即时显示/隐藏并持久化到 `ai_fab_enabled`
- ✨ feat: 工具栏动作按钮统一为「图标 + 文字」— 日志页「导入/导出」改为同尺寸玻璃按钮对（导出菜单支持文字标签），日程页「新增」菜单显式展示文字，AI 用量页导出补文字；`OverlayMenu` 新增 `label` 属性，纯图标与带文字两种形态可复用
- ✨ feat: 看板支持纯键盘换列 —— 卡片新增「移动到」菜单（glisse Menu），拖拽注册 KeyboardSensor：聚焦手柄用方向键换列、空格拾起放下；移动到「已完成」复用原有完成对话框，不再只有鼠标可用
- ✨ feat: 高对比与强制颜色适配 —— prefers-contrast: more 下加深边框、tertiary 文字回退 secondary；forced-colors: active 下表单与按钮改用 CanvasText 边框、焦点改 Highlight outline，Windows 高对比模式不再丢边界
- ✨ feat: 命令面板标注快捷键与焦点净空 —— 入口按钮补 aria-keyshortcuts（Mac ⌘K / Windows Ctrl+K）；全局 :focus-visible 加 scroll-margin，键盘跳转后控件不被吸顶/悬浮层遮住（SC 2.4.11）
- 📃 docs: 新增 `docs/CODE-REVIEW-2026-12-17.md` 全项目代码审查报告 — 覆盖主进程、渲染层、样式与测试/工程配置，含 6 个模块健康评分、23 项严重问题（P0–P3）、跨模块共性问题与修复路线图
- ✨ feat: 日志页增删交互动画 —— 新增日志时新条目下滑插入并伴随高亮消散，删除时条目高度塌陷退场、某日期最后一条被删时整张日期卡塌陷退场，撤销栏改为滑入滑出（两阶段退场标记，列重排与搜索结果变化仍保持瞬时移除，避免幽灵残影）

### 变更

- ✨ feat: 打字练习文本区按行自动滚动 — 仅在光标换行时滚动，并将当前行稳定固定在容器约 38% 高度的视觉焦点位置，避免逐字滚动导致视线偏移，同时遵循减少动态偏好
- 🌈 style: 日志输入框边框弱化为 Glisse 玻璃发丝边 — 仅将日志输入框非聚焦态边框降至 40% 控制色，不改全局输入框可见性标准，保留焦点蓝环、加载失败错误态与原有高光内阴影，改善大面积输入框硬边框与整体玻璃质感不搭的问题
- 🌈 style: 新增连续曲率圆角备选方案（默认关闭，设置中可独立启用）— 在「设置 → Glisse 外观 → 形状与交互」新增独立开关 `continuousCorners`，开启后卡片、弹层、年度总结面板等应用自有圆角矩形表面使用 `corner-shape: superellipse(1.5)`（介于正圆 K=1 与 squircle K=2 之间），主元素与 `::before` / `::after` 同步应用；仅通过语义表面类与 `.app-squircle` 显式标记并排除 `lg-*` 节点，独立于 Glisse 圆角设置且不影响 Glisse 组件；圆形、胶囊保持原形，关闭或浏览器不支持时回退普通圆角
- ✨ feat: 滚动容器新增橡皮筋与弹簧回弹 — 新增纯函数 `rubberBand` / `springStep` 与 `useRubberBandScroll`，导航、设置、对话、统计、AI 统计与报告页在顶部/底部继续滚动时按 Apple 阻尼曲线越界并在松手后弹性回位，支持减少动态偏好；补充物理单测 12 项
- ✨ feat: 全站加载骨架屏与真实布局对齐 — 扩展 `Skeleton` 原语（统计卡、Surface、工具栏、报告概览/亮点/日报、表头与表格行），`SkeletonRect` 不再以内联尺寸覆盖圆角；统计、AI 统计、报告、周报、AI 对话三栏与每日总结弹窗的加载态逐区贴合真实尺寸，消除内容载入时的布局跳动
- ✨ feat: 新增数字滚动 Hook 与全局按压反馈 — `useAnimatedNumber` 以 rAF 缓动并遵循减少动态偏好，接入统计、AI 统计、报告、周报与每日总结数字（含 `requestAnimationFrame` 清理单测）；`pressable` 与 Glisse 按钮补充按压缩放弹性
- ✨ feat: 页面与面板过渡可被打断 — `AnimatedOutlet` 改用 `popLayout`，快速连续切页时新页立即入流、旧页绝对定位退场；AI 助手面板支持从标题栏横向拖拽并带手势阻尼，滑过阈值或快速甩动关闭
- ✨ feat: 滚动橡皮筋扩展至主要页面与面板 — 周报、OCR/ONNX、X-Ray、报告、日历、图片工具、交互实验室、看板、画布、聊天会话/Token 统计、RSS 列表/正文与设置导航等滚动区接入 `useRubberBandScroll`；补充触摸/触控笔手势与多指避让、嵌套滚动让位、动态子节点重定位、键盘/滚动条打断，固定与绝对定位元素不随内容平移
- 🐞 fix: 提高减少透明度与按压反馈的稳定性 — `prefers-reduced-transparency` 下卡片、统计卡、提升面板、日历与浮层统一降级为实色底并关闭模糊与高光；按压过渡改用 `transition-*` 长写属性，避免覆盖组件自身过渡，Glisse 按钮保留原有高亮节奏并叠加缩放
- 🐞 fix: 统一路由过渡并修正骨架屏细节 — `AnimatedOutlet` 收口为单一 Motion `popLayout` 路径，不再与原生 View Transition 混用；`SkeletonRect` 内部占位圆角继承外框，避免非方形骨架溢出
- 📃 docs: 新增 `docs/ELECTRON-VISUAL-CHECKLIST.md` Electron 视觉与交互回归清单 — 覆盖主题/中英文/缩放、圆角、按压反馈、橡皮筋滚动、路由过渡、骨架屏、数字图表、弹层、可访问性与性能等检查项及记录模板
- 🌈 style: 材质层级与语义排版细化 — `.surface-elevated` 提升至 24px 模糊、`.surface-card` / `.stat-card` 收敛为 18px 模糊并保留 160% 饱和，`.surface-inset` 增加内凹阴影；标题/展示字号收紧字距、说明文字微增字距，统计数字统一等宽
- 📦 deps: 升级 npm 依赖到最新版 — 更新 commitizen 6.1.0→6.1.1、javascript-obfuscator 5.12.2→5.12.3、lunar-typescript 1.8.8→1.9.0，同步 package.json 版本范围与 package-lock.json；rcedit latest 标签版本低于当前安装版（5.0.2），保持不变
- 📦 deps: 升级 7 项依赖到最新版 — `@huggingface/transformers` 4.3.2→4.4.0、`@iconify-json/lucide` 1.2.169→1.2.170、`@iconify-json/thesvg-color` 1.2.41→1.2.42、`electron-log` 5.4.4→5.5.0、`koffi` 3.5.1→3.6.0、`oxfmt` 0.84.0→0.85.0、`oxlint` 1.99.0→1.100.0，同步 package.json 版本范围与 package-lock.json；升级前同时运行 `npm-check-updates` 与 `taze` 取并集核对
- 🐳 chore: 格式化与 lint 忽略第三方资源与设计原型 — `.oxfmtrc.json` 新增忽略 `public/assets/**`、`docs/SPECS/**`、`docs/prototypes/**`，避免压缩版 draco 脚本与原型 HTML/Markdown 被重排；`.oxlintrc.json` 忽略 `public/assets/**` 消除第三方脚本告警；源文件按 oxfmt 0.85 格式化，`format:check` 通过
- 📃 docs: `AGENTS.md` 新增依赖升级流程 — 要求升级前同时使用 `npm-check-updates` 与 `taze` 并取并集，升级后执行 typecheck / test / build / lint 并记录中文 CHANGELOG，提交需等待明确指令
- 🌈 style: 看板任务卡片操作钮、截止胶囊与已完成列展开/收起钮统一改用 Glisse `sm`（28px）紧凑尺寸，卡片右上角按钮不再抢占标题视线
- 🌈 style: 左侧导航栏间距与弹性动效优化 — 菜单行间距 2→5px、分组间距 18→22px、分组标题与行高加大，悬停位移与图标倾斜回弹，切页选中胶囊弹入 + 流光扫过 + 左侧发光指示条弹性拉长，收起态图标弹性放大，并适配减少动态偏好
- 🌈 style: 侧栏升级液态玻璃质感 — 面板叠加强化顶/底折射内阴影，新增独立 `sidebar-liquid-glass` 饰面层：面板指针跟随镜面高光 + 青/粉错位焦散环（复用 `useLiquidGlass` 的 `--flg-*` 与 rAF 节流）、环境色散洗色、沿圆角一圈的 conic 色散彩边；菜单行加入指针径向高光、糖浆流光与加粗发光指示条，暗色与减少动态/透明度偏好同步适配
- 🌈 style: 侧栏液态玻璃收敛为 Apple 风格 — 去除环境青紫洗色、焦散彩环、conic 彩虹边、扫光及图标弹跳倾斜，改用中性镜面边缘、轻柔指针柔光与低饱和品牌蓝选中胶囊，保留克制的间距弹性；浅色模式加冷灰玻璃底、亮/暗折射层次、清晰镜面边与更明确的光斑/选中态，避免白色叠加不明显；指针光效改为跟手聚光灯（亮斑 + 外围压暗），接入 `useMouse` 读取相对面板坐标驱动 `--flg-*` 径向渐变
- 📦 deps: 升级 npm 依赖到最新版本 — 更新 openai、vite、three、@types/three、@vitejs/plugin-react、mermaid、ts-morph、lucide-react、streamdown、zustand、oxlint、oxfmt、javascript-obfuscator 与 Iconify 图标集
- 🌈 style: 主图标构图优化 — 「记」字放大居中占满主视觉，青红双色脉搏收短为字下品牌下划线并移除与脉搏线重叠的四色任务点（小尺寸噪点），底渐变提鲜为 `#59A2FF → #7D53F5`；同步方形 Logo 与启动屏内嵌图标
- 🌈 style: 托盘图标重新设计 — 弃用三色竖条，改为主图标同源的亮蓝紫圆角底 + 放大白色「记」单字，按 16px 物理尺寸去掉脉搏，重生成 9 档原生分辨率 PNG
- 🌈 style: 全站菜单与导航图标对齐新品牌 — 托盘右键菜单 4 组图标主线条改亮蓝紫、「显示应用」改「记」字微缩；侧栏导航 BrandLogo 重构为蓝紫底白「记」+ 青红短脉搏，其余 20 个品牌图标主体提亮到 `#4F6BF0 / #7D53F5`；WidgetIcon tint 与径向菜单内嵌图标同步
- ✨ feat: 主题切换扩散动画防竞态 — 连续切换时主动跳过旧过渡并用代次令牌隔离旧 `finished` 清理，`startViewTransition` 同步抛错时直接降级应用主题；统一由 `canUseViewTransition` 判断 API、页面可见性与减少动态偏好
- 🌈 style: 字号双轨制收敛到语义档位 — 40 个文件中 184 处 `text-xs` → `text-caption`（11px）、119 处 `text-sm` → `text-body`（13px，`h1-h6` 内 27 处 → `text-lead` 15px），全站不再使用默认 Tailwind 字号；`audit:controls` 新增 strict 规则 `defaultTailwindFontSize` 防回潮，DESIGN.md 补 §3.4 字号阶梯并修正 §4.4 空状态旧类名
- 🌈 style: 日志输入区按 Glisse 规范重构 — 移除对 glisse 按钮 `--lg-control-size` 的 24px 覆写，改用原生 `size="sm"`（28px）；按钮组、右内边距与字数统计偏移统一由 CSS 变量派生，按钮与文本首行对齐；去掉输入框上零散的 Tailwind 边框/焦点环类（沿用 `.surface-input` 焦点样式）并用语义 token 表达加载态；`--lg-ring` 主题映射为全站蓝色焦点环
- 🌈 style: 修正日志输入框表情/附件按钮实际尺寸到 24px，按钮水平间距调到 8px 并同步输入框右内边距与字数统计偏移
- 🌈 style: 全局圆角阶梯统一（补全 xl/2xl/3xl token，修正 rounded-lg 与 rounded-xl 倒挂；18 个文件按 6/12/16/20 归一），左侧菜单排版与布局优化（13px 基准、34px 行高、加大分组间距）
- 🌈 style: 增强左侧菜单玻璃效果（冷白/石墨玻璃底、更强模糊饱和度、顶部高光与内描边、外投影），菜单行统一玻璃高光悬停与选中态
- ✨ feat: 日志页输入框表情/附件按钮再缩小至 24px，并为每条日志增加复制按钮（含操作菜单项与 toast 反馈）
- 🌈 style: 缩小日志页输入框右侧表情与附件按钮（32px → 28px），同步收紧输入框右侧留白与字数统计偏移
- 🎈 perf: 长列表离屏渲染优化 — 新增 `.cv-auto`（`content-visibility: auto`）工具类，RSS 文章列表、聊天页与 AI 面板的消息行跳过视口外布局与绘制，打印时恢复可见
- 🎈 perf: Mermaid 图表按需加载 — RSS 阅读器不再静态导入 `mermaid`，仅文章含图表时拉取（连带 2.68MB `elk` 布局 chunk 移出 RSS 首屏）
- 🐳 chore: 模型配置页读取/迁移失败补日志 — 两处静默 `catch` 改为 `console.error`，Mermaid 渲染失败加入日志；其余 44 处空 catch 复核为有意兜底
- 🐳 chore: 审计脚本新增异步状态与空态规则 — 增加 `liveRegionMounted` 与 `emptyStatePrimitive` 两条 strict 规则，规则数由 21 增至 23
- 🌈 style: 次级文本色收口到语义令牌 — 596 处 `text-zinc-*` / `dark:text-zinc-*` 迁移为 `text-text` / `text-text-secondary` / `text-text-tertiary`，深色变体由令牌自动切换；审计新增 `rawPaletteColor` 规则（同色实底反色胶囊豁免），`text-zinc-*` 仅剩 1 处有意保留
- 🦄 refactor: 数字与金额格式化统一 — 新增 `lib/format.ts`（千分位、固定小数、百分比、美元、日期时间、时分、体积），聊天页 Token 统计、AI 统计三表、统计页同比、OCR 置信度、设置页滑块数值、会话体积、RSS 时间、Touch Bar 时钟全部改走该入口，用户可见路径上 `toFixed()` 与无语言参数 `toLocaleString()` 清零
- 🌈 style: 全站界面文案接入中英双语 — 日历页（含农历/节气/休班标记）、本地 AI 页（OCR、ONNX）、Touch Bar 卡片、AI 统计页、模型配置页，以及错误边界、流式 Markdown、返回顶部、Toast 等通用件共约 340 处硬编码中文改走 `i18n` 键，新增 `cal.*`/`stats.*`/`model.*`/`tb.*`/`ocr.*`/`onnx.*`/`localai.*`/`error.*` 等 261 条文案；节气、农历、节日等文化专名保留中文，Provider 品牌名改为语言中立写法（Zhipu AI / Qwen / Custom）
- 🌈 style: Touch Bar 与侧栏导航文案接入双语 — Touch Bar 的置顶/Wi-Fi/蓝牙/亮度反馈、面板空态与按钮读屏标签，入口短标签改为词条键；侧栏四个分区标题与「工作台」走 `nav.*`
- 🐳 chore: 审计脚本新增固定高度规则 — `textInFixedBox` 严格检查「12px 文字 + `h-6/h-7/h-8` 固定盒子」的组合（文字容器须用 `min-h-*`），规则数由 18 增至 19；盘点确认现存 34 处 `h-6/h-7/h-8` 全部是图标、骨架与装饰圆环，不含文字
- 🌈 style: 全站次级文本统一到语义色令牌 — 251 处 `text-zinc-400` 迁移为 `text-text-tertiary`，tertiary 由 #a1a1aa 压深到 #71717a（白底 4.83:1），secondary 压到 #52525b（7.3:1）；新增 `--color-border-control`（浅色 24% 黑 / 深色 22% 白）用于输入框边框
- 🌈 style: 破坏性操作统一为红玻璃 — 7 处 `variant="filled" destructive` 去掉实心填充，删除/清空类按钮保留红色文字但不再充当页面主按钮；「重试加载」不再标记 destructive，「重置」改中性玻璃
- 🌈 style: 工具栏控件高度收口 — `.lg-toolbar` 内按钮与搜索框同高同圆角，`--app-ctl-h` 删除重复块（后经审查移除被覆盖的 36px 分支，统一走 32px 基线）
- 🌈 style: 日程日历节日与农历分行显示 — 法定假日、农历节日、节气、数九/三伏首日固定第一行，农历日期固定第二行，节日不再顶掉「正月 初一」；两行占位保证同排数字基线对齐
- 🦄 refactor: 全站控件尺寸统一为单一 32px 基线 — 移除「紧凑 / 标准 / 宽松」三档密度机制（设置页控件尺寸 UI、`ControlSize` 状态与持久化、IPC 白名单、中英文文案、`[data-control-size]` 三档样式段全部删除），只保留 glisse 原生 `--lg-control-size: 32px` 单一基线；78 处 `size="sm"` 全部移除，弹窗与页面控件等大
- 🦄 refactor: 40 处写死控件尺寸改为跟随 glisse 变量 — 手写 `h-[30px]` / `w-[34px]` / `gap` / 圆角等统一为 `--lg-control-size`、`--app-ctl-h`、`--radius-md` 等派生值，原生 `input` / `textarea` 补尺寸变量，CommandPalette 的行高、输入、快捷键帽与图标同步变量化
- 🌈 style: 自定义控件替换为 glisse 组件 — 手写进度条换 `Progress`（5 处）、加载转圈换 `Spinner`（6 处）、主题三选 / Provider 卡片 / 强调色 / 筛选 pill 换 `SegmentedControl` / `SegmentedControlFill` / `RadioGroup`（6 处）、外链与快捷短语换 `Button`、文章行与历史报告行换 `Button` / `SidebarMenuButton`、设置页模块导航与会话列表、统计 / 报告 / 周报滚动区换 `SidebarMenuButton` / `ScrollArea`（7 处）；自绘右键与下拉 `OverlayMenu` 经源码验证保留（glisse `Menu` 无 portal，overflow 裁剪缺陷会复发），材质三态、快捷键捕获、FeedSidebar 双维度快筛等独有交互保持原样
- 🌈 style: 主图标与品牌视觉换新配色 — 底由深蓝紫改亮蓝紫 `#5B8DF7 → #6B63F0`，字形改纯白，脉搏改青 `#22D3EE` / 玫红 `#FF4D6D` 双色硬切；同步启动屏、方形与横版 Logo，并重新生成 PNG / ICO / ICNS
- 🌈 style: 全站图标系统换新配色 — 21 个品牌图标主体改亮蓝紫 `#3E49B5 / #5B63D8`、结构改冷蓝灰 `#8C96B8 / #D5DBEE`、点缀改青 `#22D3EE` / 玫红 `#FF4D6D`；同步悬浮窗底座与系统状态 tint、托盘三色柱、右键菜单图标，深色主题提亮滤镜由 1.35 降到 1.12 防止洗白
- 📦 deps: 全量依赖升级 — `electron` 45.7.0、`vite` 8.4.2、`openai` 7.72、`lucide-react` 1.89、`oxlint` 1.97、`@iconify` 系列、`koffi` 3.5、`jsdom` 31.1、`playwright-core` 1.66、`lint-staged` 17.7、`javascript-obfuscator` 5.12、`streamdown` 2.8.2、`lunar-typescript` 1.8.8、`@types/node` 26.6.12 等（含 `npm-check-updates` 检出的 16 项 minor/patch）
- 🦄 refactor: 控件审计扩至 16 条规则 —— 新增「拖拽必须可键盘操作」strict 规则，以及 aria-keyshortcuts / aria-busy / forced-colors / prefers-contrast / scroll-margin 下限规则；CONTROL-AUDIT.md 补 §11 执行记录
- 🌈 style: 返回顶部按钮与 AI 悬浮按钮接入液态玻璃 — 改用 `flg-glass`（鼠标跟随高光、色散与流光），按钮体加 `blur(16px) saturate(150%)` 毛玻璃，悬浮提示气泡同步玻璃化；玻璃预算审计通过
- 🌈 style: 焦点环统一到全站规格 — 删除看板文本域、助手模块文本域的 zinc/手写灰环，以及聊天输入区 20%/40% 低浓度环，全部沿用 `.surface-input` 的 55% 边框 + 70% 焦点环
- 🌈 style: 分段控件统一为 glisse 玻璃轨道 — 移除 4 处 `flg-seg-fill--plain` 无轨道变体（统计页、AI 统计页、日程页、聊天面板）及其 CSS 覆写，与其余 15+ 处同一形态
- 🌈 style: 自绘输入框圆角对齐 glisse 胶囊 — `.surface-input`、全局 `input/textarea/select` 圆角从 12px 改为 `calc(var(--lg-control-size)/2)`（16px），与 `.lg-input` 同一公式，弹窗内混排无圆角接缝；QuickCreate、ONNX、助手模块文本域上重复的 `rounded-[var(--radius-md)]` 一并移除
- 🐳 chore: 删除 `index.css` 工具栏 36px 死规则 — `.lg-toolbar .lg-button / .lg-select` 分支被同特异性规则覆盖且 `.lg-select` 无使用方，`--app-ctl-h-toolbar` 随之移除，工具栏控件统一由 `--app-ctl-h`（32px 基线）派生
- 📃 docs: DESIGN.md 回写本批视觉规范 — 焦点环 70%/55% 唯一浓度、分段控件单一 glisse 玻璃轨道、自绘输入 16px 胶囊公式、液体玻璃悬浮按钮接入方式（`flg-glass` + `useLiquidGlass`），4.1 按钮表废弃手写配色改记 glisse `Button` 变体，文件索引补 `useLiquidGlass.ts`
- 🐳 chore: OverlayMenu 降耦合留档（P1-3）— 组件头部注释列出所依赖的 9 个 glisse 未导出内部类及核对方式，CONTROL-AUDIT §7.4 补两条 glisse 升级核对项（私有类清单回归 + CSS 覆写面回归），中期方向为上游 Popover 原语

### 修复

- 🐞 fix: 打字游戏统计卡片数值显示不全且未居中 — 移除数值截断并按卡片宽度自适应字号，数值与单位完整展示，标签、数值和提示统一水平居中
- 🐞 fix: 自绘弹层补齐统一标题 — QuickCreate、CommandPalette、AIChatPanel 新增共享 DialogTitleBar 标题栏（56px 高、17px 半粗标题、玻璃关闭钮），与 glisse Modal 标题规格对齐，并补中英文标题文案；X 光全屏编辑标题同步接入同一标题规格
- 🐞 fix: 全局统一弹窗标题字体大小 — glisse Modal 标题栏与 Dialog 提示标题统一为 17px 半粗（text-title 档、22px 行高），每日摘要弹窗移除 24px 特例，全站弹窗标题与卡片标题层级一致
- 🐞 fix: 日志编辑弹窗信息层级收口 — 行数/字数统计移至底部按钮栏左侧，取消钮补 X 图标并与保存 ✓ 统一 18px 图标规格；原独占整行且被撑满的 #tag 输入框收为 96px 与日期控件同排，日期选择触发钮改用 glisse 玻璃按钮与输入框/按钮同高同圆角
- 🐞 fix: 顶部内容仍被软化遮罩淡出 — glisse `ScrollArea` 在内容可滚动时始终对顶部 24px 加渐变遮罩，导致工具栏与首行内容顶缘被盖住；主内容区、聊天会话/消息列表、AI 面板、周报与报告页、RSS 文章列表改用普通滚动容器，侧栏保留官方 `bar/foot` 覆叠渐隐
- 🐞 fix: 液态玻璃页打包后离线卡住与模型加载失败 — Draco 解码器改为随应用本地打包（`public/assets/draco`），不再请求 gstatic 外网解码脚本；CSP `worker-src` 放行 `blob:`、`script-src` 放行 `blob:`，修复 Draco 与 Troika 3D 文字 Worker 被拦截导致模型与画布加载失败的问题
- 🐞 fix: 液态玻璃页资源路径与错误边界路由恢复 — 演示图片与 GLB 模型改由 Vite `BASE_URL` 解析，修复打包后 `file://` 下 `/assets/...` 指向磁盘根目录导致加载失败；路由级 `ErrorBoundary` 新增 `resetKey`（传入 `pathname`），切换到其他菜单页时自动清除错误状态，不再停留在错误页直到手动刷新
- 🐞 fix: 日志输入框表情与附件按钮移至右下角 — 多行输入时按钮不再停在顶部，改为贴近右下角并随高度保持在末行旁；新增输入区与编辑弹窗均在文本框下方独立显示字数统计并右对齐，不再覆盖长文本末行，空态保留行高避免输入时跳动
- 🐞 fix: 日志内容新增与编辑默认多行显示并随内容自增高 — 多行文本框支持设定最小行数，新增输入区默认 3 行、最高 180px；编辑弹窗默认 3 行且不限制高度，长日志在弹窗内完整展开，修复编辑弹窗首次打开时因尚未完成显示测量而只显示单行的问题，窗口与容器宽度变化时同步重算换行高度
- 🐞 fix: 全站多行输入统一自动增高与样式 — 快速创建、ONNX、日程备注、看板编辑描述与完成日志、聊天主页面与侧栏输入框统一迁移到 `AutoGrowTextarea`，移除手写高度计算和提交后残留高度；快速创建日志与日志主页对齐 3 行起、右下角表情按钮与字数统计，移除模板/模型配置文本域重复边框并统一行高；报告编辑与设置模板编辑器保留固定/可拖拽高度
- 🐞 fix: 全站弹窗统一圆角与留白规格 — 所有 glisse Modal 统一 16px 圆角、56px 顶栏与 24px 内容/底栏内边距，标题与正文左对齐；快捷添加弹窗同步 24px 内边距与 16px 圆角，命令面板同步 16px 圆角及 24px 水平留白，修复每日摘要等弹窗顶部与边缘过于局促的问题
- 🐞 fix: 快捷添加与命令面板补齐右上角关闭按钮 — 两个自绘模态浮层在顶部右侧增加统一 Tooltip 的 X 关闭钮，与 glisse Modal 默认关闭按钮及 Esc 关闭保持一致，原有快捷键提示保留
- 🐞 fix: 快捷添加弹窗补齐内边距并统一输入框样式 — 面板增加四周留白，模式切换不再贴边；任务名称输入改用与日志一致的胶囊玻璃输入，并收口 glisse 输入内层原生焦点框叠加
- 🐞 fix: 其他弹窗表单控件宽度与内边距对齐 — 弹窗内 glisse 输入框与组合框取消 360px 上限占满卡片宽度，看板编辑与日志编辑多行文本框补齐左右内边距和行高，与新增/编辑弹窗字段一致
- 🐞 fix: 画布页按画布真实展示尺寸绘制位图 — 尺寸监听补齐窗口与容器变化校准，绘制始终读取当前画布实际尺寸，修复热更新或布局变化后点阵被拉伸成灰色竖条的问题
- 🐞 fix: 模型配置、日程与报告页离开时保留未保存草稿 — 新增 `useUnsavedChangesGuard` 统一拦截路由切换与页面卸载，命中未保存内容时弹出 glisse 确认框提供「继续编辑 / 放弃修改」；模型配置新增/编辑、日程新增/编辑、报告手动编辑（含切回预览）均纳入判断
- 🐞 fix: 深色模式下窗口背景仍偏亮 — 主题切换与启动时同步主进程 `nativeTheme` 与 mica-electron 的 DWM 主题，让 Mica 材质和标题栏随应用深浅色变化，不再固定跟随系统主题
- 🐞 fix: 深色模式左侧菜单与卡片配色不统一 — 侧栏玻璃底从 58% 半透石墨改为与 `.surface-card` 一致的 85% 深色表面，并压低深色高光叠层，避免底层为亮色时被抬成灰色
- 🐞 fix: 窗口材质选「Auto（跟随系统）」后背景整窗透明 — `auto` 不再直接透传 DWM 的 `DWMSBT_AUTO(0)`（Win11 无边框窗口不保证回退 backdrop），改为按系统解析为具体材质（Win11 用 Mica、Win10 用 Acrylic），并在窗口创建时立即应用；构造选项同步传解析后的材质，避免 mica-electron 在每次 show/maximize 时又用 `auto` 覆盖回透明
- 🐞 fix: 路由级 View Transition 与 motion 重复动画 — 支持原生过渡时 `AnimatedOutlet` 改用静态容器，补齐路由过渡样式与主题扩散的互斥，仅在不支持或减少动态时运行动画退场
- 🐞 fix: 分段控件标签贴边、裁切或重叠 — 统一 `SegmentedControl` 包装组件在真实 DOM 上实时测量最宽标签（`getBoundingClientRect`/`scrollWidth`，配合渲染后 `useLayoutEffect`、`ResizeObserver` 与字体加载事件），自动计算 `--lg-tab-width` 并移除全站写死段宽（设置页关闭行为、交互模式、玻璃按压拉伸、模型计费方式、哈希输入模式、AI 助手视图切换、报告模式切换与预设、表情分类等）；撑满型 `SegmentedControlFill` 改为按容器宽动态均分，内容放不下时自动以标签最小宽度横向滚动（模型提供方筛选等不再被压扁）；英文表情分类保留 Freq. / Faces / Hands / Misc 短标签适配窄弹层
- 🐞 fix: 主图标与 Logo 透明底修复 — `icon.png`、`icon.ico`、`icon.icns`、`logo-square.png`、`logo-horizontal.png` 圆角外不再带白色背景，渲染管线从 ImageMagick 换为 sharp（libvips 按 72 DPI 1:1 渲染 SVG），ICO 改为 10 档 PNG 条目、ICNS 保持 7 块结构
- 🐞 fix: AI 用量页顶部工具条补 `aria-label`，读屏器可识别工具条区域
- 🐞 fix: 看板编辑弹窗描述文本域字号对齐基准 — `text-xs`（12px）改 `text-body`（13px），与同弹窗输入框及 glisse 正文一致
- 🐞 fix: 修复复制到剪贴板失败：主进程权限白名单放行 clipboard-sanitized-write，日志复制按钮改为写入完成后再释放焦点
- 🐞 fix: Tooltip 改为 portal + fixed 定位，解决提示气泡被日志卡片等 overflow 容器裁剪遮挡
- 🐞 fix: 日志摘要与 RSS 模块切到英文后仍显示中文 — 每日摘要弹窗的标题、统计标签、鼓励语、空态与页脚，以及订阅源栏、过滤标签、右键菜单、增/改订阅弹窗、文章列表相对时间、阅读器工具栏与 PDF 进度全部接入 i18n（`summary.*` 28 条、`rss.*` 56 条）；星期缩写与日期列跟随当前语言，`timeAgo` 不再输出「3 小时前」
- 🐞 fix: 表情面板布局拥挤 — 分类「最近使用」在 320px 弹层里折成两行，第 8 列表情贴住边框、底部一行被滚动区切掉半截；面板加宽到 336px、标签禁止折行、网格改为等宽方格并让高度恰好容纳 7 整行
- 🐞 fix: 弹层背景过透、下层文字透出 — 新增 `.popover-material`（浅色 86% / 深色 88% 不透明度 + 24px blur），表情面板等浮层不再与底层内容糊在一起；`prefers-reduced-transparency` 与 `forced-colors` 均降级为实色
- 🐞 fix: 聊天页与 AI 面板切到英文后仍混排中文 — 会话列表时间、Token 统计、消息操作菜单、朗读语言等 60 余条文案接入 i18n；`ChatPage` 与 `AIChatPanel` 各自的时间函数合并到 `lib/conversationTime`
- 🐞 fix: 弹层收起后键盘焦点丢失 — 菜单、表情、日历三处弹层关闭时统一回焦触发钮；`title` 与 `aria-label` 并存导致的叠加提示一并清理，审计 `nativeTooltip` 由 11 处降到 0
- 🐞 fix: 字号只写像素值导致各页正文大小不一致 — 一律改用语义档位，避免后续继续出现 `10px`/`13px` 混排；`text-xs` 与 `h-7/h-8` 容器的联动留待下一轮统一
- 🐞 fix: 图标按钮提示依赖系统原生气泡 — 悬停延迟长、颜色不可控、与玻璃风格不符；改为自绘提示并保留 `aria-label` 作为可访问名称，Windows 高对比度下也随系统色走
- 🐞 fix: 日志页「导出」按钮丢图标 — 带文字的 `OverlayMenu` 触发钮此前会把传入图标丢掉，导致「导入」有上传图标而「导出」只有文字；现按 glisse 图标+文字形态渲染，两钮成对
- 🐞 fix: 忙态按钮缺反馈、读屏器听不到生成进度 — 速记提交、OCR/ONNX 重试、报告重新生成、助手添加程序与检查更新改用 `loading`；发消息/停止共用的按钮用 `aria-busy` 避免流式时丢掉「停止」图标；报告流式状态补 `role="status" aria-live="polite"`
- 🐞 fix: 控件审计误报 — 「未填写所以禁用」不再算缺加载态，组件化确认框不再算原生确认框，遮罩层点击豁免；预算同步归零
- 🐞 fix: 每日工作摘要本地运行每次进入都弹出 — dev / preview / 本地 electron 启动均忽略按天去重，便于反复查看每日回顾；安装包仍保持每天一次
- 🐞 fix: 每日工作摘要不再提示「今天没有日志」 — 打开日志页时优先回顾最近一天有记录的数据，完全没有历史时才显示正向引导卡片；顶部只保留放大的主标题，日期与「每日工作摘要」标签移到底部页脚，日期改用本地时区，柱状图补齐最近 7 天
- 🐞 fix: 日程列表面板悬停错位 — 编辑/删除按钮改为 24px 紧凑圆钮，待办行固定 40px 高，复选框、文字与操作按钮统一垂直居中，悬停时列表不再被撑高跳动
- 🐞 fix: 统计页顶部灰色横带 — 页面在全局滚动区里又套了一层 `ScrollArea`，其顶部 24px 软化遮罩把工具栏淡出成灰带；改用普通滚动容器，与 AI 用量页一致
- 🐞 fix: 报告页工具栏按钮尺寸不一致 — 「生成报告」等普通按钮仍为 32px，与 36px 的设置菜单圆钮、搜索框混排；工具栏内 `.lg-button` 统一按 `--app-ctl-h` 取高与圆角
- 🐞 fix: 工具栏双背景 — 统计 / 日程 / 日志 / 报告 / 周报页把 `Toolbar` 再包进 `surface-card` 形成「玻璃叠玻璃」，去掉外层卡片与内边距，工具条改成页面上唯一的玻璃面；报告查看态的操作条同样去掉外层卡片
- 🐞 fix: 带文字的菜单触发钮被压成正圆 — 「新增」「导出」这类文字触发钮此前被工具栏的圆形规则裁掉文字，`OverlayMenu` 现在标记 `data-trigger="label"`，图标钮仍是正圆、文字钮改为胶囊内边距
- 🐞 fix: 主题与 glisse 玻璃材质打通 — `--lg-glass` 跟随本站 `--color-surface-card`（浅色 55% 白 / 深色 85% 深灰），并补 `--lg-off` 关闭态轨道色，glisse 原生玻璃组件与 `surface-card` 现在共用同一份材质，深浅色切换不再出现两套白
- 🐞 fix: XRay 页控件回归 glisse — 「添加素材 / 选择原图」由自绘蓝色 `<label>` 改为 `Button` 触发隐藏 input，「预览 / 重置 / 合成 / 加亮 / 加暗 / 编辑 / 确认 / 取消」补图标替掉 emoji，全屏编辑器标题栏与工具行去掉写死的 `zinc-900/800` 深色底，卡片容器移除 `rounded-xl shadow-md` 双重材质
- 🐞 fix: 控件尺寸三档真正联动 — 工具栏输入框与玻璃分组、工具钮及其图标、菜单触发钮、侧栏折叠钮与凹槽、侧栏行高与行内图标、下拉箭头、菜单项、日志输入框此前被 glisse 或本项目写死的 28/30/34/36px 挡住，现全部随「紧凑 / 标准 / 宽松」派生为 32 / 36 / 40px（侧栏行 26 / 30 / 34）；开关（26px）、勾选与单选（20px）这类 glisse 固有小控件也按档位等比缩放（0.88 / 1 / 1.12），设置页切换即时生效
- 🐞 fix: 看板页灰色文字对比度 — 到期日期、卡片描述、列计数、空列提示、草稿箱图标与说明由 `zinc-300/400` 提亮到 `zinc-500/600` 并补深色变体，浅色下不再发虚
- 🐞 fix: 报告页预览/编辑图标过大过粗 — 分段控件内的「预览 / 编辑」图标由 24px 默认尺寸改为 16px、描边 1.8，与工具条其他图标一致
- 🐞 fix: 侧栏与窗口之间的留白与内容对齐 — `--lg-sidebar-inset` 统一为 16px：左侧栏距窗口边、侧栏与内容、内容与右缘三处留白一致，不再出现侧栏 40px / 内容 16px 的错位
- 🐞 fix: 卡片材质与左侧菜单统一为通透玻璃 — `.surface-card` / `.calendar-glass` / `.stat-card` 统一用 glisse `--lg-glass`（浅色 60% 白、深色 62% 深灰 + 20px blur saturate 180%），删除自绘渐变、stat-card 流光层与日历暗色覆盖，AI 助手面板背景同步
- 🐞 fix: 局部灰底统一收敛到 `--color-surface-inset` — 代码块、表格斑马纹、内联提示、悬停底色等 24 处写死的 `zinc-50 / white/5` 改为主题 token，AI 聊天页 Token 统计卡由彩色渐变改为与用量页一致的卡片材质 + 彩色图标
- 🐞 fix: 报告生成上下文裁剪 — 任务上下文排除草稿箱与范围结束后才创建的任务，日志超过 400 条 / 4 万字符时截断并在提示词中显式告知，任务超过 100 条标注「仅列出前 100 条」；自定义报告语言（如「简体中文」）按子串判定中文，避免模板与 {{language}} 不一致
- 🐞 fix: 重新生成覆盖同范围报告 — 同一日期范围 + 类型已有报告时原地更新，不再每次新建堆积重复记录
- 🐞 fix: 无日志但有任务时仍可生成报告 — 仅当日志与任务都为空才提示无数据，提示词显式注明「仅有任务记录」
- 🐞 fix: AI 聊天页输入区与面板同构 — 输入框改为与 AI 面板一致的输入卡（16px 圆角、内嵌发送钮、聚焦环与内边距统一），修复发送按钮悬在输入框外造成的高度与对齐错位
- 🐞 fix: 按钮层级与形态统一 — 纯图标按钮统一为玻璃圆形并补齐 `aria-label`/`title`，填充色只保留给主操作，Token 统计开关改玻璃按压态；导出等图标钮与相邻控件同高
- 🐞 fix: 主题色补齐 200/300 档并全量落到 token — 6 套主题的 `--color-blue-*` 补上 200/300（此前浅色选中底与描边落到 Tailwind 默认蓝），全站 200 处 `bg/text/border/ring/from/to/via/shadow-blue-*` 显式改为 `var(--color-blue-*)`，含渐变图标与暗色 30% 透明度写法；焦点环由写死 rgba 改为 `color-mix(var(--color-blue-400))`
- 🐞 fix: 弹层遮罩与选中态颜色不再脱离主题 — 快速创建遮罩补深色变体与轻度模糊，与 AI 面板层叠一致；会话列表选中项、聊天气泡、日期选择「今天」与日志撤销条改用 `--color-blue-*` 主题色，切换主题同步变色
- 🐞 fix: 局部表面与悬停底色回归 token — 代码块、Markdown 面板、内联提示框的灰底与悬停灰底改用 `--color-surface-inset` 与中性微底，模型配置 / 对话页标题色与空态字号对齐其它页面
- 🐞 fix: 页面标题与分段控件样式不统一 — 统计 / 报告 / OCR / .NET Bridge 页标题统一为 18px 半粗 + 12px 副标题；统计页时间范围、AI 统计页范围与 AI 助手面板视图切换加无轨道变体（`.flg-seg-fill--plain`），与日程页分段控件一致；组件内残留的 zinc 边框与纯白/纯黑底统一回设计 token
- 🐞 fix: 设置页左侧模块高亮与整体风格不符 — 选中态由黑底白字改为主题浅蓝底 + 主色文字（深色模式用同色系半透明），hover 改中性微底，圆角对齐 `--radius-md`
- 🐞 fix: 导航布局迁移后丢失全局快捷创建与快捷键 — `NavLayout` 未承接 `window.api.on.quickCreate`、Ctrl/⌘+1..5 页面切换、Ctrl/⌘+, 打开设置与设置页 Esc 返回；现补齐订阅与快捷键并渲染 `QuickCreate` 弹窗，唤起时按 `initialMode` 直接进入日志或任务
- 🐞 fix: AI 助手面板与消息气泡残留非玻璃样式 — 面板、会话栏与输入区改用玻璃卡片 token 与半透明背景，用户气泡与建议卡改中性表面 + 主题描边，引用块竖线统一 token 边框

- 🐞 fix: 日历高亮色未跟随主题色 — 选中日、今天圈选与周末悬浮底色原本硬编码 #0a7cff 系统蓝，切换靛蓝/紫/青/翠绿/橙/玫红主题后日历仍是蓝色；改用基于 `--color-blue-500` 的 `color-mix()` 生成渐变、描边与投影，随主题即时同步
- 🐞 fix: 日程右面板「当前选中」与「待办与会议」之间出现灰色色带 — 两段内容合并为一张玻璃卡，中间不再夹页面底色；分段控件加无轨道变体 `.flg-seg-fill--plain` 去掉 glisse 默认的整条灰色底，只保留带细描边与轻投影的白色选中胶囊
- 🐞 fix: 弹出菜单改由 Portal 挂到 `body` 之上 — 新增 `OverlayMenu`（沿用 glisse 菜单卡外观，fixed 定位跟随触发钮、空间不足时自动上翻并夹在视口内），替换日志页「操作 / 导出」与日程页「新增」三处 glisse `Menu`，菜单不再被父容器裁剪、也不会被后绘制的列表行盖住，打开时自动聚焦首项并支持方向键/Esc；日志日期卡上的 `content-visibility`/`overflow` workaround 随之移除
- 🐞 fix: 看板草稿箱新增按钮显示异常 — 输入行总宽被 `min-width:auto` 的输入框撑到溢出，`+` 按钮被 flex 压成 20×32 并推出面板右缘；输入框加 `min-w-0` 可收缩、按钮加 `shrink-0` 锁定 glisse 默认 32×32 正圆，行内恢复无溢出
- 🐞 fix: 日程页「今天」按钮点击无效 — `goToday` 只把视图翻回当前年月、不选中日期，点完列表与高亮毫无变化；现补派发 `onDateClick`（含节假日信息），与点击今天格行为一致
- 🐞 fix: 日程页保存失败无任何提示 — `handleSave` 的 catch 只打 `console.error`，用户点了保存却不知道失败；改为弹出 glisse `Dialog`（标题「保存失败」+ 错误信息 + 确认按钮）
- 🐞 fix: 全局圆角规则不再压扁 glisse 控件 — `button`/`input` 的全局 12px 圆角特异性高于 `.lg-button`，把 glisse 胶囊按钮与输入框压成方角；规则统一加 `:not([class*='lg-'])` 排除 glisse 控件，胶囊与输入框形状恢复
- 🐞 fix: 卡片圆角档位对齐 glisse — 表面卡片 12→16px（对齐 Modal/侧栏），弹出层 12→20px（对齐菜单/下拉卡），新增 `--radius-popover` token；12px 保留给小件
- 🐞 fix: 日程页分段控件在工具栏中被压成竖排 — 分段控件的容器查询不参与尺寸贡献，塞进 Toolbar 槽位后宽度坍缩、标签逐字换行；填充型控件所在槽位 `flex:1` 独占剩余宽并删除多余 `spacer`
- 🐞 fix: glisse 控件长文本与尺寸适配 — 全局按钮强制单行不换行（定高 28/32/40 按钮内换行会被裁切，行内放不下交给外层 flex-wrap 换行）；模型配置页「Chat / Embedding」Tab 与 .NET Bridge 功能分区 Tab 按标签实际宽度用 `--lg-tab-width` 放宽到 116/112px，避免固定 84px 导致长标签溢出；对话页模型选择框宽度上限 260→320px，减少长模型名截断
- 🐞 fix: 修复设置页「日程日志按标签分类」开关无法开启 — 新增的设置键未加入主进程 settings 白名单，写入被拒绝后状态回滚；改用 `shared/calendar-settings` 共用键常量并登记白名单
- 🐞 fix: 修复关闭「每日工作摘要」后日志页仍弹出摘要 — `WorkLogPage` 内的摘要弹窗只检查 `localStorage` 当天标记，未读取 `daily_summary_enabled` 设置；现在先读开关，关闭或读取失败都不弹
- 🐞 fix: 修正「每日工作摘要」设置说明 — 原文案称「启动时弹窗」，实际生效的是打开日志页时的页内弹窗，中英文案已改为与真实行为一致
- 🐞 fix: 侧栏触发钮恢复正圆 — glisse 把触发钮固定 36×36 却不设圆角，沿用 `.lg-button` 的 `calc(var(--lg-control-size)/2)`：官方默认 40px 档半径 20 会被浏览器归一到 18px 成正圆，本项目 32px 档只有 16px，四边各留 2px 平边明显不成圆；覆盖为 `border-radius: 50%`（= 盒子一半 18px），展开与折叠态均生效
- 🐞 fix: 日志「操作」菜单展开被父容器裁剪 — 瀑布流日期卡的 `content-visibility: auto` 形成 paint containment，把卡内绝对定位的 glisse 菜单卡裁掉下半截，`overflow: hidden` 的行与卡片是第二层裁剪；`.surface-card:has(.lg-menu-card)` 处解除两者，菜单完整浮出
- 🐞 fix: 日程页右面板分段控件居中悬浮留白 — 头行 `justify-center` 加 `max-w-[280px]` 使「待办与会议」控件缩成中间一小块、两侧大片留白；改用 `SegmentedControlFill` 按容器宽均分两个标签（`--lg-tab-width = calc(100cqw / 2)`），玻璃底、标签与选中 thumb 一并撑满，不再出现 glisse 玻璃底被 `w-full` 拉长而标签仍 200px 的右侧空白胶囊
- 🐞 fix: 日程日历窄列下日期文字重影与末列裁切 — 格内农历 `whitespace-nowrap` 恒占 44px，窄列格宽不足时文字溢出与相邻格相贴成重影、末列贴玻璃卡右缘被裁；农历改 `truncate`（`title` 保留全文）并在内容组加 `min-w-0`，窄列截断进格内
- 🐞 fix: 日程页空态文案指向过时的「左上方新增」— 新增按钮已改 Menu 并移入顶部 Toolbar，空态改为「点击上方「新增」添加 / 预约」
- 🐞 fix: 键盘操作下表单与自定义输入框没有焦点提示 — 全局 `:focus-visible` 覆盖 `input/textarea/select/[role=combobox]`，`.surface-input` 补 2px 焦点环（浅色/深色各一条，排除 glisse 自带环的控件避免双环）
- 🐞 fix: 键盘 Tab 会停在看不见的按钮上 — 15 处 `group-hover:opacity-100` 补 `focus-visible:opacity-100`
- 🐞 fix: Toast 提示读屏器感知不到 — 容器加 `role="status" aria-live="polite" aria-atomic="false"`，并改 `pointer-events-none/auto` 避免遮挡点击
- 🐞 fix: RSS 频道更新字段可注入 SQL — updateFeed 改为字段白名单过滤，FeedUpdateSchema 收紧为 strictObject 逐字段校验，非法字段直接拒绝
- 🐞 fix: 多处 IPC 通道缺少来源校验 — 径向菜单、Touch Bar、设置页共 12 个裸 ipcMain.on 通道补 assertValidSender，其入参放宽兼容 on 事件
- 🐞 fix: 径向菜单可启动任意程序 — 新增 isRegisteredProgramPath，radial:launch-program 与两处 fireAction 均要求程序路径已登记于 radial_items/touchbar_items
- 🐞 fix: 副窗口未加导航锁 — 径向菜单、Touch Bar、截图覆盖层、启动页补 window.open 拦截与 will-navigate 拦截，外链统一走 safeOpenExternal
- 🐞 fix: 径向菜单独立 session 无 CSP — 抽出 applyCsp 公共工具，主窗口与 radial-isolated session 在生产环境统一注入 CSP
- 🐞 fix: 截图裁剪失败误报成功 — preload 解包 crop 双层 IpcResult，内层失败时返回真实错误
- 🐞 fix: 截图失败后功能永久卡死 — 裁剪/剪贴板/写文件抛错时复位 screenshotBusy 并返回真实错误，不再等到重启才恢复
- 🐞 fix: i18n 单花括号占位符原样展示 — interpolate 同时识别 `{key}`（确实传值才替换，避免误伤字面内容）与 `{{key}}`
- 🐞 fix: 应用退出时数据库未初始化崩溃 — will-quit 对 getDatabase().close() 加可选链与异常兜底
- 🐞 fix: 主窗口导航锁放行任意 file: 并裸调 openExternal — file: 收紧到应用渲染产物目录，外链改走 safeOpenExternal 白名单校验
- 🐞 fix: CHANGELOG 生成正则 `\z` 无效 — JS 无该锚点会在首个字母 z 处截断区块，改用绝对结尾断言并已实测
- 🐞 fix: release.ts 发布脚本无预检无回滚 — 发布前强制预检（工作区干净、在分支上、本地/远端 tag 无冲突、版本号只增不降），预检失败零改动直接退出；主流程按 files→commit→tag→pushed 阶段推进，失败自动回滚（已推送只给手动指引），版本同步不匹配由警告改为抛错，.env 用内存原文恢复
- 🐞 fix: .NET 文件哈希可探测任意磁盘文件 — computeFileHash 不再采信渲染层传入的路径，改由主进程弹系统文件对话框向用户当场索取（取消即拒绝），渲染层只传算法，入口不再是指纹 oracle
- 🐞 fix: RSS 导出 PDF 未消毒远程文章 HTML — data: 文档在 head 资始注入 CSP meta（script-src 'none' 阻断脚本与内联事件，放行样式与图片保排版），并拦截 will-navigate 防文章 meta refresh 跳到无 CSP 的远程页被一并打印
- 🐞 fix: 外链跳转未校验协议 — 新增 openExternal 白名单工具（仅 http/https），正文链接与阅读器外链统一走它，javascript:/file: 等伪协议不再裸调 shell.openExternal
- 🐞 fix: WebGL 液态玻璃页持续空转耗电 — 上下文丢失后 rAF 循环照跑但无画面，新增 ensureRunning（进入页面或数据恢复时按需重启），已销毁/未就绪不重启
- 🐞 fix: AI 聊天每 token 写一次数据库 — 流式回复改为 500ms 节流落盘（尾部定时器保证最终写入），卸载时 flush，删除会话从待写列表剔除防删后写回
- 🐞 fix: OCR 语言切换后向未就绪 Worker 发任务 — 重建时重置 ready 标记与状态，runOCR 增加 readyWorkerRef 实例校验，消息只发给已上报 ready 的 Worker
- 🐞 fix: OCR/HF 模型任务取消后 Promise 永不 settle — 新增 abortError 工具（createAbortError/isAbortError），Worker 销毁与取消路径先 reject 再置空引用，三个调用页把取消当静默结束不当失败
- 🐞 fix: 日志列表预取缓存与实时数据脱节 — 预取页缓存升级为带代数与游标，写入/消费双向校验（代数不符或游标不等于当前列表长度即丢弃），fetch/search 入口失效缓存
- 🐞 fix: 弹窗内浮层被压在底层无法操作 — glisse Modal 是原生 `<dialog>`（浏览器顶层 top layer，压过一切 z-index），DatePicker 日历与 Tooltip 气泡改为宿主在弹窗内时 portal 进所在 dialog、否则仍挂 body，日志编辑弹窗里可正常选日期
- 🐞 fix: 全局热键类浮层在弹窗打开时被压住 — 命令面板（Ctrl/⌘+K）与快速创建（主进程全局快捷键）改为打开瞬间 portal 进当前 `dialog[open]`（兜底 body），EmojiPicker 表情面板同样从固定挂 body 改为动态挂载点；弹窗开着时这些浮层可正常盖在弹窗之上，无弹窗时行为不变
- 🐞 fix: 弹窗内触发的 Toast 被压在弹窗后面 — Toast 容器改为经 MutationObserver 跟随当前最内层 `dialog[open]` 动态挂载（无弹窗回落 body），弹窗里保存/提交的提示能正常浮出

### 变更

- ✨ feat: AI 助手面板内切换控件改回 SegmentedControl — 面板顶栏的 `TabBar`（与右下角悬浮入口重复）改为 glisse `SegmentedControl`（对话/会话），悬浮入口保持 `TabBar` 不变，两处选中态仍经 `aiPanelStore.tab` 联动
- ✨ feat: 日程页收敛为单一 Toolbar — 页面同时存在日历头与右面板两个 glisse Toolbar（Toolbar 定义是窗口顶栏）；日历头部撤掉 Toolbar 改为纯按钮行（上/下月正圆钮 + 年份居中 + 今天胶囊，`aria-label` 圆钮规则同步删除），右面板工具栏加 `pt-2.5 px-2.5 pb-2.5` 内边距不再贴住卡片与列表
- 🌈 style: 日程日历玻璃底与表面卡片统一 — `.calendar-glass`（含深色档）的渐变、16px 圆角、`blur(12px) saturate(150%)`、描边与投影逐项对齐 `.surface-card`，左栏不再是一套独立玻璃饰面
- 📦 deps: 升级 23 个依赖包至最新版 — electron 45.5.0→45.6.1、vite 8.3.8→8.4.1、vitest 5.1.1→5.1.2、openai 7.64.0→7.69.0、lucide-react 1.79.0→1.87.0、mermaid 12.3.0→12.4.1、oxlint 1.95.0→1.96.0、oxfmt 0.79.0→0.81.0、commitizen 4.3.2→5.0.2 等；rcedit 保持 5.0.2（latest 标签更低）
- ✨ feat: 纯图标按钮统一圆形化 — 对话会话删除、日期月份切换、表情选择触发、提示条关闭、X 射线素材删除与全屏关闭等图标钮全部改 glisse `icon` prop 并补 `aria-label`（图标钮天然正圆），删除非文档的 `:has(svg)` CSS 兜底，全站无 svg/字形 children 残留
- ✨ feat: 全站控件替换为 glisse 高级组件 — 搜索框改 `SearchField`（日志页自研清除钮删除，用内置 clearable）；原生下拉改 `Select`/`Combobox`（报告语言/风格、TTS 音色、语言、字体、提醒提前量、各模型选择共 14 处，`onValueChange` 收 `string | null` 处统一 `?? ''` 兜底）；「编辑订阅」「添加订阅源」自研遮罩改 glisse `Modal`（`actions` → `footer`）；订阅源右键菜单改 `ContextMenu`（删除自研 fixed 定位菜单、`contextMenu` 状态与 FeedItem 传递链）；看板顶部添加任务行改 `Toolbar`（`spacer` 推钮靠右）；日志导出下拉改 `Menu`；对话/OCR/ONNX 等模型下拉改 `Combobox`
- ✨ feat: 全站布局与尺寸对齐 glisse — 新增 `SegmentedControlFill` 包装组件（容器查询 `calc(100cqw / n)` 均分标签宽，`--lg-tab-width` 首帧即正确），看板/日程/报表等分段控件撑满容器；日志行「编辑 + 删除」两按钮合并为 `Menu`；修复 7 处同行高度混用（对话页顶栏切换/统计、日志页删除确认、AI 统计导出等删 `size="sm"` 对齐 32px 控件）；看板草稿区、日程 tab 行的 `+` 按钮删 `size="sm"` 对齐输入框；日程日历月份导航与「今天」改 glisse `Button`（替换自研蓝色 pill 样式）；7 个原生下拉与按钮组统一为 glisse 控件
- ✨ feat: 侧边栏换肤为 glisse Liquid Glass 组件 — 引入 `glisse` 组件库，`NavLayout` 自研侧栏改为 `SidebarProvider + Sidebar(collapsible="icon")` 结构，导航项走 `SidebarMenuButton`（`render={<Link/>}` 保留路由跳转、`isActive` 驱动高亮、折叠态自动气泡提示）；折叠状态仍由本组件 `collapsed` 受控（localStorage 持久化与 <768px 响应式逻辑不变），`breakpoint={0}` 关闭 glisse 移动端覆层；接入 Ctrl/⌘+B 折叠快捷键与 `SidebarTrigger`；移除手写 tooltip、宽度动画、`LiquidGlassSurface` 覆盖层与死状态，删除随之失效的 `.surface-sidebar` 系列 CSS；主题同步 `data-theme` 让 glisse 感知明暗，自研玻璃前缀 `lg-` 统一改为 `flg-` 避免与 glisse 类名冲突
- ✨ feat: 设置区控件与每日摘要弹窗接入 glisse — 共享控件层 `settings/ui.tsx` 的 `Toggle`/`Segmented`/`TextAction` 分别替换为 glisse `Switch`/`SegmentedControl`/`Button`，对外签名不变、各设置模块调用点零改动；「每日工作摘要」弹窗由自研遮罩层改为 glisse `Modal`（`Modal.Header/Title/Close` 承载标题栏，ESC 与点外关闭交给 `dismissible`），移除手写 Escape 监听与绝对定位关闭按钮，统计卡片与柱状图内容保留
- ✨ feat: RSS 页面控件接入 glisse — 「添加订阅」「编辑订阅」两个自研遮罩弹窗改为 glisse `Dialog`（标题栏、取消/主操作按钮走 `actions`，ESC 与点外关闭交给 `dismissible`），订阅地址/标题/URL 输入改 `Input`（`onValueChange`），分类下拉改 `Select`（`items` + `String` 化的 value），订阅按钮用 `variant="filled"` + `loading`；订阅源侧栏的刷新、添加订阅、OPML 导入导出、文章列表的刷新与星标、阅读器的收藏/浏览器打开/导出 PDF 等按钮统一改 glisse `Button`（图标钮补 `aria-label`），保留右键菜单、快捷筛选行与文章行等无对应物的自研结构
- ✨ feat: 全站 15 个页面控件批量接入 glisse — 对话、看板、日志、模型配置、报表、统计、AI 统计、OCR（含 PP）、ONNX、X 射线处理器、日程、RSS、FluidGlass、DotnetBridge 等页面的按钮、输入框、下拉、开关、滑块、弹窗与分段控件统一替换为 glisse `Button`/`Input`/`Select`/`Switch`/`Slider`/`Checkbox`/`SegmentedControl`/`Modal`（主操作 `variant="filled"`、危险操作 `destructive` 独立属性、图标钮补 `aria-label`）；自研遮罩弹窗（完成任务、每日摘要等）改 glisse `Modal`（底部按钮走 `footer`，Dialog 才有 `actions`）；textarea、拖拽手柄、隐藏 file input、筛选 chips、右键菜单、导出下拉等无对应物的自研结构保留
- 🌈 style: 日程日历重做 iOS 27 Liquid Glass 视觉 — 按 iOS 27「折射均匀、对比度更高、层次立体、透明度可调」的方向收敛：容器一层浅冷色渐变玻璃底 + 单处 `blur(18px) saturate(135%)`，色散边与高光强度大幅降低，不再有彩虹描边或透出底层 Mica 的灰脏感；日期改为独立圆角玻璃片，靠 6px 留白、边缘高光与柔和投影区分，彻底去掉竖线和横线，周末为冷色底、非本月降透明度、选中加系统蓝柔环、今天保留 iOS 红圆。公历数字与农历紧贴成组并固定在格子顶部，日志胶囊与事件贴底，消除日期归属误读；格子约 86px 高，桌面端不再上方拥挤下方空旷。复用 `.lg-glass` 的鼠标跟随高光与「进入才流动、离开暂停」流光，深色档同步收敛，`prefers-reduced-transparency` 下退实心底；玻璃预算仍仅 1 处新增 blur，0 违规
- 🌈 style: 修正启动屏内容偏上 — 启动窗口高度 280→360，压缩 Logo 尺寸与文字间距，内容不再因 flex 居中溢出被裁切，整体垂直居中
- 🌈 style: 日程页日历严格对齐 iOS 日历规范 — 月份标题改为大号粗体左对齐、年份返回改为红色；日期格子由圆角灰底卡片改为直角细线网格；「今天」改为红色实心圆 + 白字高亮；节假日只改文字颜色、去掉格子背景块；日志胶囊去掉灰色轨道底槽与进度填充语义，改为 iOS 原生的一日志一胶囊、固定长度逐条堆叠
- 🌈 style: 悬浮窗图标描边全局统一 — 顶部充电闪电 / 插头 / 百分比数字、无互联网感叹号全部改用与中部图标相同的淡墨衬边 + 本色渐变语言，移除独立的强墨色 `--color-ring-rim-ink`；所有图标描边收敛到同一套 token，小尺寸图标按尺寸加粗线宽保可读
- 🧹 chore: 清理死代码 — 删除从未被调用的原生每日摘要窗口链路（main / preload / renderer 入口及 IPC、schema），保留仍在使用的日志页摘要弹窗；移除 settings 白名单中无读写的 `ai_provider`、`ai_base_url`、`ai_model`、`api_key`、`daily_summary_last_shown`，保留 `ai_embedding_*` 的旧配置迁移读取
- 📦 deps: 移除 react-use 依赖并升级 @reactuses/core — `react-use` ^17.6.1 在源码中已零引用（CHANGELOG 早有移除记录、依赖却残留），从 dependencies 移除并连带卸载 25 个传递包；既有依赖 `@reactuses/core`（`AIChatPanel` 已用 `useInfiniteScroll`）6.6.1→6.7.0，作为本次手写 hooks 替换的统一底座
- 🦄 refactor: 手写通用 hooks 换用 @reactuses/core — `LiquidGlassSurface` 删除本地 `useMediaQuery`/`useReducedMotion`/`usePageVisible`/`useInView` 实现，改用 core 的 `useMediaQuery`/`useReducedMotion`/`useDocumentVisibility`/`useIntersectionObserver`（保留「未回调前 inView=true 不误杀渲染」与 `prefers-reduced-transparency` 降级语义，调用点与性能门控逻辑不变）；`FluidGlass` 的 `useViewportClass` 改由 `useWindowSize` 驱动，删除手写 resize 监听，视口档位纯函数化为 `getViewportClass(width)`
- ✨ feat: NavLayout 接入 glisse ScrollArea 统一滚动 — 主内容区原生 `overflow-auto` 容器改用 `ScrollArea`（ref 仍指向滚动视图，`ScrollToTopButton` 返回顶部行为不变），获得 glisse 自定义滚动条与内容滚动时的顶部玻璃渐隐；侧栏 `SidebarContent` 外包 `ScrollArea` 并给定 `bar`/`foot` 深度（`bar = calc(62px + var(--lg-control-size))`、`foot = 51`），header/footer 按 glisse 官方侧栏组合覆叠在滚动区上，展开与 icon 折叠两态实测高度恒定（94px / 50.8px），ghost 渐隐外观与官方文档站逐点一致
- 🔧 build: CI 接入单测与规范审计 — ci.yml 在构建前新增 `npm test`（vitest 12 例）与 `audit:controls`/`audit:glass` 审计步骤，回归与规范破坏在合并前拦截
- 🔧 build: 发布工作流接通签名与完整性清单 — release.yml Windows 步骤透传 `WIN_CSC_LINK`/`WIN_CSC_KEY_PASSWORD`（未配置时按现状跳过，保持告警不阻断），产物上传前生成含 app.asar 与 native DLL 哈希的 integrity.txt
- 🔧 build: 类型检查覆盖 scripts 与 tests — 新增 `typecheck:scripts`/`typecheck:tests` 并串入 `typecheck` 总链；`tsconfig.scripts.json` 纳入 drizzle.config.ts，新建 `tsconfig.tests.json` 补齐 renderer d.ts 声明
- 🦄 refactor: 完整性清单时序修正并覆盖 native DLL — 移除在打包前执行却读取打包产物的死 `postbuild` 挂钩，改为 `dist*` 打包命令完成后调用；清单改为 JSON 且纳入 `native/*.dll`，运行时校验同步比对 DLL 哈希、旧格式基准自动刷新
- 🦄 refactor: 全仓 `as any` 批量消除 — 主进程（ipc-schemas/vector-search/feed.ipc/feedService/model-files/index 日志 transport）与渲染层 9 个文件（StreamedMarkdown/ChatPage/OcrPagePP/OnnxPage/OcrPage/ModelConfigPage/useVectorSearch/useIdleCallback/usePPOCR）改用最小结构类型、局部接口与标准 DOM 类型断言，hf-pipeline 按 transformers 实际导出收窄 `PipelineType`/`DataType`/`DeviceType`；preload 回调补全精确签名去掉断言
- 🌈 style: 主进程与渲染层英文注释/日志批量中文化 — 覆盖 logSanitizer、urlWhitelist、integrityCheck 等主进程文件约 115 条，及渲染层 39 个文件约 345 条（index.css、chat-storage、WebGLFluid、AIChatPanel、KanbanPage 等）；eslint-disable 指令、路径头注释、代码示例、第三方原始错误与产品英文提示词有意保留
- 🐞 fix: i18n 最后一公里 — 截图浮层 14 处、径向菜单提示、dateUtils 格式化、硬件状态环 6 条、报告风格名等改为 i18n 键（新增 26 键，中英对账一致）；`ReportPage` 风格判断改查翻译表而非中文文本匹配；径向菜单配置加 `normalizeConfig` 类型守卫替代 `as any`
- 🦄 refactor: React 19 ref-as-prop 与 t 依赖规范化 — `AutoGrowTextarea` 去掉 `forwardRef` 改传 `ref` prop（3 个调用方零改动）；`AIChatPanel`/`TouchBar`/`ArticleReader` 按仓库 tRef 模式把 `t` 移出 useCallback/useEffect 依赖，语言切换后已渲染的 mermaid 错误文案不回刷为既定取舍

### 移除

- 🗑️ remove: 移除 AGENTS.md 的 Git Worktree 规范与 worktree-manage.ps1 管理脚本 — 「AI Agent 并行开发」章节（命名规范、操作流程、禁止事项、强制规则、Orchestrator 职责）整体删除，配套的 worktree 管理脚本一并移除（无任何引用）
- 🗑️ remove: 移除死代码 scripts/win-sign.js — 全仓零引用的独立签名脚本，Windows 签名链路由 electron-builder 的 CSC 环境变量接管（release.yml 已接线）

## [1.0.0] - 2026-11-27

### 修复

- 🐞 fix: 修复 CI 格式检查因 Git LFS 指针文件失败 — OCR 模型字典 JSON 由 LFS 托管，CI 检出时只有指针文本而非真实 JSON，oxfmt 解析报语法错误；在 oxfmt 配置中忽略 `resources/models/**`，模型与字典文件不再参与格式化检查

### 变更

- 🐳 chore: 迁移至独立仓库 JotMe — 项目从原 WorkPulse fork 迁出，以 `D:\Github\JotMe` 为新的主工作目录并初始化独立 git 仓库，原仓库待归档；本提交为迁移后的基线快照，包含既有未提交改动

- 🦄 refactor: 品牌由 WorkPulse 全面更名为 JotMe — 应用显示名、窗口标题、托盘/菜单、启动屏、安装器素材与产物命名（`JotMe-Setup-*`）、Logo 与图标字标（WORKPULSE→JOTME 并重新生成 PNG/BMP）、RSS 水印与导出文件名、截图目录 `Pictures/JotMe`、README/AGENTS 等文档与仓库链接统一改为 JotMe；新增启动时 userData 迁移逻辑，老用户 `%APPDATA%\WorkPulse` 数据自动复制到 `%APPDATA%\JotMe`（失败不阻断启动、旧目录保留、E2E 跳过）；按既定决策保留 `appId`、`workpulse://` 协议、数据库文件名与 `group` 持久化键、`WORKPULSE_E2E` 环境变量不变，升级数据无缝衔接

### 新增

- ✨ feat: 设置页主题切换增加从点击位置扩散的过渡动画 — 主窗口接入 View Transition API，只对 `::view-transition-new(root)` 做 420ms 圆形裁剪揭示，旧快照保持静止；动画期间临时给新快照补目标主题底色，避免透明根容器让扩散只剩文字变色；不支持 API、键盘激活、系统主题自动变化与 `prefers-reduced-motion` 时回退到原有 300ms 颜色过渡或直接切换。动画只影响主窗口 DOM，悬浮窗与 DWM 材质不参与

- ✨ feat: 全程序动效统一遵循「减少动态效果」偏好 — 主窗口、径向悬浮窗、截图遮罩三个 React 根节点接入 `MotionConfig reducedMotion="user"`；`index.css` 统一关闭 skeleton/glass/spin/float/pulse 等持续循环动画与装饰性过渡；启动屏、截图遮罩、每日摘要、Touch Bar、径向菜单各自补齐 CSS 降级，每日摘要数字滚动在减少动态下直接显示终值

- ✨ feat: 强调色跨窗口即时同步 — 设置页写 `ui_accent` 时主进程经 `appBus` 广播 `ACCENT_CHANGED`，径向菜单与 Touch Bar 收到后立即更新 `--color-radial-accent`，不再等下一个 1s `hw-stats` tick；DWM 边框色仍按原逻辑即时应用

- ✨ feat: 建立单元测试与 Electron GUI 自动化验证体系 — 新增 Vitest（jsdom + Testing Library）单元测试 12 例，覆盖动效 token 契约、主题扩散与 reduced-motion 降级、Toast 定时器去重、命令面板执行锁、强调色事件广播；新增 Playwright Electron 冒烟脚本，真实窗口验证主渲染、View Transition 支持、主题扩散与底色补齐、减少动态偏好跳过动画、命令面板快捷键，并输出截图。`WORKPULSE_E2E` 模式用临时 `userData` 隔离并跳过单实例锁 / 全局快捷键 / 托盘 / 协议注册 / 更新检查，失败时保留现场与主进程日志

- ✨ feat: 报告记录生成时使用的 AI 模型 — `reports` 表新增 `model_id` / `model_name` / `provider` 三列并补幂等迁移；流式接口在推理开始时推送实际模型信息，报告保存时一并落库，历史列表与详情头部显示模型名称；报告调用的用量日志按 `report` 类型记录，与聊天调用区分

### 变更

- 🐞 fix: 设置页模块侧栏不再随内容滚动 — 页面改为固定高度布局，侧栏与内容区各自独立滚动，宽屏下模块导航始终停留原位；内容区外层补圆角裁剪，滚动时卡片不会贴成直角；返回顶部按钮改为跟随内容滚动容器

- 🦄 refactor: 设置页按功能模块分区展示 — 新增左侧四组九模块导航（通用：外观 / 启动与行为；智能助手：报告 / 语音播报 / 搜索；交互：快捷键 / 悬浮窗；支持：更新 / 关于），一次只渲染当前模块并记住上次位置；将原近 2000 行单文件拆为 `settings/` 下控制器类型、共享控件、导航配置与 8 个模块组件；补齐中英文案与开关无障碍语义，清理遗留 API Key 死代码，缺省百分比设置不再被误读为 0

- 🌈 style: Wi-Fi 名称改用反色标签显示 — 去掉蓝白渐变填充与 RIM_INK 描边晕（双层文字），改为深墨圆角实底 `rgb(18 22 32 / 0.88)` + 白字，宽度按文字自适应（长名仍走 textLength 压到 34），无任何外部阴影；加载三点、N/A、离线置灰语义不变

- 📦 deps: 升级 10 项依赖至最新补丁 / 次版本 — openai 7.62.0→7.64.0、electron 45.4.1→45.5.0、lucide-react 1.77.0→1.79.0、react-router-dom 7.18.6→7.18.7、streamdown 2.8.0→2.8.1、oxlint 1.94.0→1.95.0、@types/node 26.6.6→26.6.7、@types/react 19.3.0→19.3.1、@iconify-json/logos 1.2.20→1.2.21、@iconify-json/lucide 1.2.158→1.2.159；同步 package.json 版本范围与 package-lock.json。electron-context-menu / rcedit 的 latest 标签版本低于当前安装版、oxfmt 0.79→0.80 属 0.x 跨 minor 可能变动格式化规则，均保持不变。typecheck / lint / format:check / build 全过

- ♻️ refactor: 动效参数收敛到 `components/Motion.tsx` 命名 token — 新增 `SPRING_SIDEBAR` / `SPRING_FAB` / `SPRING_PANEL` / `SPRING_TOOLBAR_POP` / `SPRING_TOOLBAR_FOLLOW`，替换侧栏、两枚悬浮按钮、AI 面板、截图工具栏与统计页的裸弹簧/裸缓动；路由退场 0.18→0.12s，懒加载首帧改用稳定骨架替代全屏旋转 loader；删除 `SpringIn` / `SpringScale` 等未使用组件与 radial/splash/daily-summary 中的死关键帧，同步 DESIGN.md / FEATURES.md 动效描述

- 📦 deps: 新增测试依赖 vitest / jsdom / @testing-library/react / @testing-library/dom / @testing-library/user-event / playwright-core；package.json 增加 `test`、`test:watch`、`test:e2e` 脚本，README 补充开发与验证命令说明

- 🌈 style: 径向悬浮窗 tooltip 补暗色变体与淡入淡出 — `.hw-dark` 下新增 tooltip 暗色 token（深底 `rgb(28 32 40 / 0.96)` + 白 14% 描边 + 浅字 + 0.36 投影），深壁纸不再显示浅底深字；tooltip 从瞬现瞬灭改为 `AnimatePresence` 包裹的 0.12s 透明度过渡，只动 opacity 不碰 transform/filter

- 🌈 style: 中心圆与顶部百分比描边收敛 — 中心圆移除展开态 / 收起态的外投影阴影（保留 accent 辉光与全部 inset 内高光，符合透明悬浮窗禁阴影规范），transition 移除未生效的 `transform` 项；顶部百分比淡墨描边 strokeWidth 2.4→2.0（fontSize 10 上 24%→20%，落在小字合理描边区间，白字在浅壁纸上仍可读）

### 修复

- 🐛 fix: AI 生成报告后不自动保存 — 报告记录新增模型字段后，`report:create` 的 schema 由 4 个 key 增至 7 个，但 preload 仍传 5 个位置参数，第 5 个 model 对象被 `packArgs` 塞进 `modelId`，Zod 校验失败导致保存静默失败（日志：`expected string, received object`）；改为传单个对象，不再依赖参数位置

- 🐛 fix: AI 模型配置被其他页面保存时全量覆盖消失 — `setGlobalConfig` 从「DELETE 全表 + 重建」改为按 id UPSERT 合并写入，本次提交未包含的模型保留；删除改走显式 `model:delete-configs` IPC，模型配置页删除按钮调用该接口并同步清理加密 token。修复任意页面持有过期 state 保存时抹掉用户已添加模型的问题

- 🐛 fix: AI 生成报告忽略报告语言/风格/模板配置且输出全英文 — 原链路把提示词在渲染进程写死成英文，且只走无 system prompt 的聊天流式接口；现在报告页只传结构化日志与任务数据，主进程统一按 `report_language` / `report_style` / `system_prompt` / `report_template` 构造中英文消息并注入 system prompt；设置页缺失的默认值首次加载即落盘，切换界面语言时同步默认值到数据库，不再出现「界面显示已设置、数据库实际为空」

- 🐛 fix: 弹层退场期间吞点击与重复触发 — AI 面板 / 每日摘要 / 命令面板遮罩在退场开始时立即 `pointer-events: none`；命令面板加本次打开的执行锁，堵住快速连点与连按 Enter 的重复导航；Toast 自动移除与手动关闭各自去重，避免重复排定时器

### 移除

- 🗑️ remove: 删除径向悬浮窗永不可达的死场景与徽标组件 — `metric` / `netinfo` / `netinfo-stack` / `internet` 四种 `CenterScene` 全仓库无生产者，连带删除 `MetricBadge` / `NetInfoBadge` / `NetInfoStack` / `InternetIcon` 与 `STACK_SIZE` 常量、`Globe` 导入，`scenesKey` / `centerKey` / `centerDesignSize` / 渲染分支同步收敛到 wifi / ethernet / bluetooth / network 四种场景，过时注释一并修正

## [0.3.13] - 2026-11-25

### 新增

- ✨ feat: 设置页字体新增 MiSans 并设为默认 — 字体预设白名单首位加入 MiSans（'MiSans', 'Microsoft YaHei UI', 'Segoe UI', sans-serif），`DEFAULT_FONT_ID` 与 `@theme` 源码兜底同步切到 MiSans，所有窗口经既有注入机制立即生效、未安装时按回退链显示系统中文字体；按 MiSans 知识产权许可协议「在软件中特别注明使用了 MiSans 字体」要求，设置页字体区块新增授权说明与「查看许可协议 / 下载 MiSans」两个官方链接，中英文文案同步，不随软件分发字体文件也不改编字体

- ✨ feat: 悬浮窗支持滑动条自由调整收起态大小（70%~160%）— 设置页「悬浮窗」区块新增尺寸滑块，改动即保存到 `floating_scale` 并经 `settings:set` 广播 `WIDGET_SCALE_CHANGED`，径向悬浮窗即时生效。有效收起缩放 = `COLLAPSED_BASE_SCALE(1.3) × 用户系数`；**收起态把窗口 bounds 与页面 `zoomFactor` 同系数放大**（bounds = 206×Z DIP、zoomFactor = Z ⇒ CSS 视口恒 206，渲染层几何一行不改），窗口物理边界与画面同步变大，彻底消除「画面放大但窗口停在 206 → 右下角被裁」的缺陷（用户指出「是悬浮窗收起状态的窗口大小、不是整体文字大小」后重做的最终方案）。展开态恒 bounds=206 / zoomFactor=1，菜单文字与 Touch Bar 完全不受影响；`setShape` 命中区半径按 Z 换算成 DIP、光标坐标 ÷Z 换回 CSS 设计单位，缩放/收展均以中心锚定不跳位；修复模块顶层读 `getSetting` 早于 `initDatabase` 的隐患；页面级 zoom 经棋盘格 A/B 实测不破坏玻璃 `backdrop-filter`，真实屏幕截图确认 100%/160% 两档彩虹边整圈连续、无裁切
- ✨ style: Wi-Fi 徽标图标与名称等分分布并放大到与蓝牙协调 — 40 设计盒内三段留白严格相等（首轮顶/中/底各 8，按用户反馈放大后为各 ≈6.7）：弧盒 20→24、字号 7→9，按墨迹重算 `ICON_TOP=0.15`、`TEXT_CY=28.8`，弧墨落在 6.7~17.5、字墨落在 24.3~33.3，整组在玻璃圆内垂直居中；修复 `centerDesignSize` 判定漏掉 `wifi` 场景导致容器按 18 而内容按 40 渲染、徽标整体右移 14px 并溢出玻璃圆的 bug（连带修正无互联网感叹号的居中定位）；长名用 `textLength` 压到 34 设计单位避免横向压到底部圆点；三态共用同一组 y 常量、切换只换颜色/内容不位移
- 🐛 fix: 收起态悬浮球两圈边框「发虚、不完整」（真实 1x 下）— 之前改的单色描边 token 修错了对象：用户指的「边框」是**玻璃圆盘的彩虹色散边**（`.lg-glass::after` 的 conic-gradient）+ **外圈进度弧/轨道**。关键教训：此前验证一直用 zoom=3 抓图（1.5px 线放大到 4.5px 假性清晰），真实 1x 下青蓝段有效 alpha 仅 0.36 被浅蓝壁纸冲淡到整段消失。修法：①彩虹边 padding 1.5→2.5px、色标 alpha 0.4~0.68→0.86~0.94、dispersion 0.9→1.0（暗色 0.72→0.9），整圈清晰连续；②外圈轨道的半透明衬边（alpha 0.22 双层叠加降采样不对齐→毛边）改为实色暗边 `--color-ring-track-outline`（宽 +1.4），轨道本体 alpha 0.58→0.9 使空槽整圈可见；③电量圆点衬边同步改实色、未点亮态由「角色色 alpha 0.22」（叠暗边发脏墨绿）改为轨道灰实色空槽。用 zoom=1 抓图对比确认两圈均清晰连续、无回归（typecheck/lint/audit:glass/format 全过）

- ✨ feat: 全程序图标按主程序风格统一定制 — 重绘主图标（iMac 显示器 + 脉搏波形 + 四色任务点，沿用原灰紫/深蓝紫/青/红配色），同步重建 icon.png/ico/icns 与托盘青/灰紫/红三色柱状 @Nx 变体，启动屏与路由加载态品牌图标一并换新；新增 `BrandIcons.tsx` 品牌多色图标集（Logo + 19 个导航功能图标）接入侧栏/顶部导航/命令面板单一数据源，深色主题自动提亮；操作类小图标沿用 lucide 品牌色线性，形成「品牌位多色 vs 操作位线性」两套统一语言

- ✨ feat: 悬浮窗 / Touch Bar / 径向菜单的应用快捷入口图标接入品牌多色图标 — 日志/任务/会议/AI/截图/设置 6 项从散乱 lucide + 杂色 tint 改为与侧栏导航同源的品牌图标（新增 `BrandScreenshot`），统一灰紫底座；8 个系统状态项保留单色 lucide 以维持动态状态表达，但 tint 收敛到品牌色系；补充 Touch Bar / 径向独立窗口 `.hw-dark .brand-icon` 提亮规则
- 🌈 style: 全局图标穿插核对收尾 — 顶部导航「设置」入口改用 `NAV_SETTINGS.icon` 单一数据源（与侧栏 `BrandSettings` 统一，消除两套图标漂移）；统计页与每日总结弹窗共 3 处统计卡的 🔥📝✅📋 emoji 换成 lucide 语义色线性图标（与报告页概览卡口径一致）
- 🌈 style: 系统托盘菜单图标与 wordmark 收敛到品牌色板 — `build/gen-menu-icons.js` 的 4 个菜单栏图标从散乱蓝/青/绿/红黄绿灯改为灰紫主线条 + 品牌青/玫红（「显示应用」从旧红黄绿灯窗口改为灰紫显示器 + 青红脉搏，与新主图标同源）；`wordmark.png` 从旧「记事本 + 黄点」Logo 重绘为深蓝紫底座 + 显示器脉搏字标，并纳入该脚本单一来源生成；启动屏背景靛蓝/蓝光晕改为品牌青/玫红
- 🌈 style: 悬浮窗接入液态玻璃质感 — 径向菜单与 Touch Bar 共用新增 `floating-liquid-glass.css` 饰面层，在保留原生模糊底的前提下用纯 paint 叠加色散彩边（conic-gradient + mask）、fresnel 高光环、斜向折射高光带与缓慢流光；不新增任何 backdrop-filter / WebGL / filter 函数（守住透明悬浮窗 GPU 性能红线），流光用 background-position 而非 transform 避开文字抗锯齿降级，并支持减少透明度 / 减少动态系统降级
- ✨ feat: 悬浮窗液态玻璃支持鼠标跟随高光 — 径向菜单（主进程光标轮询经 `writeLiquidSpotLocal` 喂入）与 Touch Bar 面板/悬停卡片（`useLiquidGlass` hook 的 rAF 节流 `onMouseMove`）均新增镜面高光跟随：柔光晕 + 核心亮点双层径向渐变，位置经 `@property` 注册的 `--lg-mx/--lg-my/--lg-glow` 做果冻式插值，鼠标移入淡入、移出淡出；全程 ref 直写 CSS 变量零 setState / 零重渲染，不碰 transform 与 backdrop-filter，减少动态 / 减少透明度下自动关闭跟随
- ✨ feat: 日志创建与编辑支持多行文本 — 日志页输入框、行内编辑框及快捷创建的日志模式改为自适应高度多行输入（超出上限内部滚动）；创建与编辑统一 Excel 快捷键习惯：Enter 保存（编辑时 Ctrl/Cmd+Enter 亦可）、Alt+Enter 换行、Esc 取消，输入法组词中的 Enter 不再误触发保存；列表展示与搜索高亮保留换行；主输入框右下角实时显示行数与字数统计
- ✨ feat: 日志输入新增表情选择器 — 主输入框与快捷创建的日志模式接入应用内 EmojiPicker（常用 / 表情 / 手势 / 工作 / 符号分类 + 最近使用记忆），选中后在光标处插入并回填光标位置；表情与附件按钮一起始终相对输入框垂直居中
- ✨ feat: 悬浮窗网络 / 蓝牙采集升级为 C# WinRT 官方 API 优先、koffi 兜底 — Wi-Fi 强度改用真实 RSSI 线性换算（不再依赖 `SignalBars` 粗档，实测 RSSI=-79dBm 由虚高的 100% 修正为 42%），并按当前连接 SSID 精确匹配扫描结果避免误取邻居 AP；联网状态走 `NetworkInformation.GetInternetConnectionProfile` 的 NLM 官方口径；蓝牙设备改为 WinRT `BluetoothConnectionStatus.Connected` 的**真实已连接**态（替换原 SetupAPI「在场/已配对」口径）。`Bridge.dll` 新增 `getWifiStatus`/`getInternetStatus`/`getConnectedBluetooth` 三个 JSExport，抽 `dotnet-bridge.ts` 让网络采集与节假日 IPC 共用 .NET 单例；任一环节失败透明回退原有 koffi/Win32 路径，UI 无感知。Bridge 目标框架升到 `net10.0-windows10.0.26100.0` 并随包携带 WinRT 运行时程序集；移除无意义的 `PackAsTool` 避免引入多余的 WindowsDesktop 框架依赖

### 修复

- 🐞 fix: 修正设置页「悬浮窗大小（收起态）」刻度与滑块不对齐 — 原刻度用 `flex justify-between` 把 70/100/160% 三个标签均匀摆在 0/50/100% 位置，但滑块范围是 70~160%，100% 的真实位置是 (100-70)/(160-70)=33.3%，中间的「100%」标签偏到轨道正中、与滑块拇指差约 17%。改为刻度容器左右各内缩半个拇指宽（8px，使容器宽度等于拇指中心可达范围 [left+8,right-8]），中间标签按真实比例 (default-min)/(max-min) 绝对定位 + translateX(-50%) 居中；自包含 HTML 实测中间标签中心 155.99px vs 拇指中心 156px，偏差 0.01px（修复前 2.67px、旧布局约 68px）。typecheck/lint/format 全过
- 🐞 fix: 修复「调悬浮窗尺寸却把主窗口字体一起放大」+ 撤销误加的边框 — 根因：Electron 的 `webContents.setZoomFactor` 按 session+origin 持久化并共享，径向悬浮窗与主窗口此前共用 defaultSession 且同源（dev 同 localhost、生产同 file://），悬浮窗收起态缩放经 zoom 放大的同时把主窗口字体一起放大且被永久持久化（用户实测「改悬浮窗尺寸 → 主窗口字体变大，纯粹糊弄人」）。此前所有验证只开悬浮窗单窗口，永远复现不出该污染。修法：①径向悬浮窗改用独立 `partition: 'radial-isolated'`（悬浮窗全走 IPC、不依赖 localStorage/IndexedDB，隔离无副作用），双窗口实测确认 A 共享 session 时 setZoomFactor(1.6) 把 B 同步变 1.6（污染）、独立 partition 后 C=1.6 而 D 保持 1（隔离成功）；②主窗口加载完成后主动把 zoom 复位为 1，清掉历史版本遗留的持久化污染（用户字号走 `--app-font-size` CSS 注入，与此无关不受影响）。同时撤销上一版误加的边框：用户指出收起态中心圆「之前没有、也没要求过」那圈明显彩边——此前把全局色散边 padding 1.5→2.5px + alpha 大幅提高 + dispersion 0.9→1.0，使中心圆冒出一圈浓艳彩边；现全部回退到 HEAD 原值，并删掉展开盘 `lg-glass--expanded` 加粗色散边、rim token 0.08→0.32 / 1→1.5px、中心圆展开态 1px/55%→1.5px/75% 等未经验证的改动。typecheck/lint/audit:glass(18 处 0 违规)/format 全过

### 变更

- ✨ feat: 悬浮窗 Wi-Fi 图标位置在连接/未连接间恒定，名称行统一显示「加载 → 名称 / N/A」 — 原先只有「已连接且有 SSID」才显示「弧 + 名称」徽标，未关联 / 关闭 / 首帧加载走纯图标且垂直居中，同一枚弧在切换时上下跳约 7px。现三态共用 `WifiCenterBadge` 一套几何（弧盒、名称行位置完全相同，几何探针实测五态图标偏移均为 x=14.96 / y=10.12）：首帧 `hw === null` 显示完整灰弧 + 三点呼吸；拿到 SSID 显示本色弧 + 网络名；未关联 / 关闭 / 隐藏 SSID 显示灰弧 + `N/A`。同时修掉一个既有 bug：长 SSID 的 marquee 遮罩 `maskUnits=userSpaceOnUse` 在 Chromium 中按根坐标系取值，文字实际位于 y=28~40 而遮罩只覆盖 y=0~12，导致**所有长名称从来都没显示过**（短名 N/A 不走遮罩才可见）；改为静态居中 + 8 单位截断省略号，字号 7.5 并把名称行上移，避免压住环上五颗电源圆点。加载场景进入场景构建器单一出口，`?hwmock=1&hwload=1` 可静态核对加载态；移除已无用的 marquee CSS 与 setState-in-effect 测量逻辑，lint 警告归零

- 🐞 fix: 修正悬浮窗「Wi-Fi 未连接」图标残缺 / 糊成一团 — 初始加载（网卡还没连上的那几秒）与「未关联」原先复用 `WifiSignal bars={0}`，画的是空槽色（浅壁纸 0.42 透明度灰），几乎看不见，观感就是「图标没画完」；「关闭 / 无网卡」则用 lucide `WifiOff`（线宽 2 单位 + 4 单位淡墨衬边、路径撑满 viewBox），与四段细弧不是一套笔画，26px 槽里糊成一团墨线。现统一改为 `WifiIdle`：**完整四段圆头弧 + 与已连接态同一套几何 / 线宽 / 渲染盒**，只把颜色换成「断网灰」。斜杠方案实测否决（细斜杠 / 粗斜杠留断口 / 只切外三段弧三版，1x 渲染均变成「一根线 + 几根碎弧」，像只虫子），故关闭与未连接共用一枚图标，语义差异保留在数据层（关闭仍锁定轮播）。同时修正置灰色的**主题盲区**：原 `NET_OFFLINE_COLOR` 是硬编码深灰，深色壁纸上整枚图标等于隐形，改为跟主题走的新 token `--color-ring-idle` / `--color-ring-offline`（浅壁纸深灰、深壁纸浅灰），由 `syncRingTheme` 首帧同步

- 🐞 fix: 修正悬浮窗 SSID 名称糊成灰块 — 中心 Wi-Fi 徽标的 SSID 小字用了 `strokeWidth=2.4` 但字号只有 `8.5px`（描边宽度达字号 28%），半透明深色描边在相邻笔画间叠加，把「WUX」这类短名糊成一团灰方块（用户截图为证）。描边收到 `1.2` 只保留淡墨轮廓；12~14px 的数值/中文徽标同理从 `2.4` 收到 `1.6`（原值达字号 17~20%，字会发胖）
- 🌈 style: 悬浮窗收起态圆形放大、展开态尺寸保持不变 — 收起态可见的圆（中心玻璃圆 + 硬件状态环）此前偏小。新增共用系数 `COLLAPSED_SCALE = 1.3`（主进程 `radial-window.ts`、`RadialMenu`、`HardwareStatusRing` 三处同值），收起态整体放大 1.3 倍、展开态回 `1.0` 保持原菜单盘尺寸。放大**不使用任何祖先 transform / zoom**：实测那会让 CSS 祖先创建新的 backdrop root，中心玻璃的 `backdrop-filter` 直接失效（A/B 对照：有 transform 时玻璃变成不透明淡紫实色，背后棋盘格完全透不过来；去掉后恢复磨砂），因此改为三处各自「不破坏合成」的放大手段 —— ① 中心玻璃：直接调 `width/height`；② 硬件环：SVG 内 `<g transform>` 矢量缩放（弧线/圆点/百分比文字按新尺寸重绘，不产生合成层）；③ 中部徽标：局部 `zoom`（该子树内无玻璃，SVG 按新尺寸重新栅格化不发虚）。三处同以画布中心 (103,103) 为基点，几何探针实测：玻璃 62.4、中心图标 23.4、环形 SVG 内容同心，圆心偏移 0；主进程 `COLLAPSED_R`（窗口 `setShape` 命中区）与中心判定半径同步按系数放大，避免「看得见的圆点不中」

- 🐞 fix: 修正悬浮窗收起态弧线的硬边锯齿 — 透明窗口 + 125% 非整数 DPI 下，窗口内容合成不做多重采样，细弧线边缘会出现 1px 硬跳阶梯（真实屏幕取样实测：背景色直接跳到纯色；同一份代码在不透明窗口的无头渲染中却有 2~3px 抗锯齿过渡），放大 1.3 倍后线变粗、锯齿更显眼。改为环形 SVG **2× 超采样**：布局尺寸放大 2 倍 + `transform: scale(0.5)` 缩回，等于以双倍分辨率栅格化后降采样，实测边缘恢复中间过渡像素。只作用于该层 SVG（不含玻璃），不影响 `backdrop-filter`

- 🌈 style: 悬浮窗流光改为「hover 才流动」— 借鉴 DeepSeek 首页「背景平时静止、鼠标进入才流动、离开安静下来」的节奏：折射高光带的 `lg-flow` 动画默认 `animation-play-state: paused`，鼠标落在玻璃面上时由跟随高光的同一路 JS 写 `--lg-flow-state: running` 唤醒、离开写 `paused` 并定格在当前相位（不跳回起点，避免可见回位跳变）；Touch Bar 面板与悬停卡片补齐 `onMouseLeave`（先取消待执行 rAF 再淡出），径向菜单复用既有主进程光标轮询的盘外 / 收起淡出路径。零新增层 / 零新增 backdrop-filter / 零常驻 rAF，暂停期间 CSS 动画不推进；减少动态 / 减少透明度降级不变

- ✨ feat: 悬浮窗 Wi-Fi 中心图标加入已连接网络名称显示 — 真实连着普通 Wi-Fi 时，中心圆的网络场景由纯信号弧改为「信号弧在上 + SSID 小字在下」：SSID 经 `network` 场景从主进程 `hw.wifi.ssid` 透传，短名居中显示、长名（显示宽度 > 8 单位）走 marquee 无缝滚动（两份文字首尾相接、`getComputedTextLength` 精确量宽度做循环位移、两端渐变遮罩渐隐、CSS transform 动画避免抗锯齿降级，`prefers-reduced-motion` 下停为静态），`title` 始终保留完整名称；双层描边（RIM_INK 打底 + 角色色实心）保证浅色壁纸可读、无阴影；以太网 / 手机热点 / 未关联 / 关闭 / 断网斜杠态仍走原统一网络图标；SSID 变化不进入轮播 key，名称刷新不打断轮播与入场动画
- 🐞 fix: 修正悬浮窗 Wi-Fi 名称的居中、尺寸与颜色 — ① 静态短名原用 `textAnchor="start"` 且从 `x=size/2` 起画导致整体偏右，改为 `textAnchor="middle"` + `x=size/2` 真正水平居中（滚动长名仍用 start 以保证两份拼接）；② 未关联 / 隐藏 SSID 的纯信号弧原走 `NetworkIcon` 用 40px 全尺寸（视觉宽约 28px），已连接态却用 26px 盒（约 18px），造成「连上变小、没连变大」的尺寸跳变，抽 `WIFI_ARC_BOX=26` 让两态共用同一弧盒；③ SSID 文字原用纯青色 `WIFI_COLOR`，与蓝白渐变弧线不同色系，改为填充同款蓝白渐变（左下深蓝→右上浅蓝），图标与名称视觉统一，离线仍退化为灰保持置灰语义
- 📦 deps: 升级 9 项依赖至最新补丁 / 次版本 — electron 45.3.4→45.4.1、openai 7.59.0→7.62.0、lucide-react 1.74.0→1.77.0、node-api-dotnet 0.9.40→0.9.44、feedsmith 3.0.1→3.1.0、react-router-dom 7.18.5→7.18.6、lint-staged 17.6.1→17.6.2、`@iconify-json/lucide` 1.2.156→1.2.158、`@iconify-json/thesvg-color` 1.2.28→1.2.30；同步 package.json 版本范围与 package-lock.json。electron-context-menu / rcedit 的 latest 标签版本反而低于当前安装版，保持不变。typecheck / lint / build / format:check 全部通过
- 🌈 style: Wi-Fi 图标最终定稿为经典四段弧 + 底部圆点 — 用户连续反馈「丑 / 不协调 / 太宽 / 间距小 / 颜色不好看 / 比例不协调」后，从五段等距扇形彻底重做：形态改为工业标准的 4 段等距圆头弧 + 底部圆点（5 格信号：0 全灭 / 1 只亮圆点 / 2-5 由内到外逐段亮弧），曲率取 Lucide 官方 88.8°（半角 44.4°，弯而不圆、两端内收），端点用 `strokeLinecap="round"` 半圆头与圆润玻璃球同语言；配色由青渐变改为蓝白渐变（`#2563eb`→`#93c5fd`，与蓝牙同色系）；几何反复收敛到半径 `[2.2,5.2,8.2,11.2]` 等距步长 3.0（弧间距翻倍后的最终协调值）、全宽 28.1px 占玻璃圆 58.6%、严格居中（几何反推 `cy=17.24`/`dotCy=17.16`，实测偏差 <1px）。每轮均用 PrintWindow 逐帧截图 + 放大对比 + 类型检查验证，抽象反馈（弧度 / 比例 / 颜色）改用多方案同尺度对比图让用户定夺，避免盲改
- 🌈 style: Wi-Fi 信号弧升级为五段圆润长弧 + 严格居中 — 用户连续反馈「WiFi 弧度太丑、要和圆形一致、弧线间距大一点、整体丰满点」：把三段急弯短弧（圆心在下、半径 4.5~9.9、扫 ±42°、间距 1.5）重做为五段同心长弧，扫角 42°→48°（弧更长、弯曲更接近正圆的一段，不再急弯小气），半径 [2.8..8.8]→[3.0..12.2]、间距 1.5→2.3（相邻净空 0.2→1.0 单位，层次清晰），最外弧扫宽一度放到约 40px 后用户反馈「太宽了」，最终收敛到约 33px（半径 [2,4,6,8,10]、间距 2.0 仍比最初 1.5 宽、扫角保 48° 圆润），在 ~64px 玻璃圆里占比约一半、与蓝牙符文 20px/圆点行 23px 同量级，不撑满也不过小；线宽本体 1.5→1.83px、衬边 2.17→2.5px 与弧身相称。居中改掉旧版试出来的 `viewBox="0 -1.42 24 24"` 偏移 hack，用标准 `0 0 24 24` 并由几何反推圆心 y（弧组最高点=cy−rMax、最低点=cy−rMin×cos48°，均值=盒心 12 → cy≈19.1），水平天然对称；蓝牙符文+圆点也按组合总高整体居中。像素实测弧组中心 (128.5,128.5) 与玻璃圆中心 (129,130) 偏差仅 0.5~1.5px。信号口径同步升级为五档（≥90/75/55/30/1 → 5/4/3/2/1 格），`Bridge.cs`、`signalToBars`、共享类型 `hw-stats.ts`、场景类型 `hw-scene.ts` 全链路 0~5 格打通，实测 `signal=94%→bars=5` 五段全亮与 netsh 94% 一致。逐帧 + 整窗截图复核：五段圆润长弧层次清晰、丰满协调、水平垂直居中，与外环渐变弧/电量圆点风格统一
- 🌈 style: 径向悬浮窗中心图标重做 + 轮播切换动效升级 — 用户反馈原 Wi-Fi / 蓝牙图标「太丑、和悬浮窗不搭」：外环 CPU/内存弧是「纤细线性渐变 + 圆头端点 + 不加硬墨描边、靠饱和度跳出」，而中心图标用粗墨双层描边（3.4/4 底 + 2.2/2 面）+ 径向辉光 + 实心源点，又重又糊、与玻璃环的轻盈通透冲突。现中心图标收敛到与外环完全同一套语言：① Wi-Fi 三段弧改为细线性渐变（青 深→亮，呼应外环渐变进度弧），熄灭弧改用浅灰空槽（同外环 TRACK_COLOR 轨道色，取代原「深本色×22%透明」在深灰玻璃上融进背景的问题），信号弱时「有信号 vs 空槽」也一眼可辨；去掉辉光与源点；② 蓝牙符文改细蓝色渐变 + 极淡衬边，底部台数圆点收敛到与外环电量圆点同款；两者描边宽度收敛到 ~2.3、衬边用 RIM_COLOR 极淡暗晕而非硬墨；③ 轮播切换从 0.2s 纯淡入淡出升级为「缩小+下沉淡入 → 放大+上浮淡出」的 0.42s 过渡（`ease [0.22,1,0.36,1]`），让 3.2s 轮播切换一眼可辨。断网置灰语义不变（在线青渐变、离线纯灰）。截图逐帧 + 整窗复核：Wi-Fi 亮青弧+浅灰空槽层次分明、蓝牙渐变符文+小圆点清爽、与外环渐变弧/电量圆点风格统一，全程无粗黑边、无发糊辉光、无文字
- 🐛 fix: 修复 C# 迁移导致的 Wi-Fi 信号格数回退（一格 → 满格） — 用户反馈「为啥我的信号只有一格」：排查发现 C# Bridge 迁移时用 RSSI 线性换算 `(-79+100)×2=42%→1格`，但 Windows 任务栏 / `netsh` 报 90%（满格）——两者口径不一致（RSSI 原始 dBm 与系统信号质量并非线性关系）。旧 koffi 路径读的是原生 `wlanSignalQuality` 才对。修复：`Bridge.cs` 新增 wlanapi.dll P/Invoke（`WlanOpenHandle`/`WlanEnumInterfaces`/`WlanQueryInterface`/`WlanFreeMemory`/`WlanCloseHandle`），按已验证结构偏移（list head 8 / item 532 / state 528 / quality 576）读 `wlanSignalQuality` 作为 signal，RSSI 降为诊断字段不参与格数，wlanapi 失败才回退 RSSI 换算。⚠️ 关键常量：`wlan_intf_opcode_current_connection=7`（非 0）、`WLAN_INTERFACE_STATE_CONNECTED=1`（非 4），写错会静默回退。实测修复后 `signal=94%=netsh 94%`、`bars=3`，截图确认三段弧全亮、与任务栏一致；此前一格时三段弧两段是灰空槽、观感残缺，修复后视觉也协调。同时校准 Wi-Fi/蓝牙图标实际像素比例（见下条）
- 📐 style: 校准 Wi-Fi 与蓝牙图标的实际像素比例 — 用户反馈「WiFi 和蓝牙图标的比例不协调」：根因是两图标虽同在 40px 渲染盒内，但 Wi-Fi 用 viewBox 24（1 单位=1.667px）、蓝牙用 viewBox 40（1:1），同一数值换算到屏幕差 1.667 倍——Wi-Fi 最外弧扫宽约 30px 几乎撑满玻璃圆（蓝牙符文仅 20px）、Wi-Fi 描边 3.8px 比蓝牙 2.3px 粗 66%。修正：① 三弧半径 [4.5,9,13.5]→[4.5,7.2,9.9]，最外弧扫宽降到约 22px，与蓝牙符文/圆点行同量级；② Wi-Fi 描边按 1.667 折算（本体 2.3→1.4 单位=实际 2.3px、衬边 3→1.8 单位=实际 3px），与蓝牙符文真实像素线宽完全一致。格数/置灰/渐变语义不变。逐帧 + 整窗截图复核：两图标视觉重量平衡、线宽一致、整体协调
- 🔄 refactor: 径向悬浮窗网络图标三合一 + 断网信号置灰 + 有线无线整合 — 用户要求「Wi-Fi 信号和互联网连通合并、无网络时 Wi-Fi 信号置灰、整合有线/无线连接」：中心轮播从两项独立图标（Wi-Fi 信号弧 / 互联网地球）+ 蓝牙精简为两项（① 统一网络图标 ② 蓝牙），此前分开的信号弧与地球合并为一枚 `network` 场景——介质决定画 Wi-Fi 三段弧（无线）还是以太网口（有线，有线优先），弧点亮格数=信号强度，图标颜色=互联网连通（在线上 Wi-Fi 主色青、离线/检测中一律置灰 `NET_OFFLINE_COLOR`，即「有信号弧但灰=没网」）；`WifiSignal` 新增可选 color 参数、hotspot 仍画链环、硬件不可用画斜杠。刻意保留「已连 Wi-Fi 但无互联网」不再锁定轮播改为置灰照常轮播，只有完全无介质（斜杠）才锁定。网络图标渲染盒从 18px 放大到 40px 与蓝牙图标视觉配重一致。截图逐帧复核：真实在线=青色信号弧 ↔ 蓝牙圆点轮播，mock 断网（`hwinternet=0`）=灰色信号弧，全程无文字
- 🔄 refactor: 径向悬浮窗中部三行文字改为纯图标轮播（用户最终拍板「要轮播、不要文字、用图标代替文字」）— 中心圆从「信号 X% / 网络 在线 / 蓝牙 N 台」常显文字条改为三项图标按顺序轮播（每项停留 3.2s）：① Wi-Fi 三段信号弧（格数=强度）② 互联网地球图标（在线绿 / 离线红+斜杠 / 检测灰）③ 蓝牙图标 + 底部圆点（点数=在场台数，封顶 5 点）；全程无文字，数值信息改由图形语义表达（弧格 / 颜色 / 圆点）。网络错误级仍锁定单 Wi-Fi 图标不轮播，异常一眼可见；CPU / 内存 / 电量仍由环上双弧 + 顶部电量数字表达。截图逐帧复核三图标依次出现、无文字残留
- 📦 deps: 更新多项依赖补丁版本 — electron、lucide-react、openai、node-api-dotnet、oxlint / oxfmt、streamdown、@iconify-json/lucide / thesvg-color 升至最新补丁版，同步 package-lock.json；`.vscode/settings.json` 补充 Python 环境配置
- 🌈 style: 日志编辑日期选择改为应用内月历弹层 — 原生 `input[type=date]` 的系统弹窗替换为自绘 DatePicker：图标按钮 + portal 月历，沿用 surface 设计变量与明暗主题，支持月份切换、今天快捷选择、点击外部/Esc 关闭，并避免瀑布流卡片的裁剪与层叠问题
- 🌈 style: 日志工具栏多行输入时右侧留白增加渐变纹理背景 — 搜索与导入导出保持顶部对齐，右侧列铺一层单色蓝灰波纹 SVG，从底部自然融入控件区，不再像独立贴图；修正 `background-size: cover` 裁掉波纹下半部导致装饰几乎不可见的问题，改为拉伸铺满并提高波纹对比度；渐隐改为做进 SVG 本身（柔光底四边全透明、波纹上下淡出），去掉 CSS 单向遮罩，消除截图里装饰块的矩形硬边；深浅主题分别调整透明度，小屏不显示
- 🌈 style: 启动屏品牌 Logo 去掉白色背景底座 — `.brand-icon` 移除白色渐变背景、白色描边与内高光投影，图标直接落在启动屏渐变底色上；投影改用贴合图标轮廓的 drop-shadow，呼吸动画同步跟随，图标略微放大让视觉更聚焦，小屏样式一并适配
- ✨ feat: 径向悬浮窗中部常显网络与蓝牙的实用信息 — 此前收起态中间区域只有 Wi-Fi / 蓝牙纯图标轮播，瞄一眼往往只看到蓝牙图标、看不出任何具体状态；现网络正常时中心圆固定常显三行信息条（不再轮播闪切）：Wi-Fi 信号强度（青，0–100 百分比口径与 wlanapi `wlanSignalQuality` 一致）/ 网络连通（在线绿·离线红·检测灰，取系统级 `GetNetworkConnectivityHint`，与链路介质无关）/ 蓝牙在场台数（蓝），每行语义色圆点 + 淡墨描边双层文字保证浅色壁纸可读、无阴影；CPU / 内存 / 电量的实时量仍由环上双弧与顶部电量数字表达、信息未丢失；网络错误级（斜杠 / 无互联网）仍锁定单场景确保异常一眼可见。新增 `?hwmock=1&hwinfo=1` 自测入口

### 修复

- 🐞 fix: 修正蓝牙设备数漏报——已连接的 BLE 鼠标键盘被显示成 0 台 — 上一轮把蓝牙改成 WinRT `GetDeviceSelectorFromConnectionStatus(Connected)` 的「真实已连接」口径，实测对 RAPOO 5.0MS / M720 这类 **BLE HID 设备**恒为 `Disconnected`（WinRT 的 ConnectionStatus 反映 GATT 客户端连接，而键鼠由系统 HID 栈持有，不走 GATT），正在用的鼠标被漏掉显示 0 台；改为枚举 `BluetoothDevice.GetDeviceSelector()` + `BluetoothLEDevice.GetDeviceSelector()` 两类协议的**在场/已配对**设备（与系统蓝牙设置列表一致），排除本机无线电与系统协议栈条目。截图复核悬浮窗从「蓝牙 0 台」恢复为「蓝牙 5 台」（含 RAPOO 鼠标 / 键盘、M720、两台 iPhone）。同时把 `Microsoft.WindowsDesktop.App` 剥离改为构建后脚本 `strip-desktop-framework.cjs` 确定性执行——原 `BeforeTargets` 写法在完整重编译时被 SDK 重新注入、形同虚设，现每次编译产物都只依赖 `Microsoft.NETCore.App`
- 🐞 fix: C# 采集链路核对收尾（Wi-Fi SSID / 运行时依赖 / 日志误报）— ① Wi-Fi 信号匹配改用 WinRT `WlanConnectionProfileDetails.GetConnectedSsid()` 取真实连接 SSID，原 `ProfileName` 是用户可重命名的网络配置名，二者不一致时会匹配不到扫描结果、信号显示 0%；② `Bridge.runtimeconfig.json` 在生成阶段移除隐式注入的 `Microsoft.WindowsDesktop.App` 框架依赖（实测移除后三项采集全部正常），避免安装包用户只装普通 .NET Runtime 时 .NET Bridge 加载失败、静默退回 koffi 采集；③ `asar-dotnet-loader` / `dotnet-loader` 改用按名探测 `typeof` 判断导出方法（node-api-dotnet 的 NativeBridge 是 Proxy，`Object.keys` 恒为空导致每次启动都误报「没有方法」、`sayHello` 健康检查也从未执行），现在能正确列出 6 个可用方法并实际调用。截图端到端复核：重启后径向窗中心显示「信号 42% / 网络 在线 / 蓝牙 0 台」，与 Bridge 实测 RSSI -79dBm→42% 一致
- 🐞 fix: 悬浮窗「网络连通」行在以太网 / 无 Wi-Fi 场景误显「检测中」— 系统级联网信号 `getInternetStatus()`（取自 `GetNetworkConnectivityHint`）早已导出却从未被主进程写入 `HwStats`，悬浮窗只能从 `wifi.hasInternet` 取值，机器走以太网或没有无线网卡时 `wifi === null` 便取不到、显示未知；现给 `HwStats` 增加顶层 `internet` 字段并纳入去抖签名，场景层改为「顶层 internet 优先、wifi.hasInternet 兜底」，任何介质下都能显示真实在线/离线，旧版 IPC 无该字段时自动回退不回归。另联网核对官方定义后修正蓝牙口径注释：`DIGCF_PRESENT` 是「在场/已配对设备」而非严格「已连接」（真连接态需 WinRT `BluetoothConnectionStatus`），UI 用中性「N 台」表述不误称
- 🐞 fix: 修复径向悬浮窗中部场景始终走自测分支、新信息展示不生效 — `HardwareStatusRing` 判定是否使用 MOCK 场景时用 `new URLSearchParams(location.search)` 的返回值判空，而它即使无参数也恒为非 null 对象，导致真实运行（`/radial.html` 无查询参数）永远进入 `buildCenterScene` 自测单场景，信息徽标 / 常显三行从未真正启用，中间圆一直显示蓝牙图标；改用 `MOCK`（显式检查 `hwmock=1`）判定，真实运行终于走 `buildCarouselScenes`。用注入 mock IPC 的探针页实测确认中心渲染出「信号 87% / 网络在线 / 蓝牙 4 台」三行、旧蓝牙图标消失

- 🐞 fix: 彻底修复网络状态采集的两类偶发告警 — 以太网/互联网探测原先每 15s spawn 一次 PowerShell 跑 `Get-NetAdapter`+`Get-NetConnectionProfile`，冷启动实测 3.7–12s，负载高时超时刷「以太网/连通性探测瞬时失败」且把整段脚本打进日志；改为纯进程内 koffi FFI（`GetAdaptersAddresses` 读物理以太网口状态、`GetNetworkConnectivityHint` 读系统 NLM 连通性级别），零子进程、零探测流量，输出与旧方案一致；修正 WLAN_INTERFACE_STATE 枚举上限从错误的 5 改为真实的 7（6=discovering / 7=authenticating 曾被误判为「布局校验失败」而静默回退 netsh），并放宽空接口描述的过度校验；netsh 失败日志只保留错误码与超时标记，不再输出完整命令行。联网核对官方文档后二次加固：`GetNetworkConnectivityHint` 签名由误写的 void 改为官方 `int32` 返回码并校验 `NO_ERROR`，避免失败时读到残留字节；最低系统版本注释更正为 Win10 2004/Build 19041；连通性枚举按 nldef.h 补全（0=Unknown 1=None 2=LocalAccess 3=InternetAccess 4=Constrained 5=Hidden，上次误把 2 当受限、漏判 4/5），portal 态按旧行为归为可上网

- 🐞 fix: 修复日志输入 Alt+Enter 换行不生效及多行后工具栏错位 — Electron 下依赖浏览器默认行为不可靠，改为在光标处显式插入换行并回填光标位置（创建、行内编辑、快捷创建三处统一）；附件图标始终相对输入框垂直居中，右侧搜索与导入导出改为顶部对齐，不再随输入框增高被拉到垂直中间
- 🐞 fix: 修复日志输入框单行时字数统计与附件图标重叠 — 统计文字从右下角贴边改为向右偏移，与垂直居中的表情 / 附件按钮错开；输入框预留足够右侧内边距，文字不再被按钮与统计遮挡；统计改为纯文字，去掉背景底色
- 🐞 fix: 修复主图标缩放成非正方形导致 macOS 圆角错位 — `generate-icons.ps1` 在 `-trim` 后直接 resize 会保留显示器的宽扁比例，产出 1024×916 这类非正方形图，违反 icon 规范；改为先用 `-extent` 补正方形画布再加边距缩放，icon.png/ico/icns 各档均为标准正方形

## [0.3.12] - 2026-11-17

### 新增

- ✨ feat: 日程节假日接入 NewLife.Holiday .NET 离线库并实现多源合并 — Bridge 新增 `getChinaHolidays`（经 node-api-dotnet 调用 NewLife.Holiday 内置假期库，放假/调休映射为既有 HolidayMap），native 产物按需携带 NewLife.Core / NewLife.Holiday 程序集；`holiday.ts` 改为 timor / holiday-cn / NewLife / 内置表四源并行拉取、按优先级合并互补，每条记录标注 `source`；日历格子徽标 tooltip 与选中日期卡片显示数据来源，缓存键升级到 v2 避免旧格式污染
- ✨ feat: 报告页与周报页新增语音 TTS 播报 — 基于 Web Speech API 新增 `useTTS` hook 与 `TTSButtons` 按钮组（播报 / 暂停 / 继续 / 停止）：报告页播报 AI 报告正文（自动剥离 markdown、分句分片朗读、中英文语音自动匹配），周报页把结构化周报拼成朗读文案播报（统计概览、高光时刻、每日明细）；切换报告 / 重新生成时自动停止播报
- ✨ feat: 设置页新增「语音播报」配置 — 音色（系统语音下拉，支持自动匹配）、音量、语速、音调滑块与试听按钮；配置存 `tts_voice` / `tts_volume` / `tts_rate` / `tts_pitch`（已加入 settings 白名单），每次播报前实时读取，保存后立即生效；指定音色失效时自动回退语言匹配

- ✨ feat: 新增 Touch Bar 悬浮窗形态 — 参考 macOS Touch Bar 的常驻长条底栏（560×56，展开向上生长至 128）：系统状态常驻（时钟 / CPU / 内存 / 电池电量）、快捷开关（点击 Wi-Fi / 蓝牙图标直接切换，主进程经 wlanapi / netsh 与 PnP 命令实现）、音量 / 亮度控制（点击进系统设置、滚轮调节）、WorkPulse 功能入口与自定义程序启动
- ✨ feat: 悬浮窗支持形态切换 — 设置「悬浮窗」新增「径向菜单 / Touch Bar」切换（`widget_mode`），切换即时生效并持久化；Touch Bar 显示项可单独开关，自定义程序与径向菜单共用
- ✨ feat: 主进程新增系统快捷控制模块 — `system-controls.ts` 提供系统音量（winmm）、媒体键与音量键（user32）、显示器亮度（WMI）、Wi-Fi 开关（wlanapi `WlanSetInterface` + netsh 回退）、蓝牙开关（PnP 设备命令）能力，供 Touch Bar 与后续功能复用
- ✨ feat: Touch Bar 背景跟随设置页「窗口材质」 — 主进程在预览 / 应用材质时经 `appBus` 广播同一份 `window_material`，悬浮窗按 `data-material` 切换 CSS 预设：`none` 与主进程 `opaqueFallbackBg()` 同色不透明底、`auto`/`mica` 壁纸亮度驱动的浅蓝灰 / 深墨、`tabbed` 叠强调色 tint、`acrylic` 提高通透度并加磨砂高光（透明 frameless 窗口拿不到 DWM 材质，按项目玻璃效果规范做同口径视觉对齐）
- ✨ feat: Touch Bar 新增别针按钮支持置顶 / 非置顶切换 — `touchbar:get-pinned` / `touchbar:set-pinned` IPC 控制 `setAlwaysOnTop`，状态持久化到 `touchbar_pinned`；置顶态用强调色高亮 `Pin`，非置顶态显示 `PinOff`，并修正原先 `enforceOnTop` / `showTouchbarWindow` 无条件抬到 `screen-saver` 层级导致切换被立刻覆盖的问题
- 🌈 style: Touch Bar 展开面板的快捷入口改为按窗口宽度等分 — `flex: 1 1 0` 让所有入口按钮均匀填满整行，入口数量变化时不再固定 58px 堆叠
- ✨ feat: Touch Bar 系统项新增悬停详情卡片 — 鼠标停在 Wi-Fi / 蓝牙 / 音量 / 电池 / CPU / 内存 / 亮度 / 时钟上向上弹出卡片，展示当前连接设备与实时数值：Wi-Fi（SSID / 信号 / 互联网 / 本机 IPv4 / 有线网）、蓝牙（已连接外设名称与电量）、音量（默认输出设备 + 可拖动滑块）、电池（充电 / 供电 / 节能）、CPU 与内存（型号 / 核心数 / 已用总量）、亮度、完整日期时间；每张卡片附快捷操作（开关 Wi-Fi / 蓝牙、音量 ±10 与静音、亮度 ±10%、系统设置页、任务管理器）
- ✨ feat: 主进程新增设备详情采集 — `device-details.ts` 汇总默认音频输出设备名（winmm `waveOutGetDevCapsW`）、本机 IPv4、CPU 型号与核心数、显示器亮度（WMI 只读），亮度走「后台预取 + 30s 缓存 + 回填广播」，卡片首帧无等待；`system-controls.ts` 同步补上只读亮度与打开任务管理器能力
- ✨ feat: 悬停卡片与透明窗口协同扩窗 — 新增 `touchbar:set-popover` IPC 与共享高度常量 `TOUCHBAR_POPOVER_H`，卡片出现时主进程把窗口向上扩展、底栏屏幕位置不变；窗口隐藏 / 重载时自动复位卡片，避免残留透明区域
- ✨ feat: 全程序统一 JetBrains Maple Mono / 12px，并在设置页新增字体与字号选择 — `shared/typography.ts` 定义 7 组字体预设与字号白名单（settings 只存预设 id，主进程按白名单映射 font-family 链后再注入，避免任意 CSS 注入）；主进程 `font-preferences.ts` 经 `app.on('web-contents-created')` + `did-finish-load` 对所有窗口 `insertCSS`，覆盖主窗口 / Touch Bar / 径向菜单 / 每日摘要 / 截图浮层；切换时经 `FONT_CHANGED` 广播即时重刷（先移除旧 CSS key 再插入，不叠加），配置持久化到 `app_font_family` / `app_font_size`
- 🌈 style: Tailwind v4 `--default-font-family` 指向 `--font-sans` — 此前 `@theme` 虽写了 Maple Mono，但 preflight 的 `html` 字体取自默认变量，实际渲染仍是系统 UI；修正后源码默认值与运行时注入值口径一致
- 🌈 style: 重新设计 Touch Bar 快捷入口图标 — 6 个内置入口由彩色 emoji 改为统一 1.9 线宽的矢量线性图标（`NotebookPen` / `ListTodo` / `CalendarDays` / `Sparkles` / `ScanLine` / `Settings2`），外套 28×28 圆角底座，每个入口一个主题色（浅色底用深色 tint、深色壁纸下自动向白提亮），hover 时底座加深并轻微上浮；自定义程序保留用户设置的 emoji 但套用同一底座，未设置时用 `AppWindow` 兜底
- 🌈 style: 悬浮窗图标改为单一数据源 — 新增 `WidgetIcon.tsx`（14 个内置 key 的图标 / 主题色 / 短标签 + 程序兜底），Touch Bar 底栏系统项、展开面板快捷入口、径向菜单扇区、设置页「悬浮窗」两列全部从同一张表取图标；设置页 8 个系统项不再统一显示 ⚙️，径向菜单不再用彩色 emoji，三处风格与配色完全一致。底座按场景分三种尺寸（28 / 24 / 无底座），`memo` 掉纯展示节点避免每秒 `hw-stats` 推送时重渲染

### 变更

- 🎈 perf: 延迟加载 cl100k_base 编码器，渲染主 chunk 从 3.98MB 降至 2.71MB（-32%） — 新增 `lib/tokenizer.ts` 统一管理 Token 估算：首次调用以字符数启发式快速估算并后台动态 import 3.2MB 的 cl100k_base 编码表，加载完成后自动切换精确计数；AIChatPanel 与 ChatPage 不再静态导入编码器，编码表拆成独立 1.3MB 异步 chunk 按需加载（Token 数仅用于界面估算展示，不参与计费）
- 🦄 refactor: 消除 `INEFFECTIVE_DYNAMIC_IMPORT` 构建警告 — AIChatPanel 的动态 `import('../lib/chat-storage')` 改为复用顶部静态导入的 `recoverConfigs` / `recoverConversations`，ModelConfigPage 同理由动态改静态，避免同一模块动态 + 静态混合导入导致分包失效
- 📦 deps: 升级 npm 依赖至最新稳定版并同步 package.json 版本范围 — 经 `npm-check-updates -u` 升级 22 个直接依赖（12 patch + 10 minor，无 major 破坏性变更）并重写版本范围后 `npm install`：electron 45.2.3→45.3.2、vite 8.3.5→8.3.8、`@vitejs/plugin-react` 6.2.0→6.3.0、better-sqlite3 13.0.3→13.2.0、koffi 3.3.6→3.3.8、openai 7.47.0→7.57.0、motion 14.9.0→14.14.0、lucide-react 1.66.0→1.73.0、zustand 5.0.16→5.1.0、mermaid 12.2.0→12.3.0、oxlint 1.90.0→1.93.0、javascript-obfuscator 5.9.1→5.10.1、lint-staged 17.6.0→17.6.1、`@iconify-json/lucide` 1.2.150→1.2.155、`@iconify-json/thesvg-color` 1.2.23→1.2.27、`@iconify-json/logos` 1.2.18→1.2.20、tailwindcss 与 `@tailwindcss/vite` 4.3.3→4.3.5、dotenv 18.0.9→18.0.10、feedparser 2.6.0→2.6.1、gpt-tokenizer 4.1.0→4.1.2、lunar-typescript 1.8.6→1.8.7；oxfmt 0.77.0→0.78.0 越过 `^0.77.0` 单独调整范围。npm 新版 `install-scripts` 拦截的原生模块脚本（extract-file-icon / onnxruntime-node / protobufjs）已放行（allowScripts 按包名批准、不锁版本）并 `npm rebuild` 完成。`typecheck` / `lint` / `build` / `format:check` 全部通过

### 修复

- 🐞 fix: 修复主程序图标在高分屏下模糊发虚 — `generate-icons.ps1` 的 `-density 1200` 原置于 SVG 输入文件之后而不生效，导致矢量图先按默认 72DPI 栅格化为 256×256 再被放大到 1024，边缘产生插值光晕；同时 ICO 打包把多张已缩放 PNG 一起喂给 `icon:auto-resize` 导致选错源图二次插值。改为 density 前置让矢量先高密度栅格化再降采样，并统一以单张 1024 高清源图配合明确尺寸列表打包 ICO；重生成 icon.ico / icon.png，256/128 等关键帧与 1024 源图边缘恢复锐利
- 🗑️ remove: 清理未使用的遗留托盘图标 — 删除 9 个无代码引用的旧版图标文件（`tray-icon-16/32/48/64/128/512.png`、`tray-icon-win.png`、`tray-icon-macTemplate.png` 及其 @2x）以及会覆盖新版 base 图标的过时生成脚本 `build/gen-tray-icons.js`（旧四色方块设计）；`generate-icons.ps1` 同步移除对应生成段落与注释，`DESIGN.md` 更新为当前三色柱状 + @Nx 方案
- 🐞 fix: 修复系统托盘图标高分屏模糊且被压扁变形 — 托盘源图是横向三色柱状、包围盒非正方形，旧脚本直接 `-resize NxN` 把圆形拉成椭圆；`tray.ts` 又把 512×466 源图 `resize` 成 18×18 小位图，在 150%/200% DPI 托盘上被系统放大而发虚。改为先渲染正方形母图再等比降采样，产出 base 16×16 + @1.25x/@1.33x/@1.4x/@1.5x/@1.8x/@2x/@2.5x/@3x 共 9 档原生尺寸；托盘代码去掉 `resize` 与写死的 `scaleFactor: 2`，改由 `nativeImage.createFromPath` 按每块屏幕 DPI 自动选图、全程不重采样，`setTemplateImage` 仅保留 macOS；托盘右键菜单图标同样去掉 `resize`（否则会把同名 @2x representation 重采样掉）；打包配置同步带上全部 @Nx 变体
- 🐞 fix: 修复 Touch Bar 悬浮窗空白不显示 — preload 直接把 `ipcRenderer.invoke` 的原始 `IpcResult`（`{ ok, data }`）交给渲染层，组件当数组用触发 `items.filter is not a function` 并中断整棵 React 树；`preload/touchbar.ts` 全部 IPC 调用统一经 `invoke()` 解出 `.data`，与 `window.api` 行为对齐
- 🐞 fix: 修复 Touch Bar 读取电池失败 — `navigator.getBattery` 被解构后单独调用丢失 `this`，报 `Illegal invocation`；改为挂 `navigator` 上调用，并补 `catch` 兜底与监听解绑
- 🐞 fix: 修复媒体键与静音按键无效 — `system-controls.ts` 的 `keybd_event` 签名使用 koffi 不支持的 `byte` 类型，签名解析失败导致 `sendVirtualKey` 全程空转；改为 `uint8`/`uint32` 后可正常发送 `VK_MEDIA_*` 与 `VK_VOLUME_MUTE`
- 🐞 fix: 修复 Touch Bar 圆角呈阶梯、边缘发虚 — 主进程原用每行 1px 的矩形条带拼圆角 `setShape`，Windows 逐条合成出锯齿与灰色羽化边，外阴影又被窗口区域裁断形成一圈灰晕；改为完整矩形窗口 + CSS `border-radius`/`overflow:hidden` 抗锯齿，去掉外阴影与透明窗上的 `backdrop-filter`，改用 1px 内描边 + 顶部高光收边
- 🌈 style: Touch Bar 背景对齐主窗体 mica — 玻璃底改为壁纸亮度驱动的浅蓝灰 / 深墨插值，壁纸亮度采集失败时不再取 0.5（会混成中灰）而跟随系统主题；底栏与应用按钮补淡描边，保证浅底上的层次
- 🐞 fix: 修复 Touch Bar 展开 / 悬停卡片时位置记忆被写偏 — 窗口向上扩高后 `savePosition()` 直接存 `bounds.y`，下次启动会把底栏放到偏上的位置；改为换算并保存「底栏顶边」的 y，与创建窗口时的坐标口径一致
- 🐞 fix: 修复设置页「窗口材质 → 应用」按钮点击无反应 — 主进程 `set-window-material` 返回 `ok(undefined)`，preload unwrap 后为 `undefined`，而设置页按 `res?.success` 判定成功，导致材质其实已落盘生效但页面不更新选中态、不结束预览态、不弹提示；主进程改为返回 `ok({ success: true })`，设置页改为以 Promise 是否 resolve 判定成功（失败由 preload 直接 throw）并补错误提示
- 🐞 fix: 修复 Touch Bar 数值位数变化导致整条底栏左右抖动 — CPU / 内存 / 电池 / 音量的百分比此前是自由宽度文本，`9%` ↔ `100%` 会改变按钮宽度并挤压 spacer，右侧别针 / 展开按钮跟着位移；新增 `.tb-num` 定宽槽（`min-width: 4ch` + `tabular-nums` + 右对齐）、时钟 `5ch`、图标槽 `flex: 0 0 auto`，亮度 busy 由插入 `…` 字符改为图标旋转，卡片数值徽标同步定宽
- 🌈 style: Touch Bar 按主流同心圆角（concentric radius）重做内边距 — 依 Apple HIG / SwiftUI `ConcentricRectangle` 的「内圆角 = 外圆角 − d」，d 是内容到外框四边的**同一个**距离。最终口径：外圆角 20px（主面板与悬停卡片统一）、四边留白 10px、内部控件 10px；行高 56 / 72，控件高 = 行高 − 2×10（36 / 52）
- 🐞 fix: 修复「窗体圆角与内部内容圆角不协调」 — 旧版水平留白 18px、垂直留白 9px 却统一套 9px 内圆角，左右两条弧线与外框不同心；且卡片用 16px 外圆角、主面板 18px，两张玻璃面圆角层级不一致。现改为四边等距 10px + 主面板 / 卡片共用 20px 外圆角 + 同一组内部控件圆角 token，每层弧线严格平行，底栏与展开行左右留白也对齐
- 🐞 fix: 修复快捷入口图标被裁掉上半截 — 展开行仅 54px、按钮 36px，却要塞进 18px 彩色 emoji（`line-height: 1` 下字形实际更高）与 10px 标签，flex 列把图标挤到溢出、上下被切；展开行加高到 72px（按钮 52px），图标换成固定 28×28 底座且 `flex: 0 0 auto`、底座不设 `overflow: hidden`，标签 12px/15px 行高，内容 46px 仍有 6px 呼吸空间
- 🐞 fix: Touch Bar 几何改为单一数据源 — `shared/touchbar.ts` 新增 `TOUCHBAR_W` / `TOUCHBAR_BAR_H` / `TOUCHBAR_PANEL_H` / `TOUCHBAR_EXPANDED_H`，主进程 bounds 与渲染层 root 高度共用；行高再以 CSS 变量 `--tb-bar-h` / `--tb-panel-h` 注入，控件高度由 CSS `calc()` 反算，改高度不必再同步四处硬编码。展开态窗口高度 110 → 128，卡片叠加时 128 → 324
- 🐞 fix: 移除 Touch Bar 上残留的原生 `title` 提示（别针 / 展开 / 快捷入口） — 悬浮窗是 `focusable: false` 的透明窗，原生 tooltip 会以系统白框浮在窗口外、破坏观感；改为 `aria-label` 保留无障碍语义
- ⚡ perf: Touch Bar 悬停详情卡片全面防抖节流 — 旧实现 `mouseenter` 立即弹卡片，鼠标扫过 8 个系统项会连续触发扩窗 IPC → 主进程反复 `setBounds` → `move` 事件 → 写位置记忆，透明窗口持续重合成导致明显卡顿。现在：① 只有首次展开发一次 `setPopover(true)`，图标间切换走 90ms 短防抖且只换内容、不重复扩窗；② `key/left/arrow` 合并成一个 state，一次 hover 只触发一次重渲染；③ 事件回调引用稳定 + `WidgetIcon` memo，配合每秒 `hw-stats` 不再重绑 8 个闭包；④ 主进程按「请求的几何」去重，同一状态只下发一次 `setBounds`；⑤ 窗口隐藏 / 组件卸载时清理全部定时器
- 🐞 fix: 回退「悬停 2 秒再显示」并修复卡片显示后自动关闭 — 2 秒计时与透明窗扩高重排相撞，Chromium 重新做鼠标命中测试时会误派一次 `mouseleave`，鼠标仍停在图标上却触发关闭宽限，卡片弹出后自己收起。改为移入即显示；关闭只由「离开整个 root」触发，并在短宽限后连续 3 次复核浏览器自己维护的 `:hover` 真实状态（淡出结束前再复核一次），过滤瞬时假离开；鼠标折返可直接取消淡出
- 🌈 style: 悬停卡片加入过渡动画 — 进场 0.22s 淡入 + 上滑 8px + 轻微缩放（`cubic-bezier(0.16,1,0.3,1)`），离场 0.16s 淡出；图标间切换时内容区按 `key` 淡入、箭头位置 0.2s 平滑跟随；淡出期间卡片保持挂载与扩窗高度，动画结束才卸载并收窗；`prefers-reduced-motion` 下自动跳过动画等待
- 🐞 fix: 修复 AI 模型配置保存后页面崩溃（`Cannot read properties of null (reading 'provider')`） — 新增模型保存后 `saveChat`/`saveEmbed` 只清空 `editing` 未复位 `chatIsNew`/`embedIsNew`，弹窗条件 `(editingChat || chatIsNew)` 仍成立，表单经非空断言拿到 null 读取 `provider` 崩溃；保存时同步复位新增标记，弹窗改为仅在 `editing` 非空时挂载，`onChange` 类型收紧为不可传 null
- 🐞 fix: 消除 `console-message` 弃用警告 — Touch Bar 悬浮窗的控制台转发改用 Electron 新版 `Event<WebContentsConsoleMessageEventParams>` 事件对象签名（`level` 为字符串枚举、行号字段 `lineNumber`），不再使用已弃用的位置参数，dev / build 启动时不再打印 `(electron) 'console-message' arguments are deprecated`
- 🔒 security: 加固 `read-model-file` IPC 与 `appmodel` 协议路径穿越 — 新增 `isPathInside()` 用 `path.relative` 判定目标是否落在根目录内（避免 `startsWith` 前缀绕过），`ReadModelFileSchema.fileName` 拒绝绝对路径与 `..` 段；模型文件读取与协议处理统一经守卫，防止越权读取任意本地文件
- 🔒 security: 收窄 `dotnet:invoke` 方法调用面 — `DotnetInvokeSchema.method` 从任意字符串改为 z.enum 白名单（仅 Bridge.cs 暴露的 6 个方法），主进程再加 `DOTNET_ALLOWED_METHODS` 二次校验，禁止渲染进程枚举/调用 NativeBridge 上的任意方法
- 🐞 fix: 解除 `.env` 的 git 跟踪（`git rm --cached`） — 该文件含 BARK_KEY 等本地密钥，虽已在 `.gitignore` 中但自 init 起被跟踪，一旦填入真实密钥即会入库；现从索引移除并保留工作区文件，杜绝误提交
- 🌈 style: 消除全部 8 个 React lint 告警 — SettingsPage 的两处 ref 同步移入 effect、`persistFont` 补全 `toast` 依赖；screenshot-overlay 与 WorkLogPage 的 4 处渲染期读写 ref / effect 内 setState 属刻意的跨系统同步，加带理由的行级抑制注释；`oxlint` 现为 0 warning / 0 error
- 🐞 fix: 修复一键发布脚本在 `.env` 解除 git 跟踪后中断 — `release.ts` 发布时不再 `git add .env`（该文件含本地密钥已从索引移除并被 `.gitignore` 忽略，继续暂存会使 `git add` 以退出码 1 中断整个发布流程），仅保留同步本地版本号

### 移除

- 🗑️ remove: 移除整个 Touch Bar 媒体控制组 — 删除底栏上一曲 / 下一曲按钮、`media` 显示项与 `touchbar:media` IPC、`VK_MEDIA_*` 常量；旧配置中残留的 `media` 项在读取与保存时自动过滤，设置页不再显示该开关

## [0.3.11] - 2026-11-10

### 新增

- ✨ feat: 悬浮窗适配桌面壁纸明暗 — 主进程新增 `wallpaper-luma.ts`：经 user32 `SystemParametersInfoW` 读取壁纸路径，`nativeImage` 缩至 8×8 计算 Rec.709 平均亮度；`HwStats` 新增 `wallpaperLuma` 字段，主题判定从「系统应用模式」改为「壁纸亮度优先」（亮度 <0.5 判深色，读取失败回退系统主题），浅色壁纸 + 深色系统等错配场景不再对比度翻车
- ✨ feat: 悬浮窗中部状态轮播 — 中心槽位从单一优先链图标升级为轮播：网络（Wi-Fi / 以太网 / 热点 / 蓝牙）→ CPU → 内存 → 电量百分比，每 3.2s 切换；网络错误级（断网 / 无互联网）时锁定网络图标不轮播，恢复后自动继续
- ✨ feat: 玻璃底色随壁纸亮度动态混合 — `RadialTheme.css` 用 `color-mix()` 按 `--wallpaper-luma` 在浅色 / 深色玻璃底之间平滑过渡，收起中心圆与展开玻璃盘始终贴合壁纸明暗
- ✨ feat: 窗口材质新增 Auto（跟随系统）并接入强调色 tint — `WindowMaterial` 扩展 `'auto'`，Win11 22H2+ 由 DWM 自适应窗口类型；`applyAccentColor()` 经 mica-electron DWM 边框色 + 原生 `setAccentColor` 把设置页强调色同步到窗口边框/材质，切换即时生效；macOS 主窗口启用 `vibrancy: 'under-window'` 系统级毛玻璃
- ✨ feat: 引入 mica-electron 实现 Win10 真 Acrylic — win32 主窗口改用 `MicaBrowserWindow`（Node-API addon，预编译 x64/ia32/arm64，`asarUnpack` 解包），Win10 经 `SetWindowCompositionAttribute` 提供真 Acrylic，Win11 继续走原生 `backgroundMaterial`
- ✨ feat: 悬浮窗材质统一到强调色体系 — `HwStats` 新增 `accent` 字段随硬件推送下发，`RadialTheme.css` 新增 `--color-radial-accent` token；展开态中心关闭按钮背景从近实色改为「浅色玻璃 + 强调色 tint」，描边与外辉光同步强调色，与主窗口材质 accent 对齐

### 变更

- 🌈 style: 悬浮窗玻璃进一步通透 — 玻璃盘底色与 rim 整体压淡（rim 0.10→0.08、扇区常态染色 0.10/0.06→0.08/0.04、悬停 0.18→0.16），中心玻璃渐变压淡（0.6/0.4/0.35→0.5/0.3/0.25）且描边 0.28→0.22，深色档同比例减淡，壁纸透出更多
- 📦 deps: 全量升级 npm 依赖至最新稳定版 — electron 45、vite 8、typescript 7、openai 7、three 0.187、motion 14.9、lucide-react 1.66、koffi 3.3、oxlint 1.90 等（`npm-check-updates -u` 后 `npm install`）
- 📦 deps: 增量升级 npm 依赖至 semver 范围内最新版 — electron 45.2.3、vite 8.3.6、openai 7.53、motion 14.10.1、zustand 5.1、mermaid 12.3、oxlint 1.92 等 20 个包；oxfmt 0.75→0.77 并同步格式化 splash.html 与 daily-summary.html
- 🔧 build: 关闭混淆器广告注入 — `electron.vite.config.ts` 的 javascript-obfuscator 插件新增 `advertisement: false`，构建产物不再注入广告
- 📃 docs: 新增液态玻璃整体风格接入技术规范 — `docs/SPECS/liquid-glass-style-adoption.md`：不做全屏接管与 DOM→纹理折射，按 L0 系统材质 / L1 CSS 增强 / L2 导航层覆盖 / L3 演示页锁定四层路由，附硬约束 C1-C10、分阶段实施、性能门控与风险登记
- 📃 docs: 新增 Electron 毛玻璃与液体玻璃集成调研报告 — `docs/SPECS/electron-glass-effects-research.md`：基于 Electron 45 本地权威类型声明与 GitHub API 生态核验，确认原生 `backgroundMaterial`（含新增 `'auto'` 值）与 `setAccentColor` 为最轻量通道，第三方库已基本死亡（唯一活跃 mica-electron 不引入），并给出 macOS vibrancy 与 Win10 降级的增量建议

## [0.3.10] - 2026-10-20

### 修复

- 🐞 fix: 展开动画盘沿先于内容出现 — rim 描边原挂在玻璃盘上（0.2s 淡入即以完整 198px 直径出现），而扇区内容是 scale 0.55→1 的 spring（~0.6s）揭示，视觉「先一圈空框、内容再填入」；把 rim 拆成纯 1px 描边层挂进 radial-content 缩放缓存，与扇区共用同一 spring 变换（从 55% 直径同步长大，无 blur、不触玻璃预算），玻璃盘 backdrop 层保持独立 opacity 淡入不被卷进缩放

### 变更

- 🌈 style: 展开态菜单进一步提通透 — 玻璃盘底色浅色 0.50→0.40、深色 0.46→0.40，多透一层壁纸仍保磨砂感；盘沿 rim 浅色墨染 0.18→0.10、深色白染 0.16→0.10，收成「隐约一圈」（blur 12px + saturate 150% 保持不动：与中心按钮同规格，emoji 色感和玻璃家族一致）；浅色下扇区墨 0.10/0.06 染色与 lucide 深灰描边、深色下白微染 + 状态色读数可读性均复核无碍

- 🌈 style: 径向菜单浅色变体对比度优化 — 浅色壁纸下「白上白」元素不可见，改为与 .hw-dark 对称的「浅底 + 墨染」逻辑：玻璃盘底色提浓（0.42→0.50 白）保留透亮感，盘沿/扇区染色（常态 0.10/0.06、悬停 0.18）/中心按钮描边（0.28）从白色系全部换成墨色系 rgb(18 22 32)，状态环轨道改中性灰 rgb(100 109 124 / 0.42)、未知态圆点改墨色 0.35，tooltip 描边加深到 0.18；状态色与 .hw-dark 整段不动

### 修复

- 🐞 fix: 径向菜单展开中段停顿 — 根因是 clip-path circle() 揭示动画非合成器动画：framer-motion 逐帧 JS 写样式导致被裁内容（渐变扇区+图标+tooltip）按半径平方增长的面积每帧重栅格化，动画中段超出帧预算出现「展开一半停一下再续」；改为 wrapper 上 transform: scale(0.55→1)+opacity 合成层揭示（transformOrigin 圆心，扇区/hover/tooltip/玻璃盘观感不变），移除 clip 容器后收起态扇区命中显式关闭；setState 短路窗口改为揭示动画 onAnimationComplete 提前解除（900ms 兜底防泄漏），状态环数据窗口同步放宽到 900ms

- 🐞 fix: 径向菜单展开动画掉帧 — 玻璃盘 opacity 动画拆成两层（外层纯 opacity 合成层 + 内层静态 backdrop-filter，Chromium 不再每帧重采样滤镜链）；展开/收起 ±400ms 动画窗口内挂起 30ms 光标轮询 hover 与 1s 硬件/电量推送的 setState（防止整张状态环 SVG 重建打断弹簧动画），窗口外照常更新
- 🐞 fix: 展开态 ✕ 关闭图标恢复显示 — 中心字形单开关（`SHOW_CENTER_GLYPH`）拆成两枚：收起态 logo 保持隐藏（`SHOW_CENTER_LOGO = false`），展开态 ✕ 恢复显示（`SHOW_CLOSE_GLYPH = true`），否则菜单无关闭入口

### 新增

- ✨ feat: 悬浮窗径向菜单展开态磨砂玻璃底 — 新增共享玻璃盘（`blur(12px) saturate(150%)`，仅 1 处声明）托底全部扇区与间隙，扇区改为半透明染色（`--color-radial-seg-top/bottom` 0.96/0.92 → 0.38/0.26）实现通透质感，附 1px `--color-radial-glass-rim` 描边；`.hw-dark` 暗色底变体（深底磨砂 + 白色微染）随硬件主题推送落地
- ✨ feat: dev 模式下工作日志向量化改用本地模型生成（Xenova/bge-small-zh-v1.5），无需配置远程 Embedding API，不消耗额度；向量来源 key 变化时自动清空并重建索引，防止不同模型向量混存
- ✨ feat: 主窗口材质新增「无（不透明）」降级项，默认值按 Windows 版本判定（Win11 22H2+ 用 Mica，其余用 Tabbed），新增 `src/main/window-material.ts` 统一材质读取与应用链路，作为 GPU 合成异常时的兜底
- ✨ feat: 新增玻璃预算门控审计 `npm run audit:glass`（`scripts/audit-glass-budget.mjs`）— 静态扫描全部 backdrop-filter，按 C3（单帧读取 ≤3,000,000 设备像素@DPR2）、C5（每表面 1 处 blur、radius ≤24px）判定，违规非 0 退出，防止玻璃性能预算回归
- ✨ feat: 设置页窗口材质切换支持实时预览 — 新增 `preview-window-material` IPC（只应用不落盘），点击即时预览、「应用」才保存、「取消」或离开页面自动恢复，预览中/已保存角标区分
- ✨ feat: 悬浮窗顶部电源状态槽 — 放电时闪电图标改为电量百分比数字（<20% 黄、<10% 红），充电/接电显示静态插头图标（充电绿），移除呼吸闪烁；新增 `hw-colors.ts` 电池颜色 role 状态机（临界红/预警黄/充电绿/未知琥珀/常规绿），底部圆点、顶部数字、悬停读数条统一着色，未点亮圆点降为 22% 透明度
- ✨ feat: 悬浮窗中心新增 Wi-Fi/蓝牙状态图标 — 按 status-trio 优先链渲染（网络错误抢占 > 蓝牙外设 > Wi-Fi 信号格数），自绘三段同心弧信号图标按格数点亮、0.28s 渐隐过渡；新增 `hw-scene.ts` 场景构建器分离判定与渲染；新增 `--color-bluetooth`、`--color-ring-wifi` 颜色 token
- ✨ feat: 主进程新增 Wi-Fi/蓝牙状态采集 — `network-status.ts`：Wi-Fi 经 netsh 双语+GBK/UTF-8 投票解码解析（2s 缓存），蓝牙经 koffi 进程内 SetupAPI 枚举外设（8s 缓存，含电量读取与本机适配器过滤），并入 `hw-stats` 去抖推送（`HwStats.wifi`/`HwStats.bluetooth` 字段）；悬停读数条新增 Wi-Fi（SSID·信号%）与蓝牙（设备名·电量）条目
- ✨ feat: 悬浮窗新增有线以太网与无互联网状态显示 — 主进程合并一次 PowerShell（`Get-NetAdapter` + `Get-NetConnectionProfile`，15s 缓存、三态保留、GBK/UTF-8 双投票解码）产出 `HwStats.ethernet` 与 `WifiStatus.hasInternet`；中心优先链重排为 斜杠 > 无互联网（琥珀感叹号叠加）> 以太网 > 蓝牙 > Wi-Fi 格数，Wi-Fi 未关联不再抢占蓝牙
- ✨ feat: 悬浮窗 Wi-Fi 信号改 WlanAPI 真 RSSI — koffi 进程内调 wlanapi.dll（`WlanQueryInterface` opcode 7）直读连接态/SSID/信号质量，消灭 netsh spawn；失败静默回退 netsh，回退路径信号格阈值同步收紧为 80/50；Wi-Fi 轮询 2s→3s
- ✨ feat: 悬浮窗支持系统节能模式与暗色主题 — 主进程经 koffi 调 `GetSystemPowerStatus` 读节能模式（`HwStats.powerSaving`，节能中电量角色转黄）、读 `nativeTheme` 下发 `HwStats.theme`；渲染根元素按主题挂 `.hw-dark`（仅 dim 加暗，状态色不变）
- ✨ feat: 悬浮窗顶部电源槽充电/接电图标拆分 — 充电中显示 Zap 闪电（静态）、接电未充显示 Plug 插头，放电显示百分比；三位数电量字号自适应锁宽防溢出；SSID 命中热点关键词（iPhone/AndroidAP/华为等）时 Wi-Fi 图标换链环
- ✨ feat: 悬浮窗状态环新增 6 个 mock 调试参数 — `hwinternet=0`、`hweth=1`、`hwcharge=1`、`hwplug=1`、`hwsaver=1`、`hwtheme=dark`，配合既有 `hwmock=1` 可离线复现全部状态组合

### 修复

- 🐞 fix: Wi-Fi 采集偶发置空闪断 — netsh 冷启动被杀软拖慢超 2s 超时被杀后无输出，瞬时失败被误判为「无无线网卡」导致中心 Wi-Fi 图标闪断；超时 2s→4s，瞬时失败保留上次有效值（连续 3 次才置空），日志区分瞬时失败与确无接口
- 🐞 fix: 消除 CompositorAnimationObserver 长时间活跃告警 — 点击原生标题栏关闭按钮后主窗口立即 `hide()`，WinCaptionButton 的 ink-drop 动画被暂停而非取消，观察器持续 active 数十分钟并报 ERROR 日志；`close` 处理改为延迟 300ms 再隐藏，让动画播完
- 🐞 fix: 满电充电状态查询超时失效 — 部分机器上 powershell.exe 冷启动被杀软拖到 5.8s+，WMI 轮询必超 4s 超时被杀，充电状态恒为未知并回退「插电」导致闪电满电仍闪烁；改用系统自带 cscript+VBScript 查询（冷启动 ~2.2s / 热 ~1s），超时放宽至 10s
- 🐞 fix: 充电状态采集改用 koffi 进程内调用 — 删除 cscript/VBScript 轮询方案，不再每 5s spawn 进程、不再向 %TEMP% 写 .vbs 脚本，消除杀软误报面；改为经 koffi 进程内 FFI 调用 powrprof.dll 的 `CallNtPowerInformation(SystemBatteryState)`（与 WMI 同源，可区分满电断充），新增 `src/main/battery.ts`；轮询间隔 5s→1s，插拔/满电断充反馈从最长 5s 滞后降到 1s
- 🐞 fix: 满电插电仍显示充电闪烁 — Windows 上 Chromium 的 `navigator.getBattery().charging` 只是「插电」别名，无法区分满电断充；主进程改为每 5s 轮询 WMI `BatteryStatus`（root\wmi）取真实充电状态并入 `hw-stats` 推送（`HwStats.charging`），闪电呼吸闪烁仅在真实充电中生效，满电插电保持静态显示
- 🐞 fix: 日报浮层玻璃链归一 — `daily-summary.tsx` 主卡片 `blur(24px)` 达 C5 上限，统一为 `blur(12px) saturate(150%)`，预算内余量更足
- 🐞 fix: 径向菜单中心圆玻璃超预算 — `blur(32px) saturate(180%)` 三元声明估算 5.01M 设备像素超 3M 预算且单声明 2 处 blur、radius 32>24，统一为 `blur(12px) saturate(150%)`
- 🐞 fix: 主内容布局标题栏遮挡 L0 系统材质 — `Layout.tsx` 不透明包裹层改 `titlebar-glass` 透明让位，保留单处 blur(12px)+fresnel 作对比度守卫
- 🐞 fix: 液态玻璃演示滚动无效 — 图片内容接入 `Scroll` 并新增滚动驱动的错峰缩放动画
- 🐞 fix: 液态玻璃指针跟踪失效 — ScrollControls 滚动层遮挡 canvas，改用 window `pointermove` + `getBoundingClientRect` 计算 NDC
- 🐞 fix: 液态玻璃折射视差丢失 — FBO 离屏渲染从正交相机改用主透视相机，玻璃位置改为按 z=15 深度视口换算，移除硬编码坐标

### 变更

- 🌈 style: 充电闪电电池供电下常显 — 未插电时闪电图标不再隐藏，改为仅保留淡墨轮廓、不填充颜色；插电（含 mains）保持充电绿填充，充电中呼吸闪烁不变
- 🌈 style: 充电闪电闪烁条件收紧 — 悬浮窗充电闪电的呼吸闪烁仅在插着电源且正在充电（`battery.charging`）时生效；接通电源但未充电（如满电插电、台式机 mains）时闪电仍显示但保持静态，不再闪烁
- 🦄 refactor: 液态玻璃渲染管线对齐参考实现 — 材质改三层合并（基础预设/模式覆盖/props），关闭 `temporalDistortion` 与 `backside` 消除玻璃持续蠕动并降低采样开销，跟随阻尼 0.4→0.15 增强液态惯性，背景内容 z 轴拉深制造折射纵深
- 🦄 refactor: 液态玻璃 GLB 按需加载 — 模块顶层 preload 三个模型，运行时只加载当前模式；页面切换模式不再经 `key` 销毁重建 Canvas
- 🌈 style: 液态玻璃演示图本地化 — 5 张 Unsplash 远程图下载至 `public/assets/demo/`，离线可用避免黑图；新增 WorkPulse 3D 大标题与 bar 模式导航文字（响应式字号/间距，导航文案走 i18n）
- 🌈 style: 电池圆点去呼吸动画 — 电量圆点改为静态色（正常绿 / 低电红 / 充电绿），移除充电呼吸与低电脉冲效果及对应的 `hw-charge-glow` 样式
- 🌈 style: 充电闪电与双弧间距加大 — 顶部顶隙 20°→40°（CPU/内存弧扫角 127°→119°，方向与镜像对称不变），闪电与两弧端常态净空 ≈4.2px、告警加宽时 ≈3.3px，不再贴弧
- 🌈 style: 移除悬浮窗收起态悬停读数条 — 删除 pill 渲染、hover 命中判定、未悬停项暗淡效果及主进程 setShape 并入读数条矩形的联动，收起态悬停不再有任何视觉反应
- 🌈 style: 中部 Wi-Fi/蓝牙图标放大 — 边长 12→18px，WifiSignal viewBox 校正放大后的偏心，与双弧、顶部状态槽、底部圆点配重保持平衡
- 🌈 style: 暂隐径向菜单中心按钮图标 — `SHOW_CENTER_GLYPH` 置 false，收起态 logo 与展开态关闭字形均不渲染（代码保留，改回 true 即恢复），中心按钮点击/拖拽行为不变
- 🌈 style: 底部电量圆点间距加大 — 圆心角步进 12°→15°，相邻圆心距 5.8→7.74px，5 点总跨度 34.95px 仍在可见弦宽内，与两端弧净空不相交
- 🐞 fix: 悬停读数条被裁剪 — 悬停带内由主进程把读数条矩形并入 setShape 区域（`buildCircleRects` + `PILL_RECT` 兜底圆形条带裁角），并从贴底改为垂直居中显示（圆中线弦宽最大，76 宽窄条天然放得下）
- 📦 deps: 升级 17 个依赖至最新 — electron 44.7.2、electron-vite 6.0.0 正式版（原 beta.8）、react/react-dom 19.3.1、openai 7.34.0、zod 4.6.7、oxlint 1.88.0、oxfmt 0.73.0、lucide-react 1.57.0、mermaid 12.2.0、motion 14.2.0 等；oxfmt 0.73 新格式规则重排 5 个源文件（仅格式，无逻辑改动）
- 📦 deps: 更新 12 个依赖至 semver 范围内最新 — electron 44.9.0、openai 7.39.0、lucide-react 1.59.0、motion 14.3.0、gpt-tokenizer 4.1.0、@reactuses/core 6.6.0、node-api-dotnet 0.9.28、@commitlint/* 21.2.4、@iconify-json/* 等

### 变更（液态玻璃整体风格接入 · 分层路由）

- 🦄 refactor: 玻璃工具类 fresnel 边环统一 — `.stat-card`/`.surface-card`/`.surface-sidebar`/`.surface-elevated`/`.surface-input` 全部补齐顶部 `inset 0 1px 0 rgba(255,255,255,0.25)` + 底部 `inset 0 -1px 0 rgba(255,255,255,0.06)` 折射边缘，暗色被削弱的高光一并补回
- 🦄 refactor: backdrop-filter 链归一（C4/C5）— 全部 4 处统一为 `blur(12px) saturate(150%)`，每表面仅 1 处 blur、radius 12≤24、链长 2 个函数，`.surface-elevated` 保持 0 处 backdrop-filter 不新增
- 🐞 fix: 移除玻璃嵌套（C2）— 删除 `.surface-card button` 的 `blur(8px)` 叠层，按钮沿用父级玻璃，消除玻璃上叠玻璃与多余一趟 blur pass
- 🐞 fix: 暗色对比度补强 — `.dark` 下 surface token alpha 0.55/0.6/0.5 提至 0.85/0.8/0.82，`--glass-border` 0.12→0.18，三档文字最坏背景对比度全部 ≥3:1
- 🦄 refactor: 主窗口背景让位 L0 系统材质 — `body`（含 `.dark`）背景 `var(--color-surface-inset)` 改 `transparent`，标题栏 `bg-chrome-bg/70` 改透明+边框，DWM 材质（Mica/Acrylic）可直达可见区
- 🦄 refactor: 导航层接入 L2 液态玻璃覆盖层 — 侧栏与命令面板复用 `LiquidGlassSurface`，新增 `frameloop` Page Visibility 停环与 IntersectionObserver 联动，`prefers-reduced-transparency`/`reduced-motion` 命中时降级为不透明实底；删除命令面板全屏 `blur(6px)` 与面板 `blur(24px)` 叠层（约 8.3M 设备像素@DPR2 违 C3，且与面板玻璃叠层违 C2/C5）
- 🦄 refactor: 液态玻璃演示页边界锁定（L3）— `FluidGlass.tsx` 文件头加 FBO 折射每帧额外一次全场景渲染的警告注释，新增 Page Visibility 停环（`frameloop='never'`），明确禁止复用到生产 UI 层

## [0.3.9] - 2026-10-12

### 变更

- 🌈 style: 主题配色体系优化 — index.css 新增固定语义 token（文字安全色、遮罩 scrim、负载四档、告警/电池状态点、7 色分类色板、AI 品牌渐变、搜索高亮衍生色；分类/品牌/文字安全色含亮暗两档，告警/电池为恒定读数色），置于 `@theme static` 防止被 Tailwind 剪裁；最近新功能全面接入主题（命令面板遮罩/选中态/聚焦反馈、硬件状态环与径向菜单经 RadialTheme.css 独立 token 层、搜索高亮、看板折叠列与彩纸屑、AI 悬浮按钮渐变），顺带修复径向菜单 tooltip 在系统暗色下浅底浅字不可读的问题
- 🦄 refactor: 硬编码颜色全量迁移主题 token — 12 个文件（3D 贡献网格、骨架屏、WebGL 流体、RSS 阅读器、标题栏、AI 统计图表、聊天页、流体玻璃、日报弹窗、截图浮层、文章打印样式等）接入语义 token；截图浮层 #00e5ff 选区边框按截图规范保留，独立窗口读不到 token 处保留 hex 并注明理由
- 🌈 style: 状态环与中心圆间距缩小一半 — 圆点与双弧共用半径 R_RING 35.3→29.65（距中心圆 11.3→5.65px），派生角度注释同步更新
- 🌈 style: 状态环浅色壁纸适配 — 轨道/未亮圆点加半透淡晕轮廓（深墨 0.35、RIM_PAD 0.9），轨道本色改中性浅灰 0.7 透明度；渐变/告警弧无衬边靠自身饱和度，保持通透感且零阴影

### 新增

- ✨ feat: 悬浮窗状态环视觉精简 — 删除两侧身份 Logo 与进度弧端点圆点，电量圆点去描边改为纯填充，充电闪电移至中心 Logo 位置，轨道减淡（0.34→0.20）
- 🐞 fix: 悬浮窗拖拽反向漂移 — 拖拽位移从渲染层 Chromium movementX/Y 改为主进程 screen.getCursorScreenPoint() 绝对差分定位（渲染层合成鼠标事件会因窗口移动而反向/重复）
- 🐞 fix: 悬浮窗正方形阴影 — setShape 从单个方形 rect 改为多行矩形条带平铺逼近圆形（OS 按 setShape 边界合成暗边），并移除状态环全部残留 drop-shadow

- ✨ feat: 新增 Ctrl+K 全局命令面板，支持页面导航、拼音匹配与日志搜索直达
- ✨ feat: 导航配置抽取为 `config/navigation.ts` 单一数据源，顶部导航改为按配置渲染
- ✨ feat: 侧边栏响应式自动收起/展开 — 小屏幕（<768px）自动收起，大屏幕（≥768px）自动展开，尊重用户手动操作
- ✨ feat: RULES.md — 基于实际依赖版本生成的代码审查规则文档（12 章节覆盖 React 19/Zustand v5/Drizzle/Zod v4/Tailwind v4/Motion/Vite 8/TS 7/Router v7）
- ✨ feat: FIX-PLAN.md — 代码审查修复方案文档
- 🦄 refactor: React Router 导入路径迁移 — 6 个文件的 hooks/组件从 `react-router-dom` 迁移至 `react-router`（`createHashRouter` 和 `RouterProvider` 保留 `react-router-dom`）
- 🦄 refactor: Zustand v5 规范对齐 — 6 个 store 改为 `create<T>()(...)` 双调用，12 个消费组件添加 `useShallow` 防止不必要重渲染
- 🦄 refactor: CSS 设计规范对齐 — `surface-card` 毛玻璃参数统一为 `blur(16px) saturate(180%)`，新增 `chrome-bg`/`panel-dark`/`surface-subtle-dark` token 替代硬编码 hex
- ✨ feat: worklog 日志列表滚动触底自动加载更多（IntersectionObserver，保留手动按钮兜底）
- ✨ feat: AI 悬浮按钮与返回顶部按钮自动避让 — 检测到重叠时朝最近边缘平滑让位，对方消失后回到用户原位置，拖拽与位置持久化不受影响
- ✨ feat: 看板已完成列折叠 — 默认显示 6 条，其余渐隐折叠（mask 遮罩 + 高度动画 + 级联入场），支持展开/收起按钮与拖拽自动展开，状态持久化
- ✨ feat: 悬浮窗硬件状态环 — 圆形悬浮窗中心圆与菜单之间新增 CPU/内存/电量环形显示：主进程 1s 采样（CPU 差分 + EMA 平滑 + 突变直取）经 `hw-stats` 通道推送；CPU/内存对称弧（逆/顺时针各 127°、渐变负载色、≥85% 红色脉冲）；电量 5 档绿点按实际百分比半颗填充、逆时针点亮、充电闪电呼吸；菜单展开隐藏/收起显示；悬停底部读数条显示数值
- ✨ feat: 新增拼音匹配工具与搜索关键词高亮组件，为搜索优化提供基础能力
- ✨ feat: 工作日志搜索命中高亮与键盘导航 — 列表内容与搜索信息区关键词高亮，↑/↓ 循环切换选中项（Enter 展开、Esc 清空、支持输入法组词豁免），结果上限 50 条并超限时提示，LIKE 模式前缀命中优先排序、拼音补充匹配，支持从全局面板经 `?q=` 路由参数带入搜索词

### 变更

- 📃 docs: 语言规范强制化 — AGENTS.md 语言章节重写为强制规则（必须中文的 7 类场景表、允许英文的 5 类例外、全链路生效的强制约束），commit 正误示例与 Windows 提交示例全部改为中文 subject，消除「规则要求中文、示例却是英文」的矛盾
- 🐳 chore: 工具脚本输出中文化 — 12 个脚本（release、ai-commit、generate-changelog、check-signing、read-config、commit、win-sign、generate-integrity、brand-dev-exe 双份）的提交信息模板、分类映射、日志输出与注释改为中文；CHANGELOG 分类补齐 🔒 安全 / 📦 依赖更新 / 🗑️ 移除 / 🧪 测试 并新增 type 名兜底映射，避免产出英文分类头
- 🎈 perf: OCR 吞吐优化 — ImageData 以 transferable 方式发送给 Worker（消除 4K 图约 33MB 的结构化克隆），识别循环内改为累积到局部数组、循环结束后一次性提交状态（去掉每框 postProgress 与 box-recognized 双提交）
- 🎈 perf: 向量检索模块级缓存 — 首次搜索一次性解析全部 worklog 向量为 `Float32Array`（id 平行数组），后续搜索免重复 `JSON.parse`；autoIndexAll/indexSingleWorklog/rebuildIndex 写路径末尾统一失效缓存，0 条数据或表缺失时优雅返回空结果
- 🎈 perf: 启动性能优化 — 启动全库 `PRAGMA integrity_check`（settings KV 24h 门控）、每日备份（`copyFileSync` 改为 `fs.promises.copyFile`）与 `autoIndexAll` 向量索引统一延迟到 app ready 后约 15s 执行，electron-log 记录校验结果与耗时
- 🎈 perf: 截图光标 IPC 瘦身 — 16ms 轮询保留，坐标相对上次已发送值去重（静止零 IPC）、发送节流至约 30Hz，且仅发给鼠标所在屏的 overlay（选区广播逻辑不变）
- 📦 deps: 依赖分类瘦身 — 22 个仅渲染进程使用的依赖（echarts、three、@react-three/*、motion、lucide-react、zustand、onnxruntime-web、@huggingface/transformers 等）从 dependencies 移至 devDependencies，`@types/three` 同步归位 devDependencies
- 🐳 chore: 移除无用依赖 — 删除 `vectra`；`react-icons` 的 3 个硅基图标（SiOnnx/SiPaddle/SiPaddlepaddle）内联为本地 `SiliconIcons` 组件后移除依赖
- 🔧 build: 打包体积排除 — build.files 新增排除 `onnxruntime-node`、`@img`、`sharp`、`*.tsbuildinfo`；extraResources 模型过滤收窄为仅打包 `ppocrv6-tiny/**` 与 `ppocrv6-small/**`（medium 约 132MB 不再随包分发）
- 🎈 perf: AnimatedBackground 鼠标跟随去掉每帧 setState — 改为 useRef + rAF 直写 DOM transform，并将 blur 光斑静态化到内层元素以便合成层缓存
- 🎈 perf: 工作日志列表渲染优化 — 日志条目组件 React.memo 化，日期卡片启用 `content-visibility: auto` 屏外跳过渲染
- 🎈 perf: 模型配置内存缓存 — `getGlobalConfig` 结果模块级缓存，失效钩子覆盖 `setGlobalConfig`/`setActiveChatConfig`/`secureSettings` 的 token 写入（消除单次向量搜索 50+ 次查询与 30 次 DPAPI 解密）
- 🎈 perf: 向量缓存增量更新 — 索引写入改为按条 upsert（id→下标 Map），不再任意写入即全表重建；删除 worklog 时同步清理向量行（修复孤儿向量）
- 🎈 perf: 工作日志列表排序走索引 — 新增 `sort_key` 冗余列物化 `COALESCE(due_date, created_at)`（含存量回填与四处写路径回写），列表/搜索/导出改按 `sort_key` 排序，消除全表 join+sort
- 🎈 perf: 背景模糊开销降低 — AnimatedBackground 静止 30 帧后完全停止 rAF 循环（鼠标移动重启）；卡片 `backdrop-filter` 模糊半径 16→12px、输入框 20→15px（饱和度与玻璃质感参数保留）
- 🎈 perf: OCR 模型加载绕开 IPC 克隆 — `usePPOCR` 优先经 `appmodel://` 协议流式读取模型（模块级 ArrayBuffer 缓存 + content-length 分段进度），失败回退原 `read-model-file` IPC；消除 medium 变体约 138MB 的结构化克隆
- 🦄 refactor: worklog 瀑布流卡片高度测量改为 ResizeObserver 事件驱动，移除定时器与 MutationObserver
- 📦 deps: 升级全部过时依赖（18 项，均为小版本/补丁）— electron 44.5.0、electron-vite 6.0.0-beta.5、vite 8.3.1、openai 7.25.0、oxlint 1.86.0、oxfmt 0.71.0、motion 13.4.6、lucide-react 1.49.0 等；typecheck / lint / build 验证通过
- 📦 deps: 升级全部过时依赖（18 项）— electron 44.7.0、electron-vite 6.0.0-beta.7、vite 8.3.3、openai 7.30.0、oxlint 1.87.0、oxfmt 0.72.0、lucide-react 1.52.0、motion 14.0.0（官方声明 React 侧零破坏性变更，项目 17 处用法均在公开 API，0 行代码改动）等；typecheck / lint / format / build 验证通过
- 📦 deps: 升级全部过时依赖版本声明下限（19 项）— electron 44.7.0、electron-vite 6.0.0-beta.8、vite 8.3.4、openai 7.32.0、drizzle-orm 0.45.4、zod 4.6.6、lucide-react 1.55.0、motion 14.1.0、mermaid 12.1.0、koffi 3.3.3 等；npm update 同步锁文件，npm-check-updates 与 taze 双重检测确认无遗漏，typecheck 验证通过
- 🐳 chore: 真实接入 oxfmt/oxlint — lint-staged 从「全仓 oxlint 恒红致 oxfmt 从不执行」修为仅检查 staged 文件、全部文件类型统一走 oxfmt，且 oxlint/oxfmt 命令追加 `--no-error-on-unmatched-pattern`（提交仅含被忽略路径 scripts/build/native/*.d.ts 等 JS/TS 文件时不再报「No files found」拦截提交）；完全移除 prettier（依赖、.prettierrc、脚本引用）；新增 CI workflow（typecheck + oxlint 警告棘轮 ≤50 + format:check + build，push/PR 触发）；新增 .gitattributes（LF 归一且保留 LFS 规则）；.editorconfig 补 max_line_length 与 oxfmt 对齐
- 🦄 refactor: oxlint 全仓 57 条警告清零 — 覆盖 react(set-state-in-effect)、react(refs)、react(purity)、react-hooks(exhaustive-deps)、react(immutability) 五类规则，修复均保持行为不变（派生加载态、effect 内同步 ref、Date 外提等最小模式），未使用任何 disable 注释
- 🌈 style: 全量 oxfmt 格式化 — 137 个存量文件按 .oxfmtrc.json（分号、2 空格缩进、宽度 100）统一格式，format:check 转绿（此前 132 文件为升级前既有债务）
- 🗑️ remove: 移除 18 处失效的 eslint-disable 注释 — 仓库从未接入 eslint，注释已全部失效；同步修复其暴露出的 14 条 oxlint 警告（ReportPage、ReportsPage、screenshot-overlay、useIdleCallback、useHuggingFaceModel），全仓警告保持 0
- 🌈 style: 行尾统一为 LF — package-lock.json 及 10 个 CRLF 残留文件转换（.env、.gitignore、.npmrc、Bridge 源码、resources 配置等），配合 .gitattributes 彻底消除行尾混用
- 🦄 refactor: XrayProcessor 移除死状态 `isPreviewing` — 处理中中间态从未渲染，状态恒为 false，按钮 `disabled`/文案简化为仅依赖 `imageLoaded`

### 新增

- ✨ feat: 开发模式独立 userData（`-dev` 后缀目录），与已安装版隔离日志、数据库、附件与缓存，避免双实例争抢磁盘缓存与数据污染

### 修复

- 🐞 fix: 打包后页面白屏报 React #301（Too many re-renders）— `useI18n` 的 `t` 改为 `useCallback` 引用稳定（原每次渲染返回新函数），并修正 WorkLogPage `useState(t)` 为惰性初始化 `useState(() => t)`（t 是函数，React 会执行它，prevT 变成 string 与 t 永不相等，渲染期派生 `if (prevT !== t)` 永真死循环）
- 🐞 fix: 统一 ECharts 图表字体为全局字体，新增公共图表主题模块
- 🐞 fix: 工作日志记录 tag 未垂直居中、编辑与删除按钮仅悬停显示 — 内容行改 `items-center` 并修正 `whitespace-nowrap` 拼写，编辑/删除按钮常驻显示
- 🐞 fix: 打包后启动崩溃 Cannot find module trousse — feedsmith 打进 main bundle（`externalizeDeps.exclude`），绕开 electron-builder 不收集依赖包内嵌套 `node_modules` 的限制
- 🐞 fix: 打包后设置与模型配置报 `Cannot find module './secureSettings'` — 将 modelConfig ↔ secureSettings 的运行时 require 懒加载改为静态 import（仅函数体内访问，规避初始化顺序），失效钩子链路不变
- 🐞 fix: 打包后删除带向量日志、每日限额检查报 `Cannot find module` — `db.ts`/`ai.ts` 内残留的相对路径裸 require 同样改为静态 import（函数体内调用，环分析安全）
- 🐞 fix: 完整性校验同版本重建被误报为篡改 — 基准记录引入构建 ID（`__BUILD_ID__` 构建期注入），构建 ID/版本变化视为重新构建或升级并刷新基准，仅同构建哈希不一致才判定篡改
- 🐞 fix: 打包环境完整性校验失效 — 改用 `original-fs` 读取 app.asar（Electron 补丁 fs 会把 asar 路径当归档内路径解析致 ENOENT），基准记录同时存入应用版本，版本变动判定为升级并刷新基准（不再把升级误报成篡改），同版本哈希不一致才弹警告
- 🐞 fix: dotnet:invoke 正确 await Bridge 返回值 — handler 改为 `await Promise.resolve(...)`；`ComputeFileHash` 改为 `Task<string>` + `Task.Run` 阻塞移出主线程（重编 Bridge.dll，方法名保持 JSExport 映射不变）
- 🐞 fix: AI 流式监听互杀 — `window.ai.on` 改为返回 unsubscribe（按通道 Set 去重），ChatPage 与常驻 AIChatPanel 各自精确清理，不再用 `removeAllListeners` 全清导致切会话时杀掉对方监听、流式中断
- 🐞 fix: preload AI 流式监听泄漏 — `streamChat` 的 onChunk/onDone/onError 同通道重复注册时替换旧监听，避免 ipcRenderer 监听器无限累积
- 🐞 fix: 扩展屏无法勾选截图区域与截错屏 — 改为每块显示器独立 overlay 窗口（选区状态主进程维护、跨屏渲染求交集、光标轮询焦点跟随），捕获源四级兜底匹配且失败时中止（不再回退主屏），裁剪按目标屏 scaleFactor 与缩略图实际尺寸比例换算并 clamp
- 🐞 fix: 全局 `focus-visible` 焦点环 — 新增 CSS 基础规则，40+ 可交互元素获得键盘导航支持（可访问性修复）
- 🐞 fix: 焦点环颜色纠正 — NavLayout 和 AIChatPanel 中 `ring-sky-500`/`ring-violet-500` 统一改为 `ring-blue-400`
- 🐞 fix: Toast Context.Provider 迁移 — `<ToastContext.Provider>` 改为 React 19 推荐的 `<Context value={}>` 写法
- 🐞 fix: 移除导航链接 `hover:scale` 违反动画禁令的代码
- 🐞 fix: 修复 14 个存量 web 类型错误 — `npm run typecheck:web` 首次归零（segmentClick/RadialApi 签名对齐 preload、ArticleReader 守卫 url 回调、rssStore.updateFeed 补 url 可选参数、i18n 补 apiKeySaved/apiKeyDeleted 词条、SettingsPage 遗留无引用处理器注释化）
- 🐞 fix: 启动崩溃 `no such column: sort_key` — `createTables` 不再提前创建 sort_key 索引（存量库该列由 migrateWorkLogSortKey 加列后才存在），索引统一在迁移内创建
- 🐞 fix: feedsmith v3 类型适配 — `domParseItems` 参数从 `ReturnType<typeof parseFeed>` 改为显式 `AnyFeed<string>`（v3 泛型 TDate 默认 string，ReturnType 实例化为 unknown 导致不匹配）
- 🐞 fix: 截图工具栏点击复制/保存无反应 — 重构提交误将四个按钮的 `run` 改为空函数，恢复 `runAction('copy'/'save')` 与占位提示调用（键盘快捷键不受影响）
- 🐞 fix: 看板首屏空白 — 渲染期派生的 `prevTasks` 改哨兵 `null` 初始化，store 有缓存时首帧即同步进 `localTasks`（fetch 失败也不再永久空白）
- 🐞 fix: 工作日志切换语言后条目文案停留在旧语言 — `tRef` 改为渲染期派生写入，语言切换当帧子组件即读到新 `t`
- 🐞 fix: 统计页「今天」跨天过期 — 模块级 `NOW` 常量改为组件挂载时取值，应用长驻跨天后柱状图与 AI 摘要不再圈选昨天

### 依赖更新

- 📦 deps: 批量升级依赖 — `drizzle-orm` 0.45.2→0.45.3、`drizzle-kit` 0.31.10→0.31.11、`openai` 7.19.0→7.21.0、`electron-context-menu` 5.0.0→5.1.0、`oxlint` 1.83.0→1.85.0、`tsx` 4.23.13→4.23.15、`@commitlint/cli` 21.2.2→21.2.3、`@iconify-json/thesvg-color` 1.2.11→1.2.12、`@types/node` 26.6.1→26.6.2、`@iconify-json/lucide` 1.2.134→1.2.135、`javascript-obfuscator` 5.7.0→5.8.0
- 📦 deps: 依赖升级到最新版 — `dotenv` 17.4.2→18.0.4、`feedsmith` 2.9.6→3.0.1、`oxfmt` 0.68.0→0.70.0（major），另含范围内升级 `vite` 8.3.1、`motion` 13.4.4、`three` 0.186.1、`lint-staged` 17.6.0、`sharp` 0.35.5、`koffi` 3.3.2、`@types/node` 26.6.3 等（`npm update` 同步 wanted 版本）

### 变更

- 🦄 refactor: 引入 Drizzle ORM — 新增 `schema.ts`（12 张表声明）、`db/index.ts`（基础设施）、`drizzle.config.ts`；db.ts/aiUsage.ts/attachments.ts 迁移至 Drizzle ORM + raw SQL 混合模式，保留所有导出接口
- ✨ feat: 新增 `scripts/release.ts` 一键发布脚本，自动完成版本更新→文件同步→提交→打 tag→推送，支持 `patch/minor/major/精确版本号` 参数
- ✨ feat: AIChatPanel 无限滚动 — 使用 `@reactuses/core` 的 `useInfiniteScroll`，初始显示最近 50 条消息，向上滚动自动加载更多，保持滚动位置不变
- 🎈 perf: 启动 Splash 快速启动跳过 1.5s 最短显示下限 — 主窗 ready-to-show 早到即提前关闭，下限仅作 splash 未显示时的兜底
- 🎈 perf: 完整性校验失败警告弹窗改为异步 — 消除启动关键路径上的主进程同步冻结
- 🎈 perf: 截图 both 模式 PNG 单次编码 — 剪贴板与存档复用同一 Buffer，避免重复 toPNG 编码

### 变更

- 🦄 refactor: worklog 页面瀑布流布局 — 新增 MasonryLayout 组件（ResizeObserver 响应式列数、贪心分配算法），工具栏响应式换行（小屏三行排列、大屏一行排开）；日志内容长文本自动换行
- 🦄 refactor: 多页面 padding 统一边距 — ReportsPage、StatsPage、SettingsPage、ModelConfigPage、XrayProcessor、OcrPagePP、CalendarPage、OcrPage、OnnxPage、ReportPage、AiStatsPage 统一为 px-6 py-4
- 🦄 refactor: OCR/ONNX/FluidGlass/ModelConfig 页面内容区域 surface-card 背景填充空白区域
- 🦄 refactor: 全宽页面布局 — `worklog`、`dotnet`、`model-config`、`settings` 四个页面设为 `fluid: true` 全宽模式；WorkLog 双栏日期分组、Settings 多栏网格、ModelConfig 左右分栏（列表+编辑弹窗）
- 🦄 refactor: 模型配置页模型卡片三行布局 — 模型名全显示 + 路径信息 + 标签行，最小高度 100px；默认模型右上角显示勾选图标（`default-model.svg`）
- 🦄 refactor: 模型配置页编辑表单改为毛玻璃弹窗 — 固定标题/按钮 + 中间内容滚动；Provider 选中高亮；默认选中第一个 Provider
- 🦄 refactor: 设置页网格布局 — 快捷键/搜索/开机/径向菜单半宽，报告偏好/外观/更新/关于全宽；径向菜单左列菜单项+右列自定义程序
- 📦 deps: 新增 `pinyin-pro` 依赖 — 拼音匹配/转换能力，供搜索优化的拼音检索与高亮使用

### 修复

- 🐞 fix: `set-close-action` IPC 参数校验失败 — `CloseActionSchema` 枚举值 `'close'` 与实际使用的 `'quit'` 不匹配，修正为 `z.enum(['minimize', 'quit', 'hide'])`
- 🐞 fix: 添加 `.npmrc` 和 CI workflow 配置 `--legacy-peer-deps`，解决 `@react-three/fiber@9.x` 与 `react@19.3.0` 的 peer dependency 冲突
- 🐞 fix: 修复 lint-staged 中 oxlint 在 Windows 上无法解析单文件路径的问题，改为目录扫描模式
- 🎈 perf: 新增 `scripts/commit.ts` 提交辅助脚本，AI Agent 使用 `npx tsx scripts/commit.ts <type> "<subject>"` 提交，避免 Windows 下 emoji 编码问题

- 🐞 fix: 模型配置页"添加模型"按钮点击无反应 — 表单渲染从 map() 循环内移到循环外，新增模型 ID 不在列表中导致 isEditing 永远为 false
- 🐞 fix: Embedding Provider 筛选标签数量与 Chat 不一致 — EMBED_PROVIDERS 新增 anthropic，两栏均为 8 个 Provider

### 移除

- 🗑️ remove: 清理 preload 中 5 个无主进程 handler 的 dead code IPC 通道（`report:generate`、`model:add-chat-config`、`model:update-chat-config`、`model:delete-chat-config`、`model:update-embedding`）及对应的类型声明和 `deleteChatConfig()` 函数

### 变更

- 🦄 refactor: 模型配置页全面重写 — Provider 筛选标签栏（全部 + 各 Provider pill）、添加模型改为下拉菜单选择 Provider 后自动填充 URL/模型名、计费方式选择器（按次数/按Token/无限制）、Token 月度限额输入、模型列表项显示 Provider 徽章+计费类型标签
- 🦄 refactor: modelConfig.ts 新增 BillingType 类型、provider/billingType/tokenQuota 字段、月度 Token 配额追踪函数（getMonthKey/isOverMonthlyTokenQuota/incrementMonthlyTokenCount/getMonthlyTokenCount）
- 🦄 refactor: db.ts 新增三条 ALTER TABLE 迁移（provider/billing_type/token_quota）
- 🦄 refactor: AIChatPanel UI 重构 — 去除层叠渐变/辉光/毛玻璃炫技风格，采用 ChatGPT/Claude 主流简洁设计（clean surfaces, clear hierarchy, minimal chrome）
- 🌈 style: AI 助手 Liquid Glass 美化 — 亮/暗双模式自适应（跟随系统主题）、多色渐变标识(violet→blue→cyan)、用户消息亮色渐变气泡/暗色深色气泡、AI消息微渐变背景、渐变发送按钮、渐变流式光标、会话列表渐变选中态、空状态升级
- 🦄 refactor: AIChatPanel DeepSeek 风格双栏布局 — 面板宽度 680px，左侧栏 260px 会话列表（新建按钮+月分组+相对时间），右侧主区域精简 Header+消息区+输入区
- ✨ feat: 会话列表按月分组（本月/上月/X月）+ 相对时间显示（刚刚/X分钟前/X小时前/昨天/X天前/X月X日）+ 消息数统计
- 🌈 style: FAB 浮动按钮 AI 星芒图标 — 三颗四角星（中心大+右上小+左下小），替代用户头像图标；idle 状态浮动动画 + drop-shadow 呼吸光晕
- 🦄 refactor: 消息展示改为全宽式 — 参考 2026 年主流 AI 助手设计（Claude.ai/ChatGPT/Cursor），去除气泡背景，用户右对齐蓝色条，AI左对齐透明底+微灰背景条
- 🦄 refactor: 每条AI消息显示模型名标签（AI头像+配置名称），提升可追溯性
- 🦄 refactor: Thinking/reasoning 折叠区域 — 默认折叠的 `<details>` 元素，替代之前的固定展开
- 🦄 refactor: 流式输出添加闪烁光标（caret）— 蓝色竖线 `animate-pulse`，表示仍在生成
- 🦄 refactor: 空状态改为场景化快捷操作卡片 — 图标+文字的垂直列表，替代药丸按钮
- 🦄 refactor: 面板整体 — 去除 animated gradient border 和 glow line，改用简洁 border-l + shadow-2xl
- 🦄 refactor: 输入区 — ChatGPT 风格融合式输入框（圆角容器+内嵌按钮+focus ring）
- 🦄 refactor: 会话历史按钮移至 header 右侧，模型选择器独立为 subtle bar
- 🌈 style: 增强面板与背景的视觉分离 — backdrop 加深至 black/30 + backdrop-blur，面板阴影增强为 −8px offset 30px spread
- 🦄 refactor: lint-staged 重构 — JS/TS 文件走 oxlint+oxfmt，非 JS/TS 文件走 prettier，移除 eslint 相关配置
- 🦄 refactor: zod ipc contract layer with unified IpcResult
- 🦄 refactor: preload 新增 `invoke()` helper，解包 IpcResult，渲染端零改动兼容
- 🦄 refactor: replace model config json blob with model_configs table
- 🦄 refactor: remove BrowserWindow daily summary — keep only in-app modal
- 🦄 refactor: remove renderer ai config backup, use main process sqlite

- 🦄 refactor: fluid 页面全宽排版 — worklog/dotnet/model-config/settings 路由启用 fluid: true；WorkLog 双栏瀑布流+合并单行工具栏；Settings 多栏 flex-wrap；ModelConfig 响应式网格+编辑弹窗+小屏筛选折叠
- 🦄 refactor: Settings 径向菜单两列 — 菜单项和自定义程序均改为 grid-cols-2 双列网格
- 🦄 refactor: 返回顶部按钮独立化 — 从 NavLayout 内联代码提取为 `ScrollToTopButton` 组件，统一 FAB 设计语言（56px 尺寸、渐变背景、Motion 动画、hover tooltip）
- 🌈 style: 统一 z-index 层级规范 — FAB 层 `z-[35]`（ScrollToTopButton/DotnetFAB/AIFloatingButton）、弹窗层 `z-50`、Toast 层 `z-[55]`

### 新增

- ✨ feat: 全局骨架屏加载动画 — 新增 Skeleton 组件库（SkeletonLine/SkeletonCircle/SkeletonRect/SkeletonStatCard/SkeletonTaskCard/SkeletonTableRow/SkeletonCard），8 个页面全面引入骨架屏（RssPage、ReportsPage、WorkLogPage、StatsPage、CalendarPage、KanbanPage、ChatPage、AiStatsPage）
- ✨ feat: oxlint + oxfmt 代码检查和格式化（替代 ESLint+Prettier，Rust 原生工具，速度更快）
- ✨ feat: Prettier 保留用于非 JS/TS 文件格式化（json/css/html/md/yaml/yml）
- ✨ feat: .editorconfig 统一编辑器配置（2空格缩进，UTF-8，LF）
- ✨ feat: cz-customizable 交互式提交（.cz-config.js，12 种 emoji type + 6 种 scope）
- ✨ feat: AI 提交辅助脚本（scripts/ai-commit.ts，自动推断 type/scope/subject）
- ✨ feat: AI 模型使用统计功能，追踪调用次数、token 用量和费用，新增独立 /ai-stats 页面
- ✨ feat: 集成 gpt-tokenizer 精确计算 token，替换粗略估算
- ✨ feat: AI 助手弹窗和对话页面消息操作栏（复制/点赞/踩/分享），参考 ChatGPT/Claude 设计
- ✨ feat: 每条消息气泡下方显示独立 token 数
- ✨ feat: electron security hardening and fix type errors
- ✨ feat: 统一 AI 模型配置管理，新增独立 ModelConfigPage 页面
- ✨ feat: theme switching with smooth transitions and zinc palette
- ✨ feat: daily work summary popup with QQ Music report style
- ✨ feat: daily summary as in-app modal on WorkLog page
- ✨ feat: auto vectorization for worklog search
- ✨ feat: configurable search mode (vector vs text)
- ✨ feat: per-model daily API call limit
- ✨ feat: quotaGroup for shared API rate limits

### 修复

- 🐞 fix: oxlint/oxfmt 配置迁移 — 将 oxfmt.config.ts 和 oxlint.config.ts 改为 JSON 配置格式（.oxfmtrc.json / .oxlintrc.json），修复 Node.js module 类型警告
- 🐞 fix: packArgs single-arg schema packing for settings:get
- 🐞 fix: remove AI config entry from settings and add search mode toggle
- 🐞 fix: resolve stale model config from incorrect migration
- 🐞 fix: modal visible in dev, widen to 480px, remove stale api_key refs
- 🐞 fix: daily summary — load via vite dev server in dev mode
- 🐞 fix: daily summary popup always show in dev mode
- 🐞 fix: daily summary stale marker cleared only once
- 🐞 fix: daily summary popup — mark on dismiss, clear stale marker
- 🐞 fix: daily summary popup blank screen — always render UI shell
- 🐞 fix: AI 聊天和报告使用全局模型配置，修复滚动问题

### 样式

- 🌈 style: sidebar floating effect with gap and rounded corners
- 🌈 style: unify border-radius tokens and enhance ai model menu
- 🌈 style: add obsidian-style markdown for report and rss reader
- 🌈 style: daily summary modal — blend with app theme

## [0.3.4] - 2026-09-16

### 新增

- `5852077` ✨ feat: enhance pdf export with print css, progress bar and watermark
- `cb989fc` ✨ feat: 优化AI助手空会话不保存为历史记录
- `846a211` ✨ feat: make dotnet FAB draggable
- `85536df` ✨ feat: add dotnet bridge IPC and FAB on worklog

### 变更

- `a5d47f3` 🦄 refactor: modularize main process and adopt wco titlebar
- `820db7f` 🔧 build: bump dependency versions

### 修复

- `ae05895` 🐞 fix: remove dotnet FAB from worklog page
- `f2fe1b6` 🐞 fix: guard missing i18n keys and isolate page errors in navlayout
- `468275e` 🐞 fix: remove duplicate dotnet nav entry
- `435d502` 🐞 fix: add wasm-unsafe-eval csp and errorboundary to xrayprocessor
- `37acd94` 🐞 fix: guard screenshot overlay against HMR duplicate root

### 样式

- `938a06d` 🌈 style: optimize loading animation with logo breathing pulse
- `c01afca` 🌈 style: widen content area to max-w-5xl for liquid glass pages
- `5b715ec` 🌈 style: apply liquid glass surface to worklog and settings pages

## [0.3.3] - 2026-09-15

### 新增

- `0b2ef7b` ✨ feat: add mermaid diagram rendering to markdown
- `bf85b38` ✨ feat: add system notifications for user operations
- `749b0d0` ✨ feat: add webgl fluid, spring animations, cursor ring and cancel
- `fc68a41` ✨ feat: disable cursorring, keep code for future
- `b988def` ✨ feat: add indexeddb offline memory and vectra vector search
- `9d8210b` ✨ feat: add mouse reactive title component
- `934a907` ✨ feat: ipc 校验、流式重连、持久化增强、现代 css 优化

### 变更

- `180a32c` 🔧 build: update dependencies and add sse retry with backoff

### 修复

- `c6ce2af` 🐞 fix: radial menu icon offset caused by motion transform conflict

## [0.3.2] - 2026-09-09

### 新增

- RSS 文章导出 PDF
- GitHub 风格 Markdown 渲染（代码块语言标签 + 复制按钮、表格、引用块、标题锚点、任务列表）
- Mermaid 图表渲染（自动适配亮/暗主题）
- 代码语法高亮（rehype-highlight + GitHub 暗色主题）
- RSS 错误提示（订阅/刷新失败 toast 通知）
- 液态玻璃效果（WebGL + CSS shimmer）

### 修复

- RSS 订阅加载失败：`stream.push() after EOF` 错误，改用 feedsmith DOM 解析
- 恢复启动时始终显示径向菜单

### 变更

- 自动变更日志生成（pre-commit hook）

## [0.3.1] - 2026-09-07

### 新增

- RSS 阅读器：毛玻璃三栏布局（订阅源 / 文章列表 / 阅读区），支持 PDF 导出文章

### 变更

- 强制 Worktree 规范与管理脚本，支持 AI Agent 并行开发

## [0.3.0] - 2026-09-04

### 新增

- 闲置图表初始化、工作日志预取、tooltip 箭头
- 侧栏 line-md 图标与静态背景

### 变更

- Electron 安全加固（基于掘金文章最佳实践）

## [0.2.28] - 2026-09-03

### 新增

- PaddleOCR WebGPU 后端支持，模型变体选择（ppocrv6）
- 导航栏重设计：可折叠侧栏 + AI 浮动面板

### 修复

- Canvas getContext 添加 `willReadfrequently` 提示

### 变更

- 添加 ppocrv6 模型变体与 git LFS 追踪

## [0.2.27] - 2026-09-02

### 新增

- 径向菜单程序配置，支持自动图标提取

### 修复

- 径向菜单 tooltip 修复：移至环形间隙、旋转朝向中心、恢复原始位置

## [0.2.26] - 2026-09-01

### 修复

- 启动时移除 `mainWindow.show()` 防止窗口闪烁
- 中心按钮单击展开替代双击
- tooltip 移入环形间隙避免被扇形遮盖

## [0.2.25] - 2026-08-28

### 新增

- Windows 托盘气泡通知

### 修复

- 截图与径向菜单内存生命周期修复
- 截图 overlay 取消时隐藏以支持窗口复用
- 径向菜单 onState/onCursor 监听器注册遗漏
- 径向菜单强制置顶：主窗口可见时隐藏、tooltip z-index、周期性重申

### 性能

- 截图 overlay 3 分钟闲置自动销毁
- 截图销毁、延迟加载径向菜单+dotnet、V8 堆限制
- 内存泄漏修复与资源优化

## [0.2.24] - 2026-08-27

### 新增

- 径向菜单启用/禁用开关，连接主进程
- 径向菜单点击折叠/展开

### 修复

- 径向菜单拖拽光标修复（grab/move/sizeall 通过 koffi user32.dll）
- 中心按钮交互修复（双击展开、单击拖拽、收起时显示/展开时隐藏）
- 径向窗口 not showing on Windows 修复
- meel 架构重写径向菜单窗口
- clip-path 时序闪白修复
- 径向图标、位置恢复、展开时禁用拖拽

### 变更

- 径向菜单重构为持久浮动小部件（meel 架构）

## [0.2.23] - 2026-08-27

### 新增

- AGENTS.md 项目规则文档
- commitlint no-skip 规则

### 修复

- 截图 overlay 鼠标穿透修复
- 径向菜单透明区域鼠标穿透修复（OS 级 setShape）
- 截图 overlay 窗口复用加速启动
- 截图操作 toast 替换为系统通知

### 性能

- ONNX/OCR webworker 线程分离 + 流式输出

## [0.2.22] - 2026-08-26

### 新增

- 径向菜单：圆环布局、双击展开/收起、弹簧动效、拖拽修复、截图按钮、事件驱动窗口互斥
- 径向菜单：程序图标中心、毛玻璃背景、位置持久化、页面跳转、配置面板
- 截图：蒙版选择区域、操作菜单（复制/保存/标记/视觉搜索）、十字准星、toast 通知
- Windows 系统通知集成（toastXml + workpulse:// 协议）

### 修复

- 截图 overlay 用 img+veil 模式重写（Windows 兼容方案）
- 彻底移除截图窗口 transparent 消除 DWM 鼠标穿透
- 截图 preload 路径修复
- 径向菜单：clip-path 闪白、拖拽延迟判定、背景适配深色主题

### 变更

- 截图改为遮罩模式（先覆盖屏幕选区再截图）

## [0.2.11] - 2026-08-25

### 新增

- 径向悬浮窗快捷菜单与附件管理
- 动态背景 + 毛玻璃效果
- 径向菜单：圆环分割布局、主窗口最小化自动显示、拖拽+互斥显示
- Vite8 rolldownOptions 迁移

## [0.2.10] - 2026-08-24

### 修复

- 分类分布图表不显示（容器条件渲染导致 echarts init 跳过）

### 变更

- ECharts 图表迁移、范围按钮 fixed、间距恢复
- 统计页范围按钮 sticky 固定顶部 + 滚动条隐藏

### 性能

- ECharts 柱状图动画不可见修复

### 新增

- ECharts 柱状图动画美化 + 统计页时间范围按钮放大
- rcedit 品牌化 dev electron.exe 图标
- hf-mirror 并行下载 + 模型更新 + dev 环境图标修复
- 窗口标题去除 Dev/Prod，版本显示增加 build hash

## [0.2.9] - 2026-08-23

### 新增

- 用户可选主题色，七种 accent 即时切换
- 报告与对话支持 Mermaid 图表渲染并跟随主题
- 接入 motion 动画，路由过渡与统计卡入场升级

### 变更

- 全页面表面色统一接入设计 token
- 全部入场动画统一 motion 编排并结合 fade
- 新增更新日志并按现有功能同步自述文件

## [0.2.8] - 2026-08-22

### 新增

- 会议开始定时提醒：提前量可配置（5/10/15/30 分钟），系统通知点击后恢复并聚焦主窗口
- Bark iOS 推送：`BARK_KEY` 通过环境变量或项目 `.env` 提供，可选 `BARK_SERVER` 接入自建服务
- 看板任务完成时推送系统通知与 Bark（完成按钮与拖拽到完成列均触发）
- `notifier` 模块统一通知出口（本地系统通知 + Bark），完整日志输出

### 修复

- 统计页标识符损坏：每日活动图表恢复渲染、环形图与卡片配色排版恢复；移除刷新按钮，周期切换即重载数据
- 报告生成卡在「生成中」：补回丢失的 `ai:stream-chat` 处理器并清理重复注册
- 报告保存时序：生成完成后自动保存并关联记录，后续编辑直接更新该条报告
- 任务栏图标回退：改用 `.ico` 并在材质应用后重设图标；运行时 AUMID 与打包 `appId` 统一
- Splash 偶发加载失败（ERR_FAILED -2）自动重试一次

### 变更

- 主进程接入 dotenv，支持从项目根目录 `.env` 读取配置

## [0.2.7] - 2026-08-22

### 新增

- 设置页支持切换窗口材质（Mica / Mica Tabbed / Acrylic）
- 日历月视图与待办、会议联动标记（圆点指示）
- 本地模型加载失败增加重试按钮
- 设计规范文档 `DESIGN.md`

### 变更

- 迁移至原生 `backgroundMaterial`（Electron 36+），替代 talex-mica-electron DWM 方案
- 全窗口 chrome 统一涂装：标题栏、导航栏、页面操作栏同色 + 毛玻璃效果
- 暗色模式全面适配：日历、PaddleOCR、XRay、报告页、AI 页、设置页
- 托盘图标与托盘菜单图标视觉优化（尺寸自适应、品牌配色）

### 修复

- macOS 无证书环境构建签名失败（`identity: null`）
- 工作日志与统计页大面积标识符损坏修复
- 设置页头部滚动遮挡、内容区满幅背景恢复

## [0.2.6] - 2026-08-21

### 新增

- AI 对话页重写：三栏布局、会话管理、Token 统计与成本估算、思考过程面板
- 模型配置增强：8 家供应商预设、连接测试、配置导入导出、表单校验
- 日程页面支持待办事项与会议预约（时间、地点）
- 统计页时间范围选择（近一月/近三月/近半年/近一年）与分类分布图表
- commitlint（emoji 类型 + 中文描述）+ bumpp 交互式发布流程

### 变更

- ONNX / OCR 页面重构为「模型面板 + 工作区」布局
- 模型下载固定走 hf-mirror.com 国内镜像，本地文件夹缓存跨页面复用
- 3D 贡献图动画性能优化（自管理时间线，动画结束后停止重绘）

### 修复

- 分类分布图表无限闪烁（i18n 函数引用导致的 effect 循环）
- 模型加载 dtype/device 回退链与镜像尾斜杠问题

## [0.2.5] - 2026-08-20

### 新增

- 路由切换过渡动画
- 报告页双栏布局：流式 Markdown 渲染（含 `<think>` 折叠面板）、历史侧栏、空状态引导
- 3D 贡献图（React Three Fiber）+ ECharts 堆叠柱状图 + 全局 ErrorBoundary

### 修复

- 流式 Markdown MessageChannel 端口竞态，改用事件广播模式
- CI macOS 构建的平台专属依赖问题

## [0.2.4] - 2026-08-20

### 新增

- AI streaming chat with net.fetch + MessagePort + Streamdown
- 托盘菜单图标、关闭动作设置、标题栏修复
- NSIS 安装包图片改为浅色背景
- 修复开机自启动弹出默认 Electron 窗口
- 移除 @typescript/typescript-win32-x64 直接依赖，修复 macOS CI 构建

## [0.2.3] - 2026-08-20

### 变更

- 移除 DSH 功能，版本号升至 0.2.2
- 更新 workflow

## [0.2.2] - 2026-08-19

### 新增

- 个性化 NSIS 安装界面：定制侧边栏和头部横幅图片
- 新托盘图标 + 菜单项图标 + 右键菜单清理
- 基于 token 的主题色机制 + 页面深色适配
- Mica / 亚克力（Acrylic）背景效果
- Fluent Design 设计语言
- 导航栏响应式布局 + 折叠菜单
- SettingsPage 固定顶部栏

### 修复

- NSIS 安装包图片用 Python Pillow 生成正确 BMP
- 用 SVG+sharp 重写安装包图片生成，修复中文乱码
- 导航栏完全透明，让 Mica 效果透出
- 导航栏下拉菜单溢出视口
- 红绿灯 tooltip 被裁剪

### 变更

- 移除强调色 IPC，优化 Mica 透明度
- 移除 react-use 依赖

## [0.2.1] - 2026-08-18

### 新增

- DSH 模块架构与安全优化
- 页面布局与版本同步

### 修复

- 主题切换与开机启动持久化

## [0.1.6] - 2026-08-03

### 修复

- 任务完成对话框居中
- 任务日期选择器

## [0.1.5] - 2026-07-31

### 新增

- Redesign WorkPulse + 升级 Electron
- 修复开发模式应用图标

## [0.1.4] - 2026-07-31

### 变更

- 合并 PR #1（zhunihuifeima/main）+ 代码审查反馈

## [0.1.3] - 2026-07-31

### 新增

- Bump release version to 0.1.5

## [0.1.2] - 2026-04-30

### 新增

- 本地化与发布工作流
- 报告、截图、设置功能增强
- 应用图标更新
- Windows 更新 artifact 名称修复
- GitHub 自动更新
- Release packaging workflow

## [0.1.1] - 2026-04-30

### 新增

- Bump release version to 0.1.1

## [0.1.0] - 2026-04-30

### 新增

- 任务编辑、应用图标修复、拖拽边界限制、README
- 搜索、深色模式、统计、导出、动画、日期选择器修复
- 应用图标和 Logo 资源
- 菜单栏托盘图标与可配置全局快捷键
- 原生菜单栏与全局快速创建快捷键
- 报告历史、键盘快捷键、整体优化

## [0.1.0-beta] - 2026-03-30

### 新增

- WorkPulse MVP：看板任务、工作日志、AI 报告
