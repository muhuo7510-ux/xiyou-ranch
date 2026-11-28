// 规则层：纯 TypeScript，不依赖 DOM。状态是可序列化的普通对象，动作函数原地修改并返回事件列表供表现层播放。
import {
  BASE_NEED, CHAPTER1, DAYS_PER_STAGE, DIFFICULTIES, DifficultyId, FACTIONS, FactionId,
  GRID_H, GRID_W, GUARDIANS, POOL_BY_FACTION, RELICS, RULES, START_UNLOCKED, UNITS, UNLOCK_ORDER,
} from './data';
import { nextRand, randInt } from './rng';

export interface Unit { uid: number; def: string; bonus: number; age: number }
export type Phase = 'pick' | 'shop' | 'won' | 'lost';

export type ShopItem =
  | { kind: 'soul'; faction: FactionId; price: number; name: string; desc: string; emoji: string }
  | { kind: 'unlock'; price: number; name: string; desc: string; emoji: string }
  | { kind: 'allup'; price: number; name: string; desc: string; emoji: string }
  | { kind: 'relic'; relic: string; price: number; name: string; desc: string; emoji: string }
  | { kind: 'pills'; price: number; name: string; desc: string; emoji: string };

export interface State {
  rng: number;
  difficulty: DifficultyId;
  guardian: string;
  factions: FactionId[];
  stage: number;            // 1..9
  day: number;              // 1..DAYS_PER_STAGE
  phase: Phase;
  gold: number;             // 香火
  pills: number;            // 仙丹
  grid: (Unit | null)[];
  unlocked: boolean[];
  offers: string[];
  paidRefreshes: number;
  freeRefreshUsed: boolean;
  souls: Record<string, number>; // 阵营之魂等级
  allUp: number;
  relics: string[];
  shop: ShopItem[];
  placedToday: number[];
  blocked: number;          // 六贼盯上的格子（-1 无）
  nextUid: number;
  log: string[];
  totalEarned: number;
  bestDaily: number;
  daysPlayed: number;
  lostReason: string;
}

export type Ev =
  | { t: 'out'; cell: number; delta: number; text: string; gold: number }
  | { t: 'spawn'; cell: number; text: string; gold: number }
  | { t: 'remove'; cell: number; text: string; gold: number }
  | { t: 'grow'; cell: number; text: string; gold: number }
  | { t: 'info'; cell: number; text: string; gold: number };

export interface TributeResult { stage: number; need: number; gold: number; ok: boolean; interest: number; cleared: boolean }
export interface ActionResult { events: Ev[]; tribute?: TributeResult }

export interface RunConfig {
  seed?: number;
  difficulty?: DifficultyId;
  guardian?: string;
  factions?: FactionId[]; // 凡人、猴族固定在内，另选 1 个
}

export const CELLS = GRID_W * GRID_H;
export const STAGES = BASE_NEED.length;

// ---------- 基础工具 ----------
export function neighbors(cell: number): number[] {
  const x = cell % GRID_W, y = Math.floor(cell / GRID_W);
  const r: number[] = [];
  if (y > 0) r.push(cell - GRID_W);
  if (x > 0) r.push(cell - 1);
  if (x < GRID_W - 1) r.push(cell + 1);
  if (y < GRID_H - 1) r.push(cell + GRID_W);
  return r;
}

export function stageNeed(s: Pick<State, 'difficulty'>, stage: number): number {
  const m = DIFFICULTIES.find((d) => d.id === s.difficulty)!.mult;
  return Math.round(BASE_NEED[stage - 1] * m);
}

export function isBossStage(s: State): boolean { return s.stage === STAGES; }

export function pillInterestCap(s: State): number {
  return RULES.pillInterestCap + (s.guardian === 'laojun' ? 2 : 0);
}
export function pillInterest(s: State): number {
  return Math.min(pillInterestCap(s), Math.floor(s.pills / RULES.pillInterestEvery));
}

function log(s: State, text: string) {
  s.log.push(text);
  if (s.log.length > 60) s.log.shift();
}

/** 伪装中的白骨精：前两天算凡人 */
export function isDisguised(u: Unit): boolean { return u.def === 'baigujing' && u.age < 3; }
function hasTag(u: Unit | null, tag: string): boolean {
  if (!u) return false;
  if (isDisguised(u)) return tag === 'mortal';
  return UNITS[u.def].tags.includes(tag);
}
function adj(s: State, cell: number, tag: string): number[] {
  return neighbors(cell).filter((n) => hasTag(s.grid[n], tag));
}
function monsterCount(s: State): number {
  return s.grid.filter((u) => hasTag(u, 'monster')).length;
}

