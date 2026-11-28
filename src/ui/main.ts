// 渲染层：只通过 core/engine 的接口读写状态，不包含任何规则。
import './style.css';
import {
  CHAPTER1, DAYS_PER_STAGE, DIFFICULTIES, DifficultyId, FACTIONS, FactionId, GUARDIANS, RELICS, RULES, UNITS,
} from '../core/data';
import {
  ActionResult, buy, CELLS, Ev, isBossStage, isDisguised, leaveShop, newRun, offerCount, pillInterest, placeUnit, previewDaily,
  refresh, refreshCost, removeUnit, skipDay, stageNeed, State, STAGES, totalDaily, TributeResult, calcOutput,
} from '../core/engine';

const SAVE_KEY = 'xiyou-ranch-save-v1';
const app = document.getElementById('app')!;

let s: State | null = null;
let selOffer: number | null = null;
let selCell: number | null = null;
let animating = false;
let skipAnim = false;
let displayGold: number | null = null;
let tribute: TributeResult | null = null;
let setup = { guardian: 'guanyin', faction: 'monster' as FactionId, difficulty: 'normal' as DifficultyId };

const $ = (sel: string) => app.querySelector(sel) as HTMLElement | null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function save() {
  try { if (s && (s.phase === 'pick' || s.phase === 'shop')) localStorage.setItem(SAVE_KEY, JSON.stringify(s)); else localStorage.removeItem(SAVE_KEY); } catch { /* 无存储时忽略 */ }
}
function loadSave(): State | null {
  try { const t = localStorage.getItem(SAVE_KEY); return t ? (JSON.parse(t) as State) : null; } catch { return null; }
}

// ---------- 视图 ----------
function unitView(u: NonNullable<State['grid'][number]>) {
  if (isDisguised(u)) return { name: '村姑', emoji: '👩', disguised: true, faction: 'mortal' as FactionId };
  const d = UNITS[u.def];
  return { name: d.name, emoji: d.emoji, disguised: false, faction: d.faction };
}

function renderHome() {
  app.innerHTML = `
  <div class="home">
    <div class="home-cloud c1">☁️</div>
    <div class="home-cloud c2">☁️</div>
    <div class="home-cloud c3">☁️</div>
    <div class="home-mark">土地<br>公</div>
    <h1 class="home-title">西游牧场</h1>
    <div class="home-sub">土地公上任记</div>
    <div class="home-line">替神佛攒香火 · 九章八十一难</div>
    <div class="home-acts">
      <button class="home-btn" data-act="goto-setup">开始</button>
      <button class="home-btn alt" data-act="rules">规则介绍</button>
    </div>
    <div class="home-foot">原型 v0.1 · 第一章</div>
    <div class="home-mtn"></div>
  </div>`;
}

function renderRules() {
  app.innerHTML = `
  <div class="rules">
    <div class="rules-sheet">
      <h1>规则介绍</h1>
      <div class="sub">土地公替神佛攒香火，走完取经路上的一难又一难。</div>
      <h3>每天怎么玩</h3>
      <p>每天从 3 个单位里选 1 个，放入牧场的格子（观音坐镇时是 4 选 1）。格子上亮起的数字，是放入后全场当天香火产出的变化。</p>
      <p>放入后自动结算：按从左到右、从上到下的顺序，相邻（上下左右）的单位会互相加成、繁殖或捕食。</p>
      <h3>上贡与通关</h3>
      <p>每一难共 4 天，第 4 天结束要缴够香火。缴得起就进商店，缴不起则取经失败。缴够 9 难，第一章通关。</p>
      <p>第 9 难会出现「六贼」：每天盯住一格，那格当天不产出。</p>
      <h3>开局选择</h3>
      <p>选一位护法神仙，带来整局效果；再选阵营——凡人、猴族固定入局，另从妖兽、龙族里选 1 个。牌库只出这 3 个阵营的单位。</p>
      <h3>商店、化缘与仙丹</h3>
      <p>渡劫成功后可买阵营之魂、新地块、福地、仙丹和法宝，增强后面的产出。</p>
      <p>不想放人时可以「化缘」，当天直接获得 3 香火。</p>
      <p>仙丹开局有 5 颗。每 5 颗在上贡后产生 1 香火利息（上限 10）。也可花 5 颗把不想要的单位送走。刷新三选一要花香火，费用从 2 起、每次加 1。</p>
    </div>
    <button class="rules-back" data-act="home">返回</button>
  </div>`;
}

