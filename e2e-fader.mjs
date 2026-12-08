// Test real fader drags and visible handle movement at phone sizes.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shots = '/tmp/ep133-fader';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, height] of [[320, 480], [320, 568], [375, 667], [390, 844], [428, 926]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#tut-toggle').tap();
    await page.evaluate(async () => {
      const { state } = await import('./app.js');
      const { render } = await import('./render.js');
      state.stepIdx = 13;
      state.mode = 'fx';
      state.groups.A[0] = { cat: 'drums', sample: 'kick' };
      state.scenes = [[{ group: 'A', cat: 'drums', sample: 'kick', pad: 0, step: 0 }]];
      render(state);
    });
    await page.locator('#btn-play').tap();
    assert.equal(await page.locator('#fader').evaluate(el => el.classList.contains('hl')), true);
    assert.equal(await page.locator('#fader-display').isVisible(), true, 'The highlighted fader must have a live handle');
    const before = await page.locator('#fader-handle').boundingBox();
    const box = await page.locator('#fader').boundingBox();
    const session = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const drag = async (from, to, outside = false) => {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from, id: 1 }] });
      for (let i = 1; i <= 8; i++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: outside ? x + box.width * 5 : x, y: from + (to - from) * i / 8, id: 1 }] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await drag(box.y + box.height - 1, box.y + 1);
    const amount = () => page.evaluate(async () => (await import('./app.js')).state.fx.A.amt);
    assert.ok(await amount() >= 0.95, 'Upward drag must increase FX');
    const raised = await page.locator('#fader-handle').boundingBox();
    assert.ok(raised.y < before.y - box.height * 0.5, 'The visible handle must follow the drag');
    assert.equal(await page.locator('#fader-display').isVisible(), true);
    assert.equal(await page.evaluate(async () => (await import('./app.js')).state.stepIdx), 13, 'FX must not advance after a drag');
    assert.match(await page.locator('.tut-hint').textContent(), /Listen for echoes.*MAIN when ready/);
    await page.screenshot({ path: `${shots}/${width}x${height}-high.png` });
    await drag(box.y + 1, box.y + box.height - 1, true);
    assert.ok(await amount() <= 0.05, 'Captured drag must continue outside the narrow fader');
    const lowered = await page.locator('#fader-handle').boundingBox();
    assert.ok(lowered.y > raised.y + box.height * 0.5);
    await page.screenshot({ path: `${shots}/${width}x${height}-low.png` });
    console.log(`${width}x${height}: touch drag, handle movement, and pointer capture PASS`);
    await page.close();
  }
} finally {
  await browser.close();
}
