// Create the sharing image from the existing artwork without network requests.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const art = (await readFile(new URL('./face.svg', import.meta.url))).toString('base64');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin: 0; width: 1200px; height: 630px; background: #e8e8e4; color: #0f0e12; font-family: Arial, sans-serif; }
    img { position: absolute; left: 68px; top: 48px; height: 534px; width: auto; filter: drop-shadow(8px 12px 10px #0002); }
    main { position: absolute; left: 520px; top: 124px; width: 620px; }
    .label { margin: 0 0 24px; color: #b83d12; font-size: 17px; font-weight: 700; letter-spacing: 3px; }
    h1 { margin: 0; font-size: 76px; line-height: 1.04; font-weight: 800; letter-spacing: -3px; }
    .accent { width: 76px; height: 8px; margin: 28px 0; background: #f05a24; }
    .tagline { margin: 0; font-size: 31px; line-height: 1.3; }
    .detail { margin: 18px 0 0; color: #55585a; font-size: 20px; }
  </style></head><body>
    <img src="data:image/svg+xml;base64,${art}" alt="EP–133 K.O. II">
    <main><p class="label">UNOFFICIAL INTERACTIVE EMULATOR</p>
      <h1>EP–133<br>K.O. II</h1><div class="accent"></div>
      <p class="tagline">Make a beat in your browser.</p>
      <p class="detail">Free play + guided lessons</p>
    </main>
  </body></html>`);
  await page.locator('img').evaluate(img => img.decode());
  await page.screenshot({ path: fileURLToPath(new URL('./social-preview.png', import.meta.url)) });
  console.log('Created social-preview.png (1200×630)');
} finally {
  await browser.close();
}
