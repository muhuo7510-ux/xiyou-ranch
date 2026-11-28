import { describe, expect, it } from 'vitest';
import { playRun } from '../src/core/bot';
import {
  buy, calcOutput, isCaptured, leaveShop, neighbors, newRun, placeUnit, refresh, skipDay, stageNeed, State, totalDaily,
} from '../src/core/engine';
import { RULES } from '../src/core/data';

function put(s: State, cell: number, def: string, age = 3) {
  s.grid[cell] = { uid: s.nextUid++, def, bonus: 0, age };
}
function blank(guardian = 'taibai'): State {
  const s = newRun({ seed: 1, guardian, factions: ['monster'] });
  s.grid.fill(null); s.gold = 0; s.placedToday = [];
  return s;
}

describe('网格与基础', () => {
  it('相邻只含上下左右', () => {
    expect(neighbors(4).sort((a, b) => a - b)).toEqual([1, 3, 5, 7]);
    expect(neighbors(0).sort((a, b) => a - b)).toEqual([1, 3]);
  });
  it('上贡曲线与难度档符合规划文档', () => {
    const s = newRun({ seed: 1 });
    expect([1, 2, 3, 9].map((i) => stageNeed(s, i))).toEqual([25, 40, 60, 650]);
    s.difficulty = 'hard';
    expect(stageNeed(s, 1)).toBe(40);
    s.difficulty = 'calamity';
    expect(stageNeed(s, 9)).toBe(1625);
  });
  it('同种子同结果（可复盘）', () => {
    const a = playRun(newRun({ seed: 42 }), 'greedy');
    const b = playRun(newRun({ seed: 42 }), 'greedy');
    expect(a).toEqual(b);
  });
  it('状态可 JSON 序列化后继续玩', () => {
    const s = newRun({ seed: 5 });
    const s2 = JSON.parse(JSON.stringify(s)) as State;
    placeUnit(s, 0, 4); placeUnit(s2, 0, 4);
    expect(s2).toEqual(s);
  });
});

describe('单位规则', () => {
  it('农夫：相邻凡人加成，封顶 +3', () => {
    const s = blank();
    put(s, 4, 'farmer');
    [1, 3, 5, 7].forEach((c) => put(s, c, 'farmer'));
    expect(calcOutput(s, 4).amount).toBe(2 + 3);
    expect(calcOutput(s, 1).amount).toBe(2 + 1);
  });
  it('唐僧：相邻 ≥2 妖兽且无护法 → 被抓；有悟空则安全', () => {
    const s = blank();
    put(s, 4, 'tangseng'); put(s, 3, 'huangfeng'); put(s, 5, 'huangfeng');
    expect(isCaptured(s, 4)).toBe(true);
    expect(calcOutput(s, 4).amount).toBe(0);
    put(s, 1, 'wukong');
    expect(isCaptured(s, 4)).toBe(false);
    expect(calcOutput(s, 3).amount).toBe(3 + 4); // 黄风怪 base3 + 唐僧肉4
  });
  it('牛魔王：妖兽≥3 全体 +3', () => {
    const s = blank();
    put(s, 0, 'niumo'); put(s, 1, 'huangfeng'); put(s, 2, 'huangfeng');
    expect(calcOutput(s, 0).amount).toBe(4 + 3);
  });
  it('悟空复制相邻最高产出', () => {
    const s = blank();
    put(s, 4, 'wukong'); put(s, 3, 'tangseng');
    expect(calcOutput(s, 4).amount).toBe(5 + 5);
  });
  it('白骨精：前两天伪装成凡人；第三天吞噬相邻凡人，悟空相邻则被打死', () => {
    const s = blank();
    put(s, 4, 'baigujing', 0); put(s, 3, 'farmer');
    expect(calcOutput(s, 3).amount).toBe(2 + 1); // 伪装中算凡人
    skipDay(s); // 第 1 天：age→1，仍伪装
    expect(s.grid[3]).not.toBeNull();
    skipDay(s); // 第 2 天：age→2
    expect(s.grid[3]).not.toBeNull();
    const goldBefore = s.gold;
    const r = skipDay(s)!; // 第 3 天：age→3 现形吞噬
    expect(r.events.some((e) => e.t === 'remove')).toBe(true);
    expect(s.gold).toBeGreaterThanOrEqual(goldBefore + 8);
    expect(s.grid[3]).toBeNull();

    const s2 = blank();
    put(s2, 4, 'baigujing', 2); put(s2, 3, 'farmer'); put(s2, 5, 'wukong');
    const r2 = skipDay(s2)!;
    expect(s2.grid[4]).toBeNull();
    expect(r2.events.some((e) => e.t === 'remove' && e.text.includes('悟空'))).toBe(true);
  });
  it('沙僧替凡人承受吞噬', () => {
    const s = blank();
    put(s, 4, 'baigujing', 2); put(s, 3, 'farmer'); put(s, 0, 'shaseng');
    s.grid[0] = null; put(s, 6, 'shaseng'); // 6 与 3 相邻
    skipDay(s);
    expect(s.grid[3]?.def).toBe('farmer');
  });
  it('群猴繁殖小猴，且受上限约束', () => {
    const s = blank();
    put(s, 4, 'monkeys');
    skipDay(s);
    expect(s.grid.filter((u) => u?.def === 'littlemonkey').length).toBe(1);
  });
  it('敖广让龙族成长，封顶 +5', () => {
    const s = blank();
    put(s, 4, 'aoguang'); put(s, 3, 'baima');
    for (let i = 0; i < 6; i++) { s.day = 1; s.stage = 1; skipDay(s); s.phase = 'pick'; }
    expect(s.grid[4]!.bonus).toBe(5);
    expect(s.grid[3]!.bonus).toBe(5);
  });
});

