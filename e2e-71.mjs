// 7.1 end-to-end — live site, all 16 steps, one screenshot per step.
import { chromium } from 'playwright-core';
import { installTestMicrophone } from './test-microphone-fixture.mjs';
import { tutorialCue } from './steps.js';
const URL_ = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shotDir = '/tmp/e2e-71';
import { mkdirSync } from 'node:fs';
mkdirSync(shotDir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: process.argv.includes('--headed') ? false : true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await installTestMicrophone(page);
await page.goto(URL_, { waitUntil: 'networkidle' });

// read also asserts the highlight set matches the current step's controls
const read = async () => {
  const r = await page.evaluate(() => ({
    progress: document.querySelector('.tut-progress')?.textContent,
    hint: document.querySelector('.tut-hint')?.textContent,
    hl: [...document.querySelectorAll('.hl')].map(e => e.dataset.ctl).sort(),
  }));
  const m = /^Step (\d+) of 16$/.exec(r.progress || '');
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

await page.click('#tut-toggle');
console.log('after toggle:', JSON.stringify(await read()));
await shot('00-open');

// Step 1 — MAIN + pad 6 (hold MAIN, tap pad 6)
await btn('btn-main').hover(); await page.mouse.down();
await pad(6).hover(); await page.mouse.down(); await page.mouse.up();
await page.mouse.up();
await page.waitForTimeout(400);
console.log('step1:', JSON.stringify(await read())); await shot('01-new-project');
if ((await read()).progress !== 'Step 2 of 16') { console.error('step 1 failed'); process.exit(1); }

// Step 2 — SOUND + group A + fill pads with drums
await btn('btn-sound').dispatchEvent('pointerdown');
await group('A').dispatchEvent('pointerdown');
for (let i = 0; i < 4; i++) { await pad(i + 1).dispatchEvent('pointerdown'); await pad(i + 1).dispatchEvent('pointerup'); await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup'); }
await page.waitForTimeout(400);
console.log('step2:', JSON.stringify(await read())); await shot('02-sounds');
if ((await read()).progress !== 'Step 3 of 16') { console.error('step 2 failed'); process.exit(1); }

// Step 3 — group B bass, group C melody, group D empty
await group('B').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup'); await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup');
await group('C').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup'); await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup');
await page.waitForTimeout(400);
console.log('step3:', JSON.stringify(await read())); await shot('03-groups');
if ((await read()).progress !== 'Step 4 of 16') { console.error('step 3 failed'); process.exit(1); }

// Step 4 — main mode
await btn('btn-main').dispatchEvent('pointerdown');
await page.waitForTimeout(200);
console.log('step4:', JSON.stringify(await read())); await shot('04-main');
if ((await read()).progress !== 'Step 5 of 16') { console.error('step 4 failed'); process.exit(1); }

// Step 5 — select drums before recording the beat.
await group('A').dispatchEvent('pointerdown');
await btn('btn-record').dispatchEvent('pointerdown'); await btn('btn-record').dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(2300);
await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await btn('btn-shift').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup'); await btn('btn-shift').dispatchEvent('pointerup');
await page.waitForTimeout(400);
console.log('step5:', JSON.stringify(await read())); await shot('05-beat');
if ((await read()).progress !== 'Step 6 of 16') { console.error('step 5 failed'); process.exit(1); }

// Step 6 — pattern length
await btn('btn-record').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup'); await btn('btn-record').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step6:', JSON.stringify(await read())); await shot('06-pattern');
if ((await read()).progress !== 'Step 7 of 16') { console.error('step 6 failed'); process.exit(1); }

// Step 7 — bassline
await group('B').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await btn('btn-keys').dispatchEvent('pointerdown'); await btn('btn-keys').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step7:', JSON.stringify(await read())); await shot('07-bass');
if ((await read()).progress !== 'Step 8 of 16') { console.error('step 7 failed'); process.exit(1); }

// Step 8 — record bassline
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(100);
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await btn('btn-record').dispatchEvent('pointerdown'); await btn('btn-record').dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(2300);
await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await btn('btn-shift').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup'); await btn('btn-shift').dispatchEvent('pointerup');
await page.waitForTimeout(400);
console.log('step8:', JSON.stringify(await read())); await shot('08-bassline');
if ((await read()).progress !== 'Step 9 of 16') { console.error('step 8 failed'); process.exit(1); }

