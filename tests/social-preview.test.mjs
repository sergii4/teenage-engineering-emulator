// Sharing metadata must work without JavaScript and use a supported raster image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const document = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).window.document;
const meta = key => document.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.content;
const production = 'https://teenage-engineering-emulator.vercel.app/';

test('Open Graph supplies a title, description, URL, and image in static HTML', () => {
  assert.equal(meta('og:type'), 'website');
  assert.equal(meta('og:title'), document.title);
  assert.ok(meta('og:description')?.length > 30);
  assert.equal(meta('og:description'), meta('description'));
  assert.equal(meta('og:url'), production);
  assert.equal(document.querySelector('link[rel="canonical"]')?.href, production);
  for (const key of ['og:type', 'og:title', 'og:description', 'og:url', 'og:image']) {
    assert.equal(document.querySelectorAll(`meta[property="${key}"]`).length, 1, key);
  }
});

test('all card formats use the same absolute HTTPS image and useful alt text', () => {
  const image = new URL(meta('og:image'));
  assert.equal(image.origin, new URL(production).origin);
  assert.equal(image.protocol, 'https:');
  assert.equal(meta('og:image:type'), 'image/png');
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('twitter:image'), image.href);
  assert.equal(meta('twitter:title'), meta('og:title'));
  assert.equal(meta('twitter:description'), meta('og:description'));
  assert.ok(meta('og:image:alt')?.length > 20);
  assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));
});

test('the preview image is a compact 1200 by 630 PNG', () => {
  const image = new URL(meta('og:image'));
  const png = readFileSync(new URL(`..${image.pathname}`, import.meta.url));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.equal(meta('og:image:width'), '1200');
  assert.equal(meta('og:image:height'), '630');
  assert.ok(png.length < 1024 * 1024, 'Keep the card image below 1 MB');
});
