import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.goto('http://localhost:8123/', { waitUntil: 'networkidle' });
await page.screenshot({ path: '/tmp/emulator-shot.png' });
await browser.close();
console.log('done');
