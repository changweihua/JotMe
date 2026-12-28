/**
 * 年度总结（沙画）双语文案
 *
 * 文案与数据集绑定在沙画功能内部维护（不走全局 i18n.ts），
 * 中英文结构由 `AnnualCopy` 接口约束，避免两种语言漏字段。
 */
import type { AnnualLang, ArtKind } from './types';

export type CaptionToken = string | { b: string } | { up: string };

export interface AnnualCopy {
  brandSub: string;
  back: string;
  progressAria: string;
  sceneNames: Record<ArtKind, string>;
  progressLabel: (index: number, name: string) => string;
  sceneAnnounce: (index: number, name: string) => string;
  prev: string;
  next: string;
  nextReveal: string;
  keyHint: string;
  /** 背景音乐按钮的无障碍文案（参数为当前是否正在播放） */
  musicToggle: (playing: boolean) => string;
  /** 背景音乐按钮的可见短标签 */
  musicLabel: string;
  monthShort: string[];
  monthLong: string[];
  cover: {
    aria: string;
    kicker: (year: number) => string;
    title: string;
    lede: string;
    start: string;
    hint: (sceneCount: number) => string;
  };
  logs: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: string;
    caption: (v: { total: string; avg: string; delta: number | null }) => CaptionToken[];
  };
  months: {
    aria: string;
    kicker: string;
    titleMain: (monthName: string) => string;
    titleThin: string;
    peakTag: (monthName: string, count: string) => string;
    caption: (v: { busyMonths: number; peakName: string }) => CaptionToken[];
  };
  categories: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: string;
    pileTag: (name: string, share: number) => string;
    caption: (v: { name: string; share: number }) => CaptionToken[];
  };
  streak: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: string;
    statActive: string;
    statLongest: string;
    statBest: string;
    hint: (v: {
      hasStreak: boolean;
      longest: number;
      from: string;
      to: string;
      hasBest: boolean;
      bestLabel: string;
      bestLogs: number;
    }) => string;
  };
  tasks: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: string;
    statCompleted: string;
    statCreated: string;
    statInProgress: string;
    hint: (v: { created: number; rate: number }) => string;
  };
  side: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: string;
    medalLabels: [string, string, string];
    caption: string;
  };
  keyword: {
    aria: string;
    kicker: string;
    titleMain: string;
    titleThin: (year: number) => string;
    scratchPill: string;
    skipReveal: string;
    nextFinale: string;
    revealAria: string;
  };
  finale: {
    aria: string;
    kicker: (year: number) => string;
    statLogs: string;
    statActive: string;
    statCompleted: string;
    statDelta: string;
    deltaEmptyValue: string;
    deltaEmptyLabel: string;
    savePoster: string;
    replay: string;
  };
  poster: {
    kicker: (year: number) => string;
    title: string;
    subtitle: string;
    metrics: (v: { top: { name: string; share: number } | null }) => string[];
    keywordLabel: string;
    meaningEnvelope: (meaning: string) => string;
    chipSeparator: string;
    footerBig: string;
    footerSmall: (v: { total: string; activeDays: number; completed: number }) => string;
    footerBrand: (year: number, delta: number | null) => string;
    fileName: (year: number) => string;
  };
  a11y: {
    veilReady: string;
    keywordReveal: (keyword: string, meaning: string) => string;
    posterSaved: string;
    posterFailed: string;
  };
  toast: {
    posterSuccess: string;
    posterFail: string;
  };
  blank: {
    kicker: (year: number) => string;
    title: string;
    body: string;
    action: string;
    replay: string;
  };
  state: {
    loading: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
  };
}

