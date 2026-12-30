# JotMe 年度总结「落沙成岁」功能设计（沙画叙事）

| 项目 | 内容 |
| ---- | ---- |
| 文档状态 | 设计评审稿（v1.1 · 已按实现修订） |
| 撰写日期 | 2026-12-25（v1.1 修订：2026-12-28） |
| 适用范围 | JotMe 桌面端年度总结（年度回顾）功能 |
| 配套原型 | [`docs/prototypes/annual-summary-sand.html`](../prototypes/annual-summary-sand.html)（单文件、离线可用，双击即可打开） |
| 关联文档 | `DESIGN.md`、`docs/SPECS/navigation-api-research.md`、`docs/SPECS/liquid-glass-style-adoption.md` |

> 阅读指引：第 1–4 章讲「为什么做、做成什么样」；第 5–6 章讲「视觉、动效与交互规范」；第 7–9 章讲「真实数据口径与工程接入」；第 10–12 章讲「测试、排期与风险」。配套原型已经把第 4–8 章的核心体验全部跑通，评审时建议先打开原型再读文档。

> **实现修订（v1.1，2026-12-28）**：应用内实现相对本设计稿与深色原型有三处有意演进，以本章节为准——
>
> 1. **视觉跟随 JotMe 主题与主题色**：去掉固定深褐沙台，改为「浅色液态玻璃为默认、深色为适配」；所有画布配色由 `palette.ts` 从当前主题（`html.dark` / `data-theme`）与 `themeStore` 的强调色派生，CSS 以 `--as-*` 语义变量映射（`data-theme="light|dark"`）。运行中切换主题/主题色只调用 `engine.setArtContext()` 就地重绘当前幕，不重建引擎、不回到封面、不丢失已揭晓状态。
> 2. **背景音乐**：新增 `music.ts`，用 Web Audio 实时合成五声音阶的轻氛围乐（无外部音频资源，不依赖音频文件）；仅由用户手势（开始落沙）启动，顶栏新增「音乐」开关（`aria-pressed` 同步），暂停/继续、离开页面销毁，不自动播放，不随读屏强制开启。
> 3. **数据驱动的多关键词**：`shared/annual.ts` 的 `deriveAnnualKeywords()` 以人格关键词为首枚，再按时段倾向（夜猫子/晨型人）、周末倾向（周末战士）、连续记录（长跑健将/稳扎稳打）、产出（高产选手）、同比（加速之年/稳步前行）、任务（任务收割机）、侧栏数据（求知者/会议达人/效率先锋）最多补 4 枚，合计不超过 5 枚；空数据仅返回「留白者」。每枚关键词自带 `tone`（accent/violet/emerald/amber/rose，accent 跟随主题色）与英文模板参数 `params`，界面以主词 + 次关键词胶囊呈现，海报同步展示。
>
> 第 4.4 节的 8 个固定关键词为早期构想，实际以第 8.5 节列出的源码为准；原型 `docs/prototypes/annual-summary-sand.html` 保留为深色概念稿，未同步以上三项修订。

> **实现修订（v1.2，2026-12-30）**：年度总结的 DOM 文本、沙书与导出海报统一使用全局界面字体（`--app-font-family` / `--font-sans`，默认 MiSans），不再使用独立的衬线、楷体与 UI 字体栈；第 5.1 节字体 token 与第 5.5 节系统字体描述仅保留为 v1.0 原型参考。

---

## 1. 背景与目标

### 1.1 为什么 JotMe 适合做年度总结

JotMe 的核心资产是**按天累积的个人工作数据**：工作日志（`work_logs`）、任务（`tasks`）、日历会议（`calendar_events`）、阅读（RSS 文章）与 AI 对话（`ai_usage_logs`）。这些数据平时以列表、看板、图表存在，回答的是「今天做了什么」；而年度总结回答的是另一个问题——**「这一年，我是一个怎样的工作者」**。

- 数据是现成的：不需要用户额外记录任何东西，零冷启动成本。
- 情绪价值高：岁末年初是天然的回顾节点，也是用户最愿意截图、分享、发朋友圈/小红书的时刻，具备自传播潜力。
- 已有基础：`StatsPage` 已承担日常统计，`DailySummaryModal` 已有「QQ 音乐年度报告风」的逐日摘要，说明团队认可故事化报告的方向；年度总结是把这种语言放大到全年尺度。
- 品牌差异化：主流年度报告几乎都是「彩色渐变 + 强动效 + 高饱和卡片」，沙画（单色暖金、颗粒质感、慢节奏、可触摸的沙幕）在气质上与「记录与沉淀」高度契合，也足够特别。

### 1.2 设计目标

| 目标 | 说明 | 可验证结果 |
| ---- | ---- | ---- |
| 情感化回顾 | 把冷冰冰的统计数字翻译成有温度的第二人称叙事 | 用户看完能复述 3 个以上关于自己的事实（如「三月最拼」「深耕产品设计」） |
| 沙画即语言 | 每一幕的沙画形态都从该幕数据里「长」出来，而不是同一套粒子特效换个数字 | 任意两幕的沙画结构不同（数字、柱状沙丘、沙堆、点阵纹理、沙环、勋章、沙书、沙丘收束） |
| 低负担 | 1 分钟左右看完；可跳过、可重看、可定格、可导出海报 | 任意一幕 ≤ 2 次操作即可前进；无强制等待；无网络依赖 |
| 真实可信 | 所有数字来自本地数据库，口径写清楚，时间分桶不踩时区坑 | 年度统计与页面内明细可互相印证；跨时区/跨日测试通过 |
| 发布级质感 | 60fps、首屏快、海报清晰、可访问性达标 | 1440×900 与 1280×720 无重叠；海报 1080×1920；键盘全通路；`prefers-reduced-motion` 降级 |

### 1.3 非目标（本期不做）

- 不做社交关系链、不做排行榜、不做在线分享链接（分享只通过本地海报 PNG）。
- 不把年度总结做成第二个 `StatsPage`（不提供筛选、下钻、导出 CSV）。
- 不在主进程生成图片/视频；不引入服务端渲染。
- 不默认把数据交给 AI 生成文案（规则文案为主，AI 润色为后续可选增强，见 7.6）。
- 本期不实现背景音乐/音效（预留设计，见 5.4）。

---

## 2. 主流方案研究与借鉴

> 说明：本次撰写时本机外部检索服务不可用（搜索接口计费受限、抓取结果为跳转页），无法拉取各产品**当季最新**页面逐一核对；以下拆解基于对 Spotify Wrapped、网易云音乐年度听歌报告、支付宝年度账单、哔哩哔哩年度报告、微信读书年度报告、QQ 音乐年度听歌报告、豆瓣年度报告、Google Photos Recap、Strava Year in Sport 等公开产品形态的既有认知整理而成。评审时如要引用具体版本，建议再用真实设备核对当年官方页面。

### 2.1 主流案例拆解

| 产品 | 核心套路 | 值得借鉴 | 需要避免 |
| ---- | ---- | ---- | ---- |
| Spotify Wrapped | 全屏竖滑卡片；「你的年度歌手/收听分钟数/前 0.5% 听众」；年度人格标签（如 Listening Personality）；可分享卡片 | 一屏只讲一件事；数字 + 一句人话；把总量转成「排名/百分比」制造惊喜；人格标签具社交货币属性 | 信息密度过高、卡片太多导致后段疲劳；营销感盖过个人叙事 |
| 网易云音乐年度听歌报告 | 陪伴式第二人称；时间线叙事（「这一年，你在某个夜晚反复听…」）；年度关键词/听歌人格；H5 竖屏滑屏 | 第二人称「你」贯穿；把数据放回具体时刻（日期/深夜）；关键词收束全篇 | 煽情过度、模板化青春文案；音乐与内容强绑定换到工作场景会水土不服 |
| 支付宝年度账单 | 生活切面分类（出行、餐饮、饮食）；总量 + 分类占比；预测式/标签式结论 | 分类占比一目了然；用生活化名词替代表名 | 说教感、隐私观感；分类口径不透明易被吐槽 |
| 哔哩哔哩年度报告 | 社区梗与弹幕文化；互动问答；勋章墙；「你的年度关键词」 | 互动感（答题、点亮勋章）；勋章/徽章让数据有收藏感 | 强依赖社区语境，脱离语境的玩梗会尴尬 |
| 微信读书年度报告 | 阅读时长、读完本数、偏爱作者/时段；书单式呈现；克制安静 | 克制的视觉与长文排版；数据与书单结合；留白 | 榜单外露可能带来比较压力 |
| QQ 音乐年度听歌报告 | 竖屏故事卡；金色/暖色系；大字报式数字 | 大字数字的仪式感（JotMe 的 `DailySummaryModal` 已有此基因） | 纯卡片切换缺少「过程感」 |
| Google Photos Recap / Strava Year in Sport | 相册/运动数据 + 音乐蒙太奇；节奏感强；年度高光时刻 | 「高光时刻」叙事（单日最多、最长连续）；自动播放 + 可手动 | 视频化成本高、跨平台一致性难 |
| 通用年度 H5 趋势 | 竖屏、单手势（上滑）、进度点、长按暂停、结尾生成海报/测试结果 | 单手势心智；进度可见；结尾必须有一个「可带走的东西」 | 加载动画长、跳过入口藏得深、长流程无法中断 |

### 2.2 共性叙事结构（提炼）

把上述产品拆到底，几乎都是同一套**情绪曲线**：

```
开场定调（今年是什么颜色/材质） → 核心总量（最重磅的一个数） → 节律/时间（什么时候最投入）
→ 结构/偏好（把时间花在哪儿） → 坚持/连续（高光时刻） → 行动/结果（完成了什么）
→ 另一面（工作之外/补充维度） → 年度关键词（人格化收束） → 终章 + 可带走的海报
```

JotMe 的九幕结构直接对应这条曲线（见第 4 章），只是把「卡片切换」换成「**落沙—成画**」的过程。

### 2.3 反面清单（设计红线）

1. **数据堆砌**：一屏 8 个数字，用户一个也记不住。→ 每幕只保留 1 个主角数字 + 最多 3 个辅助数字。
2. **爹味文案**：教育用户「要更努力」「不要拖延」。→ 只描述、不评判；用「你写下了」「你完成了」，不用「你应该」。
3. **强制慢**：动画不能跳过、必须等完。→ 任意时刻可 →/空格/点击跳过；落沙完成即停，不自动跳幕。
4. **开盲盒**：进入前不知道要多久、有什么。→ 封面明确「约 1 分钟 · 共 9 幕 · 可随时左右切换」。
5. **加班鼓励**：把「熬夜」「日志多」包装成荣耀。→ 文案对「量」保持中性，强调「记录、专注、完成」而不是「卷」。
6. **隐私外泄**：未经同意上传数据或把日志原文放进海报。→ 只聚合统计，本地渲染，海报只含聚合数字与关键词。
7. **只有一个「完成」按钮**：看完即结束。→ 终章必须提供「保存海报」和「再看一遍」。

### 2.4 沙画作为差异化的三个理由

- **材质即时间**：沙粒从上方落下、堆积成形状，天然对应「一天的记录很轻，一年的累积成山」。
- **过程即内容**：别的报告是「翻牌」，沙画是「等一幅画被写完」。这多出来的几秒钟，正是情绪沉淀的时间。
- **触摸即参与**：第 7 幕的关键词被一层沙幕盖住，用户需要亲手「抹开」。这一个动作把「看报告」变成「揭开自己的年度关键词」，比任何按钮都有记忆点。

---

## 3. 产品定位与用户旅程

### 3.1 一句话定位

> **「落沙成岁」：用九幕沙画，把 JotMe 里一整年的工作记录，轻轻落成一部只属于你的年度短片；你可以随时刮开最后一层沙，带走一张印着自己年度关键词的海报。**

- 名称：「落沙成岁」（备选：「岁沙」「一岁一沙」「落沙记」）。
- 时长：约 60 秒自然播放；熟练后可 20 秒内翻完；支持逐幕回看。
- 形态：应用内全屏沉浸页（保留 TitleBar 以便拖拽/关闭），16:9 桌面优先，向下兼容 1280×720。
- 年度：默认当前自然年（1 月 1 日–12 月 31 日，本地时区）；每年 1 月为上一自然年的「高光期」。

### 3.2 入口与触发策略

| 入口 | 位置 | 说明 |
| ---- | ---- | ---- |
| 年度横幅 | `StatsPage` 顶部 | 12 月中旬–次年 2 月底展示「你的 2026 年度沙画已生成」，可关闭；错过后在设置页常驻入口 |
| 侧栏入口 | `navigation.ts` 的 `insights` 分区（与「报告」「周报」同组） | 文案「年度总结」，图标待定（建议新增 `BrandSparkle` 类品牌图标）；命令面板自动可搜 |
| 首次自动提示 | 每年首次进入「工作日志/统计」页 | 弹出一次轻量提示卡（非全屏），按钮「现在去看 / 稍后」；记录于 `settings` 表（键：`annual_summary_prompted_2026`），不可重复打扰 |
| 报告页联动 | `ReportPage` 生成年度报告时 | 结果页附加入口链接，不自动跳转 |

**节奏控制**：同一年份最多主动提示 2 次（首次提示 + 一周后一次），之后仅保留静态入口；用户点「稍后」即不再主动弹出。所有触发均在本地判断，不联网。

### 3.3 用户旅程与页面状态机

```
[未看过] --入口--> [加载中 loading] --> [播放中 playing] --逐幕--> [刮沙中 scratching]
                                            |                           |
                                            +-------- 任意时刻可跳过 -------+
                                                                        v
[导出中 exporting] <--保存海报-- [终章 finale] <--揭开-- [揭晓 revealed]
                                        |
                                        +--> 再看一遍（回到封面，不重新请求数据）
```

