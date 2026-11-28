// 端到端自测：用无头 Chrome 真点击玩一整局，并截图。用法：node scripts/e2e.mjs [url]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.waitForSelector('[data-act="goto-setup"]');
await page.screenshot({ path: 'shots/01-start.png' });
await page.click('[data-act="goto-setup"]');
await page.waitForSelector('[data-act="start"]');
await page.click('[data-g="guanyin"]');
await page.click('[data-act="start"]');
await page.waitForSelector('.grid');

// 第一天：选第一个单位并展示可放置预览
await page.click('[data-offer="0"]');
await page.waitForSelector('.cell.target .pv');
await page.screenshot({ path: 'shots/02-pick-preview.png' });

let shotMid = false, shotShop = false;
let guard = 0;
while (guard++ < 400) {
  if (await page.$('[data-act="again"]')) break;
  if (await page.$('[data-act="tribute-next"]')) { await page.click('[data-act="tribute-next"]'); continue; }
  if (await page.$('[data-act="leave-shop"]')) {
    if (!shotShop) { await page.screenshot({ path: 'shots/04-shop.png' }); shotShop = true; }
    // 能买就买最前面买得起的
    for (let k = 0; k < 6; k++) {
      const b = await page.$('[data-buy]:not([disabled])');
      if (!b) break; await b.click();
    }
    await page.click('[data-act="leave-shop"]'); continue;
  }
  const offers = await page.$$('[data-offer]');
  if (offers.length && !(await page.$('.float'))) {
    // 贪心：对每个单位读取各格预览，取最高
    let best = { v: -1e9, o: 0, c: -1 };
    for (let o = 0; o < offers.length; o++) {
      await page.click(`[data-offer="${o}"]`);
      const arr = await page.$$eval('.cell.target', (els) => els.map((e) => ({ c: Number(e.dataset.cell), t: e.querySelector('.pv')?.textContent ?? '0' })));
      for (const x of arr) { const v = parseInt(x.t.replace('换', '').replace('+', '')) * (x.t.includes('换') ? 1 : 1); if (v > best.v) best = { v, o, c: x.c }; }
    }
    if (best.o !== offers.length - 1) await page.click(`[data-offer="${best.o}"]`);
    await page.click(`[data-cell="${best.c}"]`);
    if (!shotMid && (await page.$eval('.top .t1', (e) => e.textContent)).includes('第 3/9')) {
      await page.waitForSelector('.float'); await page.waitForTimeout(500);
      await page.screenshot({ path: 'shots/03-settling.png' }); shotMid = true;
    }
    await page.waitForTimeout(80);
    // 点击跳过动画
    await page.click('#app', { position: { x: 5, y: 5 } }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('.float'), null, { timeout: 8000 }).catch(() => {});
    continue;
  }
  await page.waitForTimeout(100);
}
const result = await page.$eval('.panel h2', (e) => e.textContent);
console.log('结局:', result, '| 页面错误:', errors.length ? errors : '无');
await page.screenshot({ path: 'shots/05-result.png' });
await browser.close();
