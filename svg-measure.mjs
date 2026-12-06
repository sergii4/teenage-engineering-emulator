import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const svg = readFileSync('/Users/sergii4/Downloads/ep-133.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setContent(`<body style="margin:0">${svg}</body>`);
const data = await page.evaluate(() => {
  const svgEl = document.querySelector('svg');
  const out = [];
  for (const el of svgEl.querySelectorAll('path, rect, circle, ellipse')) {
    let b;
    try { b = el.getBBox(); } catch { continue; }
    if (b.width > 450 || b.height > 620) continue; // backdrop
    out.push({ tag: el.tagName, x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), fill: (getComputedStyle(el).fill || '').slice(0, 16) });
  }
  return out;
});
console.log('total elements:', data.length);
const sizes = {};
for (const e of data) {
  const k = `${e.tag} ${Math.round(e.w)}x${Math.round(e.h)}`;
  sizes[k] = (sizes[k] || 0) + 1;
}
const sorted = Object.entries(sizes).sort((a, b) => b[1] - a[1]);
for (const [k, v] of sorted.slice(0, 25)) console.log(String(v).padStart(3), k);
process.exit(0);