- **loading**：读取年度汇总（命中缓存时 < 50ms），显示极简暖色底 + 跳动的沙粒指示，不出现白屏。
- **空数据/新用户**：若全年日志与任务均为 0，不进入九幕，改为「留白页」：一张未落沙的沙面 + 一句「这一年还没有落下一粒沙。写下第一条日志，明年的沙画就有了第一笔。」+ 去写日志按钮。
- **数据不足**：有数据但不足一整年时照常播放，文案自动切换为「截至目前」口径（如 7 月进入时只展示 1–7 月），并在封面标注「截至 7 月 20 日」。
- **出错**：`window.api.annual.getSummary` 返回失败时展示可重试的错误占位，不阻塞其他页面。
- **终章之后**：停留；用户可保存海报、再看一遍、按 Esc/关闭返回来源页。离开页面即销毁渲染循环与离屏画布。

---

## 4. 内容脚本：九幕分镜

> 以下为原型采用的**演示数据**（2026 年，全年 1,286 条日志、248 个活跃天、最长连续 47 天）。真实接入时全部字段来自 `AnnualSummaryPayload`（见附录 B），文案模板不变。

### 4.1 分镜总表

| 幕 | 主题标签 | 幕标题（H2） | 沙画形态（ART） | 主角数据 | 上屏文案（演示值） | 沙画时长（参考） |
| -- | ---- | ---- | ---- | ---- | ---- | ---- |
| 0 | 封面 | （Kicker）JOTME · 2026 年度总结<br>主标「落沙成岁」 | 大号沙字「2026」+ 底部沙丘 + 飞沙 | 年份 | 副标：把这一年的点滴，轻轻落成一场沙画；按钮「开始落沙 →」；脚注「约 1 分钟 · 共 9 幕 · 可随时左右切换」 | 约 2.4s |
| 1 | 01 · 记录 | 把日子，一天天写下来 | 沙字大数字「1,286」+ 下划飞白 + 两侧星尘 | 全年日志总数 | 这一年，你写下 **1,286** 条工作日志；平均每个活跃日 **5.2** 条，比去年多 **18%** | 约 2.4s |
| 2 | 02 · 节奏 | 3 月的你，写得最用力 | 12 根沙柱（沙丘柱状图），最高柱高亮为亮金并带光晕；柱顶浮签「3 月 · 168 条」，底部 12 个月份标签 | 单月最高日志数 | 全年有 **6** 个月写下超过 100 条；站上沙丘之巅的，是 **3 月**。 | 约 2.4s |
| 3 | 03 · 专注 | 时间花在哪儿，沙堆成山 | 5 座沙堆（高斯沙丘），按分类占比从高到低排列；最高沙堆浮签「产品设计 · 38%」；沙堆底部写分类名与百分比 | 第一分类占比 | 接近四成的时间，都落在 **产品设计** 这一件事上。把一件事做深，本身就是一种天赋。 | 约 2.6s |
| 4 | 04 · 坚持 | 把坚持，铺成一整年的纹理 | 365 个沙点组成 2 块 27×7 点阵（前半年/后半年）；活跃日更亮更大；最长连续段整段高亮；单日最多的一点带金色光核 | 活跃天数 / 最长连续 / 单日最多 | 三数字：**248** 活跃天数、**47** 最长连续（天）、**23** 单日最多（条）<br>说明：最长的一段连续记录，从 3 月 2 日一直写到 4 月 17 日；单日最多的一天是 3 月 18 日 | 约 2.9s（按日期顺序落点） |
| 5 | 05 · 行动 | 想做的事，大多有了回音 | 粗沙环进度条：亮沙弧从顶部顺时针扫过 86%，环心沙字「86%」 | 任务完成率 | 三数字：**438** 已完成任务、**512** 创建任务、**31** 仍在进行<br>小字：完成率 86% · 每一次划掉待办，都算一次小小的胜利 | 约 2.4s |
| 6 | 06 · 另一面 | 工作之外，还有另一面的你 | 三枚圆形沙质勋章：对话气泡（会议）、翻开的书（阅读）、四角星（AI 对话），分别配数字 | 会议 / 阅读 / AI 对话 | 三数字：**96** 场 会议、**142** 篇 阅读、**368** 次 AI 对话<br>说明：记录不只发生在日志里，也藏在每一次讨论、阅读和提问之中。 | 约 2.4s |
| 7 | 07 · 关键词 | 如果用一个词，形容你的 2026 | **先落一层沙幕盖住画面**；沙幕下是沙书关键词「深耕者」+ 手绘弧环 + 飞白下划。用户按住拖动刮开（或点「直接揭晓」） | 年度关键词 + 金句 + 3 个佐证 chip | 刮开前：提示药丸「按住并拖动，抹开这层沙」+ 文字按钮「不想刮？直接揭晓」<br>刮开后：chips「连续 47 天」「产品设计 38%」「完成 438 项任务」；金句「专注一件事，把它做深」；按钮「翻开终章 →」 | 落沙约 1.8s + 刮沙交互 |
| 8 | 终章 | （无 H2，沙书主标）**每一步都算数** | 沙字「每一步都算数」+ 三层沙丘 + 沙脊飞沙；下方毛玻璃数据面板 | 全年四个收束数字 | 面板：**1,286** 条工作日志、**248** 个活跃天、**438** 项任务完成、**+18%** 日志较去年<br>按钮：「保存海报」「再看一遍」 | 约 2.4s |
| — | 海报 | — | 1080×1920 竖版海报：标题「落沙成岁」、沙字 2026 + 沙丘、2×3 数据格、关键词沙书 + 飞白下划、金句、chips、页脚「每一步都算数」 | 全年聚合 | 文件名 `JotMe-2026-年度总结.png` | 生成约 1.2–2.1s |

> 注：原型中各幕落沙由统一的 `endAt = max(delay + dur)` 驱动，实测封面约 2.4s、第 4 幕因为按日期顺序延迟最长约 2.9s，其余 1.8–2.6s；转场另计 0.55s 残影淡出。真实接入时不需要逐幕卡死时长，保持「落定即就绪」即可。

### 4.2 文案原则

1. **第二人称、短句、不用感叹号堆情绪**。每个主角数字配一句「翻译」，而不是只报数。
2. **句式模板固定、槽位可换**：`{时间范围} + 你 + {动作} + {数字}`；避免出现无法填充的空槽（用条件片段）。
3. **标题对仗**：「把日子，一天天写下来」「时间花在哪儿，沙堆成山」「想做的事，大多有了回音」——前半句口语，后半句意象，各 6–9 字。
4. **不评判、不比较他人**：同比只与「去年的自己」比，不出现排名、百分位（除非未来有匿名聚合能力）。
5. **数字格式**：千分位用中文习惯 `1,286`；百分比取整；时长/天数不带小数点。
6. **所有文案走 i18n key**（见 9.5），模板内的数字由数据层填入；英文版计划见第 12 章待确认项。

### 4.3 各幕条件变体（真实数据适配）

| 场景 | 处理 |
| ---- | ---- |
| 全年日志为 0 且任务为 0 | 不进入分镜，走 3.3 的「留白页」 |
| 有日志但 `prevTotal` 为 0 或缺失 | 第 1 幕去掉「比去年多 X%」片段；海报与终章去掉同比格（终章改为 3 格，海报 2×3 的同比格换成「活跃天数占比」） |
| `deltaPct` 为负 | 文案改为「比去年少 X%」或中性「与去年相差 X%」；海报页脚去掉「+18%」，只保留 `JOTME · 2026` |
| 单月最高并列 | 取较早月份；文案「站上沙丘之巅的，是 X 月」 |
| 分类少于 3 个 | 沙堆数量随实际分类数变化；不足 5 个时按实际个数均分宽度；日志无分类归入「未分类」 |
| 最长连续为 0（全年无连续两天） | 仍展示三数字（连续 = 1 或 0 按口径），文案改为「最长的一段连续记录，是 X 月 X 日那一天」 |
| 任务总数为 0 | 第 5 幕沙环显示 0%，文案改为「这一年没有创建任务。想做的事，也可以从写下一条日志开始。」；终章「任务完成」改为「活跃天数」 |
| 另一面（会议/阅读/AI）全为 0 | 保留该幕（三枚勋章显示 0）或整幕跳过并同步把「共 N 幕」减一；建议接入时按后者处理，避免三枚 0 勋章的空洞感 |
| 关键词命中多个规则 | 按优先级取第一个（见 7.6），保证确定性 |
| 年份为闰年 | 点阵 366 点；文案不变；数据层用 `Date(year, 1, 29)` 判断 |
| 非完整年度（年中预览） | 封面标注「截至 M 月 D 日」；第 2 幕只画到当前月份；第 4 幕点阵只画到当天 |

### 4.4 年度关键词生成（规则版）

原型固定为「深耕者」，实际实现已升级为数据驱动的多关键词（见顶部修订 3 与 8.5 节源码）；以下为早期规则版构想，保留作设计背景。真实接入先跑**本地规则**（确定性、可解释、零成本），后续再考虑 AI 润色：

| 优先级 | 关键词 | 判定思路（示意） | 金句（meaning） |
| ---- | ---- | ---- | ---- |
| 1 | 深耕者 | 第一分类占比 ≥ 35% 且最长连续 ≥ 21 天 | 专注一件事，把它做深 |
| 2 | 长跑者 | 最长连续 ≥ 30 天（且不满足深耕者） | 慢一点没关系，你一直在路上 |
| 3 | 多面手 | 前二分类占比差 ≤ 8%，且有效分类 ≥ 4 个 | 哪一面都认真，哪一面都算数 |
| 4 | 实干家 | 任务完成率 ≥ 80% 且完成任务 ≥ 100 | 想做的事，大多有了回音 |
| 5 | 记录者 | 活跃天数 ≥ 200 或年日志 ≥ 500 | 日子没有白过，都被你记下了 |
| 6 | 探索者 | 阅读与 AI 对话合计 ≥ 200 次，且日志活跃天 < 100 | 问题比答案多，路比地图长 |
| 7 | 破局者 | 同比 ≥ +30% | 这一年，你把自己往前推了一大步 |
| 8 | 留白者 | 兜底（数据稀疏但非空） | 沙还没落满，故事才刚开始 |

- **chips 规则**：固定 3 枚，按优先级从「连续 N 天」「第一分类名称 占比%」「完成 N 项任务」「活跃 N 天」「读过 N 篇」中取前 3 个有意义的（数值 > 0）。
- **实现位置**：主进程 `annual.ts` 内纯函数 `pickPersona(summary)`，便于单元测试；不调用大模型。

---

## 5. 视觉与动效规范

### 5.1 视觉基调

> 实现修订（v1.1）：不再使用固定深色沙台，**浅色玻璃为默认、深色为适配**，并随 JotMe 主题色实时变化。下面为 v1.0 深色原型的 token 记录，仅作原型参考；应用内语义变量见 `src/renderer/src/features/annual-summary/annual-summary.css` 顶部的 `--as-*`，画布配色由 `palette.ts` 生成。

「落沙成岁」**不跟随 JotMe 主界面的浅色/玻璃态**，而是进入一个独立的小剧场：深褐近黑的沙台、暖金光、发亮的沙粒，让用户从「工具」切换到「仪式」。

| Token | 值 | 用途 |
| ---- | ---- | ---- |
| `--ink` | `#f8ead2` | 主文字（暖白） |
| `--ink-dim` | `rgba(248, 234, 210, .68)` | 次级说明 |
| `--ink-faint` | `rgba(248, 234, 210, .42)` | 弱提示（不承载关键信息） |
| `--gold` | `#f2c98a` | 强调金：kicker、标签、数字单位 |
| `--gold-soft` | `#e4b476` | 次级金 |
| `--ember` | `#ffad66` | 高亮/火焰色：柱顶、沙环亮弧 |
| `--line` | `rgba(255, 226, 184, .16)` | 描边、分隔 |
| `--panel` | `rgba(20, 14, 9, .55)` | 毛玻璃面板 |
| 背景 | `#1a120b → #0c0806` 径向/纵向渐变 + 暖色舞台光 + 暗角 | 沙台 |
| 字体（标题） | `--serif`: Songti SC / STSong / Noto Serif SC / Source Han Serif SC / SimSun，serif | 幕标题、数字 |
| 字体（沙书/金句） | `--kai`: STKaiti / KaiTi / Kaiti SC / Kaiti TC / Songti SC / Noto Serif SC，serif | 沙字年份、关键词、终章主标、金句 |
| 字体（界面） | `--ui`: PingFang SC / Microsoft YaHei UI / Microsoft YaHei / Segoe UI，system-ui | 按钮、说明、无障碍文本 |
| 缓动 | `cubic-bezier(.22, .8, .26, 1)` | 所有 UI 过渡 |

- **质感叠加**：`canvas#stage` 上是 WebAudio 不参与的三层叠加——`stage-bg`（暖色光晕）、`#stage`（沙画）、`.grain`（全屏细颗粒/暗角，`pointer-events: none`）。三者都不接收指针事件，交互落在 `#app` 统一处理。
- **入场与文案层级**：Kicker（13px 衬线金字，字距 .16em）→ H2（`clamp(38px, 5.4vw, 74px)` 级别的衬线体，其中后半句用 `.thin` 变细变淡）→ 沙画主体 → 底部数据/说明。每屏最多一个 H2 和一个主数字。
- **毛玻璃只用于控件**：提示药丸、chips、终章面板、按钮用 `backdrop-filter: blur(8–14px)` + 极低透明度暖色底，保证叠在沙画/沙丘上仍可读。

