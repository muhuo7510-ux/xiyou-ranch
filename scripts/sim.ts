// 批量模拟：npm run sim [局数]
import { playRun } from '../src/core/bot';
import { newRun } from '../src/core/engine';
import { DIFFICULTIES, GUARDIANS } from '../src/core/data';

const N = Number(process.argv[2] ?? 300);
const kinds = ['greedy', 'random'] as const;
for (const d of DIFFICULTIES) {
  for (const kind of kinds) {
    const byGuardian: string[] = [];
    let wins = 0; const stageDist: Record<number, number> = {};
    for (const g of GUARDIANS) {
      let w = 0;
      for (let i = 0; i < N; i++) {
        const factions = [(['monster', 'dragon'] as const)[i % 2]];
        const s = newRun({ seed: i * 7919 + 13, difficulty: d.id, guardian: g.id, factions: [...factions] });
        const r = playRun(s, kind);
        if (r.won) { w++; wins++; }
        stageDist[r.won ? 10 : r.stage] = (stageDist[r.won ? 10 : r.stage] ?? 0) + 1;
      }
      byGuardian.push(`${g.name}:${((w / N) * 100).toFixed(0)}%`);
    }
    const total = N * GUARDIANS.length;
    console.log(`[${d.name}][${kind}] 通关率 ${((wins / total) * 100).toFixed(1)}%  护法 ${byGuardian.join(' ')}  止步分布(10=通关) ${JSON.stringify(stageDist)}`);
  }
}
