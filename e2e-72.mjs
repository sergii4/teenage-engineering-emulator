// 7.2 end-to-end — live site, sequencing path, all 8 steps.
import { chromium } from 'playwright-core';
import { tutorialCue } from './steps.js';
import { mkdirSync } from 'node:fs';
const URL_ = process.argv.slice(2).find(a => a.startsWith('http')) || 'https://teenage-engineering-emulator.vercel.app/';
const shotDir = '/tmp/e2e-72';
mkdirSync(shotDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: process.argv.includes('--headed') ? false : true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.goto(URL_, { waitUntil: 'networkidle' });
// read also asserts the highlight set matches the current step's controls
const read = async () => {
  const r = await page.evaluate(() => ({
    progress: document.querySelector('.tut-progress')?.textContent,
    hint: document.querySelector('.tut-hint')?.textContent,
    hl: [...document.querySelectorAll('.hl')].map(e => e.dataset.ctl).sort(),
  }));
  const m = /^Step (\d+) of 8$/.exec(r.progress || '');
  if (m) {
    const cue = tutorialCue(await page.evaluate(async () => {
      const { state } = await import('./app.js');
      return JSON.parse(JSON.stringify(state));
    }));
    const want = [...cue.controls].sort();
    if (r.hint !== cue.hint) throw new Error(`Hint mismatch at ${r.progress}`);
    if (JSON.stringify(want) !== JSON.stringify(r.hl)) {
      console.error(`FAIL highlight mismatch at ${r.progress}: hl=[${r.hl}] want=[${want}]`);
      process.exit(1);
    }
  }
  return r;
};
const shot = (name) => page.screenshot({ path: `${shotDir}/${name}.png` });
const pad = (n) => page.locator(`.hotspot[data-ctl="pad-${n}"]`);
const group = (g) => page.locator(`[data-group="${g}"]`);
const btn = (id) => page.locator(`#${id}`);

// open tutorial and switch to 7.2
await page.click('#tut-toggle');
await page.locator('[data-path="7.2"]').click();
console.log('path selected:', JSON.stringify(await read()));
await shot('00-7.2-open');
const prePath = await page.evaluate(() => document.querySelector('[data-path="7.2"]')?.classList.contains('active'));
if (!prePath) { console.error('FAIL: 7.2 tab not active'); process.exit(1); }

// Step 1 — MAIN + pad 6
await btn('btn-main').hover(); await page.mouse.down();
await pad(6).hover(); await page.mouse.down(); await page.mouse.up();
await page.mouse.up();
await page.waitForTimeout(400);
console.log('step1:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 2 of 8') { console.error('step 1 failed'); process.exit(1); }

// Step 2 — SOUND + group A + fill pads
await btn('btn-sound').dispatchEvent('pointerdown'); await btn('btn-sound').dispatchEvent('pointerup');
await group('A').dispatchEvent('pointerdown');
for (let i = 0; i < 4; i++) { await pad(i + 1).dispatchEvent('pointerdown'); await pad(i + 1).dispatchEvent('pointerup'); await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup'); }
await page.waitForTimeout(400);
console.log('step2:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 3 of 8') { console.error('step 2 failed'); process.exit(1); }

// Step 3 — main mode
await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step3:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 4 of 8') { console.error('step 3 failed'); process.exit(1); }

// Step 4 — SHIFT + minus => step 1
await btn('btn-shift').dispatchEvent('pointerdown'); await btn('btn-minus').dispatchEvent('pointerdown'); await btn('btn-minus').dispatchEvent('pointerup'); await btn('btn-shift').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step4:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 5 of 8') { console.error('step 4 failed'); process.exit(1); }

// Step 5 — hold RECORD + pad records to step
await btn('btn-record').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup'); await btn('btn-record').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step5:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 6 of 8') { console.error('step 5 failed'); process.exit(1); }

// Step 6 — navigate with +
await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step6:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 7 of 8') { console.error('step 6 failed'); process.exit(1); }

// Step 7 — place the kick and snare at the named positions.
const tap = async (control) => { await control.dispatchEvent('pointerdown'); await control.dispatchEvent('pointerup'); };
await tap(btn('btn-sound')); await tap(pad(2)); await tap(btn('btn-plus')); await tap(btn('btn-main'));
for (const [step, padNumber] of [[0, 1], [4, 1], [8, 1], [12, 1], [4, 2], [12, 2]]) {
  for (let moves = 0; await page.evaluate(async () => (await import('./app.js')).state.currentStep) !== step; moves++) {
    if (moves >= 16) throw new Error('Could not reach the target step');
    await tap(btn('btn-plus'));
  }
  await tap(btn('btn-record')); await tap(pad(padNumber));
}
await page.waitForTimeout(400);
console.log('step7:', JSON.stringify(await read()));
if ((await read()).progress !== 'Step 8 of 8') { console.error('step 7 failed'); process.exit(1); }

// Step 8 — TIMING + X knob interval change
await btn('btn-timing').dispatchEvent('pointerdown'); await btn('btn-timing').dispatchEvent('pointerup');
await page.waitForTimeout(200);
const knob = await page.locator('#knob-x');
await knob.fill('0');
await page.waitForTimeout(300);
console.log('step8:', JSON.stringify(await read()));
if ((await read()).progress !== 'Complete') { console.error('step 8 failed'); process.exit(1); }

await browser.close();
console.log('7.2 E2E complete — all 8 steps');