function renderSetup() {
  const hasSave = !!loadSave();
  app.innerHTML = `
  <div class="overlay"><div class="panel">
    <h1>🏔️ 开局准备</h1>
    <div class="sub">土地公上任记 · 替神佛攒香火 · 第一章</div>
    <h3>① 请哪位护法神仙坐镇？</h3>
    <div class="opts">${GUARDIANS.map((g) => `<div class="opt ${setup.guardian === g.id ? 'on' : ''}" data-g="${g.id}"><b>${g.emoji} ${g.name}</b>${g.desc}</div>`).join('')}</div>
    <h3>② 本局阵营（凡人、猴族固定 + 再选 1 个）</h3>
    <div class="opts">
      <div class="opt fixed"><b>${FACTIONS.mortal.emoji} 凡人</b>${FACTIONS.mortal.tip}</div>
      <div class="opt fixed"><b>${FACTIONS.monkey.emoji} 猴族</b>${FACTIONS.monkey.tip}</div>
      ${(['monster', 'dragon'] as FactionId[]).map((f) => `<div class="opt ${setup.faction === f ? 'on' : ''}" data-f="${f}"><b>${FACTIONS[f].emoji} ${FACTIONS[f].name}</b>${FACTIONS[f].tip}</div>`).join('')}
    </div>
    <h3>③ 难度</h3>
    <div class="opts" style="grid-template-columns:repeat(3,1fr)">${DIFFICULTIES.map((d) => `<div class="opt ${setup.difficulty === d.id ? 'on' : ''}" data-d="${d.id}"><b>${d.name}</b>上贡 ×${d.mult}</div>`).join('')}</div>
    <button class="go" data-act="start">开始第一章</button>
    ${hasSave ? '<button class="go ghost" style="background:#8b7a55" data-act="continue">继续上次的牧场</button>' : ''}
    <button class="go setup-back" data-act="home">返回首页</button>
    <div class="small">每天从 3 个单位里选 1 个放进牧场，相邻的单位会互相加成。<br/>每难 ${DAYS_PER_STAGE} 天，末日要缴够香火，缴不起就取经失败。</div>
  </div></div>`;
}

