// 纯数据：阵营 / 单位 / 护法 / 法宝 / 章节。全部数值都在这里，便于调参。
export type FactionId = 'mortal' | 'monkey' | 'monster' | 'dragon';
export type Rarity = 'common' | 'rare';

export interface FactionDef { id: FactionId; name: string; emoji: string; color: string; tip: string }
export const FACTIONS: Record<FactionId, FactionDef> = {
  mortal: { id: 'mortal', name: '凡人', emoji: '🧑‍🌾', color: '#e0a458', tip: '稳定产出，越多越赚，但会被妖怪盯上' },
  monkey: { id: 'monkey', name: '猴族', emoji: '🐒', color: '#d9743a', tip: '繁殖滚雪球，悟空是万搭核心' },
  monster: { id: 'monster', name: '妖兽', emoji: '👹', color: '#a23b5a', tip: '抱团与捕食，吃凡人变强' },
  dragon: { id: 'dragon', name: '龙族·水族', emoji: '🐉', color: '#3a8fb7', tip: '随时间成长，守护同伴' },
};

export interface UnitDef {
  id: string; name: string; emoji: string; faction: FactionId; rarity: Rarity;
  base: number; tags: string[]; desc: string; token?: boolean;
}

export const UNITS: Record<string, UnitDef> = {
  farmer: { id: 'farmer', name: '高家庄农夫', emoji: '👨‍🌾', faction: 'mortal', rarity: 'common', base: 2, tags: ['mortal'],
    desc: '每个相邻凡人 +1（最多 +3）' },
  bajie: { id: 'bajie', name: '猪八戒', emoji: '🐷', faction: 'mortal', rarity: 'rare', base: 2, tags: ['mortal'],
    desc: '贪吃：每天永久 +1（封顶 +6）' },
  tangseng: { id: 'tangseng', name: '唐僧', emoji: '🧘', faction: 'mortal', rarity: 'rare', base: 5, tags: ['mortal'],
    desc: '相邻每只妖兽当日 +4。相邻无护法且妖兽≥2 则被抓：产出清零并缴 5 香火' },
  monkeys: { id: 'monkeys', name: '花果山群猴', emoji: '🐵', faction: 'monkey', rarity: 'common', base: 1, tags: ['monkey'],
    desc: '繁殖：每天在相邻空格生出一只小猴（小猴最多 6 只）' },
  yutu: { id: 'yutu', name: '玉兔', emoji: '🐰', faction: 'monkey', rarity: 'common', base: 2, tags: ['monkey'],
    desc: '每个相邻猴族 +1（最多 +4）' },
  wukong: { id: 'wukong', name: '孙悟空', emoji: '🙊', faction: 'monkey', rarity: 'rare', base: 5, tags: ['monkey', 'guard'],
    desc: '七十二变：复制相邻产出最高单位的当日产出；护法，能打死白骨精' },
  littlemonkey: { id: 'littlemonkey', name: '小猴', emoji: '🐒', faction: 'monkey', rarity: 'common', base: 1, tags: ['monkey'], token: true,
    desc: '毫毛变出的小猴' },
  huangfeng: { id: 'huangfeng', name: '黄风怪', emoji: '🌪️', faction: 'monster', rarity: 'common', base: 3, tags: ['monster'],
    desc: '每个相邻妖兽 +2（最多 +6）' },
  baigujing: { id: 'baigujing', name: '白骨精', emoji: '💀', faction: 'monster', rarity: 'rare', base: 3, tags: ['monster'],
    desc: '前 2 天伪装成凡人；第 3 天起现形，每天吞噬一个相邻凡人 +8 并成长 +1；相邻悟空则被打死' },
  niumo: { id: 'niumo', name: '牛魔王', emoji: '🐂', faction: 'monster', rarity: 'rare', base: 4, tags: ['monster'],
    desc: '场上妖兽 ≥3 时，全体妖兽 +3' },
  baima: { id: 'baima', name: '白龙马', emoji: '🐴', faction: 'dragon', rarity: 'common', base: 2, tags: ['dragon'],
    desc: '当日自己或相邻格有新单位入场：+4' },
  shaseng: { id: 'shaseng', name: '沙僧', emoji: '🧔', faction: 'dragon', rarity: 'common', base: 3, tags: ['dragon', 'guard'],
    desc: '护法；相邻单位被吞噬时代为承受，并 +4' },
  aoguang: { id: 'aoguang', name: '东海龙王敖广', emoji: '🐲', faction: 'dragon', rarity: 'rare', base: 2, tags: ['dragon'],
    desc: '每天让全体龙族永久 +1（封顶 +5）' },
};