// ---------- 产出计算（纯函数，无副作用） ----------
export function isCaptured(s: State, cell: number): boolean {
  const u = s.grid[cell];
  if (!u || u.def !== 'tangseng') return false;
  return adj(s, cell, 'monster').length >= 2 && adj(s, cell, 'guard').length === 0;
}

export interface OutCalc { amount: number; notes: string[] }

export function calcOutput(s: State, cell: number, noCopy = false): OutCalc {
  const u = s.grid[cell];
  if (!u) return { amount: 0, notes: [] };
  const def = UNITS[u.def];
  const notes: string[] = [];
  let a = def.base + u.bonus;
  if (u.bonus) notes.push(`成长+${u.bonus}`);
  const add = (n: number, why: string) => { if (n) { a += n; notes.push(`${why}+${n}`); } };
  switch (u.def) {
    case 'farmer': add(Math.min(3, adj(s, cell, 'mortal').length), '邻凡人'); break;
    case 'yutu': add(Math.min(4, adj(s, cell, 'monkey').length), '邻猴族'); break;
    case 'huangfeng': add(Math.min(6, adj(s, cell, 'monster').length * 2), '邻妖兽'); break;
    case 'baima': {
      const fresh = s.placedToday.includes(cell) || neighbors(cell).some((n) => s.placedToday.includes(n));
      if (fresh) add(4, '新客入场');
      break;
    }
    case 'tangseng':
      if (isCaptured(s, cell)) return { amount: 0, notes: ['被抓！'] };
      break;
    case 'wukong':
      if (!noCopy) {
        let best = 0;
        for (const n of neighbors(cell)) {
          const nu = s.grid[n];
          if (!nu || nu.def === 'wukong') continue;
          best = Math.max(best, calcOutput(s, n, true).amount);
        }
        add(best, '七十二变');
      }
      break;
    default: break;
  }
  // 通用：妖兽规则
  if (hasTag(u, 'monster')) {
    const tang = neighbors(cell).filter((n) => s.grid[n]?.def === 'tangseng').length;
    add(tang * 4, '唐僧肉');
    if (monsterCount(s) >= 3 && s.grid.some((g) => g?.def === 'niumo')) add(3, '牛魔王聚众');
  }
  // 局外式加成
  const soul = s.souls[def.faction] ?? 0;
  add(soul, '阵营之魂');
  add(s.allUp, '福地');
  if (cell === s.blocked) return { amount: 0, notes: ['被六贼盯上'] };
  return { amount: a, notes };
}

export function totalDaily(s: State): number {
  let t = 0;
  for (let i = 0; i < CELLS; i++) t += calcOutput(s, i).amount;
  return t;
}

// ---------- 开局 ----------
export function newRun(cfg: RunConfig = {}): State {
  const seed = cfg.seed ?? (Math.floor(Math.random() * 2 ** 31) + 1);
  const guardian = cfg.guardian ?? 'guanyin';
  const extra = (cfg.factions ?? []).filter((f) => f !== 'mortal' && f !== 'monkey')[0] ?? 'monster';
  const s: State = {
    rng: seed >>> 0,
    difficulty: cfg.difficulty ?? 'normal',
    guardian,
    factions: ['mortal', 'monkey', extra],
    stage: 1, day: 1, phase: 'pick',
    gold: guardian === 'taibai' ? 12 : 0,
    pills: RULES.startPills,
    grid: Array(CELLS).fill(null),
    unlocked: Array.from({ length: CELLS }, (_, i) => START_UNLOCKED.includes(i)),
    offers: [], paidRefreshes: 0, freeRefreshUsed: false,
    souls: {}, allUp: 0, relics: [], shop: [], placedToday: [], blocked: -1,
    nextUid: 1, log: [], totalEarned: 0, bestDaily: 0, daysPlayed: 0, lostReason: '',
  };
  log(s, `土地公上任！护法：${GUARDIANS.find((g) => g.id === guardian)!.name}，阵营：${s.factions.map((f) => FACTIONS[f].name).join('、')}`);
  beginStage(s);
  return s;
}

function beginStage(s: State) {
  s.day = 1;
  s.paidRefreshes = 0;
  s.phase = 'pick';
  if (s.guardian === 'laojun') s.pills += 2;
  if (s.relics.includes('lamp')) s.pills += 2;
  log(s, `—— 第 ${s.stage} 难「${CHAPTER1.stages[s.stage - 1]}」，需上缴 ${stageNeed(s, s.stage)} 香火 ——`);
  beginDay(s);
}