function renderGame() {
  if (!s) return renderHome();
  const need = stageNeed(s, s.stage);
  const gold = displayGold ?? s.gold;
  const pct = Math.min(100, Math.round((gold / need) * 100));
  const g = GUARDIANS.find((x) => x.id === s!.guardian)!;
  const daily = totalDaily(s);
  const cur = selCell !== null ? s.grid[selCell] : null;
  const offer = selOffer !== null ? UNITS[s.offers[selOffer]] : null;
  const canPlace = s.phase === 'pick' && !animating && selOffer !== null;

  let infoHtml = '轻点下方一个单位，再点牧场的格子放进去；点牧场里的单位可查看说明。';
  if (offer) infoHtml = `<span><b>${offer.emoji} ${offer.name}</b>：${offer.desc}<br/>点亮起的格子放入（格子下的数字是放入后全场日产出变化）。</span>`;
  else if (cur) {
    const v = unitView(cur); const d = UNITS[cur.def];
    const out = calcOutput(s, selCell!);
    infoHtml = `<span><b>${v.emoji} ${v.name}</b>（${FACTIONS[v.faction].name}）今日预计 +${out.amount}${out.notes.length ? '：' + out.notes.join('、') : ''}<br/>${v.disguised ? '看起来是个普通村姑……' : d.desc}</span>
      <button data-act="remove" ${s.pills < RULES.removePills || animating ? 'disabled' : ''}>送走 ${RULES.removePills}💊</button>`;
  }

  const cells = Array.from({ length: CELLS }, (_, i) => {
    const u = s!.grid[i];
    const locked = !s!.unlocked[i];
    const classes = ['cell'];
    if (locked) classes.push('locked'); else if (!u) classes.push('empty');
    if (i === s!.blocked) classes.push('blocked');
    if (selCell === i && !offer) classes.push('sel');
    let inner = '';
    if (locked) inner = '🔒';
    else {
      if (u) {
        const v = unitView(u);
        const out = calcOutput(s!, i).amount;
        inner += `<div class="em">${v.emoji}</div><div class="nm">${v.name}</div><div class="out">+${out}</div>`;
        if (u.bonus) inner += `<div class="fx">成长+${u.bonus}</div>`;
        if (v.disguised) inner += `<div class="badge">🎭</div>`;
      }
      if (canPlace) {
        classes.push('target');
        const p = previewDaily(s!, selOffer!, i);
        if (p) {
          const d = p.after - p.before;
          inner += `<div class="pv ${d < 0 ? 'neg' : d === 0 ? 'zero' : ''}">${u ? '换 ' : ''}${d >= 0 ? '+' : ''}${d}</div>`;
        }
      }
    }
    return `<div class="${classes.join(' ')}" data-cell="${i}">${inner}</div>`;
  }).join('');

  const offers = s.offers.map((id, i) => {
    const d = UNITS[id];
    return `<div class="card ${d.rarity === 'rare' ? 'rare' : ''} ${selOffer === i ? 'sel' : ''}" data-offer="${i}">
      ${d.rarity === 'rare' ? '<div class="rr">稀有</div>' : ''}
      <div class="em">${d.emoji}</div><div class="nm">${d.name}</div>
      <div class="fc" style="background:${FACTIONS[d.faction].color}">${FACTIONS[d.faction].name}</div>
      <div class="bs">基础 ${d.base}/天</div></div>`;
  }).join('');

  const rc = refreshCost(s);
  const tags = [
    `${g.emoji} ${g.name}`,
    ...s.relics.map((r) => { const d = RELICS.find((x) => x.id === r)!; return `${d.emoji} ${d.name}`; }),
    ...Object.entries(s.souls).filter(([, v]) => v > 0).map(([f, v]) => `${FACTIONS[f as FactionId].emoji}之魂 Lv${v}`),
    ...(s.allUp ? [`🌸福地 Lv${s.allUp}`] : []),
  ];

  app.innerHTML = `
  <div class="screen">
    <div class="top">
      <div class="t1">第 ${s.stage}/${STAGES} 难「${CHAPTER1.stages[s.stage - 1]}」${isBossStage(s) ? '<span class="boss">BOSS 六贼</span>' : ''}</div>
      <div class="t2">第 ${s.day}/${DAYS_PER_STAGE} 天</div>
    </div>
    <div class="res">
      <div class="chip">🪔 香火<b id="gold">${gold}</b></div>
      <div class="chip">📈 全场日产<b>${daily}</b></div>
      <div class="chip">💊 仙丹<b>${s.pills}</b>利息 +${pillInterest(s)}</div>
      <div class="chip need">🎯 上贡 <b style="display:inline;font-size:15px">${need}</b>
        <div class="bar ${gold >= need ? 'ok' : ''}"><i style="width:${pct}%"></i></div>${gold >= need ? '✅' : `差 ${need - gold}`}</div>
    </div>
    <div class="tags">${tags.map((t) => `<span>${t}</span>`).join('')}</div>
    <div class="grid" id="grid">${cells}</div>
    <div class="info">${infoHtml}</div>
    <div class="offers">${offers}</div>
    <div class="acts">
      <button data-act="refresh" ${animating || s.gold < rc ? 'disabled' : ''}>🔄 刷新 ${rc === 0 ? '(免费)' : rc + '香火'}</button>
      <button data-act="skip" ${animating ? 'disabled' : ''}>🙏 今天化缘 +${RULES.skipGold}</button>
    </div>
    <div class="logbox">${s.log.slice(-3).map((l) => `<div>${l}</div>`).join('')}</div>
    <div class="foot"><button class="ghost" data-act="menu">☰ 重开 / 主菜单</button><span style="color:#d9c9a2;font-size:11px">${offerCount(s)} 选 1 · 相邻=上下左右</span></div>
  </div>
  ${renderModal()}`;
}