const ZH: AnnualCopy = {
  brandSub: '年度沙画',
  back: '返回',
  progressAria: '场景进度',
  sceneNames: {
    cover: '落沙成岁',
    logs: '记录',
    months: '十二个月的沙丘',
    categories: '工作构成',
    streak: '坚持的纹理',
    tasks: '把想做的事做完',
    side: '不止于工作',
    keyword: '年度关键词',
    finale: '每一步都算数',
  },
  progressLabel: (index, name) => (index === 0 ? `封面：${name}` : `第 ${index} 幕：${name}`),
  sceneAnnounce: (index, name) => `第 ${index} 幕：${name}`,
  prev: '上一幕',
  next: '下一幕',
  nextReveal: '揭晓年度关键词',
  keyHint: '← → 切换 · 空格 下一页 · 滚轮翻页',
  musicToggle: (playing) => (playing ? '关闭背景音乐' : '开启背景音乐'),
  musicLabel: '音乐',
  monthShort: [
    '1月',
    '2月',
    '3月',
    '4月',
    '5月',
    '6月',
    '7月',
    '8月',
    '9月',
    '10月',
    '11月',
    '12月',
  ],
  monthLong: [
    '1 月',
    '2 月',
    '3 月',
    '4 月',
    '5 月',
    '6 月',
    '7 月',
    '8 月',
    '9 月',
    '10 月',
    '11 月',
    '12 月',
  ],
  cover: {
    aria: '封面',
    kicker: (year) => `JOTME · ${year} 年度总结`,
    title: '落沙成岁',
    lede: '把这一年的点滴，轻轻落成一场沙画',
    start: '开始落沙',
    hint: (sceneCount) => `约 1 分钟 · 共 ${sceneCount} 幕 · 可随时左右切换`,
  },
  logs: {
    aria: '记录',
    kicker: '01 · 记录',
    titleMain: '把日子，',
    titleThin: '一天天写下来',
    caption: ({ total, avg, delta }) => [
      '这一年，你写下 ',
      { b: total },
      ' 条工作日志；平均每个活跃日 ',
      { b: avg },
      ' 条，',
      delta === null
        ? '去年没有可对比的记录。'
        : delta === 0
          ? '与去年持平。'
          : {
              up: `比去年${delta > 0 ? '多' : '少'} ${Math.abs(delta)}%`,
            },
    ],
  },
  months: {
    aria: '节奏',
    kicker: '02 · 节奏',
    titleMain: (monthName) => `${monthName}的你，`,
    titleThin: '写得最用力',
    peakTag: (monthName, count) => `${monthName} · ${count} 条`,
    caption: ({ busyMonths, peakName }) => [
      '全年有 ',
      { b: String(busyMonths) },
      ' 个月写下超过 100 条；站上沙丘之巅的，是 ',
      { b: peakName },
      '。',
    ],
  },
  categories: {
    aria: '专注',
    kicker: '03 · 专注',
    titleMain: '时间花在哪儿，',
    titleThin: '沙堆成山',
    pileTag: (name, share) => `${name} · ${share}%`,
    caption: ({ name, share }) => [
      '最常出现的是 ',
      { b: name },
      '，占了全部记录的 ',
      { b: `${share}%` },
      '。把时间花在哪里，哪里就会长出形状。',
    ],
  },
  streak: {
    aria: '坚持',
    kicker: '04 · 坚持',
    titleMain: '把坚持，',
    titleThin: '铺成一整年的纹理',
    statActive: '活跃天数',
    statLongest: '最长连续（天）',
    statBest: '单日最多（条）',
    hint: ({ hasStreak, from, to, hasBest, bestLabel, bestLogs }) => {
      const head = hasStreak
        ? `最长的一段连续记录，从 ${from} 一直写到 ${to}；`
        : '这一年还没有连成一段的连续记录；';
      const tail = hasBest
        ? `单日最多的一天是 ${bestLabel}，写下 ${bestLogs} 条。`
        : '还没有单日记录的痕迹。';
      return `${head}${tail}`;
    },
  },
  tasks: {
    aria: '行动',
    kicker: '05 · 行动',
    titleMain: '想做的事，',
    titleThin: '大多有了回音',
    statCompleted: '已完成任务',
    statCreated: '创建任务',
    statInProgress: '仍在进行',
    hint: ({ created, rate }) =>
      created > 0
        ? `完成率 ${rate}% · 每一次划掉待办，都算一次小小的胜利`
        : '这一年还没有创建任务 · 从一件小事开始也不迟',
  },
  side: {
    aria: '另一面',
    kicker: '06 · 另一面',
    titleMain: '工作之外，',
    titleThin: '还有另一面的你',
    medalLabels: ['场 会议', '篇 阅读', '次 AI 对话'],
    caption: '记录不只发生在日志里，也藏在每一次讨论、阅读和提问之中。',
  },
  keyword: {
    aria: '年度关键词',
    kicker: '07 · 关键词',
    titleMain: '如果用一个词，',
    titleThin: (year) => `形容你的 ${year}`,
    scratchPill: '按住并拖动，抹开这层沙',
    skipReveal: '不想刮？直接揭晓',
    nextFinale: '翻开终章',
    revealAria: '揭晓年度关键词',
  },
  finale: {
    aria: '终章',
    kicker: (year) => `终章 · ${year} 年度总结`,
    statLogs: '条工作日志',
    statActive: '个活跃天',
    statCompleted: '项任务完成',
    statDelta: '日志较去年',
    deltaEmptyValue: '—',
    deltaEmptyLabel: '暂无去年对比',
    savePoster: '保存海报',
    replay: '再看一遍',
  },
  poster: {
    kicker: (year) => `JOTME · ${year} 年度总结`,
    title: '落沙成岁',
    subtitle: '把这一年的点滴，轻轻落成一场沙画',
    metrics: ({ top }) => [
      '条工作日志',
      '个活跃天',
      '天最长连续',
      '项任务完成',
      '任务完成率',
      top ? `最专注 · ${top.name}` : '暂无专注记录',
    ],
    keywordLabel: '年 度 关 键 词',
    meaningEnvelope: (meaning) => `——  ${meaning}  ——`,
    chipSeparator: '  ·  ',
    footerBig: '每一步都算数',
    footerSmall: ({ total, activeDays, completed }) =>
      `由这一年的 ${total} 条工作日志、${activeDays} 个活跃天、${completed} 项已完成任务汇聚而成`,
    footerBrand: (year, delta) =>
      delta === null ? `JOTME · ${year}` : `JOTME · ${year}  ·  ${delta >= 0 ? '+' : ''}${delta}%`,
    fileName: (year) => `JotMe-${year}-年度总结.png`,
  },
  a11y: {
    veilReady: '沙层已铺平。按住画面拖动，抹开这层沙，或者点击“直接揭晓”。',
    keywordReveal: (keyword, meaning) => `年度关键词：${keyword}。${meaning}。`,
    posterSaved: '海报已生成并开始下载',
    posterFailed: '海报生成失败',
  },
  toast: {
    posterSuccess: '海报已生成，已开始下载',
    posterFail: '海报生成失败，请再试一次',
  },
  blank: {
    kicker: (year) => `JOTME · ${year} 年度总结`,
    title: '这一年，沙还没落满',
    body: '还没有工作日志。写下第一条，下一场沙画会从这里开始。',
    action: '去写第一条日志',
    replay: '重新看看',
  },
  state: {
    loading: '正在把这一年，慢慢铺成沙…',
    errorTitle: '这一年的沙画没能摊开',
    errorBody: '读取年度数据时出了点问题，请稍后再试。',
    retry: '再试一次',
  },
};