function beginDay(s: State) {
  s.placedToday = [];
  s.freeRefreshUsed = false;
  genOffers(s);
  s.blocked = -1;
  if (isBossStage(s)) {
    const occ = s.grid.map((u, i) => (u ? i : -1)).filter((i) => i >= 0);
    const pool = occ.length ? occ : s.unlocked.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    s.blocked = pool[randInt(s, pool.length)];
    log(s, `六贼「${CHAPTER1.thieves[(s.day - 1) % 6]}」盯上了一格，那格今天不产出`);
  }
}

export function offerCount(s: State): number { return s.guardian === 'guanyin' ? 4 : 3; }

function genOffers(s: State) {
  const pool = s.factions.flatMap((f) => POOL_BY_FACTION[f]);
  const n = Math.min(offerCount(s), pool.length);
  const rareW = RULES.rareWeight * (s.guardian === 'guanyin' ? 1.6 : 1);
  const picked: string[] = [];
  while (picked.length < n) {
    const cand = pool.filter((id) => !picked.includes(id));
    const w = cand.map((id) => (UNITS[id].rarity === 'rare' ? rareW : RULES.commonWeight));
    const tot = w.reduce((a, b) => a + b, 0);
    let r = nextRand(s) * tot;
    let k = 0;
    for (; k < cand.length - 1; k++) { r -= w[k]; if (r < 0) break; }
    picked.push(cand[k]);
  }
  s.offers = picked;
}

export function refreshCost(s: State): number {
  if (s.guardian === 'taibai' && !s.freeRefreshUsed) return 0;
  return RULES.refreshBase + s.paidRefreshes;
}
export function refresh(s: State): boolean {
  if (s.phase !== 'pick') return false;
  const c = refreshCost(s);
  if (s.gold < c) return false;
  s.gold -= c;
  if (s.guardian === 'taibai' && !s.freeRefreshUsed) s.freeRefreshUsed = true;
  else s.paidRefreshes++;
  genOffers(s);
  return true;
}

// ---------- 预览 ----------
export function previewDaily(s: State, offerIdx: number, cell: number): { before: number; after: number } | null {
  if (s.phase !== 'pick' || !s.unlocked[cell]) return null;
  const c = JSON.parse(JSON.stringify(s)) as State;
  c.grid[cell] = { uid: -1, def: s.offers[offerIdx], bonus: 0, age: 0 };
  c.placedToday = [cell];
  return { before: totalDaily(s), after: totalDaily(c) };
}

// ---------- 每日动作 ----------
export function placeUnit(s: State, offerIdx: number, cell: number): ActionResult | null {
  if (s.phase !== 'pick' || !s.unlocked[cell] || offerIdx < 0 || offerIdx >= s.offers.length) return null;
  const defId = s.offers[offerIdx];
  const old = s.grid[cell];
  if (old) log(s, `${UNITS[old.def].name} 被送走，让位给 ${UNITS[defId].name}`);
  s.grid[cell] = { uid: s.nextUid++, def: defId, bonus: 0, age: 0 };
  s.placedToday = [cell];
  log(s, `放入 ${UNITS[defId].name}`);
  return settleDay(s);
}

export function skipDay(s: State): ActionResult | null {
  if (s.phase !== 'pick') return null;
  const g0 = s.gold;
  s.gold += RULES.skipGold;
  s.totalEarned += RULES.skipGold;
  s.placedToday = [];
  log(s, `今日不选人，化缘 +${RULES.skipGold} 香火`);
  const res = settleDay(s);
  res.events.unshift({ t: 'info', cell: -1, text: `化缘 +${RULES.skipGold}`, gold: g0 + RULES.skipGold });
  return res;
}

