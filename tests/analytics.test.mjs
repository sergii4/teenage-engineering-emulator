import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';

const document = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).window.document;
const analytics = () => document.querySelector('script[src="/_vercel/insights/script.js"]');
const bootstrap = () => [...document.scripts].find(script => !script.src && script.textContent.includes('window.va'))?.textContent;

test('load the first-party analytics script once without blocking the app module', () => {
  assert.equal(document.querySelectorAll('script[src="/_vercel/insights/script.js"]').length, 1);
  assert.equal(analytics().defer, true);
  const app = document.querySelector('script[src="app.js"]');
  assert.ok(app.compareDocumentPosition(analytics()) & 4);
});

test('initialize the standard analytics queue before loading its script', () => {
  assert.ok(bootstrap());
  const window = {};
  runInNewContext(bootstrap(), { window });
  window.va('pageview', { route: '/' });
  assert.equal(window.vaq.length, 1);
  assert.equal(window.vaq[0][0], 'pageview');
  assert.equal(window.vaq[0][1].route, '/');
});

test('do not replace an existing analytics handler or queued calls', () => {
  const va = () => {}, vaq = ['existing'];
  const window = { va, vaq };
  runInNewContext(bootstrap(), { window });
  assert.equal(window.va, va);
  assert.equal(window.vaq, vaq);
});
