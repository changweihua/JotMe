import { Lunar } from 'lunar-typescript';

/**
 * 二十四节气「三候」对照表。
 *
 * 古人把每个节气分为初候、二候、三候，每候约五天，以物候变化记录时令。
 * 这里从冬至开始排列，与 lunar-typescript 的 `getWuHou()` 顺序保持一致。
 */
const TERM_HOUS: Record<string, readonly [string, string, string]> = {
  冬至: ['蚯蚓结', '麋角解', '水泉动'],
  小寒: ['雁北乡', '鹊始巢', '雉始雊'],
  大寒: ['鸡始乳', '征鸟厉疾', '水泽腹坚'],
  立春: ['东风解冻', '蛰虫始振', '鱼陟负冰'],
  雨水: ['獭祭鱼', '候雁北', '草木萌动'],
  惊蛰: ['桃始华', '仓庚鸣', '鹰化为鸠'],
  春分: ['玄鸟至', '雷乃发声', '始电'],
  清明: ['桐始华', '田鼠化为鴽', '虹始见'],
  谷雨: ['萍始生', '鸣鸠拂其羽', '戴胜降于桑'],
  立夏: ['蝼蝈鸣', '蚯蚓出', '王瓜生'],
  小满: ['苦菜秀', '靡草死', '麦秋至'],
  芒种: ['螳螂生', '鵙始鸣', '反舌无声'],
  夏至: ['鹿角解', '蜩始鸣', '半夏生'],
  小暑: ['温风至', '蟋蟀居壁', '鹰始挚'],
  大暑: ['腐草为萤', '土润溽暑', '大雨行时'],
  立秋: ['凉风至', '白露降', '寒蝉鸣'],
  处暑: ['鹰乃祭鸟', '天地始肃', '禾乃登'],
  白露: ['鸿雁来', '玄鸟归', '群鸟养羞'],
  秋分: ['雷始收声', '蛰虫坯户', '水始涸'],
  寒露: ['鸿雁来宾', '雀入大水为蛤', '菊有黄花'],
  霜降: ['豺乃祭兽', '草木黄落', '蛰虫咸俯'],
  立冬: ['水始冰', '地始冻', '雉入大水为蜃'],
  小雪: ['虹藏不见', '天气上升地气下降', '闭塞而成冬'],
  大雪: ['鹖鴠不鸣', '虎始交', '荔挺出'],
};