### 5.2 沙画视觉语言：六种母题

| 母题 | 出现幕 | 构造方式（`ART[i].draw` 里画到离屏目标，再被采样成沙粒） | 设计意图 |
| ---- | ---- | ---- | ---- |
| 沙字 | 封面「2026」、第 1 幕「1,286」、第 5 幕「86%」、第 7 幕关键词、终章「每一步都算数」 | 系统字体在离屏画布渲染大字（衬线/楷体）→ 线性渐变填充 → 轻微 glow → 散射飞白与星尘 → 像素采样 | 大字是仪式感的核心；楷体用于关键词与终章，像手写沙书 |
| 沙柱（沙丘图） | 第 2 幕 12 根月柱 | 每根柱子为圆顶矩形（圆角胶囊形），高度 ∝ 当月日志数/最大值；填色由底部暗金到顶部亮金；最高柱额外加径向光晕和更亮的色温 | 比传统柱状图更「沙」，远看像一排沙堡/沙丘 |
| 沙堆 | 第 3 幕 5 座分类沙堆 | 底部椭圆 + 高斯钟形轮廓的沙丘；高度 ∝ 占比；颜色按序从亮到暗；顶部浮签标注第一分类 | 「时间花在哪儿，沙堆成山」的字面化 |
| 沙点阵 | 第 4 幕 365 个日点 | 27 列 × 7 行，每半年一块，共两块；活跃日半径 `5.2 + intensity*4.2 + 连续段 0.8`（intensity = clamp(当日日志/12, .12, 1)）；非活跃日 3.4px 暗点；最长连续段整段暖白发光；单日最多加金色光核（半径 ×3.4 径向光晕 + 中心亮核） | 把 365 天变成可以「一眼看出节奏」的沙纹理；连续段像被光擦亮的一条沙脊 |
| 沙环 / 沙章 | 第 5 幕完成率沙环；第 6 幕三枚勋章 | 沙环：整圆暗沙底环 + 从 12 点顺时针扫过的亮沙弧（86%），环心沙字数字。勋章：圆形沙边 + 内部矢量图标（对话气泡、翻开的书、四角星），图标本身也由暖金渐变填充后被采样成沙 | 完成率是「一圈跑完多少」；勋章让会议/阅读/AI 对话有收藏感 |
| 沙幕 + 沙书 | 第 7 幕 | 在关键词沙画上覆盖一层「湿沙幕」：深棕沙面渐变 + 明暗起伏 + 沙纹 + 5,200 颗噪点 + 中央暖光 + 上下渐隐；用户拖动时用 `destination-out` 以柔边圆刷擦除，同时喷出扬沙粒子 | 唯一的「破坏性」交互：亲手抹开才能看见自己的关键词 |

### 5.3 落沙动效模型

**1）目标画 → 粒子 → 落定（混合管线，详见 8.2）**

- 每幕先由 `ART[i].draw(ctx, { w, h, cx, cy })` 在离屏画布画出「目标画面」（纯 2D，无 DOM 依赖）。
- `sampleGrains()` 按 `grainSize` 网格采样 alpha 高于阈值的像素，生成 2,500–28,000 颗沙粒（原型实测见下表）；每颗沙粒保留源色、alpha、旋转角与大小。
- `ART[i].plan()` 为每颗沙粒安排 `delay / dur` 及贝塞尔控制点；统一由 `endAt = max(delay + dur)` 决定何时「落定」。
- 每颗沙粒用二次贝塞尔 `A(sx,sy) → C(cx,cy) → B(x,y)` 从上方落向目标，落定瞬间 `stampGrain` 到落定层 `pileC`；落定层只增不减，所以落沙过程是**不可逆的堆积**，与沙画的气质一致。

**2）各幕参数与实测**

| 幕 | 采样粒径 | 粒子上限 | 实测落定粒数 | 备注 |
| -- | ---- | ---- | ---- | ---- |
| 0 封面 | 默认 | 26,000 | 26,000 | 花体 2026 + 沙丘打满上限 |
| 1 记录 | 默认 | 高 | 8,023–8,045 | 少量飞白与星尘 |
| 2 节奏 | 默认 | 高 | —（约 6,000–9,000 量级） | 12 根沙柱 |
| 3 专注 | 默认 | 高 | 14,698–14,729 | 5 座沙堆 |
| 4 坚持 | 2.7 | 30,000 | 6,329–6,342 | 按日期顺序延迟（`approxDay/365 → 0–1.95s`），像把一年重走一遍 |
| 5 行动 | 默认 | 高 | 5,937–5,949 | 沙环 + 沙字数字 |
| 6 另一面 | 默认 | 高 | 2,554–2,584 | 三枚小勋章，粒数最少 |
| 7 关键词 | 2.9 | 22,000 | 6,902–7,825 | 沙幕另含 5,200 噪点；粒数波动来自采样随机性（见 8.6 待改进） |
| 8 终章 | 2.9 | 28,000 | 28,000 | 沙字 + 三层沙丘 + 飞沙打满上限 |

> 参数来源：`ART[i].grainSize / maxGrains / plan()` 与原型实测 `state().grains`。真实接入建议把 `grainSize` 乘一个 `qualityFactor`（低端机 1.25–1.5），上限同比缩小。

**3）转场与残影**

- 切幕时先 `drawImage(pileC)` 到 `prevC` 作为残影，清空 `pileC`，新幕从 0 开始落沙，残影在 0.55s 内淡出并带轻微缩放。这样两幕之间不是硬切，而是「上一幅沙画被风带走」。
- 首帧切换是即时的（不需要等上一幕完全淡出），保证快速连翻时手感跟手。

**4）环境粒子与微交互**

- 星尘（motes）：全场 90 颗低速漂浮暖色光点，`prefers-reduced-motion` 命中时静止。
- 扬沙（dust）：每次切幕、刮沙、揭晓关键词时喷出 20–80 颗带速度与重力的沙粒，全场硬上限 560 颗，寿命 0.5–1.2s，保证不会因连翻累积开销。
- 刮沙圆环光标：仅在第 7 幕**按住拖动时**绘制（半径约 40px 的暖金细环），避免悬停即出现圆环干扰阅读。
- 按钮/进度点：`transform/opacity/background` 过渡 0.25–0.45s；进度段当前项用亮金 + 轻微延长；`.btn-primary` 带呼吸光晕（`breathe` 2.8s）。

### 5.4 声音设计（本期不实现，预留）

- 落沙声：低音量粉噪/白噪经带通滤波（2–6kHz），随落沙活跃度微调增益。
- 落定提示：每幕沙落定时一记极轻的木鱼/风铃质感短音（≤ 80ms，-24 LUFS）。
- 刮沙：窄带噪声 + 包络跟随拖动速度。
- 默认关闭，用户手动开启后写入 `settings`；WebAudio 在首次用户手势后懒初始化；与系统静音/减少动态偏好联动。
- 验收要求：开启音效后不遮挡任何键盘交互，海报导出/重播不重复叠加音频节点。

### 5.5 字体与降级

- 沙书与标题使用系统字体栈（`--kai` / `--serif`），**不依赖网络字体、无需打包字体文件**，保证离线与许可证干净。代价是不同平台字形略有差异（macOS 的 STKaiti 更秀气，Windows 的 KaiTi 更朴实）——对沙画而言可接受，且视觉回归测试应按平台分别存档基准图。
- 若未来要做品牌定制沙书（固定字形、保证一致），建议用开源可商用楷体（如霞鹜文楷 LXGW WenKai，SIL OFL）经子集化后随应用分发，并只用于 canvas 采样与海报，不进入 DOM 文本。
- 降级顺序：`--kai` 缺字 → `--serif` → 系统默认；关键信息（数字、幕标题、按钮）始终走 DOM 文本，不依赖 canvas 像素。

### 5.6 响应式与适配

- 基准舞台 1440×900；已实测 1280×720 无重叠（第 7 幕弧环与标题留出 ≥ 18px 间距，见 5.2 参数调整）。更小窗口按 `min-width: 960px` 建议窗口最小尺寸，低于 760px 宽时隐藏品牌副标与键位提示、缩窄进度段（原型已内置 `@media (max-width: 760px)` 规则）。
- 高度 ≤ 640px 时：`.ui-top` 上移、标题缩小、`.ui-bottom` 底部间距收紧（原型已内置 `@media (max-height: 640px)` 规则）。若桌面端窗口可任意缩放，建议接入时设 `minHeight: 640`。
- 画布按 `#app` 的 CSS 尺寸 × `min(devicePixelRatio, 2)` 建离屏目标；`ResizeObserver`/`resize` 防抖 200ms 后重建当前幕并保持已揭晓状态。海报固定 1080×1920，与窗口尺寸无关。

---

## 6. 交互设计

### 6.1 操作矩阵

| 操作 | 键盘 | 鼠标 / 触控板 | 触屏 | 行为 |
| ---- | ---- | ---- | ---- | ---- |
| 下一幕 | `→`、`Space`、`Enter`（焦点不在按钮/链接上时） | 点右下圆钮 `>`；滚轮向下（累计 ΔY ≥ 36，冷却 750ms，防触控板连翻） | 点右侧圆钮 | `next()`；若当前是第 7 幕且沙幕未揭晓，先揭晓关键词而不直接跳幕 |
| 上一幕 | `←` | 点左下圆钮 `<`；滚轮向上 | 点左侧圆钮 | `prev()`；封面禁用 |
| 跳到任意幕 | `Home` / `End`（首/末幕，原型） | 点顶部进度条中的任一段（`button.seg`） | 点进度段 | 直接 `enterScene(i)` |
| 开始 | 聚焦「开始落沙」后 `Enter/Space` | 点击 | 点按 | 进入第 1 幕并自然落沙 |
| 第 7 幕刮沙 | —（键盘走「直接揭晓」） | 在沙面上按住拖动；或点文字按钮「不想刮？直接揭晓」 | 手指拖动；或点直接揭晓 | `pointerdown` 落在 `button/a/input/.no-scratch` 上不触发刮沙；用 `setPointerCapture` 保证拖出画布仍连续 |
| 终章导图 | 聚焦「保存海报」后 Enter | 点击「保存海报」 | 点按 | 生成 PNG 并触发下载；成功/失败均有 toast 与 `aria-live` 播报 |
| 重播 | 聚焦「再看一遍」后 Enter | 点击 | 点按 | 清空当前画面并回到封面（不重新请求数据） |
| 退出（接入应用时） | `Esc` | 关闭 TitleBar / 返回 | 系统返回 | 返回来源页并销毁动画循环 |

> 说明：原型中封面不显示底部圆钮与键位提示（隐藏且 `pointer-events: none`）；末幕隐藏下一幕按钮（`controls.is-last`），上一幕按钮居中，避免出现一个灰掉的空按钮叠在沙丘上看不清。

### 6.2 节奏与状态

- **自然播放**：每幕落沙约 1.8–2.9s，落定后**停住**，不会自动跳到下一幕——用户掌握阅读节奏。落定后底部文案延迟约 0.5–0.75s 淡入，给沙画让出注意力。
- **即时跳转**：任意时刻按 `→/Space/点击下一幕` 立刻切到下一幕（不等当前落沙结束）；进度点直达同理。调试模式（`?instant=1`）可直接落到终态。
- **沙幕**：第 7 幕先用约 1.8s 把关键词沙画「落成」，再渐入沙幕（0.65s）。刮开面积达到全屏网格（20×20）的 **16.5%** 即自动揭晓；用户亦可点「直接揭晓」或直接按下一幕。揭晓时沙幕在 0.95s 内淡出、喷一次扬沙、底部 chips/金句/按钮上浮出现（`riseIn` 0.9s，延迟 0.15s）。
- **连续操作保护**：滚轮翻页 750ms 冷却；直接点进度点/方向键不受冷却限制（显式操作总是立即响应）。
- **提示层**：toast 位于底部居中，默认用于导出结果；`#live` 为 `aria-live="polite"` 的视觉隐藏区域，切换幕、揭晓、导出成功/失败都会播报。

### 6.3 无障碍（a11y）

- **减少动态**：`prefers-reduced-motion: reduce` 时（原型 JS 监听 + CSS 媒体查询双保险），沙画直接静态落定、不做飞行与扬沙、所有过渡近 0ms；页面所有内容仍可见、可读、可导出。媒体查询在运行中变化也会实时生效。
- **键盘全通路**：所有操作均可用键盘完成（含「直接揭晓」，不强制鼠标拖动）；所有可交互元素为原生 `button`/`a`；焦点环 `2px solid #ffd9a0`，`outline-offset: 2–3px`。
- **读屏语义**：沙画 canvas 标记 `aria-hidden="true"`；每幕文案在 DOM 的 `<section class="scene-ui" aria-label="…">` 中，非当前幕通过 `inert` 移出焦点与无障碍树；进度段为带 `aria-label` 的按钮并用 `aria-current="step"` 标注当前；计数器 `aria-hidden`；关键状态经 `#live` 播报（「第 3 幕，共 9 幕：时间花在哪儿，沙堆成山」式）。
- **对比度**：主文字 `#f8ead2` 对深底（≈ `#140e09`）约 14:1；金色 `#f2c98a` 约 10:1；次级文字用 68% 暖白（约 7:1）。`ink-faint`（42%）只用于装饰性文字，关键提示（键位提示）已加半透明深色药丸底并提到 62% 不透明度，避免叠在沙丘上不可读。
- **文本可访问**：所有数字与文案均为真实 DOM 文本（可选中、可被翻译/读屏），canvas 仅承载装饰性沙画，不承载唯一信息。
- **无自动音频**、无闪烁（无频率 > 3Hz 的闪烁/频闪）；无全屏缩放动效。

