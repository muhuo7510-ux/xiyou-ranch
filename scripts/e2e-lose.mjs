// 失败路径自测：一直化缘不放人 → 第 1 难上贡失败 → 重开
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 2 });
await page.goto(process.argv[2] ?? 'http://localhost:5173/');
await page.waitForSelector('[data-act="goto-setup"]');
await page.click('[data-act="goto-setup"]');
await page.waitForSelector('[data-act="start"]');
await page.click('[data-act="start"]');
for (let i = 0; i < 4; i++) { await page.click('[data-act="skip"]'); await page.waitForSelector('[data-act="skip"]:not([disabled]), [data-act="tribute-next"]'); }
await page.waitForSelector('[data-act="tribute-next"]');
await page.screenshot({ path: 'shots/06-tribute-fail.png' });
await page.click('[data-act="tribute-next"]');
console.log('失败结算:', await page.$eval('.panel h2', (e) => e.textContent), '|', await page.$eval('.panel .sub', (e) => e.textContent));
await page.click('[data-act="again"]');
await page.waitForSelector('.grid');
console.log('重开后:', await page.$eval('.top .t1', (e) => e.textContent), await page.$eval('.top .t2', (e) => e.textContent));
await browser.close();
