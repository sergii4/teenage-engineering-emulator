// Validation gate — compares a rendered page against the official artwork.
// Both renders use one fixed viewport and one anchor, so geometry matches by construction.
// Run: node validate.mjs [url] [--art face.svg]
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app';
const art = process.argv[3] || 'face.svg';
const EPSILON = 50;
const SHOT = '/tmp/validate-live.png';
const SHOT_ART = '/tmp/validate-art.png';
const DIFF = '/tmp/validate-diff.png';
const VIEW = { w: 1440, h: 960 };

const browser = await chromium.launch({ channel: 'chrome', headless: true });

// live render
const page = await browser.newPage({ viewport: { width: VIEW.w, height: VIEW.h }, deviceScaleFactor: 2 });
const response = await page.goto(url, { waitUntil: 'networkidle' });
if (!response || response.status() >= 400) {
  console.error('FAIL: page did not load, status', response ? response.status() : 'none');
  process.exit(1);
}
await page.evaluate(() => document.querySelectorAll('.hl').forEach(e => e.classList.remove('hl')));
const el = page.locator('.koii');
if (await el.count() !== 1) {
  console.error('FAIL: .koii not found');
  process.exit(1);
}
const liveBox = await el.evaluate(e => {
  const r = e.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
});
const liveScreen = await el.locator('#screen').evaluate(s => {
  const r = s.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
});
await page.screenshot({ path: SHOT }); // full page at fixed viewport

// artwork: same viewport, same anchor — the artwork IS the face, so same coords
const artPage = await browser.newPage({ viewport: { width: VIEW.w, height: VIEW.h }, deviceScaleFactor: 2 });
const svg = readFileSync(art, 'utf8');
const html = `<body style="margin:0;background:#2a2a2c"><img style="position:absolute;left:${Math.round(liveBox.x)}px;top:${Math.round(liveBox.y)}px;width:${Math.round(liveBox.w)}px;height:${Math.round(liveBox.h)}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body>`;
await artPage.setContent(html);
await artPage.screenshot({ path: SHOT_ART }); // same viewport, same anchor, same <img> pipeline

await browser.close();

// mask screen area on both (live LCD vs baked icon board — different by design)
const DPR = 2;
const box = {
  x0: Math.round(liveBox.x * DPR), y0: Math.round(liveBox.y * DPR),
  x1: Math.round((liveBox.x + liveBox.w) * DPR), y1: Math.round((liveBox.y + liveBox.h) * DPR),
};
const scr = {
  x0: Math.round(liveScreen.x * DPR), y0: Math.round(liveScreen.y * DPR),
  x1: Math.round((liveScreen.x + liveScreen.w) * DPR), y1: Math.round((liveScreen.y + liveScreen.h) * DPR),
};
const mask = (img, out) => execFileSync('magick', [
  img, '-fill', 'black',
  '-draw', `rectangle ${scr.x0},${scr.y0} ${scr.x1},${scr.y1}`,
  '-draw', `rectangle 0,0 ${VIEW.w * DPR},${box.y0}`,
  '-draw', `rectangle 0,${box.y0} ${box.x0},${box.y1}`,
  '-draw', `rectangle ${box.x1},${box.y0} ${VIEW.w * DPR},${box.y1}`,
  '-draw', `rectangle 0,${box.y1} ${VIEW.w * DPR},${VIEW.h * DPR}`,
  out
]);
const liveMask = '/tmp/validate-live-masked.png', artMask = '/tmp/validate-art-masked.png';
mask(SHOT, liveMask);
mask(SHOT_ART, artMask);

let metric;
try {
  execFileSync('compare', ['-metric', 'AE', '-fuzz', '5%', liveMask, artMask, DIFF], { stdio: ['ignore', 'pipe', 'pipe'] });
  metric = '0';
} catch (e) {
  metric = (e.stderr && e.stderr.toString() || e.stdout.toString() || '').trim();
}
console.log('live anchor', JSON.stringify(liveBox), 'screen', JSON.stringify(liveScreen));
console.log('diff pixels:', metric);
const n = parseFloat(metric);
if (isNaN(n)) { console.error('FAIL: unparsable metric'); process.exit(1); }
if (n <= EPSILON) { console.log('PASS: face matches artwork within', EPSILON, 'pixels'); process.exit(0); }
console.log('FAIL: face differs from artwork —', n, 'pixels (epsilon', EPSILON + ')');
console.log('diff image saved at', DIFF);
process.exit(1);