export const POOL_BY_FACTION: Record<FactionId, string[]> = {
  mortal: ['farmer', 'bajie', 'tangseng'],
  monkey: ['monkeys', 'yutu', 'wukong'],
  monster: ['huangfeng', 'baigujing', 'niumo'],
  dragon: ['baima', 'shaseng', 'aoguang'],
};

export interface GuardianDef { id: string; name: string; emoji: string; desc: string }
export const GUARDIANS: GuardianDef[] = [
  { id: 'guanyin', name: '观音', emoji: '🪷', desc: '每天可选单位 +1（4 选 1），稀有单位更常见' },
  { id: 'laojun', name: '太上老君', emoji: '☯️', desc: '炼丹：每天 +2 香火；每难送 2 仙丹；仙丹利息上限 +2' },
  { id: 'nezha', name: '哪吒', emoji: '🔥', desc: '三头六臂：每天产出最高的单位额外再触发一次（75%）' },
  { id: 'taibai', name: '太白金星', emoji: '⭐', desc: '开局 +12 香火；每天首次刷新免费' },
];

export interface RelicDef { id: string; name: string; emoji: string; desc: string; price: number }
export const RELICS: RelicDef[] = [
  { id: 'gourd', name: '紫金红葫芦', emoji: '🏺', desc: '每天结算后额外 +3 香火', price: 26 },
  { id: 'lamp', name: '琉璃盏', emoji: '🏮', desc: '每难开始送 2 仙丹', price: 18 },
  { id: 'needle', name: '定海神针', emoji: '🪄', desc: '每天产出最高的单位额外 +50%', price: 34 },
];

// 数值（规划文档第七节）
export const BASE_NEED = [25, 40, 60, 90, 135, 200, 300, 450, 650];
export const DAYS_PER_STAGE = 4;
export const DIFFICULTIES = [
  { id: 'normal', name: '普通', mult: 1 },
  { id: 'hard', name: '进阶', mult: 1.6 },
  { id: 'calamity', name: '劫难', mult: 2.5 },
] as const;
export type DifficultyId = typeof DIFFICULTIES[number]['id'];

export const CHAPTER1 = {
  name: '第一章 · 五行山、两界山',
  stages: ['五行山下', '揭去压帖', '悟空脱困', '双叉岭', '两界山头', '寅将军', '鹰愁涧口', '观音院外', '六贼拦路'],
  boss: { name: '六贼', desc: '每天有一格被六贼盯上，那格单位当天不产出' },
  thieves: ['眼见喜', '耳听怒', '鼻嗅爱', '舌尝思', '意见欲', '身本忧'],
};

// 牧场：3 列 × 4 行，一开始只开放中间 2 行（6 格），商店可解锁其余
export const GRID_W = 3;
export const GRID_H = 4;
export const START_UNLOCKED = [3, 4, 5, 6, 7, 8];
export const UNLOCK_ORDER = [0, 2, 9, 11, 1, 10];

export const RULES = {
  startPills: 5,
  pillInterestEvery: 5,
  pillInterestCap: 10,
  refreshBase: 2,
  skipGold: 3,
  rareWeight: 3,
  commonWeight: 7,
  maxLittleMonkeys: 6,
  captureFine: 5,
  removePills: 5,
};
