// Follow displayed highlights with artwork-coordinate touches; fill range inputs separately.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { installTestMicrophone } from './test-microphone-fixture.mjs';

const url = process.argv.slice(2).find(arg => arg.startsWith('http')) || 'https://teenage-engineering-emulator.vercel.app/';
const views = process.argv.includes('--all-sizes')
  ? [[320, 480], [320, 568], [375, 667], [390, 844], [428, 926]] : [[390, 844]];
const shots = '/tmp/ep133-guided';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [] });
try {
  for (const [width, height] of views) {
    for (const path of ['7.1', '7.2']) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await installTestMicrophone(page);
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.clock.install();
      await page.evaluate(() => {
        window.recordedTracks = [];
        const getUserMedia = window.navigator.mediaDevices.getUserMedia.bind(window.navigator.mediaDevices);
        window.navigator.mediaDevices.getUserMedia = async options => {
          const stream = await getUserMedia(options);
          window.recordedTracks.push(...stream.getTracks());
          return stream;
        };
      });
      await page.evaluate(() => {
        window.guidedTouches = [];
        document.addEventListener('pointerdown', event => {
          window.guidedTouches.push(event.target.dataset.ctl || event.target.tagName);
          window.guidedTouches = window.guidedTouches.slice(-8);
        });
      });
      await page.locator('#tut-toggle').tap();
      if (path === '7.2') await page.locator('[data-path="7.2"]').tap();
      let baseline;
      let lastCue = '';
      let projectWaited = false;
      let complete = false;
      const practiceCounts = new Map();
      for (let action = 0; action < 220; action++) {
        const result = await page.evaluate(async () => {
          const { state } = await import('./app.js');
          const hint = document.querySelector('.tut-hint');
          return {
            state: JSON.parse(JSON.stringify(state)), hint: hint.textContent,
            controls: [...document.querySelectorAll('.hl')].map(el => el.dataset.ctl),
            device: document.querySelector('.koii').getBoundingClientRect().toJSON(),
            progress: document.querySelector('.tut-progress').textContent,
            fits: hint.scrollHeight <= hint.clientHeight + 1 && hint.scrollWidth <= hint.clientWidth + 1,
            pageFits: document.scrollingElement.scrollHeight <= window.innerHeight && document.scrollingElement.scrollWidth <= window.innerWidth,
          };
        });
        const { state, hint, controls, device, progress } = result;
        baseline ||= device;
        const label = `${width}x${height} ${path} ${progress}: ${hint}`;
        for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(device[key] - baseline[key]) < 0.5, `${label}: device moved`);
        assert.ok(result.fits && result.pageFits && device.bottom <= height + 0.5, `${label}: overflow`);
        if (progress === 'Complete') {
          assert.equal(hint, 'Congratulations! You can now play and download your beat.');
          assert.deepEqual(controls, ['play']);
          const notes = state.scene.length + state.scenes.flat().length;
          assert.ok(notes > 0, 'The completed beat must contain notes');
          const face = await page.locator('.face-art').boundingBox();
          const x = face.x + 400 / 442 * face.width;
          const y = face.y + 547 / 608 * face.height;
          await page.touchscreen.tap(x, y);
          const playback = await page.evaluate(async () => {
            const { state } = await import('./app.js');
            return { playing: state.playing, armed: state.armed };
          });
          assert.deepEqual(playback, { playing: true, armed: false });
          assert.equal(await page.locator('.tut-hint').textContent(), 'Enjoy your beat! Select PLAY to stop, or download it.');
          await page.touchscreen.tap(x, y);
          const stopped = await page.evaluate(async () => {
            const { state } = await import('./app.js');
            return { playing: state.playing, notes: state.scene.length + state.scenes.flat().length };
          });
          assert.deepEqual(stopped, { playing: false, notes });
          await page.screenshot({ path: `${shots}/${width}x${height}-${path}-complete.png` });
          const completionHint = await page.locator('.tut-hint').textContent();
          await page.evaluate(() => {
            window.exportHintChanges = [];
            window.exportHintObserver = new window.MutationObserver(() => {
              window.exportHintChanges.push(document.querySelector('.tut-hint').textContent);
            });
            window.exportHintObserver.observe(document.querySelector('.tut-hint'), { childList: true, characterData: true, subtree: true });
          });
          const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download-beat').tap()]);
          const hintChanges = await page.evaluate(() => { window.exportHintObserver.disconnect(); return window.exportHintChanges; });
          assert.ok(hintChanges.every(text => text === completionHint), 'Download must never replace the congratulations message');
          assert.equal(await page.locator('.tut-hint').textContent(), completionHint);
          assert.equal(download.suggestedFilename(), 'ep133-beat.wav');
          const filename = `${shots}/${width}x${height}-${path}-beat.wav`;
          await download.saveAs(filename);
          const wav = readFileSync(filename);
          assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
          assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
          assert.equal(wav.readUInt16LE(22), 2);
          assert.equal(wav.readUInt32LE(24), 44100);
          assert.ok(wav.subarray(44).some(value => value !== 0), 'Downloaded beat must contain sound');
          complete = true;
          break;
        }
        if (state.sampleStatus === 'error') throw new Error(`${label}: ${state.sampleError}`);
        if (state.sampleStatus === 'requesting' || state.sampleStatus === 'stopping') {
          await page.waitForFunction(() => !['allow mic', 'preparing'].includes(document.querySelector('#screen .line2')?.textContent));
          continue;
        }
        const recording = state.playing && state.armed && !state.countingIn;
        const practice = state.mode === 'keys' && !state.playing && !state.armed && !state.scene.length
          && controls.includes('record') && controls.some(id => id.startsWith('pad-'));
        const fxPractice = path === '7.1' && state.stepIdx === 13 && state.flags.fxAuditioned;
        assert.ok(recording || practice || fxPractice || controls.length <= 2, `${label}: too many highlighted controls`);
        const key = `${progress}:${hint}`;
        if (key !== lastCue && state.stepIdx < 3) {
          await page.screenshot({ path: `${shots}/${width}x${height}-${path}-${action}.png` });
        }
        lastCue = key;
        if (state.countingIn) { await page.clock.fastForward(2000); continue; }
        if (state.projectSelectArmed && !projectWaited) {
          await page.clock.fastForward(60_000);
          projectWaited = true;
          continue;
        }
        let control = state.projectSelectArmed ? controls.find(id => id.startsWith('pad-')) : controls[0];
        if (recording) {
          const recorded = state.scene.filter(note => note.group === state.currentGroup).map(note => `pad-${note.pad + 1}`);
          control = state.currentGroup === 'A'
            ? controls.find(id => id.startsWith('pad-') && !recorded.includes(id)) || 'play'
            : recorded.length ? 'play' : controls.find(id => id.startsWith('pad-'));
        }
        if (fxPractice) {
          assert.equal(state.playing, true, 'FX comparison must play the beat');
          assert.match(hint, /Listen for.*on the drums/);
          await page.clock.fastForward(60_000);
          await page.screenshot({ path: `${shots}/${width}x${height}-${path}-FX-practice.png` });
          control = 'main';
        }
        if (practice) {
          const count = practiceCounts.get(progress) || 0;
          const octave = state.currentGroup === 'B' ? 2 : 4;
          if (count > 0) assert.equal(await page.locator('#screen .line1').textContent(), `${count === 1 ? 'C' : 'D'}${octave}`);
          if (count === 2) {
            await page.clock.fastForward(60_000);
            const after = await page.evaluate(async () => {
              const { state } = await import('./app.js');
              return { step: state.stepIdx, armed: state.armed, notes: state.scene.length };
            });
            assert.deepEqual(after, { step: state.stepIdx, armed: false, notes: 0 }, 'Practice must not expire or record');
            await page.screenshot({ path: `${shots}/${width}x${height}-${path}-${state.currentGroup}-practice.png` });
          }
          control = count < 2 ? `pad-${count + 1}` : 'record';
          practiceCounts.set(progress, count + 1);
        }
        assert.ok(control, `${label}: no next action`);
        if (control === 'fader') {
          const box = await page.locator('#fader').boundingBox();
          const before = await page.locator('#fader-handle').boundingBox();
          const touch = await page.context().newCDPSession(page);
          const x = box.x + box.width / 2;
          const start = box.y + box.height * 0.9;
          const end = box.y + box.height * 0.42;
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start, id: 1 }] });
          for (let i = 1; i <= 8; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: start + (end - start) * i / 8, id: 1 }] });
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          const amount = await page.evaluate(async () => {
            const { state } = await import('./app.js');
            return state.fx[state.currentGroup].amt;
          });
          assert.ok(amount >= 0.55 && amount <= 0.65, 'Fader drag must set the FX amount');
          assert.ok((await page.locator('#fader-handle').boundingBox()).y < before.y - box.height * 0.35, 'Fader handle must move');
          await touch.detach();
          continue;
        }
        if (control === 'x-knob') {
          await page.locator('[data-ctl="x-knob"]').fill('3');
          continue;
        }
        const fixed = { main: [160, 306], sound: [100, 306], keys: [40, 357], timing: [220, 306],
          record: [340, 547], play: [400, 547], shift: [40, 556], sample: [340, 357], fx: [340, 417],
          plus: [400, 487], minus: [340, 487], 'group-a': [100, 367], 'group-b': [100, 427],
          'group-c': [100, 487], 'group-d': [100, 547] };
        let art = fixed[control];
        if (control.startsWith('pad-')) {
          const n = Number(control.slice(4));
          const row = n <= 3 ? 2 : n <= 6 ? 1 : n <= 9 ? 0 : 3;
          art = [160 + ((n - 1) % 3) * 60, 367 + row * 60];
        }
        assert.ok(art, `${label}: unknown control ${control}`);
        const face = await page.locator('.face-art').boundingBox();
        const point = { x: face.x + art[0] / 442 * face.width, y: face.y + art[1] / 608 * face.height };
        if (state.mode === 'sample' && control.startsWith('pad-') && state.samplingPad == null
          && !state.groups[state.currentGroup][Number(control.slice(4)) - 1]) {
          const before = await page.locator('.face-art').boundingBox();
          await page.touchscreen.tap(point.x, point.y);
          await page.waitForFunction(() => document.querySelector('#screen .line2')?.textContent !== 'allow mic');
          await page.screenshot({ path: `${shots}/${width}x${height}-${path}-microphone-recording.png` });
          await page.waitForTimeout(650);
          const held = await page.locator('.face-art').boundingBox();
          for (const field of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(held[field] - before[field]) < 0.5, `${label}: artwork moved while sampling`);
          await page.touchscreen.tap(point.x, point.y);
          const released = await page.locator('.face-art').boundingBox();
          for (const field of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(released[field] - before[field]) < 0.5, `${label}: artwork moved after sampling`);
        } else {
          await page.touchscreen.tap(point.x, point.y);
        }
        if (recording && state.currentGroup === 'A' && control.startsWith('pad-')) await page.clock.fastForward(250);
      }
      if (!complete) {
        console.log('Last touch targets:', await page.evaluate(() => window.guidedTouches));
        console.log('Recording state:', await page.evaluate(async () => {
          const { state } = await import('./app.js');
          return { status: state.sampleStatus, error: state.sampleError, pad: state.samplingPad,
            samples: state.groups.D.filter(Boolean).length, hidden: document.hidden, tracks: window.recordedTracks.map(track => track.readyState) };
        }));
        console.log('Browser errors:', errors);
        await page.screenshot({ path: `${shots}/${width}x${height}-${path}-failure.png` });
      }
      assert.ok(complete, `${width}x${height} ${path}: did not complete within 220 actions; last cue: ${lastCue}`);
      assert.deepEqual(errors, []);
      if (path === '7.1') {
        const capture = await page.evaluate(async () => {
          const { state } = await import('./app.js');
          const buffers = state.groups.D.filter(pad => pad?.buffer).map(pad => pad.buffer);
          return { drums: [...new Set(state.scenes.flat().filter(note => note.group === 'A').map(note => note.sample))].sort(),
            signal: buffers.some(buffer => buffer.duration > 0 && buffer.getChannelData(0).some(value => Math.abs(value) > 0.01)),
            stopped: window.recordedTracks.length > 0 && window.recordedTracks.every(track => track.readyState === 'ended') };
        });
        assert.deepEqual(capture.drums, ['hat', 'kick', 'snare'], 'The walkthrough must record all three drum voices');
        assert.ok(capture.signal, 'The recorded microphone signal must be present');
        assert.ok(capture.stopped, 'Microphone tracks must stop');
      }
      console.log(`${width}x${height} ${path}: complete by following displayed cues; no scrolling or device movement`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
