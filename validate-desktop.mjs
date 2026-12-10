// Desktop device and guide must fit without page or instruction scrolling.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shots = '/tmp/ep133-desktop-fit';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, height] of [[1024, 600], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(url, { waitUntil: 'networkidle' });
    let initial;
    for (const state of ['closed', 'open', 'long-hint', 'complete-idle', 'complete-preparing', 'complete-error']) {
      if (state === 'open') await page.locator('#tut-toggle').click();
      if (state === 'long-hint') await page.evaluate(async () => {
        const { state } = await import('./app.js');
        const { render } = await import('./render.js');
        state.stepIdx = 13;
        state.mode = 'fx';
        state.playing = true;
        state.flags.fxAuditioned = true;
        state.fx.A.type = 'compressor';
        render(state);
      });
      if (state.startsWith('complete-')) await page.evaluate(async status => {
        const { state } = await import('./app.js');
        const { render } = await import('./render.js');
        state.stepIdx = 16;
        state.exportStatus = status;
        render(state);
      }, state.slice('complete-'.length));
      const result = await page.evaluate(() => {
        const box = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right }; };
        const panel = document.getElementById('tutorial-panel');
        const hint = document.querySelector('.tut-hint');
        const css = window.getComputedStyle(panel);
        return { device: box(document.querySelector('.face-art')), scrollHeight: document.scrollingElement.scrollHeight,
          scrollWidth: document.scrollingElement.scrollWidth, panel: box(panel), background: css.backgroundColor,
          padding: parseFloat(css.paddingTop), hintFits: hint.scrollHeight <= hint.clientHeight + 1 && hint.scrollWidth <= hint.clientWidth + 1,
          footer: box(document.querySelector('.tut-foot')),
          misses: [...document.querySelectorAll('[data-ctl]')].filter(el => {
            const r = el.getBoundingClientRect();
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[data-ctl]') !== el;
          }).map(el => el.dataset.ctl) };
      });
      const label = `${width}x${height} ${state}`;
      const d = result.device;
      assert.ok(result.scrollHeight <= height + 1 && result.scrollWidth <= width + 1, `${label}: page overflows`);
      assert.ok(d.x >= 0 && d.y >= 0 && d.right <= width && d.bottom <= height, `${label}: device clipped`);
      assert.ok(Math.abs(d.width / d.height - 442 / 608) < 0.001, `${label}: distorted device`);
      assert.deepEqual(result.misses, [], `${label}: artwork controls blocked`);
      if (state !== 'closed') {
        assert.equal(result.background, 'rgb(246, 246, 242)');
        assert.ok(result.padding >= 20);
        assert.ok(result.panel.bottom <= height && result.footer.bottom <= height);
        assert.equal(result.hintFits, true, `${label}: instruction text clipped`);
        if (state === 'open') initial = d;
        else for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(d[key] - initial[key]) < 0.5, `${label}: hint moved the device`);
      }
      await page.screenshot({ path: `${shots}/${width}x${height}-${state}.png` });
    }
    console.log(`${width}x${height}: full device, readable guide, no page/hint scroll, and control hits PASS`);
    await page.close();
  }
} finally {
  await browser.close();
}
