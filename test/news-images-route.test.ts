import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleNewsImage } from '../src/lib/server/news-image-proxy.ts';

const NAME = '3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c.png';
const ok = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'Content-Type': 'image/png' } });

test('nombre inválido: 404 y no llama a la API', async () => {
  let called = false;
  const res = await handleNewsImage('../x.png', async () => { called = true; return ok(); });
  assert.equal(res.status, 404);
  assert.equal(called, false);
});

test('ok: copia Content-Type y pone caché inmutable', async () => {
  let url = '';
  const res = await handleNewsImage(NAME, async (input) => { url = String(input); return ok(); });
  assert.equal(res.status, 200);
  assert.match(url, /\/api\/v2\/news\/images\/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c\.png$/);
  assert.equal(res.headers.get('Content-Type'), 'image/png');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2, 3]);
});

test('API 404: responde 404', async () => {
  const res = await handleNewsImage(NAME, async () => new Response('{}', { status: 404 }));
  assert.equal(res.status, 404);
});

test('API caída: 502 con Cache-Control no-store', async () => {
  const res = await handleNewsImage(NAME, async () => { throw new Error('timeout'); });
  assert.equal(res.status, 502);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
});

test('ok: la CDN de Vercel también la cachea (CDN-Cache-Control)', async () => {
  const res = await handleNewsImage(NAME, async () => ok());
  assert.equal(res.headers.get('CDN-Cache-Control'), 'public, max-age=31536000, immutable');
});
