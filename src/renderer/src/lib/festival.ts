import { Lunar } from 'lunar-typescript';

/** 节日 / 节气信息：用于选中日期的介绍卡片与庆祝动效 */
export interface FestivalInfo {
  name: string;
  kind: 'solar' | 'lunar' | 'jieqi' | 'holiday';
  emoji: string;
  tagline: string;
  desc: string;
  /** Tailwind 渐变色（bg-gradient-to-br 搭配使用） */
  gradient: string;
  /** 庆祝粒子配色 */
  colors: string[];
}

type Entry = Omit<FestivalInfo, 'name' | 'kind'>;

/** 公历固定节日 */
const SOLAR: Record<string, Entry> = {
  '01-01': {
    emoji: '🎊',
    tagline: '一元复始，万象更新',
    desc: '元旦是新一年的第一天。人们在这一天互致祝福、回顾过去一年的收获，也许下新年的心愿。',
    gradient: 'from-sky-400 via-blue-500 to-indigo-500',
    colors: ['#38bdf8', '#60a5fa', '#fbbf24', '#f472b6'],
  },
  '02-14': {
    emoji: '💐',
    tagline: '愿有情人终成眷属',
    desc: '情人节是表达爱意的日子，玫瑰、巧克力与手写卡片是这一天最常见的浪漫语言。',
    gradient: 'from-rose-400 via-pink-500 to-fuchsia-500',
    colors: ['#fb7185', '#f472b6', '#e879f9', '#fde68a'],
  },
  '05-01': {
    emoji: '🛠️',
    tagline: '致敬每一位劳动者',
    desc: '国际劳动节纪念劳动者争取八小时工作制的历程，也是春日出游、放松身心的好时节。',
    gradient: 'from-emerald-400 via-teal-500 to-cyan-500',
    colors: ['#34d399', '#2dd4bf', '#22d3ee', '#fbbf24'],
  },
  '06-01': {
    emoji: '🎈',
    tagline: '保持一颗童心',
    desc: '国际儿童节属于每一个孩子，也属于每个心里住着小孩的大人。气球、糖果与无忧无虑的笑声。',
    gradient: 'from-amber-300 via-orange-400 to-rose-400',
    colors: ['#fcd34d', '#fb923c', '#fb7185', '#a78bfa'],
  },
  '09-10': {
    emoji: '🌷',
    tagline: '感念师恩',
    desc: '教师节用来感谢传道授业解惑的老师。一束花、一张贺卡，都是最朴素的心意。',
    gradient: 'from-violet-400 via-purple-500 to-indigo-500',
    colors: ['#c084fc', '#a78bfa', '#818cf8', '#fbbf24'],
  },
  '10-01': {
    emoji: '🇨🇳',
    tagline: '普天同庆，家国同欢',
    desc: '国庆节是中华人民共和国的生日。红旗、烟花与长假，人们以各自的方式感受节日的热烈。',
    gradient: 'from-red-500 via-rose-500 to-amber-400',
    colors: ['#ef4444', '#f43f5e', '#fbbf24', '#fde68a'],
  },
  '12-24': {
    emoji: '🎄',
    tagline: '平安夜，愿平安',
    desc: '平安夜是圣诞前夜，彩灯、颂歌与互赠的苹果，把冬夜点缀得温暖明亮。',
    gradient: 'from-emerald-500 via-green-600 to-teal-500',
    colors: ['#34d399', '#ef4444', '#fde68a', '#f8fafc'],
  },
  '12-25': {
    emoji: '🎅',
    tagline: 'Merry Christmas',
    desc: '圣诞节是西方最重要的节日之一，圣诞树、礼物与家人团聚，构成冬日的温暖记忆。',
    gradient: 'from-rose-500 via-red-500 to-emerald-500',
    colors: ['#f43f5e', '#ef4444', '#34d399', '#fde68a'],
  },
};