function renderModal(): string {
  if (!s || animating) return '';
  if (tribute) {
    const t = tribute;
    return `<div class="overlay"><div class="panel">
      <div class="big">${t.ok ? '🙏' : '💔'}</div>
      <h2>第 ${t.stage} 难 · ${t.ok ? '渡劫成功' : '取经失败'}</h2>
      <div class="row"><span>应缴香火</span><b>${t.need}</b></div>
      <div class="row"><span>手上香火</span><b class="${t.ok ? 'ok' : 'bad'}">${t.gold}</b></div>
      ${t.ok ? `<div class="row"><span>缴后剩余</span><b>${t.gold - t.need}</b></div><div class="row"><span>仙丹利息</span><b>+${t.interest}</b></div>` : ''}
      <button class="go" data-act="tribute-next">${t.ok ? (t.cleared ? '查看通关结算' : '前往商店') : '查看结算'}</button>
    </div></div>`;
  }
  if (s.phase === 'shop') {
    return `<div class="overlay"><div class="panel">
      <h2>🏪 云端小铺</h2>
      <div class="sub">第 ${s.stage - 1} 难已渡过，手上 🪔<b>${s.gold}</b> 香火 · 💊${s.pills}</div>
      ${s.shop.map((it, i) => `<div class="shopitem"><div class="em">${it.emoji}</div><div class="tx"><b>${it.name}</b>${it.desc}</div>
        <button data-buy="${i}" ${s!.gold < it.price ? 'disabled' : ''}>${it.price}🪔</button></div>`).join('') || '<div class="small">货卖完了</div>'}
      <button class="go" data-act="leave-shop">出发，前往第 ${s.stage} 难「${CHAPTER1.stages[s.stage - 1]}」</button>
      <div class="small">下一难需缴 ${stageNeed(s, s.stage)} 香火，别把香火花光啦。</div>
    </div></div>`;
  }
  if (s.phase === 'won' || s.phase === 'lost') {
    const won = s.phase === 'won';
    return `<div class="overlay"><div class="panel">
      <div class="big">${won ? '🎉' : '😵'}</div>
      <h2>${won ? '第一章通关！' : '取经失败'}</h2>
      <div class="sub">${won ? '土地公为神佛攒够了香火，六贼退散，前路在望。' : s.lostReason}</div>
      <div class="row"><span>共度过</span><b>${s.daysPlayed} 天</b></div>
      <div class="row"><span>累计产出香火</span><b>${s.totalEarned}</b></div>
      <div class="row"><span>单日最高产出</span><b>${s.bestDaily}</b></div>
      <div class="row"><span>结束时牧场里的单位</span><b>${s.grid.filter(Boolean).length} 个</b></div>
      <button class="go" data-act="again">再来一局（同设置）</button>
      <button class="go" style="background:#8b7a55;margin-top:6px" data-act="menu2">回主菜单</button>
    </div></div>`;
  }
  return '';
}

// ---------- 动画播放 ----------
async function playEvents(res: ActionResult, startGold: number) {
  animating = true; skipAnim = false;
  displayGold = startGold;
  renderGame();
  const evs = res.events;
  const delay = Math.max(120, Math.min(320, 3600 / Math.max(1, evs.length)));
  for (const e of evs) {
    if (!skipAnim) await showEv(e, delay);
  }
  animating = false; displayGold = null;
  selOffer = null; selCell = null;
  renderGame();
}

async function showEv(e: Ev, delay: number) {
  const gold = $('#gold'); if (gold) gold.textContent = String(e.gold);
  displayGold = e.gold;
  const cell = e.cell >= 0 ? $(`[data-cell="${e.cell}"]`) : null;
  if (cell) {
    cell.classList.add(e.t === 'remove' ? 'dead' : 'pulse');
    const f = document.createElement('div');
    const neg = e.t === 'out' && e.delta < 0;
    f.className = 'float' + (neg ? ' neg' : '');
    f.textContent = e.t === 'out' ? (e.delta >= 0 ? `+${e.delta}` : `${e.delta}`) : e.text;
    cell.appendChild(f);
  } else if (e.t === 'info') {
    const f = document.createElement('div'); f.className = 'float'; f.style.top = '40%'; f.textContent = e.text;
    $('#grid')?.appendChild(f);
  }
  await sleep(delay);
}

