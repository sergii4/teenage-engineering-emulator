import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto('http://localhost:8123/', { waitUntil: 'networkidle' });

// read state via input values
const dialX = page.locator('.knob-dial[data-dial="knob-x"]');
const box = await dialX.boundingBox();

const before = await page.locator('#knob-x').inputValue();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
await page.mouse.move(cx, cy + 20);
await page.mouse.down();
await page.mouse.move(cx, cy - 60, { steps: 10 });
await page.mouse.up();
const after = await page.locator('#knob-x').inputValue();

// transform of the pointer
const transform = await page.locator('.knob-dial[data-dial="knob-x"] .knob-pointer').getAttribute('style');

console.log('knob-x before:', before, '-> after drag up:', after);
console.log('pointer style:', transform);

if (Number(after) !== Number(before)) { console.log('ok: real pointer drag changes dial'); process.exitCode = 0; }
else { console.error('FAIL: dial unchanged'); process.exitCode = 1; }
await browser.close();
