// 模拟用的机器人：贪心 / 随机，用来跑数值模拟与端到端自测
import { buy, CELLS, leaveShop, placeUnit, previewDaily, skipDay, State, stageNeed, totalDaily } from './engine';
import { nextRand, randInt } from './rng';

export type BotKind = 'greedy' | 'random';

export function botDay(s: State, kind: BotKind) {
  if (kind === 'random') {
    const cells = s.unlocked.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    const empties = cells.filter((i) => !s.grid[i]);
    const pool = empties.length ? empties : cells;
    placeUnit(s, randInt(s, s.offers.length), pool[randInt(s, pool.length)]);
    return;
  }
  const remaining = 4 - s.day + 1;
  let best: { o: number; c: number; v: number } | null = null;
  for (let o = 0; o < s.offers.length; o++) {
    for (let c = 0; c < CELLS; c++) {
      const p = previewDaily(s, o, c);
      if (!p) continue;
      const v = (p.after - p.before) * remaining + (p.after - p.before) * 1.5;
      if (!best || v > best.v) best = { o, c, v };
    }
  }
  if (!best || best.v <= 0) { skipDay(s); return; }
  placeUnit(s, best.o, best.c);
}

export function botShop(s: State, kind: BotKind) {
  for (let guard = 0; guard < 10; guard++) {
    const affordable = s.shop.map((it, i) => ({ it, i })).filter((x) => s.gold >= x.it.price);
    if (!affordable.length) break;
    let pick = affordable[0];
    if (kind === 'random') pick = affordable[randInt(s, affordable.length)];
    else {
      const rank = (k: string) => ({ soul: 0, relic: 1, unlock: 2, allup: 3, pills: 9 } as Record<string, number>)[k] ?? 5;
      // 不要把下一难要交的钱花光（贪心保守：保留 0，让产出自己顶）
      affordable.sort((a, b) => rank(a.it.kind) - rank(b.it.kind) || a.it.price - b.it.price);
      pick = affordable[0];
      if (pick.it.kind === 'pills') break;
    }
    buy(s, pick.i);
  }
  void nextRand; void stageNeed; void totalDaily;
}

export interface RunSummary { won: boolean; stage: number; day: number; gold: number; daysPlayed: number }
export function playRun(s: State, kind: BotKind): RunSummary {
  let guard = 0;
  while ((s.phase === 'pick' || s.phase === 'shop') && guard++ < 500) {
    if (s.phase === 'pick') botDay(s, kind);
    else { botShop(s, kind); leaveShop(s); }
  }
  return { won: s.phase === 'won', stage: s.stage, day: s.day, gold: s.gold, daysPlayed: s.daysPlayed };
}