### 6.4 空态、错误与降级

| 情形 | 表现 | 恢复 |
| ---- | ---- | ---- |
| 年度数据读取中 | 暖色舞台底 + 极简沙粒跳动；无白屏 | 数据到达后淡入封面 |
| 读取失败（IPC 报错/超时） | 居中提示「沙画没能打开」+ 错误说明 + 「重试」「返回」 | 重试重新调用 `annual:getSummary` |
| 全年无数据 | 不进入九幕；留白沙面 + 引导按钮「去写第一条日志」 | 返回工作日志页 |
| 数据不足以构成某幕 | 按 4.3 变体规则降级文案/跳过该幕 | 无需用户操作 |
| 画布/字体异常 | 沙画区为空时文案照常显示（DOM 层不依赖 canvas）；捕获 `getContext('2d')` 失败并展示静态海报同款替代图 | 刷新或重试 |
| 长时间停留后台 | `visibilitychange` 隐藏时暂停 rAF，回前台恢复并限制 `dt ≤ 50ms`，避免跳帧 | 自动 |
| 导出失败（ToBlob 返回空/被拦截） | toast「海报生成失败，请重试或截图保存」+ `aria-live` 播报 | 重试 |
| 窗口缩放 | 防抖 200ms 后按新尺寸重建当前幕；已揭晓状态与当前幕保持不变 | 自动 |

### 6.5 状态与界面同步（原型实现约定，接入时沿用）

- 单一状态：`current`（0–8）、`phase`（`idle | raining | ready | veil`）、`revealed`、`veilOn`、`scratching`；UI 只读状态并同步 class：`.is-visible`、`.is-revealed`、`.is-ready`、`.is-scratchable`、`.is-last`。
- 所有幕在同一 DOM 中预生成，通过 `is-visible` 交叉淡入（0.55s）；`syncChrome(i)` 负责进度段、计数器（`01 / 09`）、上下按钮、键位提示、下一幕按钮的 `aria-label`（第 7 幕未揭晓时为「揭晓年度关键词」）。
- 切幕函数 `enterScene(i, { force, noSnap, instant, reveal })` 是唯一入口；`next/prev/replay` 都走它；键盘、滚轮、按钮、进度段共用同一入口，行为一致。

---

## 7. 数据设计（真实口径）

### 7.1 数据源盘点

以 `src/main/db/schema.ts` 为准（Drizzle ORM 定义，snake_case 列名）：

| 表 | 关键字段 | 用于 | 备注 |
| ---- | ---- | ---- | ---- |
| `work_logs` | `id, content, category, created_at, task_id, vector_synced_at, sort_key` | 年度日志数、活跃天、月分布、分类占比、最长连续、单日最多 | `created_at` 写入为 `new Date().toISOString()`（**UTC ISO，带 Z**）；`sort_key` 为冗余排序列，与年度统计无关 |
| `tasks` | `id, title, description, status('todo'\|'in_progress'\|'done'\|'draft'), board_column, position, created_at, updated_at, completed_at, due_date` | 创建/完成/进行中、完成率 | `created_at/updated_at` 为 UTC ISO；`completed_at` 由 SQL `datetime('now','localtime')` 在标记完成时写入（**本地时间字符串，无时区**）；`due_date` 为纯日期字符串 |
| `calendar_events` | `id, type('todo'\|'meeting'), title, description, event_date, start_time, end_time, location, completed, notified, created_at` | 会议场数 | `event_date` 为纯日期（无时区）；会议建议口径 `type='meeting' AND event_date` 落在当年 |
| `articles` / `feeds` | 以 schema 为准（RSS 源、文章、已读状态字段） | 阅读篇数 | 需与 RSS 模块确认「已读」字段与时间字段（见 13 章待确认） |
| `ai_usage_logs` | 以 schema 为准（AI 调用记录） | AI 对话次数 | 确认按「调用次数」还是「会话数」统计；年度口径建议按调用记录条数，文案写「次 AI 对话」 |
| `reports` | `type, date_from, date_to, content, generated_at` | 不直接使用（可作未来「年度报告」联动） | — |
| `settings` | `key, value`（KV） | 记录提示已展示标记、用户偏好（音效、跳过等） | 键名建议加年份：`annual_summary_prompted_2026` |
| 新增 `annual_summaries` | 见 7.4 | 年度汇总缓存 | 新表，需 Drizzle schema + 迁移 |

### 7.2 指标口径定义

| 指标（Payload 字段） | 口径 | 边界与舍入 |
| ---- | ---- | ---- |
| `year` | 统计年份（自然年，本地时区） | 1 月 1 日 00:00:00.000（含）–次年 1 月 1 日 00:00:00.000（不含） |
| `logs.total` | 当年 `work_logs` 行数 | 不排除带 `task_id` 的日志；不含已删除（库中即无） |
| `logs.activeDays` | 当年有 ≥ 1 条日志的本地日期数 | 去重；闰年最多 366 |
| `logs.avgPerActiveDay` | `total / activeDays` | 保留 1 位小数；`activeDays = 0` 时为 0 |
| `logs.prevTotal` / `logs.deltaPct` | 上一年同口径总数；`round((total - prev)/prev*100)` | `prev = 0` 时 `deltaPct = null`，UI 隐藏同比片段；`deltaPct` 为负时文案改「少 X%」 |
| `monthly[0..11]` | 当年每月日志条数（本地月） | 长度 12，无数据月份为 0；`peakMonth = argmax`（并列取较早月） |
| `monthly` 超 100 条的月份数 | `monthly.filter(v => v > 100).length` | 文案用，不单独存 |
| `categories[]` | 按 `category` 聚合；空串/null/纯空白归为「未分类」 | 取条数前 5；如多于 5 类，其余合并为「其他」；`share` 用最大余数法补齐到合计 100；`count` 为原始条数 |
| `longestStreak` | 当年本地日期升序去重后最长连续 +1 天的天数 | 仅当年内，不跨年拼接；并列取最早；`longestStart/longestEnd` 存本地日期 `YYYY-MM-DD` |
| `bestDay` | 当年单日日志数最大的一天 | 并列取最早；`bestDay = { date, count }` |
| `tasks.created` | `created_at` 落在当年的任务数 | 全部状态 |
| `tasks.completed` | `completed_at` 落在当年的任务数 | 若历史数据 `status='done'` 但 `completed_at` 为空：本期不计入，单列数据质量告警（见 7.3） |
| `tasks.inProgress` | 当前 `status IN ('in_progress')` 且 `created_at` 在当年的任务数 | 或按 `board_column` 非 done 统计？**待评审确认**（建议与看板「进行中」列定义一致） |
| `tasks.rate` | `round(completed / created * 100)`（`created = 0` 时 0） | 原型 438/512 = 85.5% → 86% |
| `side.meetings` | 当年 `calendar_events` 中 `type='meeting'` 的场次 | 建议不论 `completed` 均计入；如评审要求「已开的会」则加 `AND completed = 1` |
| `side.readArticles` | 当年已读文章篇数 | 口径与字段待与 RSS 模块确认（见 13 章） |
| `side.aiChats` | 当年 AI 调用/对话次数 | 口径待确认（按条或按会话）；若某模块无数据则计 0，并在 4.3 规则下决定是否跳过第 6 幕 |
| `persona` | 规则函数 `pickPersona()` 生成（见 4.4、7.6） | 纯函数、可单测；输入为上述聚合结果 |

### 7.3 时间口径：必须避开的「时区坑」

这是接入真实数据时**最容易出错、也最容易被用户发现**的地方，单独强调。

**现状（需要正视）**

1. `work_logs.created_at` 用 JS `new Date().toISOString()` 写入，是 UTC 时刻（带 `Z`）。
2. 现有 `getStats(days)`（`src/main/db.ts`，约 479–553 行）用 SQL 的 `date(created_at)` 对日志分桶，同时用 `datetime('now', '-N days', 'localtime')` 做时间下界，并把 `tasks.completed_at`（SQLite `datetime('now','localtime')` 写入的本地时间字符串）直接按字符串比较。
3. `date(created_at)` 对带 `Z` 的 UTC 字符串取的是 **UTC 日期**，不是用户本地日期；`datetime('now','localtime')` 则是本地时间。两者混用导致：UTC+8 用户在 **00:00–07:59** 写的日志会被归到「前一天」；在夏令时切换日、跨时区出差时也会漂移。一个本地 `2026-03-19 00:30` 的日志实际存成 `2026-03-18T16:30:00.000Z`，`date(created_at)` 得到 `2026-03-18`，**单日计数、活跃天、连续天数、月度归属全部可能错位**。
4. `tasks.completed_at` 为无时区本地字符串，与 UTC ISO 字符串直接比较/排序同样是苹果比橘子。

**年度总结的统一口径**

- 对「写入即 UTC ISO（带 Z）」的列（`work_logs.created_at`、`tasks.created_at`、`tasks.updated_at`、可能的 `ai_usage_logs.created_at`）：**先用本地时区算出年度的起止时刻，转成 UTC ISO 做半开区间过滤**，再在 JS 里按**本地日期**分桶：
  ```ts
  const year = 2026;
  const start = new Date(year, 0, 1, 0, 0, 0, 0);       // 本地 1 月 1 日 00:00
  const end   = new Date(year + 1, 0, 1, 0, 0, 0, 0);   // 本地次年 1 月 1 日 00:00
  const logs = db
    .prepare('SELECT created_at, category FROM work_logs WHERE created_at >= ? AND created_at < ?')
    .all(start.toISOString(), end.toISOString());        // [?] 半开区间，自动适配闰年与夏令时
  const localDay = (v: string) => {
    const d = new Date(v);                               // 带 Z，明确是 UTC 时刻
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // getFullYear 等按本地时区取值
  };
  ```
- 对「本地时间字符串、无时区」的列（当前 `tasks.completed_at`，形如 `YYYY-MM-DD HH:MM:SS`）：**不要 `new Date(v)` 后与 UTC 比较**；直接与同样格式的本地边界字符串做半开区间比较（字符串格式固定时字典序即时间序）：
  ```ts
  const pad = (n: number) => String(n).padStart(2, '0');
  const toLocalSql = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const done = db
    .prepare('SELECT completed_at FROM tasks WHERE completed_at >= ? AND completed_at < ?')
    .all(toLocalSql(start), toLocalSql(end));
  // 取本地日期直接 slice(0, 10)，因为字符串本身就是本地时间
  ```
- 对纯日期列（`event_date`、`due_date`）：直接用 `event_date >= '2026-01-01' AND event_date <= '2026-12-31'`，无时区问题。
- **禁止**在年度统计中复用 `date(created_at)` / `strftime('%Y-%m', created_at)`（除非先 `strftime(..., 'localtime')`，但 SQLite 的 `localtime` 依赖系统时区且不可注入时区，不如 JS 显式分桶可测）。
- 如果将来要支持「用户在 A 时区统计、在 B 时区查看」或「年度口径必须与某固定时区一致」，在 `annual_summaries` 的 payload 中记录 `timezone` 与 `tzOffsetMinutes`，并在 `fingerprint` 中纳入时区，切换时区自动重算。
- **顺带修复建议**：把 `tasks.completed_at` 的写入改成应用层 `new Date().toISOString()`（或另加 `completed_at_utc` 列做迁移），并在修复现有 `getStats` 的混合口径问题后，让「统计页」和「年度总结」共用同一套日期工具（`src/shared/date-bucket.ts`：`toLocalDayKey`, `yearRangeUtc`, `yearRangeLocalSql`），避免两处口径再次漂移。

### 7.4 查询、缓存与失效

**取数**（全部按 7.3 的边界；表规模：典型 3–10 年数据、每年 1,000–5,000 条日志、几百条任务/事件，全量取行到 JS 聚合在 10ms 量级，无需复杂 SQL）：

```sql
-- 日志：一次取两列（当年 + 上一年总数可合并为一条查询）
SELECT created_at, category FROM work_logs WHERE created_at >= :startUtc AND created_at < :endUtc;
SELECT COUNT(*) FROM work_logs WHERE created_at >= :prevStartUtc AND created_at < :startUtc;

-- 任务：创建与完成分别归属，避免 OR 导致索引失效
SELECT created_at, status FROM tasks WHERE created_at >= :startUtc AND created_at < :endUtc;
SELECT completed_at FROM tasks WHERE completed_at >= :startLocal AND completed_at < :endLocal;

-- 会议、阅读、AI 对话
SELECT COUNT(*) FROM calendar_events WHERE type = 'meeting' AND event_date >= :y1 AND event_date <= :y2;
-- 阅读 / AI 对话按 schema 实际字段补充（见待确认清单）
```

**缓存表**（新增，Drizzle schema + 迁移）：

```sql
CREATE TABLE IF NOT EXISTS annual_summaries (
  year INTEGER PRIMARY KEY,            -- 统计年份
  payload TEXT NOT NULL,               -- AnnualSummaryPayload 的 JSON
  schema_version INTEGER NOT NULL,     -- 负载结构版本；不匹配即重算
  timezone TEXT NOT NULL,              -- 生成时的本地 IANA 时区
  fingerprint TEXT NOT NULL,           -- 数据指纹：各表 count + max(id) + max(updated_at) 拼接
  generated_at TEXT NOT NULL           -- ISO UTC
);
```

