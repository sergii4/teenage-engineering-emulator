// The download link belongs in the completion sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { createState } from '../logic.js';
import { render } from '../render.js';

function completion(path = '7.1', stepIdx = 16) {
  const dom = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
  globalThis.document = dom.window.document;
  document.body.classList.add('tutorial-open');
  return Object.assign(createState(), { path, stepIdx });
}

for (const [path, stepIdx] of [['7.1', 16], ['7.2', 8]]) {
  test(`${path}: download is a link in the completion sentence, not a new button row`, () => {
    const state = completion(path, stepIdx);
    render(state);
    const link = document.getElementById('download-beat');
    assert.equal(link.hidden, false);
    assert.equal(link.tagName, 'A');
    assert.equal(link.textContent, 'download');
    assert.equal(link.parentElement.className, 'tut-hint');
    assert.equal(document.querySelectorAll('#beat-actions, #beat-listen').length, 0);
    assert.equal(document.querySelector('.tut-hint').textContent, 'Congratulations! You can now play and download your beat.');
    state.stepIdx--;
    render(state);
    assert.equal(link.hidden, true);
    assert.equal(link.textContent, '');
  });
}

test('preparation preserves the completion sentence and errors add only an inline retry message', () => {
  const state = completion();
  for (const status of ['idle', 'preparing', 'error']) {
    state.exportStatus = status;
    render(state);
    assert.equal(document.getElementById('download-beat').hidden, false);
    const hint = document.querySelector('.tut-hint');
    assert.equal(hint.getAttribute('aria-busy'), String(status === 'preparing'));
    assert.equal(document.getElementById('download-beat').getAttribute('aria-disabled'), String(status === 'preparing'));
    const expected = 'Congratulations! You can now play and download your beat.';
    assert.equal(hint.textContent, expected + (status === 'error' ? ' Download failed. Please try again.' : ''));
  }
});

test('free play does not show the completion download link', () => {
  render(completion('free', 0));
  assert.equal(document.getElementById('download-beat').hidden, true);
});
