// Compare button rectangles with independently measured artwork coordinates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const document = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).window.document;
const boxes = {
  sound: [80, 286, 40, 40], main: [140, 286, 40, 40], timing: [200, 286, 40, 40],
  keys: [20, 347, 40, 20], sample: [320, 347, 40, 40], fx: [320, 407, 40, 40],
  minus: [320, 467, 40, 40], plus: [380, 467, 40, 40],
  record: [320, 527, 40, 40], play: [380, 527, 40, 40], shift: [21, 547, 40, 20],
  'knob-volume': [20, 286, 40, 40], 'x-knob': [320, 286, 40, 40], 'y-knob': [380, 286, 40, 40],
};
for (const [index, group] of ['a', 'b', 'c', 'd'].entries()) boxes[`group-${group}`] = [80, 347 + index * 60, 40, 40];
for (let n = 1; n <= 12; n++) {
  const row = n <= 3 ? 2 : n <= 6 ? 1 : n <= 9 ? 0 : 3;
  boxes[`pad-${n}`] = [140 + ((n - 1) % 3) * 60, 347 + row * 60, 40, 40];
}
for (const [id, expected] of Object.entries(boxes)) {
  test(`artwork alignment: ${id}`, () => {
    const style = document.querySelector(`[data-ctl="${id}"]`).style;
    const actual = [parseFloat(style.left) * 442 / 100, parseFloat(style.top) * 608 / 100,
      parseFloat(style.width) * 442 / 100, parseFloat(style.height) * 608 / 100];
    expected.forEach((value, i) => assert.ok(Math.abs(actual[i] - value) < 2, `${id}: rectangle component ${i} is ${actual[i]}, expected ${value}`));
  });
}