/** 农历传统节日（使用 lunar-typescript 的节日名作为键） */
const LUNAR: Record<string, Entry> = {
  春节: {
    emoji: '🧧',
    tagline: '爆竹声中一岁除',
    desc: '春节是农历新年，也是中国人最重要的传统节日。贴春联、吃年夜饭、拜年走亲，处处洋溢着团圆与喜庆。',
    gradient: 'from-red-600 via-rose-500 to-amber-400',
    colors: ['#ef4444', '#fbbf24', '#fde68a', '#f43f5e'],
  },
  元宵节: {
    emoji: '🏮',
    tagline: '花灯如昼，人月两圆',
    desc: '正月十五闹元宵，赏花灯、猜灯谜、吃汤圆，为春节画上热闹的句点。',
    gradient: 'from-amber-400 via-orange-400 to-rose-400',
    colors: ['#fbbf24', '#fb923c', '#f43f5e', '#fde68a'],
  },
  龙头节: {
    emoji: '🐉',
    tagline: '二月二，龙抬头',
    desc: '农历二月初二俗称龙抬头，民间有理发、吃龙食的习俗，寓意鸿运当头、风调雨顺。',
    gradient: 'from-emerald-500 via-teal-500 to-sky-500',
    colors: ['#34d399', '#2dd4bf', '#38bdf8', '#fbbf24'],
  },
  清明节: {
    emoji: '🌿',
    tagline: '慎终追远，踏青寻春',
    desc: '清明既是节气也是节日，人们扫墓祭祖、追思先人，也在春色中踏青郊游。',
    gradient: 'from-emerald-400 via-teal-400 to-cyan-400',
    colors: ['#34d399', '#2dd4bf', '#a7f3d0', '#e2e8f0'],
  },
  端午节: {
    emoji: '🐲',
    tagline: '龙舟竞渡，粽叶飘香',
    desc: '端午纪念屈原，赛龙舟、吃粽子、挂艾草，是仲夏时节最富仪式感的节日。',
    gradient: 'from-emerald-500 via-green-500 to-lime-400',
    colors: ['#10b981', '#84cc16', '#fbbf24', '#38bdf8'],
  },
  七夕节: {
    emoji: '💫',
    tagline: '金风玉露一相逢',
    desc: '七夕源自牛郎织女的传说，是象征爱情的中国传统节日，人们乞巧、观星、许愿。',
    gradient: 'from-pink-400 via-fuchsia-500 to-purple-500',
    colors: ['#f472b6', '#e879f9', '#a78bfa', '#fde68a'],
  },
  中元节: {
    emoji: '🕯️',
    tagline: '慎终追远，缅怀故人',
    desc: '中元节俗称七月半，民间有祭祖、放河灯的习俗，寄托对逝去亲人的思念。',
    gradient: 'from-slate-500 via-indigo-500 to-purple-500',
    colors: ['#94a3b8', '#818cf8', '#c084fc', '#fde68a'],
  },
  中秋节: {
    emoji: '🌕',
    tagline: '但愿人长久，千里共婵娟',
    desc: '中秋月圆，象征团聚。赏月、吃月饼、提灯笼，是跨越千年的温柔约定。',
    gradient: 'from-indigo-500 via-violet-500 to-purple-500',
    colors: ['#818cf8', '#c084fc', '#fbbf24', '#fde68a'],
  },
  重阳节: {
    emoji: '🍁',
    tagline: '九九重阳，登高望远',
    desc: '重阳节有登高、赏菊、敬老的传统，秋高气爽，正是陪伴长辈的好日子。',
    gradient: 'from-orange-400 via-amber-500 to-yellow-400',
    colors: ['#fb923c', '#fbbf24', '#fde68a', '#f43f5e'],
  },
  腊八节: {
    emoji: '🥣',
    tagline: '过了腊八就是年',
    desc: '腊八节喝腊八粥，用五谷杂粮熬出一年的暖意，也拉开了迎接新年的序幕。',
    gradient: 'from-amber-600 via-orange-500 to-amber-400',
    colors: ['#d97706', '#f59e0b', '#fbbf24', '#fde68a'],
  },
  小年: {
    emoji: '🧹',
    tagline: '小年到，年味浓',
    desc: '小年祭灶、扫尘、备年货，是春节前忙碌而欢喜的序曲。',
    gradient: 'from-rose-500 via-orange-400 to-amber-400',
    colors: ['#f43f5e', '#fb923c', '#fbbf24', '#fde68a'],
  },
  除夕: {
    emoji: '🎆',
    tagline: '岁末团圆，辞旧迎新',
    desc: '除夕是一年的最后一晚，年夜饭、守岁与烟花，把所有的思念都熬成团圆。',
    gradient: 'from-red-600 via-rose-600 to-orange-500',
    colors: ['#dc2626', '#f43f5e', '#fb923c', '#fde68a'],
  },
};

