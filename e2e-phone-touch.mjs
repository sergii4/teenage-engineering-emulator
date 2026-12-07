// Use artwork coordinates, not hotspot coordinates or synthetic pointer events.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shots = '/tmp/ep133-touch';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, height] of [[320, 480], [320, 568], [375, 667], [390, 844], [428, 926]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    await page.goto(url);
    await page.locator('#tut-toggle').tap();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const centers = {
      main: [160, 306], sound: [100, 306], keys: [40, 357], record: [340, 547], play: [400, 547], shift: [40, 556],
      a: [100, 367], b: [100, 427], c: [100, 487], plus: [400, 487],
      p1: [160, 487], p2: [220, 487], p3: [280, 487], p6: [280, 427], p9: [280, 367],
    };
    const point = async key => {
      const box = await page.locator('.face-art').boundingBox();
      const [x, y] = centers[key];
      return { x: box.x + x / 442 * box.width, y: box.y + y / 608 * box.height };
    };
    const tap = async key => {
      const p = await point(key);
      await page.touchscreen.tap(p.x, p.y);
    };
    const state = () => page.evaluate(async () => {
      const { state } = await import('./app.js');
      return JSON.parse(JSON.stringify(state));
    });
    const shot = name => page.screenshot({ path: `${shots}/${width}x${height}-${name}.png` });
    const cue = async (hint, controls) => {
      assert.equal(await page.locator('.tut-hint').textContent(), hint);
      const highlighted = await page.locator('.hl').evaluateAll(elements => elements.map(el => el.dataset.ctl).sort());
      assert.deepEqual(highlighted, [...controls].sort());
    };
    const keysPoint = await point('keys');
    const keysTarget = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-ctl]')?.dataset.ctl, keysPoint);
    assert.equal(keysTarget, 'keys', 'Artwork KEYS must receive touches');
    const faceBox = await page.locator('.face-art').boundingBox();
    const keysBox = await page.locator('[data-ctl="keys"]').boundingBox();
    const actualKeys = [(keysBox.x - faceBox.x) / faceBox.width * 442,
      (keysBox.y - faceBox.y) / faceBox.height * 608,
      keysBox.width / faceBox.width * 442, keysBox.height / faceBox.height * 608];
    [20, 347, 40, 20].forEach((expected, i) => {
      assert.ok(Math.abs(actualKeys[i] - expected) < 2, 'KEYS frame must match artwork bounds');
    });
    await shot('step1');
    await tap('main');
    await tap('p6');
    assert.equal((await state()).stepIdx, 1, 'Step 1: MAIN then artwork pad 6 must advance');
    console.log(`${width}x${height}: step 1 tap PASS`);
    await page.reload();
    await page.locator('#tut-toggle').tap();
    const session = await page.context().newCDPSession(page);
    const mainHold = { ...await point('main'), id: 1 };
    const padHold = { ...await point('p9'), id: 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [mainHold] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [mainHold, padHold] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal((await state()).stepIdx, 1, 'Step 1: hold MAIN and artwork pad 9 must advance');
    console.log(`${width}x${height}: step 1 hold PASS`);
    await tap('sound'); await tap('a'); await tap('p1'); await tap('plus');
    assert.equal((await state()).stepIdx, 2, 'Must reach step 3 after loading one drum');
    await shot('step3');
    await tap('main');
    assert.equal((await state()).stepIdx, 2, 'MAIN alone must not pass incomplete group setup');
    await tap('sound'); await tap('a');
    await tap('p2'); await tap('plus'); await tap('p3'); await tap('plus');
    await tap('b'); await tap('p1'); await tap('plus');
    await tap('c'); await tap('p1'); await tap('plus');
    const groups = await state();
    assert.equal(groups.stepIdx, 3, 'Step 3 must advance to the MAIN instruction');
    assert.equal(groups.groups.A.filter(pad => pad?.cat === 'drums').length, 3);
    assert.equal(groups.groups.B.filter(pad => pad?.cat === 'bass').length, 1);
    assert.equal(groups.groups.C.filter(pad => pad?.cat === 'melody').length, 1);
    assert.ok(groups.groups.D.every(pad => pad === null));
    console.log(`${width}x${height}: step 3 loading and recovery PASS`);
    await tap('main');
    assert.equal((await state()).stepIdx, 4, 'Must reach step 5');
    await shot('step5');
    await cue('Press A to select the drum group.', ['group-a']);
    await tap('a');
    await cue('Press RECORD.', ['record']);
    await tap('record');
    await cue('Press PLAY.', ['play']);
    assert.equal((await state()).armed, true, 'Artwork RECORD must arm recording');
    await tap('play');
    assert.equal((await state()).playing, true, 'Artwork PLAY must start playback');
    await cue('Wait for four clicks.', []);
    await tap('p1');
    assert.equal((await state()).scene.length, 0, 'Count-in must not record pad taps');
    await tap('play');
    await cue('Press RECORD.', ['record']);
    await tap('record'); await tap('play');
    await cue('Wait for four clicks.', []);
    await page.waitForTimeout(2100);
    await cue('Play drum pads. Press PLAY when done.', ['pad-1', 'pad-2', 'pad-3', 'play']);
    await shot('step5-recording');
    await tap('p1'); await tap('p2'); await tap('play');
    assert.ok((await state()).scene.length >= 2, 'Drum taps must record notes');
    await cue('Press SHIFT to prepare to save.', ['shift']);
    await tap('main');
    assert.equal((await state()).scenes.length, 0, 'MAIN alone must not save');
    await tap('shift');
    await cue('Press MAIN to save. Press SHIFT to cancel.', ['main', 'shift']);
    assert.equal((await state()).shift, false, 'No finger must remain held');
    assert.equal((await state()).scenes.length, 0, 'Selecting SHIFT must not save');
    await tap('shift');
    await cue('Press SHIFT to prepare to save.', ['shift']);
    await tap('shift');
    await page.clock.install();
    await page.clock.fastForward(60_000);
    await cue('Press MAIN to save. Press SHIFT to cancel.', ['main', 'shift']);
    await shot('step5-save');
    await tap('main');
    assert.equal((await state()).shiftLatched, false, 'Saving must clear SHIFT selection');
    assert.equal((await state()).stepIdx, 5, 'Step 5: separate SHIFT and MAIN taps must save and advance');
    assert.deepEqual(errors, [], 'No browser errors');
    console.log(`${width}x${height}: step 5 touch PASS`);
    await shot('step6');
    const previousLength = (await state()).patternSteps;
    await tap('record'); await tap('plus');
    assert.equal((await state()).patternSteps, previousLength * 2, 'Sequential RECORD then + must double pattern length');
    assert.equal((await state()).stepIdx, 6, 'Step 6 must advance with sequential taps');
    assert.equal((await state()).armed, false, 'Pattern change must release the RECORD latch');
    console.log(`${width}x${height}: step 6 sequential taps PASS`);
    const recordHold = { ...await point('record'), id: 1 };
    const plusHold = { ...await point('plus'), id: 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [recordHold] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [recordHold, plusHold] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal((await state()).patternSteps, previousLength * 4, 'Held RECORD + must still double the length');
    assert.equal((await state()).armed, false, 'Releasing a RECORD chord must not arm recording');
    console.log(`${width}x${height}: held RECORD + PASS`);
    await shot('step7');
    await tap('sound'); await tap('b'); await tap('p1'); await tap('plus'); await tap('keys');
    assert.equal((await state()).mode, 'keys', 'Visible KEYS must enter keys mode');
    assert.equal((await state()).stepIdx, 7, 'Step 7 must advance with artwork touches');
    console.log(`${width}x${height}: step 7 artwork touches PASS`);
    await page.close();
  }
} finally {
  await browser.close();
}
