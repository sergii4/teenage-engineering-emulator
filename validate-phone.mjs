// Phone gate — fit + geometry + hit assertions on both tutorial states.
// Geometry: .koii keeps 442:608 ratio and stays fully inside the window.
// Hit: elementFromPoint at every data-ctl center returns that control.
// Exit 0: all viewports pass. Exit 1: any check fails.
import { chromium } from 'playwright-core';
const URL_ = process.argv.slice(2).find(a => a.startsWith('http')) || 'https://teenage-engineering-emulator.vercel.app/';
const RATIO = 442 / 608;
const VIEWPORTS = [[320, 568], [375, 667], [390, 844], [428, 926], [320, 480]];
const results = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });

const measure = () => ({
  scrollH: document.scrollingElement.scrollHeight,
  scrollW: document.scrollingElement.scrollWidth,
  innerW: window.innerWidth, innerH: window.innerHeight,
  dev: (() => { const r = document.querySelector('.koii').getBoundingClientRect(); return { top: r.top, left: r.left, bottom: r.bottom, right: r.right, w: r.width, h: r.height }; })(),
  miss: [...document.querySelectorAll('[data-ctl]')].filter(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !(hit && hit.closest('[data-ctl]') === el);
  }).map(el => el.dataset.ctl),
  overlap: (() => {
    const tgl = document.querySelector('.tut-toggle');
    if (!tgl || !document.body.classList.contains('tutorial-open')) return false;
    const t = tgl.getBoundingClientRect();
    return [...document.querySelectorAll('[data-path]')].some(el => {
      const b = el.getBoundingClientRect();
      return !(t.right <= b.left || b.right <= t.left || t.bottom <= b.top || b.bottom <= t.top);
    });
  })(),
});

const check = (m) => {
  const ratio = m.dev.w / m.dev.h;
  return {
    fit: m.scrollH <= m.innerH + 1 && m.scrollW <= m.innerW + 1,
    ratio: Math.abs(ratio - RATIO) / RATIO <= 0.005,
    inWindow: m.dev.top >= -0.5 && m.dev.left >= -0.5 && m.dev.bottom <= m.innerH + 0.5 && m.dev.right <= m.innerW + 0.5,
    noOverlap: !m.overlap,
    hit: m.miss.length === 0,
    ratioVal: +ratio.toFixed(4),
  };
};

for (const [w, h] of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(URL_, { waitUntil: 'networkidle' });
  const line = {};
  for (const state of ['closed', 'open']) {
    const open = await page.locator('#tut-toggle').getAttribute('aria-expanded') === 'true';
    if (open !== (state === 'open')) { await page.tap('#tut-toggle'); await page.waitForTimeout(400); }
    const m = await page.evaluate(measure);
    const c = check(m);
    line[state] = { ...c, devBottom: Math.round(m.dev.bottom), innerH: m.innerH, miss: m.miss };
    await page.screenshot({ path: `/tmp/phone-gate-${w}x${h}-${state}.png` });
  }
  const pass = Object.values(line).every(s => s.fit && s.ratio && s.inWindow && s.noOverlap && s.hit);
  results.push(pass);
  console.log(`${w}x${h}: ${pass ? 'PASS' : 'FAIL'}`);
  for (const [state, s] of Object.entries(line)) console.log(`  ${state}: fit=${s.fit} ratio=${s.ratio}(${s.ratioVal}) inWindow=${s.inWindow} overlap=${!s.noOverlap} miss=[${s.miss}] devBottom=${s.devBottom}/${s.innerH}`);
  await page.close();
}
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? 'PASS — phone gate green across all viewports' : 'FAIL — phone gate red');
process.exit(ok ? 0 : 1);