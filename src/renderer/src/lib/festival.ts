import { Lunar } from 'lunar-typescript';

/** 节日 / 节气信息：用于选中日期的介绍卡片与庆祝动效 */
export interface FestivalInfo {
  name: string;
  /** holiday 保留给法定节假日；memorial 为宣传/纪念日，不播放庆祝粒子 */
  kind: 'solar' | 'lunar' | 'jieqi' | 'holiday' | 'memorial';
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
  '03-08': {
    emoji: '🌷',
    tagline: '致敬每一位女性',
    desc: '国际劳动妇女节纪念女性争取平等权利与发展的历程，致敬每一位在生活与岗位上发光发热的女性。',
    gradient: 'from-pink-400 via-rose-400 to-fuchsia-400',
    colors: ['#f472b6', '#fb7185', '#e879f9', '#fde68a'],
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
    tagline: '圣诞前夜，温暖相伴',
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

/** 公历节日名称表，与 SOLAR 的键保持一致 */
const SOLAR_NAMES: Record<string, string> = {
  '01-01': '元旦',
  '03-08': '国际劳动妇女节',
  '02-14': '情人节',
  '05-01': '国际劳动节',
  '06-01': '国际儿童节',
  '09-10': '教师节',
  '10-01': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
};

type MemorialEntry = Entry & { name: string };

/** 公历纪念日 / 主题日：同一天可配置多个，展示时全部列出 */
const MEMORIAL: Record<string, MemorialEntry | MemorialEntry[]> = {
  '01-08': {
    name: '周恩来逝世纪念日',
    emoji: '🕯️',
    tagline: '人民总理，永远怀念',
    desc: '1976 年 1 月 8 日，周恩来总理在北京逝世。他一生鞠躬尽瘁、全心全意为人民服务，深受人民爱戴。',
    gradient: 'from-slate-700 via-blue-700 to-slate-600',
    colors: ['#334155', '#1d4ed8', '#64748b'],
  },
  '01-10': {
    name: '中国人民警察节',
    emoji: '👮',
    tagline: '致敬人民警察',
    desc: '中国人民警察节设在每年 1 月 10 日，与 110 报警电话呼应，向守护平安的人民警察致敬。',
    gradient: 'from-blue-600 via-blue-500 to-sky-500',
    colors: ['#2563eb', '#3b82f6', '#0ea5e9'],
  },
  '03-05': [
    {
      name: '学雷锋纪念日',
      emoji: '⭐',
      tagline: '向雷锋同志学习',
      desc: '1963 年 3 月 5 日，毛泽东题词「向雷锋同志学习」，此后这一天成为学雷锋纪念日，弘扬助人为乐、奉献社会的精神。',
      gradient: 'from-red-600 via-rose-500 to-amber-400',
      colors: ['#dc2626', '#f43f5e', '#fbbf24'],
    },
    {
      name: '周恩来诞辰纪念日',
      emoji: '🌹',
      tagline: '人民总理，风范长存',
      desc: '1898 年 3 月 5 日，周恩来诞生于江苏淮安。他一生鞠躬尽瘁、全心全意为人民服务，深受人民爱戴。',
      gradient: 'from-slate-700 via-blue-700 to-slate-600',
      colors: ['#334155', '#1d4ed8', '#64748b'],
    },
  ],
  '03-12': [
    {
      name: '植树节',
      emoji: '🌳',
      tagline: '植绿护绿，共建家园',
      desc: '每年 3 月 12 日是中国植树节，倡导全民植树造林、爱护生态，让绿色铺满山川大地。',
      gradient: 'from-emerald-500 via-green-500 to-lime-400',
      colors: ['#10b981', '#22c55e', '#84cc16'],
    },
    {
      name: '孙中山逝世纪念日',
      emoji: '🕯️',
      tagline: '革命先行，天下为公',
      desc: '1925 年 3 月 12 日，孙中山先生在北京逝世。他领导辛亥革命，推翻君主专制制度，被尊为伟大的民族英雄、中国民主革命的伟大先驱。',
      gradient: 'from-amber-700 via-red-700 to-stone-700',
      colors: ['#b45309', '#b91c1c', '#44403c'],
    },
  ],
  '03-15': {
    name: '国际消费者权益日',
    emoji: '🛡️',
    tagline: '守护每一次消费',
    desc: '3 月 15 日是世界消费者权益日，提醒人们关注消费安全，依法维护自身合法权益。',
    gradient: 'from-sky-500 via-cyan-500 to-teal-400',
    colors: ['#0ea5e9', '#06b6d4', '#2dd4bf'],
  },
  '04-15': {
    name: '全民国家安全教育日',
    emoji: '🛡️',
    tagline: '国家安全，人人有责',
    desc: '每年 4 月 15 日为全民国家安全教育日，增强国家安全意识，共同守护国家主权、安全与发展利益。',
    gradient: 'from-indigo-600 via-blue-600 to-sky-500',
    colors: ['#4f46e5', '#2563eb', '#0ea5e9'],
  },
  '04-22': {
    name: '世界地球日',
    emoji: '🌍',
    tagline: '珍爱地球，人与自然和谐共生',
    desc: '每年 4 月 22 日是世界地球日，倡导保护地球环境、珍惜自然资源，践行绿色低碳生活。',
    gradient: 'from-emerald-500 via-teal-500 to-sky-500',
    colors: ['#10b981', '#14b8a6', '#0ea5e9'],
  },
  '04-24': {
    name: '中国航天日',
    emoji: '🚀',
    tagline: '逐梦星辰大海',
    desc: '4 月 24 日是中国航天日，纪念 1970 年 4 月 24 日东方红一号卫星成功发射，弘扬航天精神。',
    gradient: 'from-indigo-600 via-violet-600 to-sky-500',
    colors: ['#4f46e5', '#7c3aed', '#0ea5e9'],
  },
  '05-04': {
    name: '五四青年节',
    emoji: '🔥',
    tagline: '青春心向党，建功新时代',
    desc: '五四青年节源于 1919 年五四运动，纪念爱国、进步、民主、科学的五四精神，激励青年担当时代责任。',
    gradient: 'from-red-600 via-orange-500 to-amber-400',
    colors: ['#dc2626', '#f97316', '#fbbf24'],
  },
  '05-12': {
    name: '全国防灾减灾日',
    emoji: '🚨',
    tagline: '防灾减灾，守护生命',
    desc: '每年 5 月 12 日为全国防灾减灾日，纪念汶川地震，提醒人们学习防灾避险知识、提升应急自救能力。',
    gradient: 'from-orange-500 via-amber-500 to-yellow-400',
    colors: ['#f97316', '#f59e0b', '#facc15'],
  },
  '05-30': [
    {
      name: '五卅运动纪念日',
      emoji: '✊',
      tagline: '铭记五卅，反帝爱国',
      desc: '1925 年 5 月 30 日，上海爆发反帝爱国群众运动，掀起全国规模的反帝斗争高潮。',
      gradient: 'from-red-700 via-rose-600 to-amber-500',
      colors: ['#b91c1c', '#e11d48', '#f59e0b'],
    },
    {
      name: '全国科技工作者日',
      emoji: '🔬',
      tagline: '致敬科技工作者',
      desc: '每年 5 月 30 日是全国科技工作者日，致敬广大科技工作者，弘扬科学家精神，激发创新创造活力。',
      gradient: 'from-indigo-600 via-blue-600 to-cyan-500',
      colors: ['#4f46e5', '#2563eb', '#06b6d4'],
    },
  ],
  '05-31': {
    name: '世界无烟日',
    emoji: '🚭',
    tagline: '拒绝烟草，拥抱健康',
    desc: '每年 5 月 31 日是世界无烟日，提醒人们认识烟草危害，倡导健康文明的生活方式。',
    gradient: 'from-sky-500 via-cyan-500 to-teal-400',
    colors: ['#0ea5e9', '#06b6d4', '#2dd4bf'],
  },
  '06-05': {
    name: '世界环境日',
    emoji: '🌍',
    tagline: '共建清洁美丽世界',
    desc: '6 月 5 日是世界环境日，呼吁人们关注生态环境保护，践行绿色低碳的生活方式。',
    gradient: 'from-emerald-500 via-teal-500 to-sky-500',
    colors: ['#10b981', '#14b8a6', '#0ea5e9'],
  },
  '06-26': {
    name: '国际禁毒日',
    emoji: '🚫',
    tagline: '珍爱生命，远离毒品',
    desc: '6 月 26 日是国际禁毒日，倡导远离毒品危害，共建无毒、健康、和谐的社会。',
    gradient: 'from-slate-600 via-zinc-600 to-neutral-700',
    colors: ['#475569', '#52525b', '#737373'],
  },
  '07-01': [
    {
      name: '建党节',
      emoji: '🚩',
      tagline: '不忘初心，牢记使命',
      desc: '1921 年 7 月，中国共产党诞生。7 月 1 日被确定为中国共产党诞生纪念日。',
      gradient: 'from-red-700 via-red-600 to-red-500',
      colors: ['#b91c1c', '#dc2626', '#fbbf24'],
    },
    {
      name: '香港回归纪念日',
      emoji: '🇨🇳',
      tagline: '紫荆花开，同心同行',
      desc: '1997 年 7 月 1 日，中国政府对香港恢复行使主权，香港回归祖国怀抱。',
      gradient: 'from-red-700 via-rose-600 to-amber-500',
      colors: ['#b91c1c', '#e11d48', '#f59e0b'],
    },
  ],
  '07-07': {
    name: '七七事变纪念日',
    emoji: '🕯️',
    tagline: '铭记历史，勿忘国耻',
    desc: '1937 年 7 月 7 日卢沟桥事变爆发，全民族抗战由此开始。这一天提醒我们铭记历史、珍爱和平。',
    gradient: 'from-slate-700 via-slate-600 to-stone-700',
    colors: ['#334155', '#475569', '#78716c'],
  },
  '08-01': {
    name: '建军节',
    emoji: '🎖️',
    tagline: '致敬最可爱的人',
    desc: '1927 年 8 月 1 日南昌起义，打响武装反抗国民党反动派的第一枪。8 月 1 日是中国人民解放军建军节。',
    gradient: 'from-red-700 via-red-600 to-amber-500',
    colors: ['#b91c1c', '#dc2626', '#f59e0b'],
  },
  '08-15': [
    {
      name: '日本宣布无条件投降纪念日',
      emoji: '🕊️',
      tagline: '铭记胜利，珍爱和平',
      desc: '1945 年 8 月 15 日，日本宣布无条件投降，中国人民抗日战争赢得伟大胜利。',
      gradient: 'from-amber-600 via-orange-600 to-stone-600',
      colors: ['#d97706', '#ea580c', '#57534e'],
    },
    {
      name: '全国生态日',
      emoji: '🌿',
      tagline: '绿水青山就是金山银山',
      desc: '每年 8 月 15 日是全国生态日，倡导尊重自然、顺应自然、保护自然，共建人与自然和谐共生的美丽家园。',
      gradient: 'from-emerald-500 via-green-500 to-teal-500',
      colors: ['#10b981', '#22c55e', '#14b8a6'],
    },
  ],
  '08-19': {
    name: '中国医师节',
    emoji: '🩺',
    tagline: '敬佑生命，救死扶伤',
    desc: '每年 8 月 19 日是中国医师节，向甘于奉献、大爱无疆的医务工作者致以崇高敬意。',
    gradient: 'from-teal-600 via-cyan-600 to-sky-500',
    colors: ['#0d9488', '#0891b2', '#0ea5e9'],
  },
  '09-03': {
    name: '抗战胜利纪念日',
    emoji: '🕊️',
    tagline: '铭记历史，珍爱和平',
    desc: '1945 年 9 月 2 日日本签署投降书，9 月 3 日被定为中国人民抗日战争胜利纪念日，纪念来之不易的和平。',
    gradient: 'from-amber-600 via-yellow-600 to-stone-500',
    colors: ['#d97706', '#ca8a04', '#78716c'],
  },
  '09-05': {
    name: '中华慈善日',
    emoji: '🤝',
    tagline: '崇德向善，依法兴善',
    desc: '每年 9 月 5 日是中华慈善日，弘扬扶危济困、乐善好施的传统美德，汇聚向上向善的力量。',
    gradient: 'from-rose-500 via-pink-500 to-amber-400',
    colors: ['#f43f5e', '#ec4899', '#fbbf24'],
  },
  '09-18': {
    name: '九一八事变纪念日',
    emoji: '🔔',
    tagline: '勿忘国耻，警钟长鸣',
    desc: '1931 年 9 月 18 日九一八事变爆发，标志着日本侵华战争的开端。这一天警醒国人铭记历史、发愤图强。',
    gradient: 'from-slate-700 via-stone-700 to-zinc-800',
    colors: ['#334155', '#44403c', '#3f3f46'],
  },
  '09-21': {
    name: '国际和平日',
    emoji: '🕊️',
    tagline: '铭记历史，珍爱和平',
    desc: '每年 9 月 21 日是国际和平日，呼吁全世界停火止战、和平共处，共同守护来之不易的和平。',
    gradient: 'from-sky-500 via-blue-500 to-indigo-500',
    colors: ['#0ea5e9', '#3b82f6', '#6366f1'],
  },
  '09-30': {
    name: '烈士纪念日',
    emoji: '🕯️',
    tagline: '缅怀先烈，致敬英雄',
    desc: '9 月 30 日是烈士纪念日，向为民族独立、人民解放和国家富强英勇献身的烈士致以崇高敬意。',
    gradient: 'from-slate-700 via-slate-600 to-amber-700',
    colors: ['#334155', '#475569', '#b45309'],
  },
  '10-10': {
    name: '辛亥革命纪念日',
    emoji: '📜',
    tagline: '推翻帝制，开启共和',
    desc: '1911 年 10 月 10 日武昌起义爆发，辛亥革命推翻了中国延续两千多年的君主专制制度。',
    gradient: 'from-amber-600 via-orange-600 to-red-600',
    colors: ['#d97706', '#ea580c', '#dc2626'],
  },
  '10-17': {
    name: '国家扶贫日',
    emoji: '🌾',
    tagline: '扶贫济困，共同富裕',
    desc: '每年 10 月 17 日是国家扶贫日，也是国际消除贫困日，见证中国脱贫攻坚的奋斗历程，倡导关爱困难群体、共享发展成果。',
    gradient: 'from-amber-600 via-yellow-600 to-emerald-600',
    colors: ['#d97706', '#ca8a04', '#059669'],
  },
  '10-22': {
    name: '长征胜利纪念日',
    emoji: '🧭',
    tagline: '传承长征精神',
    desc: '1936 年 10 月 22 日，红军三大主力会师，长征胜利结束。长征精神激励着一代又一代人奋勇前行。',
    gradient: 'from-red-700 via-rose-700 to-amber-600',
    colors: ['#b91c1c', '#be123c', '#d97706'],
  },
  '10-25': [
    {
      name: '抗美援朝纪念日',
      emoji: '🎖️',
      tagline: '致敬最可爱的人，铭记伟大胜利',
      desc: '1950 年 10 月 25 日，中国人民志愿军打响入朝作战第一仗，这一天被定为抗美援朝纪念日。',
      gradient: 'from-red-700 via-red-600 to-amber-500',
      colors: ['#b91c1c', '#dc2626', '#f59e0b'],
    },
    {
      name: '台湾光复纪念日',
      emoji: '🇨🇳',
      tagline: '铭记光复，守护统一',
      desc: '1945 年 10 月 25 日，中国战区台湾省受降仪式在台北举行，台湾光复；2025 年起 10 月 25 日被设立为台湾光复纪念日。',
      gradient: 'from-red-700 via-rose-600 to-amber-500',
      colors: ['#b91c1c', '#e11d48', '#f59e0b'],
    },
  ],
  '11-08': {
    name: '中国记者节',
    emoji: '📰',
    tagline: '记录时代，守望真相',
    desc: '每年 11 月 8 日是中国记者节，向记录时代、追求真相、服务公众的新闻工作者致敬。',
    gradient: 'from-sky-600 via-blue-600 to-indigo-500',
    colors: ['#0284c7', '#2563eb', '#6366f1'],
  },
  '11-09': {
    name: '全国消防日',
    emoji: '🧯',
    tagline: '关注消防，生命至上',
    desc: '每年 11 月 9 日是全国消防日，与 119 火警电话呼应，提醒人们学习消防知识、提高火灾防范与自救能力。',
    gradient: 'from-orange-600 via-red-600 to-rose-600',
    colors: ['#ea580c', '#dc2626', '#e11d48'],
  },
  '11-12': {
    name: '孙中山诞辰纪念日',
    emoji: '📜',
    tagline: '革命先行，天下为公',
    desc: '1866 年 11 月 12 日，孙中山先生诞生于广东香山。他领导辛亥革命，推翻君主专制制度，被尊为伟大的民族英雄、中国民主革命的伟大先驱。',
    gradient: 'from-amber-700 via-red-700 to-stone-700',
    colors: ['#b45309', '#b91c1c', '#44403c'],
  },
  '12-01': {
    name: '世界艾滋病日',
    emoji: '🎗️',
    tagline: '凝聚社会力量，合力共抗艾滋',
    desc: '每年 12 月 1 日是世界艾滋病日，普及防艾知识，消除歧视与偏见，关爱艾滋病患者。',
    gradient: 'from-red-600 via-rose-500 to-pink-500',
    colors: ['#dc2626', '#f43f5e', '#ec4899'],
  },
  '12-02': {
    name: '全国交通安全日',
    emoji: '🚦',
    tagline: '文明交通，安全出行',
    desc: '每年 12 月 2 日是全国交通安全日，与 122 交通事故报警电话呼应，倡导遵守交通规则、安全文明出行。',
    gradient: 'from-yellow-500 via-amber-500 to-orange-500',
    colors: ['#eab308', '#f59e0b', '#f97316'],
  },
  '12-03': {
    name: '国际残疾人日',
    emoji: '♿',
    tagline: '理解、尊重、关心、帮助',
    desc: '每年 12 月 3 日是国际残疾人日，呼吁关注残疾人权益，营造平等包容、友爱互助的社会环境。',
    gradient: 'from-blue-600 via-sky-500 to-cyan-500',
    colors: ['#2563eb', '#0ea5e9', '#06b6d4'],
  },
  '12-04': {
    name: '国家宪法日',
    emoji: '⚖️',
    tagline: '尊崇宪法，弘扬法治',
    desc: '每年 12 月 4 日是国家宪法日，普及宪法知识、弘扬宪法精神，增强全社会法治观念。',
    gradient: 'from-red-700 via-red-600 to-amber-600',
    colors: ['#b91c1c', '#dc2626', '#d97706'],
  },
  '12-05': {
    name: '国际志愿者日',
    emoji: '🤝',
    tagline: '奉献、友爱、互助、进步',
    desc: '每年 12 月 5 日是国际志愿者日，向无私奉献的志愿者致敬，弘扬志愿服务精神。',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    colors: ['#10b981', '#14b8a6', '#06b6d4'],
  },
  '12-09': {
    name: '一二·九运动纪念日',
    emoji: '🔥',
    tagline: '铭记历史，青春担当',
    desc: '1935 年 12 月 9 日，北平学生举行抗日救国示威游行，掀起全国抗日救亡运动新高潮。',
    gradient: 'from-red-700 via-rose-600 to-amber-500',
    colors: ['#b91c1c', '#e11d48', '#f59e0b'],
  },
  '12-12': {
    name: '西安事变纪念日',
    emoji: '📜',
    tagline: '团结抗日，共赴国难',
    desc: '1936 年 12 月 12 日西安事变爆发，促成了抗日民族统一战线的形成，成为时局转换的枢纽。',
    gradient: 'from-stone-600 via-amber-700 to-red-700',
    colors: ['#57534e', '#b45309', '#b91c1c'],
  },
  '12-13': {
    name: '国家公祭日',
    emoji: '🕯️',
    tagline: '铭记历史，珍爱和平',
    desc: '12 月 13 日是南京大屠杀死难者国家公祭日，悼念遇难同胞，铭记历史、不忘过去、珍爱和平。',
    gradient: 'from-slate-800 via-slate-700 to-zinc-800',
    colors: ['#1e293b', '#334155', '#3f3f46'],
  },
  '12-20': {
    name: '澳门回归纪念日',
    emoji: '🇨🇳',
    tagline: '濠江正绚丽，莲开更盛放',
    desc: '1999 年 12 月 20 日，中国政府对澳门恢复行使主权，澳门回归祖国怀抱。',
    gradient: 'from-emerald-600 via-teal-600 to-green-500',
    colors: ['#059669', '#0d9488', '#22c55e'],
  },
  '12-24': [
    {
      name: '长津湖战役胜利纪念日',
      emoji: '🕯️',
      tagline: '致敬最可爱的人，铭记伟大胜利',
      desc: '1950 年 12 月 24 日，长津湖战役胜利结束。这一天也被广泛作为长津湖战役胜利纪念日，向英勇无畏的志愿军将士致敬。',
      gradient: 'from-slate-700 via-red-800 to-stone-700',
      colors: ['#334155', '#991b1b', '#57534e'],
    },
  ],
  '12-26': {
    name: '毛泽东诞辰纪念日',
    emoji: '🌅',
    tagline: '缅怀伟人，不忘初心',
    desc: '1893 年 12 月 26 日，毛泽东诞生于湖南湘潭韶山冲。他是中国共产党、中国人民解放军和中华人民共和国的主要缔造者之一。',
    gradient: 'from-red-700 via-red-600 to-amber-500',
    colors: ['#b91c1c', '#dc2626', '#f59e0b'],
  },
};

const FALLBACK: Entry = {
  emoji: '📅',
  tagline: '值得纪念的一天',
  desc: '这一天有特别的节日或节气，记得给自己留一点仪式感。',
  gradient: 'from-blue-400 via-indigo-400 to-violet-400',
  colors: ['#60a5fa', '#818cf8', '#a78bfa', '#fde68a'],
};

/** 公历月日键（MM-DD） */
function solarKeyOf(date: Date): string {
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 取公历节日 / 纪念日名称：供需要单行文案的场景使用，多个用「·」连接，无则返回 null */
export function getSolarSpecialName(date: Date): string | null {
  const names = getFestivalInfos(date)
    .filter((info) => info.kind === 'solar' || info.kind === 'memorial')
    .map((info) => info.name);
  return names.length > 0 ? names.join(' · ') : null;
}

/**
 * 解析某天的全部节日/节气信息。
 * 顺序：农历传统节日 > 公历节日 > 公历纪念日 > 二十四节气；同一天多个节日全部返回。
 */
export function getFestivalInfos(date: Date): FestivalInfo[] {
  const lunar = Lunar.fromDate(date);
  const infos: FestivalInfo[] = [];
  const seen = new Set<string>();
  const pushUnique = (info: FestivalInfo) => {
    if (seen.has(info.name)) return;
    seen.add(info.name);
    infos.push(info);
  };

  for (const lunarFestival of lunar.getFestivals()) {
    const entry = LUNAR[lunarFestival] ?? FALLBACK;
    pushUnique({ name: lunarFestival, kind: 'lunar', ...entry });
  }

  const solarKey = solarKeyOf(date);
  const solarEntry = SOLAR[solarKey];
  if (solarEntry) {
    pushUnique({ name: SOLAR_NAMES[solarKey] ?? solarKey, kind: 'solar', ...solarEntry });
  }

  const memorials = MEMORIAL[solarKey];
  for (const memorial of memorials ? (Array.isArray(memorials) ? memorials : [memorials]) : []) {
    const { name, ...entry } = memorial;
    pushUnique({ name, kind: 'memorial', ...entry });
  }

  // 节气与节日同日时也一并展示；清明节本身已涵盖清明节气，不重复列出
  const jieQi = lunar.getJieQi();
  if (jieQi && !infos.some((info) => info.name.replace(/节$/, '') === jieQi)) {
    pushUnique({ name: jieQi, kind: 'jieqi', ...(JIEQI[jieQi] ?? FALLBACK) });
  }

  return infos;
}

/** 兼容旧调用：只取优先级最高的一个节日/节气 */
export function getFestivalInfo(date: Date): FestivalInfo | null {
  return getFestivalInfos(date)[0] ?? null;
}
