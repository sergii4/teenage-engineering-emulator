// Every control id a step highlights must exist in the page DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS_71, STEPS_72 } from '../steps.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const domIds = new Set([...html.matchAll(/data-ctl="([^"]+)"/g)].map(m => m[1]));

test('7.1: group setup explains and highlights sound loading', () => {
  const step = STEPS_71.find(s => s.id === 'groups');
  assert.match(step.hint, /press SOUND/i);
  assert.match(step.hint, /press a pad, then \+/i);
  for (const control of ['sound', 'plus', 'group-a', 'group-b', 'group-c']) {
    assert.ok(step.controls.includes(control), `Group setup must highlight ${control}`);
  }
});

for (const [name, steps] of [['7.1', STEPS_71], ['7.2', STEPS_72]]) {
  test(`${name}: step control ids exist in index.html`, () => {
    for (const s of steps) {
      for (const c of s.controls) {
        assert.ok(domIds.has(c), `${name} step "${s.id}": control "${c}" not in DOM`);
      }
    }
  });
  test(`${name}: step controls have no duplicates`, () => {
    for (const s of steps) {
      assert.equal(new Set(s.controls).size, s.controls.length, `${name} step "${s.id}" repeats a control`);
    }
  });
}