- **失效判定**：`getAnnualSummary(year, { force })` 先算轻量 `fingerprint`（几条 `COUNT/MAX` 查询，< 1ms）；若缓存行存在、`schema_version` 与当前一致、`timezone` 与当前一致、`fingerprint` 一致，则直接返回缓存；否则重算并 upsert。前端「重新生成」按钮传 `force: true`。
- **为何缓存**：九幕动画启动前不必等待多次查询；海报导出/重播/跨页面重进都命中缓存；后续若要「年度报告」或分享小卡片也能复用同一 payload。
- **版本化**：`schema_version` 是整数常量（`ANNUAL_SUMMARY_SCHEMA_VERSION`），每次 payload 字段增删改都 +1。

### 7.5 数据契约

完整 TypeScript 接口与演示 JSON 见附录 B。要点：

- 所有日期字段（`longestStart/longestEnd/bestDay.date`）为**本地日期** `YYYY-MM-DD`，不携带时区。
- `deltaPct: number | null`；`monthly: number[]` 固定长度 12；`categories` 最多 5 项且 `share` 合计 100。
- 文案模板的所有空槽都可由 `null`/0 触发降级（4.3）。
- `persona: { keyword: string; meaning: string; chips: [string, string, string] }`（chips 不足 3 个时由规则补足或重复语义不同的项，实现时保证非空字符串）。

### 7.6 关键词与隐私

- 规则函数 `pickPersona(summary)` 在**主进程**运行（不把明细数据发到渲染层以外），返回 `{ keyword, meaning, chips }`；关键词是枚举集合（见 4.4），`i18n` 文案 key 与枚举一一对应，避免自由文本带来越权/注入/翻译问题。
- AI 润色（后续增强）：仅把**聚合后的数字与分类名**（不含 `work_logs.content` 原文）在用户显式开启后发送给用户自选模型，生成一句不超过 30 字的金句；生成失败/超时回退规则文案；结果缓存进 `annual_summaries.payload`，不重复请求。默认关闭，隐私优先。
- 所有数据与海报生成均在本地；不上传任何行为数据。若产品后续需要匿名统计「打开率/导出率」，仅上报事件名与年份，不携带任何数值。

---

## 8. 技术方案

### 8.1 渲染路线选型

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| ---- | ---- | ---- | ---- | ---- |
| A. DOM + CSS 沙效 | 用 SVG 滤镜/图片遮罩/大量 DOM 粒子模拟沙粒 | 文本天然可访问、实现快 | 无法做到 2 万+ 独立沙粒的堆积与飞散；滤镜性能差且各端不一致；刮沙要整块重绘 | 否 |
| B. 纯 WebGL / Three.js 全粒子 | 把目标画渲染进纹理，在片元/顶点着色器里做粒子 | 粒子上限高、可加景深 | 字体采样仍需 2D canvas；需要额外 GPU 管线与着色器维护；在集显、远程桌面、旧驱动上兼容性与功耗不稳定；海报导出还要再走一遍离屏渲染；调试成本高 | 否（作为 V2 可选增强） |
| C. 纯 Canvas 2D 全粒子逐帧重绘 | 每帧把全部已落定 + 飞行中粒子重绘一遍 | 逻辑简单 | 28,000 颗 × 60fps 的小圆绘制在 1080p+DPR2 下开销过高，且每帧重画已落定粒子毫无意义 | 否 |
| **D. Canvas 2D + 两阶段混合管线（选用）** | 目标画先在 2D 离屏画布绘制并采样为粒子；落定时只写一次到「落定层」；每帧只重绘飞行中粒子并合成 | 零新增依赖；确定性采样（固定种子）；落定层 O(1) 合成；与海报导出、字体渲染共用同一套 2D 绘制函数；DOM 承载全部文本，可访问性天然满足；刮沙用 `destination-out` 直接实现 | 单帧全屏尺寸上限受 canvas 尺寸限制（1080p/4K OK）；极低端设备仍需 quality 降级 | **采用** |

> 说明：现行 `package.json` 中已有 `three`、`motion`、`glisse` 等依赖；本方案刻意**不引入任何新依赖**，也不复用 `motion`（动画全部由 rAF 状态机直接驱动，确保落沙时序、可测试接口 `__Sand` 与海报导出完全可控）。若后续需要 3D 沙丘层次，可仅把背景层替换为 WebGL，不影响本管线。

### 8.2 两阶段混合管线

```
               ┌───────────── 进入第 i 幕 ─────────────┐
               │ 1. 画目标：ART[i].draw(targetCtx, env) │
               │ 2. 采样：sampleGrains(...) → grains[]  │
               │ 3. 排程：ART[i].plan(grains, rnd, env) │
               └───────────────────────────────────────┘
                                │
                     rAF 每帧（t = now - sceneStart）
                                │
   飞行中粒子: s = (t - delay)/dur  ── s<1 ──> 贝塞尔位置 + 微小抖动 → 合成
                                └ s≥1 ──> stampGrain(pileCtx, g)（只写一次）→ landed[]
                                │
   合成顺序（render 每帧，全部同尺寸叠放）：
     clear → pileC（落定层）→ flying（飞行中粒子）→ veilC（仅第 7 幕）
           → motes（星尘）→ dust（扬沙）→ scratch cursor（仅拖动时）
   CSS 层：stage-bg（暖光）+ canvas#stage + .grain（颗粒/暗角）
   DOM 层：#uiLayer（文案/交互）> canvas > 背景
```

**步骤 1：目标绘制**（每幕一个纯函数）

- `ART[i].draw(ctx, { w, h, cx, cy })`：只依赖 2D context 与尺寸，不读全局状态；离屏目标画布按 `w = appWidth * dpr` 建立；`dpr = min(devicePixelRatio, 2)`（quality=low 时 ≤1.25）。
- 绘制时大量使用 canvas 渐变（`vgrad / rg / AG`）、径向光晕、`sandText`（系统字体 → 离屏采样），配色集中在 `PAL` 与每幕局部常量，避免散落魔法色。

**步骤 2：像素采样**（`sampleGrains`）

```ts
// 伪代码：网格扫描 + alpha 加权 + 多重采样抖动
const step = grainSize * dpr;                 // 原型 grainSize 2.55–2.9（CSS px）
for (let y = 0; y < H; y += step) {
  for (let x = 0; x < W; x += step) {
    for (let sub = 0; sub < 2; sub++) {       // 2×2 子采样降低空洞
      const px = x + (Math.random() - 0.5) * step + offsetX;
      const py = y + (Math.random() - 0.5) * step + offsetY;
      const [r, g, b, a] = samplePixel(x, y);
      if (a < alphaMin) continue;             // 原型 alphaMin 约 18–24/255
      if (rnd() > a) continue;                // alpha 作为保留概率
      grains.push({ x: px, y: py, r, g, b, a: 0.55 + 0.45 * rnd(),
                    size: step * (0.36 + 0.64 * rnd()), rot: rnd() * TAU, bright: rnd() });
    }
  }
}
if (grains.length > maxGrains) { /* 加权随机降采样到 maxGrains */ }
shuffle(grains, rnd);
```

- 采样结果完全由 `ART[i].seed` 驱动（`mulberry32`），同一版本下每次进入同一幕得到同一幅沙画 —— 这是视觉回归与海报一致性的前提。
- 采样后得到的 `grains` 约为原始像素采样的 45–60%，既保留字形/轮廓，又有颗粒疏密。
- 海报导出使用同一 `draw` 函数直接在 1080×1920 画布绘制（`staticFromDraw`），不走动画采样：对海报的线性渐变画布直接 `globalAlpha` 叠加 + 可选边缘 `fade`（smoothstep 对 x 边 17%、y 边 24% 淡出）避免矩形硬边，再叠加颗粒与文字层。

**步骤 3：排程**（`ART[i].plan`）

- `planRain()`：通用「从上方随风落入」——`funnel`（横向收拢半径占宽比）、`jitter`（落点抖动 px）、`delayFn(g)`（0–2s 延迟）、`durMin/durRange`（单粒飞行时长）。
- 各幕差异：第 4 幕 `delayFn` 按年序（`approxDay/365 * 1.95s`），像重走一年；第 8 幕 `delayFn` 按 `(1 - y/h) * 0.72 + rnd*1.05`，字先落、沙丘随后；第 7 幕若为沙幕覆盖则同终章按垂直顺序落。
- 曲线：`P(s) = (1-s)²·A + 2s(1-s)·C + s²·B`，`C = { x: lerp(A.x, B.x, 0.55) + (rnd-0.5) * jitter * 2, y: A.y + (B.y - A.y) * 0.38 }`（随风抛物线下落）；`s` 用 `easeOutQuad/近似`（原型 `s → 1-(1-s)²` 或线性，按 `planRain` 实现为准）。
- 每幕 `endAt = max(delay + dur)` 即「落定时刻」：此时 `phase` 从 `raining | veil` 进入 `ready` 并触发 `syncChrome` / 文案显隐 / `#live` 播报。

**步骤 4：动画状态与生命周期**

```ts
interface SceneState {
  art: ArtSpec; total: number; landed: Grain[];
  flying: Grain[];           // 按 delay 排序的队列 + 指针，逐帧取出
  startAt: number; endAt: number;
  phase: 'raining' | 'ready' | 'veil';
}
```

- `enterScene(i, opts)`：`stopLoop()` → 切 `current` → 若 `!force && snap` 等上一幕残影？否：总是即时；`prevC ← drawImage(pileC)` + `prevT0` → 重建 `pileC` → 构建新 `SceneState`（instant / reduced 时直接 `stamp` 全部粒并 `phase = ready`，第 7 幕 `phase = veil` + `veilOn=true`）→ 更新 UI → 启动循环。
- `pileC` 全局一张，每幕进入时清空并复用；`targetC` 全局一张复用；`veilC` 仅第 7 幕创建并在离开时释放；残影 `prevC` 全局一张，`render()` 中按 `age = (now - prevT0)/550ms` 以 `globalAlpha = 1 - age` 合成并做 1.02→1.0 的轻微缩放（可选），1 个 `drawImage` 的成本。
- **星尘 motes**：90 个 `{ x, y, vx, vy, r, phase, twinkle }`，速度 3–10 px/s、正弦闪烁，`update(dt)`；`reduced` 时位置静止、闪烁关闭。
- **扬沙 dust**：`spawnDust(x, y, n, speed)` 在切幕（顶部随机喷 40 颗）、刮沙（每段 1–2 颗）、揭晓（60 颗）触发；每颗带速度、重力（+900px/s²）、阻力 0.985、寿命 0.5–1.2s、alpha 随寿命衰减；全场上限 560 颗，超出丢最旧。
- **rAF 循环**：`dt = min(now - last, 50) / 1000`；`document.hidden` 时 `stopLoop()`，`visibilitychange` 回前台重启（防后台节流后跳帧，也让资源在不看时不空转）。
- **resize**：防抖 200ms → `sizeCanvases()` 重设 dpr 尺寸 → 释放 `scenes` 缓存 → `initMotes()` → 以 `force + noSnap` 重进当前幕（保留已揭晓状态与当前 UI）；第 7 幕已揭晓则跳过沙幕直接 `ready`。
- **卸载**：取消 rAF、清理 `ResizeObserver`/事件监听、释放离屏 canvas 引用（React 接入时放在 `useEffect` cleanup）。

### 8.3 性能预算与降级

| 项 | 预算 / 实测（原型） | 说明 |
| ---- | ---- | ---- |
| 每幕粒子上限 | 2,600–30,000 | 见 5.3 表；最大为封面/终章 26k/28k |
| 目标画采样耗时 | 约 20–40ms / 幕（1440×900，DPR1） | 进入幕时一次性；可 `requestIdleCallback` 预采样下一幕（V1.1） |
| 每帧绘制 | 飞行粒子 + 1 次 `pileC drawImage` + 90 motes + ≤560 dust | 落定后几乎只合成静态层，典型 60fps |
| 落定耗时 | 1.8–2.9s（随幕） | 封面 2.6s；`instant=1`/reduced 为 0 |
| 内存 | `pileC + targetC + prevC + veilC ≈ 4 × (w×dpr) × (h×dpr) × 4B` | 1440×900×DPR2 ≈ 4×20.7MB ≈ 83MB，离开页面即释放；预算上限 ≤150MB 增量 |
| 海报导出 | 1.2–2.1s（1080×1920，DPR1） | 导出过程中 UI 可加「生成中…」状态防重复点击 |
| 首帧进入 | 采样 + 首次合成 ≤150ms | 进入幕之前页面已有背景光与加载态，无白屏 |

**降级策略**（按优先级）

1. `prefers-reduced-motion: reduce`：不播放飞行与落沙（全部直接落定）、扬沙与星尘静止、UI 过渡 0ms；海报与全部文案不受影响。**运行中切换也实时生效**（原型通过 `matchMedia change` 重新落定当前幕）。
2. `quality = 'low'`（可通过 `navigator.hardwareConcurrency ≤ 4` 或连续 2 幕平均帧率 < 45fps 自动切换，并持久化到设置）：`grainSize × 1.35`、`maxGrains × 0.55`、`dpr ≤ 1.25`、motes 减半。粒子变稀但轮廓保持（采样自适应）。
3. 极端低端（`saveData` 或 WebGL/canvas 失败）：跳过动画直接展示静态海报式画面 + 文案（DOM 层完整）。

### 8.4 海报导出管线