/** 二十四节气 */
const JIEQI: Record<string, Entry> = {
  立春: {
    emoji: '🌱',
    tagline: '万物起始，春意萌动',
    desc: '立春是二十四节气之首，标志着冬季结束、春季开始，草木萌动，农事渐起。',
    gradient: 'from-emerald-400 via-green-400 to-lime-300',
    colors: ['#34d399', '#84cc16', '#fbbf24', '#a7f3d0'],
  },
  雨水: {
    emoji: '🌧️',
    tagline: '气温回升，降水渐多',
    desc: '雨水节气，冰雪消融、降雨增多，大地在细雨中慢慢苏醒。',
    gradient: 'from-sky-400 via-cyan-400 to-teal-400',
    colors: ['#38bdf8', '#22d3ee', '#2dd4bf', '#e2e8f0'],
  },
  惊蛰: {
    emoji: '🐛',
    tagline: '春雷乍动，蛰虫惊醒',
    desc: '惊蛰时节春雷始鸣，蛰伏的虫兽被唤醒，田间地头进入春耕节奏。',
    gradient: 'from-green-400 via-emerald-400 to-teal-400',
    colors: ['#4ade80', '#34d399', '#2dd4bf', '#fbbf24'],
  },
  春分: {
    emoji: '🌿',
    tagline: '昼夜等长，春色平分',
    desc: '春分日太阳直射赤道，昼夜几乎等长，此后北半球白昼渐长，春意正浓。',
    gradient: 'from-lime-400 via-emerald-400 to-green-400',
    colors: ['#a3e635', '#34d399', '#4ade80', '#f472b6'],
  },
  清明: {
    emoji: '🌦️',
    tagline: '气清景明，万物皆显',
    desc: '清明时节气温回升、雨润草木，既是踏青赏春的好时候，也是扫墓祭祖的日子。',
    gradient: 'from-teal-400 via-cyan-400 to-sky-400',
    colors: ['#2dd4bf', '#22d3ee', '#38bdf8', '#a7f3d0'],
  },
  谷雨: {
    emoji: '🌾',
    tagline: '雨生百谷，播种希望',
    desc: '谷雨是春季最后一个节气，雨水滋养谷物生长，也是采茶、赏牡丹的时节。',
    gradient: 'from-green-500 via-emerald-500 to-cyan-500',
    colors: ['#22c55e', '#10b981', '#06b6d4', '#fbbf24'],
  },
  立夏: {
    emoji: '☀️',
    tagline: '万物繁茂，夏日初长',
    desc: '立夏表示夏季开始，气温升高、作物拔节生长，民间有称人、斗蛋的习俗。',
    gradient: 'from-amber-400 via-orange-400 to-rose-400',
    colors: ['#fbbf24', '#fb923c', '#f43f5e', '#4ade80'],
  },
  小满: {
    emoji: '🌾',
    tagline: '麦粒渐满，万事可期',
    desc: '小满时节夏熟作物籽粒逐渐饱满，但尚未成熟，处处透着将满未满的期待。',
    gradient: 'from-yellow-400 via-amber-400 to-orange-400',
    colors: ['#facc15', '#fbbf24', '#fb923c', '#4ade80'],
  },
  芒种: {
    emoji: '🌾',
    tagline: '有芒可种，亦稼亦穑',
    desc: '芒种是农忙时节，麦子收割、稻谷播种，一收一种之间满是丰收的汗水。',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    colors: ['#f59e0b', '#fb923c', '#f43f5e', '#4ade80'],
  },
  夏至: {
    emoji: '🌞',
    tagline: '白昼最长，盛夏日盛',
    desc: '夏至日北半球白昼最长，此后暑气渐盛，蝉鸣与绿荫构成盛夏光景。',
    gradient: 'from-orange-500 via-amber-500 to-yellow-400',
    colors: ['#fb923c', '#fbbf24', '#facc15', '#38bdf8'],
  },
  小暑: {
    emoji: '🔥',
    tagline: '盛夏伊始，暑气渐盛',
    desc: '小暑标志着盛夏开始，天气炎热但尚未到极点，常有雷雨与荷风相伴。',
    gradient: 'from-orange-500 via-red-400 to-amber-400',
    colors: ['#fb923c', '#f87171', '#fbbf24', '#38bdf8'],
  },
  大暑: {
    emoji: '🥵',
    tagline: '一年最热，暑气至盛',
    desc: '大暑是一年中最热的节气，蝉声阵阵，人们以消暑纳凉的方式度过炎夏。',
    gradient: 'from-red-500 via-orange-500 to-amber-400',
    colors: ['#ef4444', '#fb923c', '#fbbf24', '#38bdf8'],
  },
  立秋: {
    emoji: '🍂',
    tagline: '暑去凉来，金秋初至',
    desc: '立秋表示秋季开始，暑气未消但凉意渐生，梧桐叶落，秋高气爽便在眼前。',
    gradient: 'from-amber-400 via-orange-400 to-yellow-400',
    colors: ['#fbbf24', '#fb923c', '#facc15', '#a78bfa'],
  },
  处暑: {
    emoji: '🌤️',
    tagline: '暑气渐止，秋意渐浓',
    desc: '处暑即「出暑」，炎热天气接近尾声，昼夜温差加大，天空愈发高远。',
    gradient: 'from-sky-400 via-cyan-400 to-amber-300',
    colors: ['#38bdf8', '#22d3ee', '#fbbf24', '#fde68a'],
  },
  白露: {
    emoji: '💧',
    tagline: '露凝而白，秋凉渐深',
    desc: '白露时节夜间水汽凝结成露，清晨草叶泛白，秋意在一夜凉似一夜中加深。',
    gradient: 'from-cyan-300 via-sky-400 to-indigo-400',
    colors: ['#67e8f9', '#38bdf8', '#818cf8', '#e2e8f0'],
  },
  秋分: {
    emoji: '🍁',
    tagline: '昼夜平分，秋色平分',
    desc: '秋分日昼夜等长，此后北半球昼短夜长，也是丰收节与赏秋的好时节。',
    gradient: 'from-orange-400 via-amber-400 to-rose-400',
    colors: ['#fb923c', '#fbbf24', '#f43f5e', '#a78bfa'],
  },
  寒露: {
    emoji: '🍃',
    tagline: '露水更凉，秋深露重',
    desc: '寒露时节气温更低，露水将凝，菊花开遍，秋色愈发浓烈。',
    gradient: 'from-sky-500 via-cyan-500 to-teal-400',
    colors: ['#0ea5e9', '#06b6d4', '#2dd4bf', '#fbbf24'],
  },
  霜降: {
    emoji: '❄️',
    tagline: '初霜降临，秋尽冬来',
    desc: '霜降是秋季最后一个节气，夜间开始出现白霜，草木染霜，柿子正红。',
    gradient: 'from-slate-400 via-sky-400 to-indigo-400',
    colors: ['#94a3b8', '#38bdf8', '#818cf8', '#fbbf24'],
  },
  立冬: {
    emoji: '🧣',
    tagline: '冬季开始，万物收藏',
    desc: '立冬表示冬季来临，民间有补冬、吃饺子的习俗，人们开始为寒冬做准备。',
    gradient: 'from-sky-500 via-indigo-500 to-slate-500',
    colors: ['#0ea5e9', '#6366f1', '#94a3b8', '#fde68a'],
  },
  小雪: {
    emoji: '🌨️',
    tagline: '初雪飘落，寒意渐浓',
    desc: '小雪时节气温下降，北方开始降雪，天地间添了一份安静的洁白。',
    gradient: 'from-sky-300 via-slate-400 to-indigo-400',
    colors: ['#7dd3fc', '#94a3b8', '#818cf8', '#f8fafc'],
  },
  大雪: {
    emoji: '❄️',
    tagline: '雪量渐大，隆冬将至',
    desc: '大雪节气气温显著下降、降雪增多，围炉煮茶、赏雪观梅成为冬日的雅事。',
    gradient: 'from-sky-400 via-blue-500 to-indigo-500',
    colors: ['#38bdf8', '#60a5fa', '#818cf8', '#f8fafc'],
  },
  冬至: {
    emoji: '🥟',
    tagline: '白昼最短，数九开始',
    desc: '冬至日北半球白昼最短，民间有「冬至大如年」之说，北方吃饺子、南方吃汤圆。',
    gradient: 'from-indigo-500 via-blue-600 to-sky-500',
    colors: ['#818cf8', '#2563eb', '#38bdf8', '#fde68a'],
  },
  小寒: {
    emoji: '🥶',
    tagline: '寒冷加剧，冰天雪地',
    desc: '小寒标志着一年中最寒冷时段的开始，滴水成冰，腊梅却在此时悄然绽放。',
    gradient: 'from-sky-500 via-cyan-600 to-blue-600',
    colors: ['#0ea5e9', '#0891b2', '#2563eb', '#f8fafc'],
  },
  大寒: {
    emoji: '🧊',
    tagline: '一年最冷，静待春归',
    desc: '大寒是二十四节气之末，寒气至极，也意味着新一轮节气循环即将开始。',
    gradient: 'from-blue-600 via-indigo-600 to-slate-600',
    colors: ['#2563eb', '#4f46e5', '#64748b', '#f8fafc'],
  },
};

