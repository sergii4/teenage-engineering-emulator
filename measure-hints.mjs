import { chromium } from 'playwright-core';
const URL_ = process.argv.slice(2).find(a => a.startsWith('http')) || 'https://teenage-engineering-emulator.vercel.app/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await page.goto(URL_, { waitUntil: 'networkidle' });
await page.tap('#tut-toggle');

const read = async () => ({
  step: await page.evaluate(() => document.querySelector('.tut-progress')?.textContent),
  hint: await page.evaluate(() => document.querySelector('.tut-hint')?.textContent),
  hintRect: await page.evaluate(() => {
    const t = document.querySelector('.tut-hint');
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom };
  }),
});
const tap = async (sel) => page.tap(sel);

async function step2() {
  await tap('#btn-main');
  await page.waitForTimeout(150);
  await tap('.hotspot[data-ctl="pad-6"]');
  await page.waitForTimeout(300);
  console.log('after step 1:', JSON.stringify(await read()));
}
async function step3() {
  await tap('#btn-sound');
  await tap('[data-group="A"]');
  for (let i = 0; i < 4; i++) {
    await tap(`.hotspot[data-ctl="pad-${i + 1}"]`);
    await tap('#btn-plus');
  }
  await page.waitForTimeout(300);
  console.log('after step 2:', JSON.stringify(await read()));
}

await step2();
await step3();
await browser.close();
