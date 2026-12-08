// Check static metadata and image delivery with common sharing crawler headers.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const base = new URL(process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/');
const agents = [
  ['Telegram', 'TelegramBot (like TwitterBot)'],
  ['WhatsApp', 'WhatsApp/2.24.1'],
  ['Facebook', 'facebookexternalhit/1.1'],
  ['X', 'Twitterbot/1.0'],
];
for (const [name, agent] of agents) {
  const response = await globalThis.fetch(base, { headers: { 'User-Agent': agent } });
  assert.equal(response.status, 200, `${name}: page HTTP status`);
  const document = new JSDOM(await response.text()).window.document;
  const meta = key => document.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.content;
  for (const key of ['og:title', 'og:description', 'og:url', 'og:image']) assert.ok(meta(key), `${name}: missing ${key}`);
  assert.equal(meta('og:type'), 'website');
  assert.equal(meta('twitter:card'), 'summary_large_image');
  const canonical = new URL(meta('og:url'));
  const image = new URL(meta('og:image'));
  assert.equal(image.protocol, 'https:');
  assert.equal(image.origin, canonical.origin);
  assert.equal(meta('twitter:image'), image.href);
  const asset = new URL(image.pathname + image.search, base);
  const picture = await globalThis.fetch(asset, { headers: { 'User-Agent': agent } });
  assert.equal(picture.status, 200, `${name}: image HTTP status`);
  assert.match(picture.headers.get('content-type') || '', /^image\/png\b/);
  const png = Buffer.from(await picture.arrayBuffer());
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.length < 1024 * 1024);
  console.log(`${name} headers: static metadata and 1200×630 PNG PASS (${png.length} bytes)`);
  if (base.origin !== canonical.origin) console.log(`  Image checked on ${base.origin}, not the production origin.`);
}
console.log('Header simulation only; actual platform crawlers and preview caches are not tested.');