```
buildPosterCanvas()  // 1080 × 1920，独立离屏 canvas，DPR 固定 1
 ├─ 背景：深褐竖向渐变 + 顶部暖光 + 底部暗角 + 细颗粒噪点
 ├─ 顶栏：● JotMe · 年度沙画 | 年份 + 右上「ANNUAL SUMMARY」
 ├─ 主标题「落沙成岁」+ 副标「把 [year] 年的 [N] 条工作日志，落成一幅沙画」
 ├─ 年份沙画：staticFromDraw(ART[0].draw, seed, fade 0.9) 叠在沙丘上（无硬边）
 ├─ 2×3 数据格：条工作日志 / 个活跃天 / 最长连续(天) / 项任务完成 / % 任务完成率 / % 最佳分类占比；冷启动 0 数据自动降级
 ├─ 关键词区：「关键词 · KEYWORD」→ drawKeyword 沙书（ART[7] 的 draw）→ 金句 meaning → chips 文字
 ├─ 页脚：每一步都算数 · 每一粒沙，都是一次认真工作 + 多行说明（据实拼接）+ JOTME · 年份 · 同比
 └─ 返回 canvas → toBlob('image/png') → <a download="JotMe-年度沙画-[year].png"> → revokeObjectURL
```

- 复用 ART 的 `draw` 函数（纯 2D，不依赖动画状态），保证屏幕所见与海报一致；海报文字全部由同一份 payload + i18n 模板生成，不出现原型硬编码数字。
- `savePoster()` 返回 `{ ok, error? }` 并触发 toast + `aria-live`：成功「海报已保存到下载文件夹」、失败「海报生成失败，请重试或截图保存」。
- 后续可选：调用 `navigator.share({ files })` 系统分享（需 Electron 对应版本支持）、复制到剪贴板、保存到用户选择路径（`dialog.showSaveDialog`，主进程负责写文件）。

### 8.5 模块划分（接入时的建议落点）

| 路径 | 职责 |
| ---- | ---- |
| `src/shared/annual.ts` | `AnnualSummaryPayload` 类型、Zod schema（`AnnualGetSummarySchema`、payload schema）、关键词枚举、常量 `ANNUAL_SUMMARY_SCHEMA_VERSION` |
| `src/shared/date-bucket.ts` | 本地日期/年度边界工具：`toLocalDayKey`、`yearRangeUtc`、`yearRangeLocalSql`、`getLocalYear`（统一时区口径，见 7.3） |
| `src/main/db/annual-queries.ts` | 年度查询与聚合（纯函数 + 依赖注入 db，便于单测）、`pickPersona` 主进程规则、`fingerprint` 计算 |
| `src/main/annual.ts` | `getAnnualSummary(year, { force })` 带缓存、并发去重（同一年份同时请求共享同一 Promise）、错误包装 |
| `src/main/ipc/annual.ipc.ts` | `guardedHandle('annual:getSummary', AnnualGetSummarySchema, ...)`（与 `worklog.ipc.ts` 同款模式；具体 `guardedHandle` 的返回/错误约定以现有实现为准） |
| `src/main/db/schema.ts` + 迁移 | 新增 `annual_summaries` 表定义与迁移 SQL（见 7.4） |
| `src/preload/index.ts` / `index.d.ts` | `window.api.annual.getSummary({ year, force? })` 与类型声明 |
| `src/renderer/src/features/annual-summary/AnnualSummaryPage.tsx` | 页面壳：取数、状态（loading/error/empty/ready）、错误边界、挂载/卸载引擎 |
| `.../engine/` | `grains.ts`（采样）、`plan.ts`（planRain 等）、`engine.ts`（状态机+合成）、`motes.ts`、`dust.ts`、`quality.ts`、`types.ts` |
| `.../art/` | `index.ts`、`draw-utils.ts`（渐变/沙字/散射）、`cover.ts`、`logs.ts`、`rhythm.ts`、`focus.ts`、`streak.ts`、`action.ts`、`beyond.ts`、`keyword.ts`、`finale.ts`（每个导出 `{ name, grainSize, maxGrains, seed, draw, plan? }`） |
| `.../scenes/` | 九幕 DOM 文案与交互（或单文件 `SceneLayer.tsx` + 条件渲染，结构与原型 `.scene-ui` 对齐，便于视觉回归） |
| `.../poster/buildPoster.ts` + `download.ts` | 海报合成（canvas 2D）与下载触发（toBlob → ObjectURL → a[download]） |
| `.../hooks/useAnnualSummary.ts`、`usePrefersReducedMotion.ts`、`useSandEngine.ts` | 数据加载/重试、减少动态偏好、引擎生命周期 |
| `src/renderer/src/i18n/locales/{zh-CN,en-US}/annual.ts` | 年度总结全部文案键（含关键词枚举译文与金句模板） |
| `src/renderer/src/router.tsx` | 新增 `/annual-summary` 懒加载路由（见 9.1） |
| `src/renderer/src/config/navigation.ts` | 导航入口与图标注册（可选：洞察分组）；banner 触发判断 |
| 组件 | 首页年度回顾 Banner、设置页「年度回顾」入口 |

**实际落地文件（v1.1）**——上表为规划落点，最终收敛为以下结构：

| 路径 | 职责 |
| ---- | ---- |
| `src/shared/annual.ts` | 类型、Zod schema、纯函数聚合（`aggregateAnnual`）、人格与数据驱动关键词（`pickAnnualPersona`、`deriveAnnualKeywords`） |
| `src/main/annual.ts` / `src/main/ipc/annual.ipc.ts` | `getAnnualSummary()` 查询、指纹缓存与 `annual:getSummary` IPC |
| `src/renderer/src/features/annual-summary/AnnualSummaryPage.tsx` | 页面壳：取数、加载/错误/留白/就绪状态、主题观察、音乐生命周期、海报下载、屏幕阅读器播报 |
| `.../AnnualScenes.tsx` + `copy.ts` | 九幕 DOM 文案层与全部中英文文案（含关键词释义模板、音乐开关文案） |
| `.../engine.ts` | 沙画播报引擎 `SandEngine`：落沙转场、刮沙揭晓、键盘/滚轮/按钮导航、`setArtContext()` 主题热更新 |
| `.../palette.ts` | 从 JotMe 主题 token 派生浅色/深色两套 `ArtPalette` 与关键词色板 |
| `.../art.ts` | 九幕沙画绘制（`ANNUAL_ART`），全部使用 `ArtPalette` 令牌 |
| `.../model.ts` + `types.ts` + `utils.ts` | payload → 视图模型（日期、人格与关键词本地化、海报指标）、类型、随机/数值工具 |
| `.../poster.ts` | 1080×1920 海报合成（浅/深两套版式，跟随主题与关键词胶囊） |
| `.../music.ts` | Web Audio 实时合成的五声音阶背景乐（无外部资源，手势触发，可暂停/继续/销毁） |
| `.../annual-summary.css` | `.annual-sand` 作用域样式（浅色玻璃默认 + 深色适配，`--as-*` 语义变量） |

---

## 9. 接入 JotMe 方案

### 9.1 路由与入口

- **路由**：`src/renderer/src/router.tsx`（`createHashRouter`）中在 `TitleBarLayout` 的子级新增一条与 `NavLayout` **平级**的懒加载路由：
  ```tsx
  { path: 'annual-summary', lazy: () => import('./pages/AnnualSummaryPage') }
  // 组件内：export const Component = AnnualSummaryPage（或 lazy 约定），handle 可带 { fluid: true }
  ```
  放在 `NavLayout` 之外的原因：沙画是沉浸式深色小剧场，需要整窗深褐舞台，不应叠在浅色侧栏/顶部导航里（浅色玻璃 UI 与暗色沙台冲突，且侧栏会压缩舞台宽度）。`TitleBarLayout` 保留系统标题栏与窗口拖拽区即可。如果产品更希望保留侧栏，也可以挂在 `NavLayout` 下并在路由层给 `<body>`/根节点加 `annual-immersive` class 覆盖背景与隐藏侧栏 —— 二者取其一，需评审确认（见 13 章问题 10）。
- **导航入口**（不是把年度总结塞进主导航常驻）：
  1. `navigation.ts` 的 `NAV_SECTIONS` 在「洞察（insights）」分组加入 `{ key: 'annual', path: '/annual-summary', icon: 'Sparkles', labelKey: 'nav.annual' }`（图标名以现有 icon 注册表为准）；`flattenNavItems()` 会自动把它纳入命令面板/搜索，`TOP_NAV_ORDER` 不需要改。
  2. **限时 Banner**（主要入口）：每年 12 月中旬至次年 2 月底，若本年（或上一年，按 13 章问题 1 的确认）日志数 ≥ 20，在工作日志首页顶部显示一张低干扰横幅「你的 2026 年度沙画已备好 · 落沙成岁 →」，点击进入 `/annual-summary?year=2026`；用户关闭后写 `settings` KV `annual_summary_prompted_2026 = '1'`，当年不再出现。
  3. **统计页**右上角次级按钮「年度总结」与**设置页**「年度回顾 › 查看 2026 年度沙画」作为常驻兜底入口。
- **不默认自动跳转/全屏弹窗**开屏播放：年度报告类产品（网易云、QQ 音乐）用全屏开屏页是因为它们是内容消费型产品；JotMe 是生产力工具，用户打开应用通常有明确任务。首次展示仅用 Banner，不打断工作流。若产品希望 1 月首次启动自动弹出，可做成选项（默认关闭）。

### 9.2 IPC、Preload 与类型

```ts
// src/shared/annual.ts
export const AnnualGetSummarySchema = z.object({
  year: z.number().int().min(2000).max(2100),
  force: z.boolean().optional(),
});
export type AnnualGetSummaryInput = z.infer<typeof AnnualGetSummarySchema>;

// src/main/ipc/annual.ipc.ts —— 与 worklog.ipc.ts 同款守卫模式
guardedHandle('annual:getSummary', AnnualGetSummarySchema, (data) =>
  ok(getAnnualSummary(data.year, { force: data.force }))
);
// 说明：请对照 worklog.ipc.ts 现有 guardedHandle/ok 约定（返回值/异常包装形式）保持一致

// src/preload/index.ts 中 api 对象新增
annual: {
  getSummary: (data: AnnualGetSummaryInput) => ipcRenderer.invoke('annual:getSummary', data),
},
// src/preload/index.d.ts 同步补充 window.api.annual 类型
```

- 所有聚合在**主进程**完成；渲染进程只拿到 `AnnualSummaryPayload`（不含日志原文）。
- 主进程 `getAnnualSummary` 内部做 7.4 的缓存命中/重算/upsert；`year` 必须为整数，非法参数由 Zod 拦截。
- 错误走现有 IPC 错误通道（toast/错误态由页面展示），不向用户暴露堆栈。

### 9.3 触发时机与默认年份

- 推荐规则（待确认）：`month ∈ [0..10]`（1–11 月）默认看**上一年**的完整年度；`month === 11`（12 月）默认看**当年**（截至当前的「年度进行时」版本，文案自动从「这一年」改为「这一年，还在继续」）。入口链接带 `?year=` 显式年份，解析规则集中在 `resolveAnnualYear(now)`。
- 12 月中旬 Banner 展示条件：目标年份 `logs.total ≥ 20`；读缓存 payload 判断，无需完整重算（缓存未命中则用 `COUNT` 轻量查询）。
- 对于 `logs.total < 20` 的用户不展示 Banner、导航入口进入时显示空态/数据不足变体（见 4.3）。

### 9.4 i18n

- 文案键建议：`annual.nav`、`annual.banner.*`、`annual.cover.*`、`annual.scenes.{logs,rhythm,focus,streak,action,beyond,keyword,finale}.*`、`annual.persona.{deep_worker,explorer,craftsman,builder,steady,connector,thinker,balancer}.{keyword,meaning}`、`annual.poster.*`、`annual.errors.*`。中英文两份（`zh-CN`、`en-US`），用 `t()` 取值，模板变量（年份、数量、月份）以 `{n}` 占位并在渲染层用 `Intl.NumberFormat(locale)` 格式化数字。
- 关键词与金句：`persona.keywordKey`（枚举）在渲染层查 `annual.persona.<key>.keyword`；沙书字体按语言选择 `--kai`（中文）或 `Georgia, 'Times New Roman', serif`（英文），字号按测量宽度自适应缩放（`measureText` 限宽，英文单词如 "Deep Worker" 自动缩小，≤ 0.8 舞台宽）。
- 需要英文母语审校的项：8 个关键词及金句、chips 句子、海报说明行。

### 9.5 改动清单总览

| 区域 | 文件（新增 / 修改） |
| ---- | ---- |
| 共享 | 新增 `src/shared/annual.ts`、`src/shared/date-bucket.ts` |
| 主进程 | 新增 `src/main/db/annual-queries.ts`、`src/main/annual.ts`、`src/main/ipc/annual.ipc.ts`；修改 `src/main/db/schema.ts`、迁移文件、`src/main/ipc/index.ts`（注册 handler，按现有结构） |
| Preload | 修改 `src/preload/index.ts`、`src/preload/index.d.ts` |
| 渲染进程 | 新增 `src/renderer/src/features/annual-summary/**`、`src/renderer/src/pages/AnnualSummaryPage.tsx`（或 features 内导出）、`src/renderer/src/i18n/locales/{zh-CN,en-US}/annual.ts`；修改 `src/renderer/src/router.tsx`、`src/renderer/src/config/navigation.ts`、工作日志首页（Banner）、设置页、统计页 |
| 资源/配置 | 无新增 npm 依赖；可选新增开源楷体子集字体（见 13 章问题 7） |
| 文档 | 本设计文档 + 原型 HTML；实现完成后补 `CHANGELOG.md` 与用户文档 |

---

## 10. 测试与验收

### 10.1 单元测试（Vitest）