/** 七十二候的候应解释：一句白话说明这一候的物候变化。 */
const HOU_DESC: Record<string, string> = {
  蚯蚓结: '蚯蚓蜷缩成团，在土中静待阳气回升。',
  麋角解: '麋感阴气渐退而解角，旧角脱落。',
  水泉动: '地下泉水开始流动，阳气初生。',
  雁北乡: '大雁感知阳气，开始向北迁移。',
  鹊始巢: '喜鹊衔枝筑巢，为繁殖做准备。',
  雉始雊: '雉鸡感阳而鸣，求偶声起。',
  鸡始乳: '母鸡开始孵卵，蓄养新雏。',
  征鸟厉疾: '鹰隼盘旋疾飞，捕食更加凶猛。',
  水泽腹坚: '水域冻结至中心，冰层最厚。',
  东风解冻: '东风送暖，冰封大地开始解冻。',
  蛰虫始振: '蛰伏的虫类在土中开始活动。',
  鱼陟负冰: '鱼儿上浮，贴着未化的冰层游动。',
  獭祭鱼: '水獭捕鱼陈列，如同祭祀。',
  候雁北: '大雁北归，列队飞回北方。',
  草木萌动: '草木抽芽，大地显出春意。',
  桃始华: '桃花初绽，春色渐浓。',
  仓庚鸣: '黄鹂鸣叫，报告春来。',
  鹰化为鸠: '鹰隼渐稀，斑鸠活跃（古人误认为鹰化为鸠）。',
  玄鸟至: '燕子从南方归来，衔泥筑巢。',
  雷乃发声: '春雷响起，惊醒万物。',
  始电: '闪电初现，雷雨渐多。',
  桐始华: '桐树开花，清明将至。',
  田鼠化为鴽: '田鼠隐去，鹌鹑类小鸟增多。',
  虹始见: '雨后彩虹开始出现。',
  萍始生: '浮萍生于水面，雨水丰沛。',
  鸣鸠拂其羽: '斑鸠振翅鸣叫，催人播种。',
  戴胜降于桑: '戴胜鸟落在桑树，蚕事将兴。',
  蝼蝈鸣: '蛙类鸣叫，夏日来临。',
  蚯蚓出: '蚯蚓钻出地面，土壤温暖。',
  王瓜生: '王瓜藤蔓生长，攀援而上。',
  苦菜秀: '苦菜开花，野蔬繁茂。',
  靡草死: '细软的草类在强光下枯死。',
  麦秋至: '麦子成熟，进入收获时节。',
  螳螂生: '螳螂破卵而出，捕食害虫。',
  鵙始鸣: '伯劳鸟鸣叫，夏日枝头热闹。',
  反舌无声: '反舌鸟停止鸣叫，进入繁殖后期。',
  鹿角解: '鹿角开始脱落，阴气初生。',
  蜩始鸣: '知了振翅鸣叫，盛夏已至。',
  半夏生: '半夏在阴湿处生长，药草繁盛。',
  温风至: '热风拂面，暑气渐盛。',
  蟋蟀居壁: '蟋蟀避热，躲在墙角鸣叫。',
  鹰始挚: '幼鹰学飞，开始捕猎。',
  腐草为萤: '腐草间萤火虫飞舞（古人误认为腐草化萤）。',
  土润溽暑: '土壤湿润，闷热难耐。',
  大雨行时: '雷雨频繁，暑热稍解。',
  凉风至: '凉风初起，暑气开始消退。',
  白露降: '清晨草木结露，天气转凉。',
  寒蝉鸣: '寒蝉鸣叫，秋意渐深。',
  鹰乃祭鸟: '鹰隼捕鸟陈列，如同祭祀。',
  天地始肃: '天地间肃杀之气渐起。',
  禾乃登: '谷物成熟，迎来秋收。',
  鸿雁来: '大雁南飞，列队迁徙。',
  玄鸟归: '燕子南归，离开北方。',
  群鸟养羞: '群鸟储藏食物，准备过冬。',
  雷始收声: '雷声渐止，秋分过后阴气渐盛。',
  蛰虫坯户: '蛰虫封堵洞口，准备冬眠。',
  水始涸: '水汽减少，河湖水位下降。',
  鸿雁来宾: '最后一批大雁南飞，如宾客到访。',
  雀入大水为蛤: '雀鸟渐少，海边蛤蜊增多（古人误认为雀化蛤）。',
  菊有黄花: '菊花盛开，秋色正浓。',
  豺乃祭兽: '豺狼捕猎陈列，如同祭祀。',
  草木黄落: '草木枯黄，落叶纷飞。',
  蛰虫咸俯: '蛰虫全部伏藏，进入冬眠。',
  水始冰: '水面开始结冰，冬意初现。',
  地始冻: '土地表层开始冻结。',
  雉入大水为蜃: '雉鸡少见，海边蜃景出现（古人误认为雉化蜃）。',
  虹藏不见: '气温降低，彩虹不再出现。',
  天气上升地气下降: '天地之气不交，万物闭藏。',
  闭塞而成冬: '天地闭塞，正式进入寒冬。',
  鹖鴠不鸣: '寒号鸟停止鸣叫，夜深霜重。',
  虎始交: '老虎开始求偶，阳气萌动。',
  荔挺出: '荔草抽出新芽，耐寒而生。',
};