const FALLBACK: Entry = {
  emoji: '📅',
  tagline: '值得纪念的一天',
  desc: '这一天有特别的节日或节气，记得给自己留一点仪式感。',
  gradient: 'from-blue-400 via-indigo-400 to-violet-400',
  colors: ['#60a5fa', '#818cf8', '#a78bfa', '#fde68a'],
};

/**
 * 解析某天的节日/节气信息。
 * 优先级：农历传统节日 > 公历固定节日 > 二十四节气。
 */
export function getFestivalInfo(date: Date): FestivalInfo | null {
  const lunar = Lunar.fromDate(date);

  const lunarFestival = lunar.getFestivals()[0];
  if (lunarFestival) {
    const key = lunarFestival.replace(/节$/, (m) => m);
    const entry =
      LUNAR[lunarFestival] ?? LUNAR[key] ?? (lunarFestival === '除夕' ? LUNAR['除夕'] : undefined);
    return { name: lunarFestival, kind: 'lunar', ...(entry ?? FALLBACK) };
  }

  const solarKey = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const solarEntry = SOLAR[solarKey];
  if (solarEntry) {
    const names: Record<string, string> = {
      '01-01': '元旦',
      '02-14': '情人节',
      '05-01': '劳动节',
      '06-01': '儿童节',
      '09-10': '教师节',
      '10-01': '国庆节',
      '12-24': '平安夜',
      '12-25': '圣诞节',
    };
    return { name: names[solarKey], kind: 'solar', ...solarEntry };
  }

  const jieQi = lunar.getJieQi();
  if (jieQi) {
    return { name: jieQi, kind: 'jieqi', ...(JIEQI[jieQi] ?? FALLBACK) };
  }

  return null;
}