| 对象 | 用例要点 |
| ---- | ---- |
| `date-bucket` | 本地 `2026-01-01 00:30`（UTC+8，对应 `2025-12-31T16:30Z`）归入 2026 而非 2025；本地 `12-31 23:30` 归入当年；闰年 2 月 29 日；年度边界半开区间 `[start, end)`；`America/Los_Angeles`、`UTC`、`Asia/Shanghai` 三时区下用 `TZ` 环境变量跑同一组断言 |
| `aggregateAnnual` | 空库 → 全 0 + `deltaPct=null`；`prev=0` 不除零；分类为空/null/空白 → 「未分类」；超过 5 类合并为「其他」且 `share` 用最大余数法合计 100；并列峰值取较早月份；`longestStreak` 不跨年拼接、并列取最早；`bestDay` 并列取最早；`completed_at` 为空不崩、不计入完成数 |
| `pickPersona` | 8 个关键词的阈值边界（表驱动），至少覆盖：纯日志高频、任务高完成率、多分类均衡、AI 高频、会议多、高连续低总量、低活跃回归、默认兜底；输出 chips 恒为 3 项 |
| `fingerprint` | 插入/更新/删除日志、任务、事件后指纹变化；不变时命中缓存；`schema_version` 变更强制重算 |
| `getAnnualSummary` | 缓存命中不重复查询（mock 计数）；并发两次请求只计算一次；`force` 绕过缓存；payload 通过 Zod schema 校验 |

### 10.2 集成 / E2E（Playwright Electron）

- **视觉回归**：九幕各自在 `1440×900`、`1280×720`、`1920×1080` 落定后截图（`?scene=N&instant=1&reveal=1` 或生产调试参数仅在 dev 构建启用）；同一平台基线图比对；另存 `prefers-reduced-motion` 版本。原型阶段已用同思路做人工检查（`shots/` 截图）。
- **交互流程**：封面「开始落沙」→ 逐幕 `→/Space` → 第 7 幕鼠标拖刮自动揭晓（6 条横拖达到 16.5% 阈值）→ 终章 → `保存海报` 触发下载且文件为 PNG（校验文件头与尺寸 1080×1920）→ `再看一遍` 回到封面；`直接揭晓` 路径；进度段直达、Home/End、滚轮翻页（冷却）。
- **异常流程**：模拟 IPC 失败（重试成功）、空年度（空态 + 引导按钮）、取消/关闭后再进不重复弹 Banner。
- **可访问性**：`@axe-core/playwright` 0 critical/serious；Tab 顺序（开始按钮 → 进度段 → 上一幕/下一幕 → 文案区按钮）；非当前幕 `inert` 生效；`aria-live` 播报包含幕序号；`prefers-reduced-motion` 下无位移动画（检查 `matchMedia` 与落定状态）。
- **i18n**：zh-CN 与 en-US 各跑一遍九幕截图，断言无文字溢出（`scrollWidth <= clientWidth`）。
- **回归**：确保原有页面（工作日志、统计、任务、日历、报告、RSS、设置）不受路由与 `navigation.ts` 修改影响；`AnnualSummaryPage` 卸载后 rAF 停止（用 `__Sand`/统计接口断言无残留循环）。

### 10.3 性能验收

| 指标 | 目标 |
| ---- | ---- |
| 进入页面到封面可交互 | ≤ 1.2s（含 IPC + 采样首帧） |
| 任意切幕到视觉响应 | ≤ 100ms |
| 单幕落定时间 | 1.8–3.0s（`reduced` 为 0） |
| 平均帧率（1920×1080，集显，Chrome） | ≥ 55fps，无 200ms 以上长任务 |
| 离开页面内存回落 | 增量 ≤ 150MB 且卸载后释放（无 detached canvas） |
| 海报导出 | ≤ 3s（实测 1.2–2.1s），PNG ≤ 5MB（实测约 3.5MB 的 base64 编码后 3.58MB） |
| 新增依赖 | 0（不新增 npm 包） |

### 10.4 验收清单（Definition of Done）

- [ ] 九幕全部实现，屏幕上的每一个数字、月份、分类占比、关键词、chips 与 `AnnualSummaryPayload` 严格一致（人工抽检 + 自动化断言）。
- [ ] 时区用例全部通过：`Asia/Shanghai` 本地凌晨 00:30 写入的日志归属当天；跨年边界正确；`completed_at` 的本地字符串按本地边界比较。
- [ ] 空数据、数据不足、读取失败、导出失败、窗口缩放、`prefers-reduced-motion`、中英文均有明确表现。
- [ ] 键盘可完成全流程（含「直接揭晓」）；焦点环可见；读屏播报正常；axe 无 critical/serious。
- [ ] 海报可导出（1080×1920 PNG），内容与屏幕一致，文件名 `JotMe-年度沙画-{year}.png`。
- [ ] 入口：洞察导航、Banner（限时、可关闭、不重复）、统计页/设置页入口均可用。
- [ ] 原功能回归通过（lint、typecheck、unit、e2e 既有套件）。
- [ ] `CHANGELOG.md` 已更新、i18n 文档与 README 在实现 PR 中同步。

---

## 11. 里程碑（估算）

| 阶段 | 内容 | 产出 | 估算 |
| ---- | ---- | ---- | ---- |
| M0 设计评审 | 本设计文档 + 可交互原型走查，敲定第 13 章待确认项 | 评审纪要、定稿 v1.0 | 0.5 人日 |
| M1 数据层 | `date-bucket`、`annual-queries`、`pickPersona`、缓存表 + 迁移、IPC/preload、单测 | 可调用的 `annual:getSummary` + 全部单测绿 | 2 人日 |
| M2 引擎移植 | 9 幕 ART 函数与 plan 移植为 TS 模块、两阶段引擎、motes/dust、quality 降级、reduced 模式 | 页面内可播放九幕 | 2.5–3 人日 |
| M3 场景 UI + 交互 + a11y | 九幕 DOM 层、状态同步、键盘/滚轮/刮沙、inert/aria-live、空态错误态 | 全流程可交互 | 1.5 人日 |
| M4 海报 + i18n + 入口 | 海报合成与下载、i18n 中英、路由/导航/Banner/设置入口 | 可发布候选 | 1 人日 |
| M5 测试 + 调优 | 视觉回归、E2E、性能调优、回归既有功能 | 验收报告 | 1.5 人日 |
| **合计** | M1 与 M2 可并行（引擎与数据接口按 7.5 契约解耦） | | **约 8.5–9.5 人日** |

---

## 12. 风险与应对

| 风险 | 可能性 | 影响 | 应对 |
| ---- | ---- | ---- | ---- |
| 现有 `getStats` 与 `completed_at` 的时区口径混用，导致年度数字与用户感知/其他页面不一致 | 高 | 高 | 按 7.3 统一口径，新年度查询一律半开区间 + 本地分桶；做「年度总数 vs 统计页总数」对账脚本（允许已有 bug 的差异，明确记录）；建议同期修复 `completed_at` 写入与 `getStats` 的混合口径 |
| 历史 `completed_at` 为空但 `status='done'`，完成数与用户预期偏低 | 中 | 中 | 先统计并告警；与产品确认是否以 `updated_at` 回填或不计；不静默编造 |
| 跨平台楷体差异导致沙书与基准图不一致 | 高 | 低 | 视觉回归按平台（Windows/macOS）分开存基线；可选内置开源楷体子集统一字形（见 13 章问题 7） |
| 低端集显/远程桌面掉帧 | 中 | 中 | quality 档（粒子减半、dpr≤1.25）、90 motes、560 dust 上限、落定层缓存；`reduced` 兜底；按 10.3 验收 |
| 采样随机性导致视觉抖动 | 中 | 低 | 所有随机来自固定种子 `mulberry32`；采样阈值、排序、降采样全部确定；视觉回归固定 `seed` 与窗口尺寸 |
| 海报导出被拦截/生成失败 | 低 | 中 | `savePoster` 返回 `{ok,error}`；失败 toast 提示「截图保存」；导出按钮防重入；PNG 约 3.5MB 不超限 |
| 长文案 / 英文溢出（chips、keyword、类别名过长） | 中 | 中 | 类别名截断（CSS ellipsis，≤ 8 个全角字）；关键词沙书按测量宽度自动缩放；chips 单行省略；中英双语视觉回归 |
| 年度定义争议（自然年 vs 财年；1 月看去年还是当年） | 中 | 中 | 13 章问题 1 评审确认；`year` 显式传参；`resolveAnnualYear` 集中规则 |
| 日志量未来达数十万导致聚合变慢 | 低 | 低 | `work_logs.created_at` 索引 + 年度范围过滤；缓存表；必要时按月预聚合（payload 稳定后可无感切换） |
| AI 润色带来的隐私/合规问题 | 低 | 高 | 默认关闭；仅发送聚合数字，不含日志正文；本地缓存；可一键关闭 |
| 用户觉得打扰 | 中 | 中 | 不做自动跳转/开屏；仅 12 月中–2 月底 Banner 且可永久关闭；入口常驻但不抢主导航 |
| 与现有未提交改动冲突（设计探索期） | — | — | 本次只新增 `docs/` 下两文件，不触碰任何现有源码、不提交 |

---

## 13. 待确认问题

| # | 问题 | 推荐默认 | 需谁拍板 / 备注 |
| -- | ---- | ---- | ---- |
| 1 | 年度口径：自然年（1/1–12/31）还是财年？默认展示年份规则：1–11 月看上一年，12 月看当年？ | 自然年；`resolveAnnualYear(now)` 按 9.3 | 产品 |
| 2 | 「进行中任务」口径：`status = 'in_progress'` 还是看板非完成列（`board_column`）？ | 与看板「进行中」定义一致 | 产品 + 看板模块 owner |
| 3 | 会议场数：所有 `type='meeting'` 记录，还是只算已完成/已发生（`completed=1` 或 `event_date <= 今天`）？ | 已发生或已完成（避免把未来日程算进「今年开过多少会」）；若难区分，全部计入并注明「场会议」 | 产品 |
| 4 | 阅读篇数：用哪张表、哪个字段（已读时间 / 添加时间）、同一文章重复是否去重？ | 以「当年已读」为准，按文章 id 去重 | RSS 模块 owner |
| 5 | AI 对话：按调用记录条数还是会话数？哪些功能/provider 计入？ | 调用记录条数，文案「次 AI 对话」 | AI 模块 owner |
| 6 | 是否顺带修复 `tasks.completed_at` 写入格式与 `getStats` 时区混用？历史空的 `completed_at` 如何补齐？ | 建议修；历史数据不猜，先告警，评审决定是否用 `updated_at` 近似 | 后端 owner + 产品 |
| 7 | 是否内置开源楷体子集（如霞鹜文楷）统一跨平台沙书，接受约 6–10MB 包体增量？ | 暂不内置（先用系统字体栈），若品牌要求一致再内置 | 产品 + 设计 |
| 8 | 关键词规则 8 个候选是否足够？是否开启 AI 润色（默认关闭）及金句语气？ | 8 个够 V1；AI 润色 V1.1 再评估 | 产品 |
| 9 | 音效是否进本期？ | 不进 V1（接口已预留），V1.1 用户可选开启 | 产品 |
| 10 | 入口形态：独立路由（推荐，无侧栏）还是保留 NavLayout 侧栏的沉浸模式？Banner 展示窗口（12/15–2/28？） | 独立路由；Banner 12 月中旬–2 月底，目标年日志 ≥ 20 才展示 | 产品 + 设计 |
| 11 | 分享：本期只做本地 PNG 下载，是否需要系统分享/复制到剪贴板/另存为对话框？ | 本期只做下载；另存为可放 V1.1 | 产品 |
| 12 | 是否支持切换查看往年年份？（原型只做单年） | V1.1；数据结构已按 year 主键设计，可平滑追加 | 产品 |
| 13 | 默认最低窗口尺寸与低端 quality 判定阈值 | `minWidth 960 / minHeight 640`；硬件线程 ≤ 4 或连续 2 幕 < 45fps 自动低档 | 工程 |
| 14 | 英文版关键词与金句的译文由谁审校？ | 产品/市场提供或外包审校；先用草稿译文上线前替换 | 产品 |

---

## 附录 A：原型结构与调试接口

**文件**：`docs/prototypes/annual-summary-sand.html` —— 单文件、零外链、零构建，双击即可在现代浏览器（Chrome/Edge/Safari/Firefox 近两年版本）离线打开。内部由以下分片拼装（拼接脚本在临时目录，不随仓库交付）：

| 块 | 内容 |
| ---- | ---- |
| `01-head.html` | `<head>`、全部 CSS（设计 token、舞台背景、九幕 `.scene-ui[data-scene]`、终章面板、进度、控制钮、toast、响应式媒体查询、`prefers-reduced-motion` 规则）与 `<body>` 骨架：`#stageBg`、`<canvas id="stage">`、`.grain`、`#uiLayer`（9 个 `.scene-ui` + 封面开始按钮 + 终章面板）、`#controls`（`#prevBtn`/`#nextBtn`）、`#keyHint`、`#toast`、`#live`、`.sr-only` 的 `<h1>` |
| `03-data.js` | 演示数据 `DATA`、`mulberry32` 等工具、`buildYearDays()` 与 `YEAR`（365 天明细） |
| `04a-art.js` / `04b-art.js` | 调色板与渐变工具、`sandText`、`scatter`、`dunePath`、`planRain`、9 个 `ART[i]`（`draw` + `plan`）与 `SCENE_NAMES` |
| `05-engine.js` | 画布/采样/粒子/扬沙/星尘/合成/状态机/输入（键盘、滚轮、刮沙）/resize/reduced/`initEngine` |
| `06-ui.js` | `buildUI()` 生成进度段与场景 DOM、按钮事件、`syncChrome(i)`、文案填充（`fillCopy`）、toast、`#live` 播报 |
| `07-poster.js` | 海报 `buildPosterCanvas()`（1080×1920 静态合成，复用 ART 绘制）、`savePoster()`、启动与 `window.__Sand` 调试接口 |