function settleDay(s: State): ActionResult {
  const events: Ev[] = [];
  const addGold = (n: number) => {
    const before = s.gold;
    s.gold = Math.max(0, s.gold + n);
    const real = s.gold - before;
    if (real > 0) s.totalEarned += real;
    return real;
  };
  const push = (e: Ev) => events.push(e);

  // 年龄 +1
  for (const u of s.grid) if (u) u.age++;

  // 顺序：从左到右、从上到下（快照 uid，防止中途被吞噬）
  const order = s.grid.map((u, i) => (u ? { i, uid: u.uid } : null)).filter(Boolean) as { i: number; uid: number }[];
  const amounts: { cell: number; amount: number }[] = [];
  let daily = 0;

  for (const { i, uid } of order) {
    const u = s.grid[i];
    if (!u || u.uid !== uid) continue;
    const def = UNITS[u.def];

    // —— 特殊行为（先于产出） ——
    if (u.def === 'baigujing' && u.age >= 3) {
      const wukong = adj(s, i, 'guard').find((n) => s.grid[n]?.def === 'wukong');
      if (wukong !== undefined) {
        s.grid[i] = null;
        const got = addGold(6);
        daily += got;
        push({ t: 'remove', cell: i, text: '悟空一棒打死白骨精！+6', gold: s.gold });
        log(s, '悟空识破并打死了白骨精，+6 香火');
        continue;
      }
      // 现形，找受害者（不含唐僧）
      const victims = neighbors(i).filter((n) => {
        const v = s.grid[n];
        return v && v.def !== 'tangseng' && hasTag(v, 'mortal') && v.def !== 'baigujing';
      });
      if (victims.length) {
        const v = victims[randInt(s, victims.length)];
        const shield = neighbors(v).find((n) => s.grid[n]?.def === 'shaseng');
        if (shield !== undefined) {
          const got = addGold(4);
          daily += got;
          push({ t: 'out', cell: shield, delta: got, text: '沙僧代为承受 +4', gold: s.gold });
          log(s, `沙僧护住了 ${UNITS[s.grid[v]!.def].name}，+4 香火`);
        } else {
          const vn = UNITS[s.grid[v]!.def].name;
          s.grid[v] = null;
          u.bonus = Math.min(8, u.bonus + 1);
          const got = addGold(8);
          daily += got;
          push({ t: 'remove', cell: v, text: `被白骨精吞噬！`, gold: s.gold - got });
          push({ t: 'out', cell: i, delta: got, text: `现形吞噬 +8`, gold: s.gold });
          log(s, `白骨精现形，吞噬了 ${vn}，+8 香火，自身成长`);
        }
      }
    }

    // —— 产出 ——
    const { amount, notes } = calcOutput(s, i);
    const amt = amount;
    if (u.def === 'tangseng' && isCaptured(s, i)) {
      const fine = Math.min(s.gold, RULES.captureFine);
      addGold(-fine);
      push({ t: 'out', cell: i, delta: -fine, text: `被妖怪抓走！缴赎金 -${fine}`, gold: s.gold });
      log(s, `唐僧被抓，缴赎金 ${fine}`);
      amounts.push({ cell: i, amount: 0 });
      continue;
    }
    amounts.push({ cell: i, amount: amt });
    const got = addGold(amt);
    daily += got;
    if (amt > 0) push({ t: 'out', cell: i, delta: got, text: `${def.name} +${amt}${notes.length ? '（' + notes.join(' ') + '）' : ''}`, gold: s.gold });
    else if (i === s.blocked) push({ t: 'info', cell: i, text: '被六贼盯上，不产出', gold: s.gold });

    // —— 特殊行为（后于产出：成长与繁殖） ——
    if (u.def === 'bajie' && u.bonus < 6) { u.bonus++; push({ t: 'grow', cell: i, text: '吃撑了 永久+1', gold: s.gold }); }
    if (u.def === 'aoguang') {
      for (let k = 0; k < CELLS; k++) {
        const d = s.grid[k];
        if (d && hasTag(d, 'dragon') && d.bonus < 5) { d.bonus++; push({ t: 'grow', cell: k, text: '龙气 永久+1', gold: s.gold }); }
      }
    }
    if (u.def === 'monkeys') {
      const littles = s.grid.filter((g) => g?.def === 'littlemonkey').length;
      const empties = neighbors(i).filter((n) => s.unlocked[n] && !s.grid[n]);
      if (empties.length && littles < RULES.maxLittleMonkeys) {
        const c = empties[randInt(s, empties.length)];
        s.grid[c] = { uid: s.nextUid++, def: 'littlemonkey', bonus: 0, age: 0 };
        push({ t: 'spawn', cell: c, text: '生出小猴', gold: s.gold });
      }
    }
  }

  // 哪吒 / 定海神针：对产出最高的单位追加
  const top = amounts.reduce<{ cell: number; amount: number } | null>((b, x) => (!b || x.amount > b.amount ? x : b), null);
  if (top && top.amount > 0) {
    if (s.guardian === 'nezha') {
      const extra = Math.floor(top.amount * 0.75);
      const got = addGold(extra); daily += got;
      push({ t: 'out', cell: top.cell, delta: got, text: `哪吒三头六臂 再触发 +${extra}`, gold: s.gold });
    }
    if (s.relics.includes('needle')) {
      const extra = Math.floor(top.amount * 0.5);
      const got = addGold(extra); daily += got;
      if (extra) push({ t: 'out', cell: top.cell, delta: got, text: `定海神针 +${extra}`, gold: s.gold });
    }
  }
  if (s.guardian === 'laojun') {
    const got = addGold(2); daily += got;
    push({ t: 'info', cell: -1, text: '老君炼丹 +2', gold: s.gold });
  }
  if (s.relics.includes('gourd')) {
    const got = addGold(3); daily += got;
    push({ t: 'info', cell: -1, text: '紫金红葫芦 +3', gold: s.gold });
  }

  s.bestDaily = Math.max(s.bestDaily, daily);
  s.daysPlayed++;
  log(s, `第 ${s.day} 天结算：+${daily} 香火（共 ${s.gold}）`);

  const res: ActionResult = { events };
  // 日末推进
  if (s.day < DAYS_PER_STAGE) {
    s.day++;
    beginDay(s);
  } else {
    res.tribute = payTribute(s);
  }
  return res;
}

