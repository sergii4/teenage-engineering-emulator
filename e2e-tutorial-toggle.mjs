// The help toggle has its own header slot and never covers readable text.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shots = '/tmp/ep133-tutorial-toggle';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, height] of [[320, 480], [320, 568], [375, 667], [390, 844], [428, 926], [1440, 960]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    const toggle = page.locator('#tut-toggle');
    const appearance = () => toggle.evaluate(el => {
      const style = window.getComputedStyle(el);
      return { background: style.backgroundColor, color: style.color, width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height };
    });
    const closedStyle = { background: 'rgb(240, 90, 36)', color: 'rgb(15, 14, 18)', width: 44, height: 44 };
    assert.deepEqual(await appearance(), closedStyle);
    assert.equal(await toggle.textContent(), 'Learn');
    assert.equal(await page.locator('#tutorial-panel').isVisible(), false);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await toggle.tap();
    assert.equal(await toggle.textContent(), '×');
    assert.deepEqual(await appearance(), { background: 'rgba(0, 0, 0, 0)', color: width > 980 ? 'rgb(15, 14, 18)' : 'rgb(245, 245, 245)', width: 44, height: 44 });
    assert.equal(await page.locator('#tutorial-panel').isVisible(), true);
    assert.equal(await toggle.getAttribute('aria-label'), 'Close tutorial');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    if (process.env.INJECT_TOGGLE_OVERLAP === '1') await toggle.evaluate(el => {
      const hint = document.querySelector('.tut-hint').getBoundingClientRect();
      Object.assign(el.style, { position: 'fixed', right: 'auto', left: `${hint.left + 8}px`, top: `${hint.top + 8}px` });
    });
    const initial = await page.locator('.face-art').boundingBox();
    for (const longHint of [false, true]) {
      if (longHint) await page.evaluate(async () => {
        const { state } = await import('./app.js');
        const { render } = await import('./render.js');
        state.stepIdx = 13;
        state.mode = 'fx';
        state.playing = true;
        state.flags.fxAuditioned = true;
        state.fx.A.type = 'compressor';
        render(state);
      });
      const result = await page.evaluate(() => {
        const toggle = document.getElementById('tut-toggle');
        const box = toggle.getBoundingClientRect();
        const header = document.querySelector('.tut-head');
        const h = header.getBoundingClientRect();
        const hint = document.querySelector('.tut-hint');
        const overlap = [...document.querySelectorAll('.tut-head h2, .path-tabs .tab, .tut-progress, .tut-hint')].some(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].some(r => r.width && r.height && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top);
        });
        return { width: box.width, height: box.height, inHeader: header.contains(toggle) && box.left >= h.left && box.right <= h.right && box.top >= h.top && box.bottom <= h.bottom,
          overlap, hintFits: hint.scrollHeight <= hint.clientHeight + 1 && hint.scrollWidth <= hint.clientWidth + 1 };
      });
      assert.deepEqual(result, { width: 44, height: 44, inHeader: true, overlap: false, hintFits: true });
      const face = await page.locator('.face-art').boundingBox();
      for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(face[key] - initial[key]) < 0.5, `Hint change moved ${key}`);
    }
    await page.screenshot({ path: `${shots}/${width}x${height}-open.png` });
    await toggle.tap();
    assert.equal(await toggle.textContent(), 'Learn');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.getAttribute('aria-label'), 'Learn');
    assert.equal(await page.locator('#tutorial-panel').isVisible(), false);
    assert.deepEqual(await appearance(), closedStyle, 'Touch hover must not alter the closed style');
    await page.screenshot({ path: `${shots}/${width}x${height}-closed.png` });
    await toggle.tap();
    assert.equal(await toggle.textContent(), '×');
    await page.locator('[data-path="free"]').tap();
    assert.equal(await page.locator('#tutorial-panel').isVisible(), false);
    assert.equal(await toggle.textContent(), 'Learn');
    const closed = await toggle.boundingBox();
    assert.equal(closed.width, 44);
    assert.equal(closed.height, 44);
    await toggle.tap();
    await page.locator('[data-path="7.2"]').tap();
    assert.equal(await page.locator('#tutorial-panel').isVisible(), true);
    assert.equal(await toggle.textContent(), '×');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('#tutorial-panel').isVisible(), false, 'A fresh load must keep the guide closed');
    assert.equal(await toggle.textContent(), 'Learn');
    console.log(`${width}x${height}: 44px header slot, no text overlap, fixed device, and open/close PASS`);
    await page.close();
  }
} finally {
  await browser.close();
}
