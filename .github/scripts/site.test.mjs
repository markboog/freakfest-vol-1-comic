// Checks the published comic site without the real key. The loader in index.html
// runs against a stand-in page and a synthetic book encrypted with a throwaway key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

function entropy(bytes) {
  const counts = new Array(256).fill(0);
  for (const b of bytes) counts[b]++;
  return counts.reduce((sum, c) => (c ? sum - (c / bytes.length) * Math.log2(c / bytes.length) : sum), 0);
}

async function seal(rawKey, value) {
  const key = await webcrypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))));
  return new Uint8Array([...iv, ...body]).buffer;
}

async function load(hash, respond) {
  const gate = { textContent: 'Opening…' };
  const style = { textContent: '' };
  const appended = [];
  const listeners = {};
  let reloads = 0;
  const location = { hash, reload: () => reloads++ };
  const document = {
    title: 'Comic',
    querySelector: () => gate,
    head: { querySelector: () => style },
    body: { innerHTML: '', append: el => appended.push({ ...el, book: context.window.__book }) },
    createElement: tag => ({ tag, textContent: '' }),
  };
  const context = vm.createContext({
    document, location, crypto: webcrypto, atob, TextDecoder, Uint8Array, JSON,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    fetch: async url => respond(url),
  });
  context.window = context;
  await vm.runInContext(scripts[0], context);
  return { gate, style, appended, document, location, listeners, context, reloads: () => reloads };
}

const ok = buffer => ({ ok: true, arrayBuffer: async () => buffer });
const newKey = () => webcrypto.getRandomValues(new Uint8Array(32));
const encode = raw => Buffer.from(raw).toString('base64url');

test('site files are present and encrypted', () => {
  assert.ok(existsSync('.nojekyll'), '.nojekyll is missing');
  assert.equal(scripts.length, 1, 'expected one inline loader script');
  assert.match(html, /name="robots" content="noindex,nofollow"/);
  assert.match(html, /name="referrer" content="no-referrer"/);
  const files = readdirSync('data');
  assert.ok(files.includes('book.bin'), 'data/book.bin is missing');
  assert.ok(files.length > 1, 'no page files in data/');
  for (const file of files) {
    assert.match(file, /\.bin$/, `unexpected file data/${file}`);
    const bytes = readFileSync(`data/${file}`);
    assert.ok(bytes.length > 28, `data/${file} is too short to be encrypted`);
    if (bytes.length >= 4096) assert.ok(entropy(bytes) > 7.5, `data/${file} does not look encrypted`);
  }
});

test('stays locked without a key', async () => {
  const page = await load('', () => assert.fail('fetched without a key'));
  assert.notEqual(page.gate.textContent, 'Opening…');
  assert.equal(page.appended.length, 0);
});

test('stays locked with the wrong key', async () => {
  const sealed = await seal(newKey(), { title: 'x' });
  const locked = (await load('', () => ok(sealed))).gate.textContent;
  const page = await load(`#${encode(newKey())}`, () => ok(sealed));
  assert.equal(page.gate.textContent, locked);
  assert.equal(page.appended.length, 0);
});

test('reports a failed download', async () => {
  const locked = (await load('', () => null)).gate.textContent;
  const page = await load(`#${encode(newKey())}`, () => ({ ok: false }));
  assert.notEqual(page.gate.textContent, 'Opening…');
  assert.notEqual(page.gate.textContent, locked);
});

test('opens a synthetic book with the matching key', async () => {
  const raw = newKey();
  const book = { title: 'Test', style: 'body{}', body: '<p>page</p>', names: ['1'], js: 'void 0' };
  const sealed = await seal(raw, book);
  const urls = [];
  const page = await load(`#${encode(raw)}/page-1`, url => { urls.push(url); return ok(sealed); });
  assert.equal(urls.length, 1);
  assert.ok(existsSync(urls[0].split('?')[0]), `${urls[0]} is not in the site`);
  assert.equal(page.document.title, 'Test');
  assert.equal(page.style.textContent, 'body{}');
  assert.equal(page.document.body.innerHTML, '<p>page</p>');
  assert.equal(page.appended.length, 1);
  assert.equal(page.appended[0].textContent, 'void 0');
  assert.equal(page.appended[0].book.bookKey, encode(raw));
  assert.equal(page.context.window.__book, undefined);

  page.location.hash = `#${encode(raw)}/page-2`;
  page.listeners.hashchange();
  assert.equal(page.reloads(), 0);
  page.location.hash = '#other';
  page.listeners.hashchange();
  assert.equal(page.reloads(), 1);
});