const EN: AnnualCopy = {
  brandSub: 'Year in Sand',
  back: 'Back',
  progressAria: 'Scene progress',
  sceneNames: {
    cover: 'A Year in Sand',
    logs: 'The Record',
    months: 'Twelve Dunes',
    categories: 'What Filled the Days',
    streak: "A Year's Texture",
    tasks: 'Things Completed',
    side: 'Beyond Work',
    keyword: 'Word of the Year',
    finale: 'Every Step Counts',
  },
  progressLabel: (index, name) => (index === 0 ? `Cover: ${name}` : `Scene ${index}: ${name}`),
  sceneAnnounce: (index, name) => `Scene ${index}: ${name}`,
  prev: 'Previous scene',
  next: 'Next scene',
  nextReveal: 'Reveal your word of the year',
  keyHint: '← → switch · Space next · Scroll to turn',
  musicToggle: (playing) => (playing ? 'Turn off background music' : 'Play background music'),
  musicLabel: 'Music',
  monthShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  monthLong: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  cover: {
    aria: 'Cover',
    kicker: (year) => `JOTME · ${year} YEAR IN REVIEW`,
    title: 'A Year in Sand',
    lede: 'Let the moments of your year fall gently into a sand painting',
    start: 'Begin',
    hint: (sceneCount) => `About a minute · ${sceneCount} scenes · Switch anytime with ← →`,
  },
  logs: {
    aria: 'The record',
    kicker: '01 · THE RECORD',
    titleMain: 'Writing the days down,',
    titleThin: 'one by one',
    caption: ({ total, avg, delta }) => [
      'You wrote ',
      { b: total },
      ' work logs this year — about ',
      { b: avg },
      ' per active day, ',
      delta === null
        ? 'with no earlier year to compare yet.'
        : delta === 0
          ? 'about the same as last year.'
          : { up: `${Math.abs(delta)}% ${delta > 0 ? 'more' : 'fewer'} than last year` },
    ],
  },
  months: {
    aria: 'Rhythm',
    kicker: '02 · RHYTHM',
    titleMain: (monthName) => `${monthName} was your`,
    titleThin: 'busiest month',
    peakTag: (monthName, count) => `${monthName} · ${count} logs`,
    caption: ({ busyMonths, peakName }) => [
      '',
      { b: String(busyMonths) },
      ` month${busyMonths === 1 ? '' : 's'} crossed 100 logs; the dune that rose highest was `,
      { b: peakName },
      '.',
    ],
  },
  categories: {
    aria: 'Focus',
    kicker: '03 · FOCUS',
    titleMain: 'Where time goes,',
    titleThin: 'dunes rise',
    pileTag: (name, share) => `${name} · ${share}%`,
    caption: ({ name, share }) => [
      'Most often it was ',
      { b: name },
      ' — ',
      { b: `${share}%` },
      ' of everything you recorded. Where time is spent, shapes take root.',
    ],
  },
  streak: {
    aria: 'Persistence',
    kicker: '04 · PERSISTENCE',
    titleMain: 'Turning persistence',
    titleThin: "into a year's texture",
    statActive: 'active days',
    statLongest: 'longest streak (days)',
    statBest: 'best day (logs)',
    hint: ({ hasStreak, longest, from, to, hasBest, bestLabel, bestLogs }) => {
      const head = hasStreak
        ? `Your longest run lasted ${longest} days, from ${from} to ${to}; `
        : 'No back-to-back streak yet this year; ';
      const tail = hasBest
        ? `your busiest day was ${bestLabel}, with ${bestLogs} logs.`
        : 'no single-day mark just yet.';
      return `${head}${tail}`;
    },
  },
  tasks: {
    aria: 'Action',
    kicker: '05 · ACTION',
    titleMain: 'Things you set out to do,',
    titleThin: 'mostly answered back',
    statCompleted: 'tasks completed',
    statCreated: 'tasks created',
    statInProgress: 'still in progress',
    hint: ({ created, rate }) =>
      created > 0
        ? `Completion rate ${rate}% · every ticked box is a small victory`
        : 'No tasks created this year · one small thing is a fine place to start',
  },
  side: {
    aria: 'Beyond work',
    kicker: '06 · BEYOND WORK',
    titleMain: 'Beyond work,',
    titleThin: 'other sides of you',
    medalLabels: ['meetings', 'articles read', 'AI chats'],
    caption:
      'Not every trace lives in a work log — some hide in every conversation, page, and question.',
  },
  keyword: {
    aria: 'Word of the year',
    kicker: '07 · KEYWORD',
    titleMain: 'If one word could describe',
    titleThin: (year) => `your ${year}`,
    scratchPill: 'Press and drag to sweep the sand away',
    skipReveal: 'Skip — reveal it for me',
    nextFinale: 'Open the finale',
    revealAria: 'Reveal your word of the year',
  },
  finale: {
    aria: 'Finale',
    kicker: (year) => `FINALE · ${year} IN REVIEW`,
    statLogs: 'work logs',
    statActive: 'active days',
    statCompleted: 'tasks completed',
    statDelta: 'logs vs last year',
    deltaEmptyValue: '—',
    deltaEmptyLabel: 'no last-year baseline',
    savePoster: 'Save poster',
    replay: 'Watch again',
  },
  poster: {
    kicker: (year) => `JOTME · ${year} YEAR IN REVIEW`,
    title: 'A Year in Sand',
    subtitle: 'Let the moments of your year fall gently into a sand painting',
    metrics: ({ top }) => [
      'work logs',
      'active days',
      'longest streak',
      'tasks completed',
      'completion rate',
      top ? `Top focus · ${top.name}` : 'No focus yet',
    ],
    keywordLabel: 'WORD OF THE YEAR',
    meaningEnvelope: (meaning) => `—  ${meaning}  —`,
    chipSeparator: '  ·  ',
    footerBig: 'Every step counts',
    footerSmall: ({ total, activeDays, completed }) =>
      `Woven from ${total} work logs, ${activeDays} active days, and ${completed} completed tasks`,
    footerBrand: (year, delta) =>
      delta === null ? `JOTME · ${year}` : `JOTME · ${year}  ·  ${delta >= 0 ? '+' : ''}${delta}%`,
    fileName: (year) => `JotMe-${year}-Year-in-Review.png`,
  },
  a11y: {
    veilReady:
      'The sand has settled. Press and drag across the stage to sweep it away, or reveal it directly.',
    keywordReveal: (keyword, meaning) => `Word of the year: ${keyword}. ${meaning}.`,
    posterSaved: 'Poster generated and download started',
    posterFailed: 'Poster generation failed',
  },
  toast: {
    posterSuccess: 'Poster generated — download started',
    posterFail: "Couldn't generate the poster. Please try again.",
  },
  blank: {
    kicker: (year) => `JOTME · ${year} YEAR IN REVIEW`,
    title: 'The sand has barely fallen',
    body: 'No work logs yet. Write the first one — the next sand painting starts right here.',
    action: 'Write your first log',
    replay: 'Look around',
  },
  state: {
    loading: 'Spreading this year into sand…',
    errorTitle: "This year's sand painting couldn't be laid out",
    errorBody: 'Something went wrong while reading your annual data. Please try again in a moment.',
    retry: 'Try again',
  },
};

/** 取指定语言的文案 */
export function getAnnualCopy(lang: AnnualLang): AnnualCopy {
  return lang === 'en' ? EN : ZH;
}