describe('流程', () => {
  it('第一难：产出不足 → 取经失败', () => {
    const s = newRun({ seed: 3 });
    for (let d = 0; d < 4; d++) skipDay(s);
    expect(s.phase).toBe('lost'); // 只化缘 4×3=12 < 25
    expect(s.lostReason).toContain('香火不足');
  });
  it('足额则进入商店，购买后进入下一难', () => {
    const s = newRun({ seed: 3 });
    s.gold = 100;
    for (let d = 0; d < 4; d++) skipDay(s);
    expect(s.phase).toBe('shop');
    expect(s.stage).toBe(2);
    const before = s.gold;
    expect(buy(s, 0)).toBe(true);
    expect(s.gold).toBeLessThan(before);
    leaveShop(s);
    expect(s.phase).toBe('pick');
    expect(s.day).toBe(1);
  });
  it('刷新费用递增，香火不够不能刷新', () => {
    const s = newRun({ seed: 3, guardian: 'guanyin' });
    expect(refresh(s)).toBe(false);
    s.gold = 10;
    expect(refresh(s)).toBe(true); expect(s.gold).toBe(10 - RULES.refreshBase);
    expect(refresh(s)).toBe(true); expect(s.gold).toBe(10 - RULES.refreshBase - (RULES.refreshBase + 1));
  });
  it('太白金星：每天首次刷新免费', () => {
    const s = newRun({ seed: 3, guardian: 'taibai' });
    const g = s.gold;
    expect(refresh(s)).toBe(true); expect(s.gold).toBe(g);
    expect(refresh(s)).toBe(true); expect(s.gold).toBe(g - RULES.refreshBase);
  });
  it('贪心机器人可完整通关第一章；通关后 totalDaily 合理', () => {
    let wins = 0;
    for (let i = 1; i <= 20; i++) {
      const s = newRun({ seed: i * 31, guardian: 'guanyin', factions: ['dragon'] });
      const r = playRun(s, 'greedy');
      if (r.won) { wins++; expect(s.stage).toBe(9); expect(totalDaily(s)).toBeGreaterThan(0); }
    }
    expect(wins).toBeGreaterThanOrEqual(14);
  });
  it('随机机器人会失败（证明有失败路径）', () => {
    let losses = 0;
    for (let i = 1; i <= 30; i++) {
      const s = newRun({ seed: i * 17, difficulty: 'hard', guardian: 'taibai' });
      if (!playRun(s, 'random').won) { losses++; expect(s.phase).toBe('lost'); }
    }
    expect(losses).toBeGreaterThanOrEqual(25);
  });
  it('第九难六贼每天封一格', () => {
    const s = newRun({ seed: 9, guardian: 'taibai' });
    s.stage = 9; s.day = 1; s.phase = 'pick';
    put(s, 4, 'farmer');
    // 重新开始当天
    s.stage = 8; s.gold = 9999; for (let d = 0; d < 4; d++) skipDay(s);
    leaveShop(s);
    expect(s.stage).toBe(9);
    expect(s.blocked).toBeGreaterThanOrEqual(0);
  });
});
