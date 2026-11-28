// mulberry32：状态是一个 uint32，可直接存进存档，保证同种子同结果
export function nextRand(state: { rng: number }): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(state: { rng: number }, n: number): number {
  return Math.floor(nextRand(state) * n);
}
