// Check every hint without changing the tutorial state or using action predicates.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const shots = '/tmp/ep133-step-layout';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, height] of [[320, 480], [320, 568], [375, 667], [390, 844], [428, 926]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    await page.goto(url);
    await page.locator('#tut-toggle').tap();
    const boxes = await page.evaluate(async () => {
      const { renderSteps, TUTORIALS } = await import('./render.js');
      const { createState } = await import('./logic.js');
      const results = [];
      for (const [path, steps] of Object.entries(TUTORIALS)) {
        for (let stepIdx = 0; stepIdx <= steps.length; stepIdx++) {
          const variants = stepIdx === steps.length
            ? ['idle', 'preparing', 'error'].map(exportStatus => ({ exportStatus }))
            : steps[stepIdx].id === 'fx' ? [
            {}, { mode: 'fx' }, { mode: 'fx', playing: true },
            ...['delay', 'reverb', 'distortion', 'chorus', 'filter', 'compressor'].map(type => ({
              mode: 'fx', playing: true, flags: { fxAuditioned: true },
              fx: { ...createState().fx, A: { type, amt: 0.6 } },
            })),
          ] : steps[stepIdx].id === 'record-beat' ? [
            { mode: 'sound' }, { currentGroup: 'C' }, {}, { armed: true },
            { playing: true, armed: true, countingIn: true },
            { playing: true, armed: true }, { playing: true },
            { scene: [{ group: 'A', pad: 0 }] },
            { scene: [{ group: 'A', pad: 0 }], shiftLatched: true },
          ] : ['record-bassline', 'record-melody'].includes(steps[stepIdx].id) ? [
            { mode: 'keys', currentGroup: steps[stepIdx].id === 'record-bassline' ? 'B' : 'C' },
            { mode: 'keys', currentGroup: steps[stepIdx].id === 'record-bassline' ? 'B' : 'C', lastNote: 62 },
          ] : steps[stepIdx].id === 'record-sample' ? [
            {}, { samplingPad: 9, sampleStatus: 'requesting' },
            { samplingPad: 9, sampleStatus: 'recording' },
            { samplingPad: 9, sampleStatus: 'stopping' },
            { sampleStatus: 'error', sampleError: 'Microphone access blocked. Allow it in browser settings.' },
            { sampleStatus: 'error', sampleError: 'Could not record audio. Check your microphone and try again.' },
          ] : [{}];
          for (const changes of variants) {
            const state = { ...createState(), path, stepIdx, ...changes };
            state.groups.A[0] = { cat: 'drums', sample: 'kick' };
            renderSteps(state);
            const device = document.querySelector('.koii').getBoundingClientRect();
            const play = document.querySelector('[data-ctl="play"]').getBoundingClientRect();
            const hint = document.querySelector('.tut-hint');
            results.push({ path, step: stepIdx + 1, x: device.x, y: device.y, w: device.width, h: device.height,
              bottom: device.bottom, right: device.right, playX: play.x, playY: play.y,
              scrollH: document.scrollingElement.scrollHeight, scrollW: document.scrollingElement.scrollWidth,
              hintVisible: hint.clientHeight > 0, hintReadable: hint.scrollHeight <= hint.clientHeight + 1 && hint.scrollWidth <= hint.clientWidth + 1 });
          }
        }
      }
      return results;
    });
    const baseline = boxes[0];
    for (const box of boxes) {
      const label = `${width}x${height} ${box.path} step ${box.step}`;
      for (const prop of ['x', 'y', 'w', 'h', 'playX', 'playY']) {
        assert.ok(Math.abs(box[prop] - baseline[prop]) < 0.5, `${label}: ${prop} moved`);
      }
      assert.ok(box.y >= 0 && box.bottom <= height + 0.5 && box.x >= 0 && box.right <= width + 0.5, `${label}: device clipped`);
      assert.ok(box.scrollH <= height && box.scrollW <= width, `${label}: page scrolls`);
      assert.ok(box.hintVisible && box.hintReadable, `${label}: hint not readable`);
    }
    await page.evaluate(async () => {
      const { renderSteps } = await import('./render.js');
      const { createState } = await import('./logic.js');
      renderSteps({ ...createState(), stepIdx: 4 });
    });
    await page.screenshot({ path: `${shots}/${width}x${height}-step5.png` });
    console.log(`${width}x${height}: all tutorial hints and step-5 cue states PASS; device and PLAY stay fixed`);
    await page.close();
  }
} finally {
  await browser.close();
}