function payTribute(s: State): TributeResult {
  const need = stageNeed(s, s.stage);
  const t: TributeResult = { stage: s.stage, need, gold: s.gold, ok: s.gold >= need, interest: 0, cleared: false };
  if (!t.ok) {
    s.phase = 'lost';
    s.lostReason = `第 ${s.stage} 难「${CHAPTER1.stages[s.stage - 1]}」香火不足：${s.gold} / ${need}`;
    log(s, s.lostReason);
    return t;
  }
  s.gold -= need;
  t.interest = pillInterest(s);
  s.gold += t.interest;
  log(s, `上缴 ${need} 香火，渡劫成功！仙丹利息 +${t.interest}`);
  if (s.stage >= STAGES) {
    s.phase = 'won';
    t.cleared = true;
    return t;
  }
  s.stage++;
  s.shop = genShop(s);
  s.phase = 'shop';
  return t;
}

// ---------- 商店 ----------
function genShop(s: State): ShopItem[] {
  const items: ShopItem[] = [];
  for (const f of s.factions) {
    const lv = s.souls[f] ?? 0;
    items.push({ kind: 'soul', faction: f, price: 12 + lv * 10 + s.stage * 2, emoji: FACTIONS[f].emoji,
      name: `${FACTIONS[f].name}之魂 Lv${lv + 1}`, desc: `${FACTIONS[f].name}全体单位日产出永久 +1` });
  }
  const locked = UNLOCK_ORDER.filter((c) => !s.unlocked[c]);
  if (locked.length) {
    const k = UNLOCK_ORDER.length - locked.length;
    items.push({ kind: 'unlock', price: 14 + k * 8, emoji: '🏞️', name: '开辟新地块', desc: '解锁牧场的一块空地' });
  }
  items.push({ kind: 'allup', price: 30 + s.allUp * 25, emoji: '🌸', name: `福地洞天 Lv${s.allUp + 1}`, desc: '所有单位日产出永久 +1' });
  items.push({ kind: 'pills', price: 6, emoji: '💊', name: '仙丹 ×3', desc: '每 5 颗仙丹，上贡后 +1 香火利息' });
  const rl = RELICS.filter((r) => !s.relics.includes(r.id));
  if (rl.length) {
    const r = rl[randInt(s, rl.length)];
    items.push({ kind: 'relic', relic: r.id, price: r.price, emoji: r.emoji, name: `法宝：${r.name}`, desc: r.desc });
  }
  return items;
}

export function buy(s: State, idx: number): boolean {
  if (s.phase !== 'shop') return false;
  const it = s.shop[idx];
  if (!it || s.gold < it.price) return false;
  s.gold -= it.price;
  switch (it.kind) {
    case 'soul': s.souls[it.faction] = (s.souls[it.faction] ?? 0) + 1; break;
    case 'unlock': {
      const c = UNLOCK_ORDER.find((x) => !s.unlocked[x]);
      if (c !== undefined) s.unlocked[c] = true;
      break;
    }
    case 'allup': s.allUp++; break;
    case 'pills': s.pills += 3; break;
    case 'relic': s.relics.push(it.relic); break;
  }
  log(s, `购买 ${it.name}（-${it.price}）`);
  s.shop.splice(idx, 1);
  return true;
}

export function leaveShop(s: State) {
  if (s.phase !== 'shop') return;
  beginStage(s);
}

/** 花仙丹把某格单位送走 */
export function removeUnit(s: State, cell: number): boolean {
  if (s.phase !== 'pick' || !s.grid[cell] || s.pills < RULES.removePills) return false;
  s.pills -= RULES.removePills;
  log(s, `送走了 ${UNITS[s.grid[cell]!.def].name}（-${RULES.removePills} 仙丹）`);
  s.grid[cell] = null;
  return true;
}