// ---------- 事件 ----------
app.addEventListener('click', async (ev) => {
  const el = ev.target as HTMLElement;
  if (animating) { skipAnim = true; return; }
  const g = el.closest('[data-g]') as HTMLElement | null;
  if (g) { setup.guardian = g.dataset.g!; return renderSetup(); }
  const f = el.closest('[data-f]') as HTMLElement | null;
  if (f) { setup.faction = f.dataset.f as FactionId; return renderSetup(); }
  const d = el.closest('[data-d]') as HTMLElement | null;
  if (d) { setup.difficulty = d.dataset.d as DifficultyId; return renderSetup(); }

  const btn = el.closest('[data-act]') as HTMLElement | null;
  const a = btn?.dataset.act;
  if (a === 'home') { renderHome(); return; }
  if (a === 'rules') { renderRules(); return; }
  if (a === 'goto-setup') { renderSetup(); return; }
  if (a === 'start') { startRun(); return; }
  if (a === 'continue') { s = loadSave(); selOffer = selCell = null; tribute = null; renderGame(); return; }
  if (a === 'again' && s) { startRun(); return; }
  if (a === 'menu' || a === 'menu2') {
    if (a === 'menu' && !confirm('放弃当前这局，回主菜单？')) return;
    if (a === 'menu') { try { localStorage.removeItem(SAVE_KEY); } catch { /* */ } }
    s = null; renderHome(); return;
  }
  if (!s) return;
  if (a === 'tribute-next') { tribute = null; save(); renderGame(); return; }
  if (a === 'leave-shop') { leaveShop(s); selOffer = selCell = null; save(); renderGame(); return; }
  if (a === 'refresh') { if (refresh(s)) { selOffer = null; save(); renderGame(); } return; }
  if (a === 'skip') { const g0 = s.gold; selOffer = null; const r = skipDay(s); if (r) await actWith(r, g0); return; }
  if (a === 'remove' && selCell !== null) { if (removeUnit(s, selCell)) { selCell = null; save(); renderGame(); } return; }

  const buyEl = el.closest('[data-buy]') as HTMLElement | null;
  if (buyEl) { buy(s, Number(buyEl.dataset.buy)); save(); renderGame(); return; }

  const offerEl = el.closest('[data-offer]') as HTMLElement | null;
  if (offerEl && s.phase === 'pick') {
    const i = Number(offerEl.dataset.offer);
    selOffer = selOffer === i ? null : i; selCell = null; renderGame(); return;
  }
  const cellEl = el.closest('[data-cell]') as HTMLElement | null;
  if (cellEl && s.phase === 'pick') {
    const i = Number(cellEl.dataset.cell);
    if (!s.unlocked[i]) return;
    if (selOffer !== null) {
      const g0 = s.gold;
      const r = placeUnit(s, selOffer, i);
      selOffer = null;
      if (r) await actWith(r, g0);
      return;
    }
    selCell = s.grid[i] ? (selCell === i ? null : i) : null; renderGame();
  }
});

async function actWith(r: ActionResult, g0: number) {
  save();
  if (r.tribute) tribute = r.tribute;
  displayGold = g0;
  await playEvents(r, g0);
  save();
}

function startRun() {
  s = newRun({ guardian: setup.guardian, factions: [setup.faction], difficulty: setup.difficulty });
  selOffer = selCell = null; tribute = null; animating = false; displayGold = null;
  save(); renderGame();
}

// 调试/自测钩子：无头浏览器和控制台可以直接读状态
(window as unknown as { __xy: unknown }).__xy = {
  get state() { return s; },
  start: (cfg?: { guardian?: string; faction?: FactionId; difficulty?: DifficultyId; seed?: number }) => {
    s = newRun({ guardian: cfg?.guardian ?? setup.guardian, factions: [cfg?.faction ?? setup.faction], difficulty: cfg?.difficulty ?? setup.difficulty, seed: cfg?.seed });
    selOffer = selCell = null; tribute = null; renderGame();
  },
};

renderHome();