/** 九九歌：每两九共用一句，记录民间对寒冬进程的观察。 */
const SHUJIU_SONG: Record<string, string> = {
  一九: '一九二九不出手',
  二九: '一九二九不出手',
  三九: '三九四九冰上走',
  四九: '三九四九冰上走',
  五九: '五九六九沿河看柳',
  六九: '五九六九沿河看柳',
  七九: '七九河开，八九燕来',
  八九: '七九河开，八九燕来',
  九九: '九九加一九，耕牛遍地走',
};

const HOU_ORDERS = ['初候', '二候', '三候'] as const;

export interface HouInfo {
  /** 初候 / 二候 / 三候 */
  order: (typeof HOU_ORDERS)[number];
  /** 候名，如「虎始交」 */
  name: string;
  /** 候应解释 */
  desc: string;
  /** 是否处于当前这一候 */
  current: boolean;
}

export interface SeasonalInfo {
  /** 当前节气名，如「大雪」 */
  term: string;
  /** 当前日期是本节气的第几天（从 1 开始） */
  termDay: number;
  /** 下一个节气名 */
  nextTerm: string;
  /** 下一个节气日期（M月D日） */
  nextTermDate: string;
  /** 距离下一个节气的天数 */
  daysToNext: number;
  /** 本节气的三候 */
  hours: HouInfo[];
  /** 当前所处的候 */
  currentHou: HouInfo;
  /** 数九进度，仅冬至后至九九结束期间有值 */
  shuJiu: { name: string; day: number; song: string } | null;
  /** 三伏进度，仅夏至后至末伏结束期间有值 */
  fu: { name: string; day: number } | null;
}

/** 按自然日计算相差天数，避免夏令时导致的小时误差。 */
function dayDiff(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ua - ub) / 86_400_000);
}

/**
 * 获取指定日期的节气物候信息。
 *
 * 节气与候均来自 lunar-typescript；节气日按「上一个节气」计算，
 * 因此节气当天 termDay 为 1。
 */
export function getSeasonalInfo(date: Date): SeasonalInfo {
  const lunar = Lunar.fromDate(date);
  const prev = lunar.getPrevJieQi(true);
  const next = lunar.getNextJieQi(true);

  const term = prev.getName();
  const termSolar = prev.getSolar();
  const termDay =
    dayDiff(date, new Date(termSolar.getYear(), termSolar.getMonth() - 1, termSolar.getDay())) + 1;

  const nextSolar = next.getSolar();
  const nextDate = new Date(nextSolar.getYear(), nextSolar.getMonth() - 1, nextSolar.getDay());
  const daysToNext = Math.max(1, dayDiff(nextDate, date));

  const names = TERM_HOUS[term] ?? (['', '', ''] as const);
  const wuHou = lunar.getWuHou();
  let currentIndex = names.indexOf(wuHou);
  if (currentIndex < 0) {
    // 节气交接当天可能取不到候名，退化为按天数均分（每候约五天）
    currentIndex = Math.min(2, Math.max(0, Math.floor((termDay - 1) / 5)));
  }

  const hours: HouInfo[] = names.map((name, index) => ({
    order: HOU_ORDERS[index],
    name,
    desc: HOU_DESC[name] ?? '',
    current: index === currentIndex,
  }));

  const shuJiuRaw = lunar.getShuJiu();
  const shuJiu = shuJiuRaw
    ? {
        name: shuJiuRaw.getName(),
        day: shuJiuRaw.getIndex(),
        song: SHUJIU_SONG[shuJiuRaw.getName()] ?? '',
      }
    : null;

  const fuRaw = lunar.getFu();
  const fu = fuRaw ? { name: fuRaw.getName(), day: fuRaw.getIndex() } : null;

  return {
    term,
    termDay,
    nextTerm: next.getName(),
    nextTermDate: `${nextSolar.getMonth()}月${nextSolar.getDay()}日`,
    daysToNext,
    hours,
    currentHou: hours[currentIndex],
    shuJiu,
    fu,
  };
}