// Step 9 — melody
await group('C').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await btn('btn-keys').dispatchEvent('pointerdown'); await btn('btn-keys').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step9:', JSON.stringify(await read())); await shot('09-melody');
if ((await read()).progress !== 'Step 10 of 16') { console.error('step 9 failed'); process.exit(1); }

// Step 10 — record melody
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(100);
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await btn('btn-record').dispatchEvent('pointerdown'); await btn('btn-record').dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(2300);
await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await btn('btn-shift').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup'); await btn('btn-shift').dispatchEvent('pointerup');
await page.waitForTimeout(400);
console.log('step10:', JSON.stringify(await read())); await shot('10-melody-rec');
if ((await read()).progress !== 'Step 11 of 16') { console.error('step 10 failed'); process.exit(1); }

// Step 11 — sample mode
await group('D').dispatchEvent('pointerdown');
await btn('btn-sample').dispatchEvent('pointerdown'); await btn('btn-sample').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step11:', JSON.stringify(await read())); await shot('11-sample-mode');
if ((await read()).progress !== 'Step 12 of 16') { console.error('step 11 failed'); process.exit(1); }

// Step 12 — record sample (hold pad 1, release)
await pad(1).dispatchEvent('pointerdown');
await page.waitForFunction(() => document.querySelector('#screen .line1')?.textContent === 'REC');
await page.waitForTimeout(650); await pad(1).dispatchEvent('pointerup');
await page.waitForFunction(() => ['Step 13 of 16'].includes(document.querySelector('.tut-progress')?.textContent) || document.querySelector('#screen .line2')?.textContent === 'mic error');
console.log('step12:', JSON.stringify(await read())); await shot('12-sample-rec');
if ((await read()).progress !== 'Step 13 of 16') { console.error('step 12 failed'); process.exit(1); }

// Step 13 — add to beat
await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup');
await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup');
await page.waitForTimeout(200);
console.log('step13:', JSON.stringify(await read())); await shot('13-add');
if ((await read()).progress !== 'Step 14 of 16') { console.error('step 13 failed'); process.exit(1); }

// Step 14 — listen to the drum effect before continuing.
await group('A').dispatchEvent('pointerdown');
await btn('btn-fx').dispatchEvent('pointerdown'); await btn('btn-fx').dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
const fader = await page.locator('#fader');
await fader.fill('60');
await btn('btn-plus').dispatchEvent('pointerdown'); await btn('btn-plus').dispatchEvent('pointerup');
await page.waitForTimeout(300);
if ((await read()).progress !== 'Step 14 of 16') throw new Error('FX must remain available for comparison');
await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup');
console.log('step14:', JSON.stringify(await read())); await shot('14-fx');
if ((await read()).progress !== 'Step 15 of 16') { console.error('step 14 failed'); process.exit(1); }

// Step 15 — add the recorded voice while the beat continues.
await group('D').dispatchEvent('pointerdown');
await page.waitForTimeout(300);
await btn('btn-fx').dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerdown'); await pad(1).dispatchEvent('pointerup'); await btn('btn-fx').dispatchEvent('pointerup');
await btn('btn-play').dispatchEvent('pointerdown'); await btn('btn-play').dispatchEvent('pointerup');
await page.waitForTimeout(300);
console.log('step15:', JSON.stringify(await read())); await shot('15-punch');
if ((await read()).progress !== 'Step 16 of 16') { console.error('step 15 failed'); process.exit(1); }

// Step 16 — commit
await btn('btn-shift').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerdown'); await btn('btn-main').dispatchEvent('pointerup'); await btn('btn-shift').dispatchEvent('pointerup');
await page.waitForTimeout(400);
console.log('step16:', JSON.stringify(await read())); await shot('16-commit');
if ((await read()).progress !== 'Complete') { console.error('step 16 failed'); process.exit(1); }

await browser.close();
console.log('7.1 E2E complete — all 16 steps');
