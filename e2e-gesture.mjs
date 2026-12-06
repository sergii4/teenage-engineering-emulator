// MAIN + keyboard digits/letters select projects 6-9 when armed
import { chromium } from 'playwright-core';
const URL_ = process.argv.slice(2).find(a => a.startsWith('http')) || 'https://teenage-engineering-emulator.vercel.app/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });

const check = async (key, expectedStep) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  await page.goto(URL_, { waitUntil: 'networkidle' });
  await page.click('#tut-toggle');
  const main = await page.locator('#btn-main');
  await main.hover(); await page.mouse.down(); await page.mouse.up();
  await page.keyboard.press(key);
  const progress = await page.evaluate(() => document.querySelector('.tut-progress')?.textContent);
  console.log(`MAIN + key "${key}" -> ${progress}`);
  if (!progress || !progress.startsWith(expectedStep)) { console.error('FAIL'); await browser.close(); process.exit(1); }
  await page.close();
};

await check('9', 'Step 2');
await check('A', 'Step 2');
await check('6', 'Step 2');
await check('D', 'Step 2');
await browser.close();
console.log('keyboard gesture E2E PASS');
