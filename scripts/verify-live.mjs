// 验证线上 GitHub Pages：首页两个按钮、能开局、零报错
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'https://muhuo7510-ux.github.io/xiyou-ranch/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));
const res = await page.goto(url, { waitUntil: 'networkidle' });
console.log('文档 HTTP', res?.status(), '最终 URL', page.url());
await page.waitForSelector('[data-act="goto-setup"]');
const title = await page.$eval('.home-title', (e) => e.textContent.trim());
const btns = await page.$$eval('.home-acts button', (els) => els.map((e) => e.textContent.trim()));
console.log('首页标题:', title, '| 按钮:', btns.join('、'));
if (btns.join() !== '开始,规则介绍') throw new Error('首页按钮应为「开始」「规则介绍」，实际：' + btns.join('、'));
await page.screenshot({ path: 'shots/09-home.png' });

await page.click('[data-act="rules"]');
await page.waitForSelector('.rules-sheet');
const rh = await page.$eval('.rules-sheet h1', (e) => e.textContent.trim());
const hasBack = !!(await page.$('[data-act="home"]'));
console.log('规则页标题:', rh, '| 返回按钮:', hasBack ? '有' : '无');
await page.screenshot({ path: 'shots/10-rules.png' });
await page.click('[data-act="home"]');
await page.waitForSelector('[data-act="goto-setup"]');

await page.click('[data-act="goto-setup"]');
await page.waitForSelector('[data-act="start"]');
const setupTitle = await page.$eval('.panel h1', (e) => e.textContent.trim());
console.log('开局准备:', setupTitle);
await page.click('[data-act="start"]');
await page.waitForSelector('.grid');
const header = await page.$eval('.top .t1', (e) => e.textContent.trim());
const day = await page.$eval('.top .t2', (e) => e.textContent.trim());
const offers = await page.$$eval('[data-offer]', (els) => els.length);
const cells = await page.$$eval('.cell', (els) => els.length);
console.log('进入对局:', header, day, '| 格子', cells, '| 可选单位', offers);
await page.click('[data-offer="0"]');
await page.waitForSelector('.cell.target .pv');
await page.click('.cell.target');
await page.waitForSelector('.float, .cell .em', { timeout: 8000 });
const gold = await page.$eval('#gold', (e) => e.textContent.trim());
const units = await page.$$eval('.cell .em', (els) => els.length);
console.log('放入后: 香火', gold, '| 场上单位', units);
await browser.close();
if (errors.length) {
  console.log('报错:');
  for (const e of errors) console.log(' -', e);
  process.exit(1);
}
console.log('页面错误: 无');