**调试参数**（在浏览器地址栏追加到 `file:///…/annual-summary-sand.html` 后）：

| 参数 | 取值 | 作用 |
| ---- | ---- | ---- |
| `scene` | `0`–`8` | 启动直达第 N 幕（不播放前面幕） |
| `instant` | `1` | 跳过落沙动画，直接显示落定画面（适合截图） |
| `reveal` | `1` | 第 7 幕直接揭晓关键词（跳过沙幕） |

**控制台接口**：

```js
__Sand.goto(4)            // 直达第 4 幕（默认 instant 落定）
__Sand.next(); __Sand.prev(); __Sand.replay();
__Sand.reveal();          // 第 7 幕立即揭晓
__Sand.state();           // { current, phase, revealed, grains, landed, dust }
__Sand.poster();          // 返回 1080×1920 海报 canvas
__Sand.savePoster();      // 触发下载，返回 { ok, error? }
```

**键盘**：`→` 下一幕 / `←` 上一幕 / `Space`、`Enter` 下一页（焦点在按钮/链接上时不拦截）/ `Home` 首幕 / `End` 末幕 / 滚轮上下翻页（750ms 冷却）/ `Tab` 聚焦各按钮（进度段可点）。

**DOM 关键 id**：`#app`、`#stageBg`、`#stage`、`#uiLayer`、`#progress`、`#counter`、`#controls`、`#prevBtn`、`#nextBtn`、`#keyHint`、`#toast`、`#live`、`.scene-ui[data-scene="0..8"]`、`button[data-action="start|reveal|poster|replay"]`、`.seg[data-i]`。

**已做的自动化/人工检查**（临时脚本，不随仓库交付）：

- `shot.js`（Playwright + Edge headless，1440×900）：封面/第 1–6 幕落定截图、第 7 幕沙幕 + 鼠标 6 条横拖自动揭晓、`reveal` 按钮路径、海报导出；全流程 `pageerror`/`console.error` 为 none；各幕粒数与 `state()` 已记录（见 5.3）。
- `test-720.js`（1280×720）：验证 720 高下九幕无文字与沙画重叠；据此调整了第 7 幕关键词的 `y / size / R` 参数（见 5.2）。

---

## 附录 B：数据契约（TypeScript）

```ts
/** 年度总结完整负载（主进程聚合 → 渲染进程消费；同时用于缓存 annual_summaries.payload） */
export interface AnnualSummaryPayload {
  year: number;                                   // 统计年份（自然年）
  logs: {
    total: number;                                // 当年工作日志条数
    activeDays: number;                           // 有日志的本地日期数
    avgPerActiveDay: number;                      // total / activeDays，保留 1 位小数
    deltaPct: number | null;                      // 同比百分比；prevTotal === 0 时为 null
    prevTotal: number;                            // 上一年全年日志条数
  };
  monthly: number[];                              // 长度 12，1–12 月每月条数（本地月）
  peakMonth: number;                              // 0–11，并列取较早月份
  categories: Array<{ name: string; share: number; count: number }>; // ≤5 项；share 合计 100；>5 类时其余合并为「其他」
  tasks: {
    created: number;                              // 当年创建任务数
    completed: number;                            // 当年完成任务数（按 completed_at 本地年）
    inProgress: number;                           // 当前进行中且当年创建的任务数
    rate: number;                                 // round(completed / created * 100)，created=0 → 0
  };
  side: {
    meetings: number;                             // 当年会议场次
    readArticles: number;                         // 当年阅读篇数
    aiChats: number;                              // 当年 AI 对话/调用次数
  };
  persona: {
    keyword: string;                              // 8 个枚举关键词之一（i18n 场景下以 keywordKey 查表）
    meaning: string;                              // 一句金句（≤20 字；英文 ≤60 字符）
    chips: [string, string, string];              // 3 枚标签，恒非空
  };
  longestStreak: number;                          // 年内最长连续记录天数（不跨年）
  longestStart: string;                           // 本地日期 YYYY-MM-DD
  longestEnd: string;                             // 本地日期 YYYY-MM-DD
  bestDay: { date: string; count: number };       // 单日最多日志；date 为本地日期
}

/** i18n 版本建议在 payload 中额外携带 keywordKey，由渲染层翻译 */
export type PersonaKey =
  | 'deep_worker' | 'explorer' | 'craftsman' | 'builder'
  | 'steady' | 'connector' | 'thinker' | 'balancer';

/** IPC 入参（Zod：src/shared/annual.ts） */
export const AnnualGetSummarySchema = z.object({
  year: z.number().int().min(2000).max(2100),
  force: z.boolean().optional(),
});
export type AnnualGetSummaryInput = z.infer<typeof AnnualGetSummarySchema>;

/** 缓存表行（Drizzle 伪代码；列名 snake_case） */
// annual_summaries: year PK, payload TEXT(JSON), schema_version INT, timezone TEXT, fingerprint TEXT, generated_at TEXT(ISO UTC)
```

**降级约定**：

- `deltaPct === null`：第 1 幕隐藏「较去年增长 18%」分句，仅展示总量与月均。
- `logs.total === 0`：不进入九幕，展示空态。
- `categories.length === 0`（日志总数 > 0 时不应发生，可发生于数据异常）：第 3 幕跳过，进度段动态生成（`SCENES = [cover, logs, rhythm?, focus?, streak?, action, beyond?, keyword, finale]`）。
- `side` 三项均为 0：跳过第 6 幕；仅部分为 0 时对应勋章文案显示「0」并弱化或过滤该项，至少保留 1 枚勋章。
- `longestStreak <= 1` / `bestDay.count <= 1`：第 4 幕省略连续与单日最多描述，仅保留活跃天摘要。
- `tasks.created === 0`：第 5 幕环显示 0%，文案「这一年，任务板还是空的」。
- `persona.chips` 在规则层保证恒为 3 项（不足时用「完成 N 项任务」「活跃 N 天」等基础项补齐）。

---

## 附录 C：原型演示数据（2026）

```json
{
  "year": 2026,
  "logs": { "total": 1286, "activeDays": 248, "avgPerActiveDay": 5.2, "deltaPct": 18, "prevTotal": 1090 },
  "monthly": [78, 92, 168, 121, 104, 132, 96, 88, 140, 155, 74, 38],
  "peakMonth": 2,
  "categories": [
    { "name": "产品设计", "share": 38, "count": 489 },
    { "name": "前端开发", "share": 27, "count": 347 },
    { "name": "会议纪要", "share": 14, "count": 180 },
    { "name": "阅读笔记", "share": 12, "count": 154 },
    { "name": "其他", "share": 9, "count": 116 }
  ],
  "tasks": { "created": 512, "completed": 438, "inProgress": 31, "rate": 86 },
  "side": { "meetings": 96, "readArticles": 142, "aiChats": 368 },
  "persona": {
    "keyword": "深耕者",
    "meaning": "专注一件事，把它做深",
    "chips": ["连续 47 天", "产品设计 38%", "完成 438 项任务"]
  },
  "longestStreak": 47,
  "longestStart": "2026-03-02",
  "longestEnd": "2026-04-17",
  "bestDay": { "date": "2026-03-18", "count": 23 }
}
```

**一致性说明**（原型 `buildYearDays()` 用固定种子 `mulberry32(20260000 + attempt * 97)` 搜索出的 365 天明细满足）：

- 月度合计 = `monthly` 之和 = 1,286；分类 `count` 合计 = 489 + 347 + 180 + 154 + 116 = 1,286；
- 活跃天 = 248；全年 365 天（2026 为平年）；
- 最长连续 47 天：3 月 2 日–4 月 17 日（3 月 1 日、4 月 18 日刻意留白以锁定区间）；
- 单日最多 23 条：3 月 18 日（全年唯一最高，其余上限 22）；
- 月峰值 168 条：3 月（`peakMonth = 2`）；
- 同比：`(1286 - 1090) / 1090 ≈ +17.98% → +18%`；
- 任务完成率：`438 / 512 ≈ 85.55% → 86%`；
- 分类占比：489/1286≈38.0%、347/1286≈27.0%、180/1286≈14.0%、154/1286≈12.0%、116/1286≈9.0%，合计 100%。

> 正式接入时这些值全部来自 7.2/7.4 的查询，不再人工构造；演示数据的 365 天明细仅用于原型沙点阵/沙丘渲染。

---

## 附录 D：参考方向与检索关键词

> **说明**：本轮设计时环境联网检索不可用（`websearch` 返回余额不足错误、Bing 结果抓取被拦截），第 2 章对「主流方案」的拆解基于内部产品知识（截至 2025 年公开版本），并非实时抓取的最新数据。评审前建议按下列关键词逐项核验最新版本，并关注本文未覆盖的新玩法。

| 类别 | 参考产品 | 核验要点 | 建议检索关键词 |
| ---- | ---- | ---- | ---- |
| 音乐年度报告（鼻祖与标杆） | Spotify Wrapped（2023–2025） | 角色卡（Sound Town / Listening Personality / AI DJ）、第一秒跳过、月度听众、Wrapped Blend；五年个人历史（2025） | `Spotify Wrapped 2025 design breakdown`、`Wrapped 2023 Sound Town design`、`Spotify Wrapped UX teardown` |
| 国内音乐年度报告 | 网易云音乐年度听歌报告、QQ 音乐年度听歌报告 | 长卷叙事、一屏一数字、陪伴时长/听歌年龄、年度关键词与人格、金句、分享海报 | `网易云音乐 年度听歌报告 设计 拆解`、`QQ音乐 年度听歌报告 2025` |
| 消费年度账单 | 支付宝年度账单、微信年度报告 | 时间轴回放、月度/分类聚合、消费关键词、克制隐私表述 | `支付宝 年度账单 设计 分析`、`年度报告 H5 叙事结构` |
| 内容平台年度 | B 站年度报告、豆瓣年度报告、知乎年度回顾 | 圈层化人格标签、数据可视化插画、社区化分享、长图总结 | `B站 年度报告 视觉设计`、`豆瓣 年度报告 2025` |
| 工具/开发者产品 | GitHub Wrapped（`githubwrapped` 社区版）、GitHub Year in Review（贡献热力图） | 贡献热力图、语言占比、连续贡献、代码行数；如何把「冷数据」讲成故事 | `GitHub Wrapped design`、`contribution graph year in review UX` |
| 学习/健康/运动 | Duolingo Year in Review、Strava Year in Sport、Apple Music Replay | 角色/奖章体系、个人纪录、排行榜、连续天数、前后对比 | `Duolingo year in review UX`、`Strava year in sport design` |
| 视觉形式与工艺 | Dribbble / Behance / 站酷「年度总结 H5」「沙画 H5」 | 沙画/粒子/水墨等质感在报告类 H5 中的落地方式与性能处理 | `sand painting H5 annual report`、`沙画 年度总结 H5`、`Canvas 2D sand particle animation`、`canvas destination-out scratch mask` |
| 内部参考 | JotMe DailySummaryModal（现有日报风格）、统计页图表、`router.tsx`、`navigation.ts` | 与现有产品视觉/路由/导航范式衔接；避免重复造轮子 | （仓库内检索 `DailySummaryModal`、`NAV_SECTIONS`） |

**建议评审前核验的 5 个具体问题**

1. 2025 年 Spotify Wrapped 相较 2024 有哪些被公开报道的新卡片/新交互？其中哪些适合个人生产力数据？（避免照搬音乐/社交玩法）
2. 国内音乐年度报告「年度关键词/人格」的判定逻辑是否有公开拆解，是否可借鉴其文案模板？
3. 「沙画」在 H5 中常见的三种实现（视频、逐帧图片序列、Canvas 粒子）在性能与包体上的取舍数据？
4. 工具类产品（笔记、待办、代码托管）做年度报告时，如何避免「数据太少显得尴尬」？有哪些渐进式/隐私模式先例？
5. 主流产品对「年度定义/时区/跨年」的说明方式，是否有对用户可见的统计口径注释规范？

---

## 附录 E：Open Questions 检查表（评审用）

- [ ] Q1 年度口径与默认展示年份规则（推荐：自然年；1–11 月看上一年，12 月看当年）
- [ ] Q2 「进行中」任务口径与看板一致
- [ ] Q3 会议场次统计范围（推荐：已发生/已完成）
- [ ] Q4 阅读篇数口径与字段
- [ ] Q5 AI 对话计数口径（推荐：调用条数）
- [ ] Q6 是否修复 `completed_at` 写入与 `getStats` 时区混用；历史空值策略
- [ ] Q7 是否内置开源楷体子集（推荐：V1 用系统字体栈）
- [ ] Q8 关键词 8 个候选是否够；AI 润色是否排期
- [ ] Q9 音效是否进本期（推荐：V1.1）
- [ ] Q10 入口形态（推荐：独立路由）+ Banner 展示窗口与阈值
- [ ] Q11 分享方式（推荐：本期仅 PNG 下载）
- [ ] Q12 是否支持切换往年年份（推荐：V1.1）
- [ ] Q13 最低窗口尺寸与低端 quality 阈值
- [ ] Q14 英文文案审校负责人

---

*文档版本：v1.0 ｜ 编写日期：2026-12-25 ｜ 配套原型：`docs/prototypes/annual-summary-sand.html` ｜ 状态：设计草案，待评审*
