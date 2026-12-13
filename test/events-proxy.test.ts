import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleEvents } from '../src/lib/server/events-proxy.ts';

const okBody = () =>
  new Response(JSON.stringify({ online: true, players: 3, serverTime: '2026-12-12T10:00:00.000Z', events: [{ id: 'bc' }] }), { status: 200 });

test('manda la api key y la IP del jugador (rate limit por persona, no por IP de Vercel)', async () => {
  let headers: Record<string, string> = {};
  let url = '';
  await handleEvents('http://api', 'clave', '1.2.3.4', async (input, init) => {
    url = String(input);
    headers = (init?.headers ?? {}) as Record<string, string>;
    return okBody();
  });
  assert.equal(url, 'http://api/api/v2/launcher/status');
  assert.equal(headers['x-api-key'], 'clave');
  assert.equal(headers['x-client-ip'], '1.2.3.4');
});

test('ok: devuelve solo serverTime y events', async () => {
  const res = await handleEvents('http://api', 'clave', undefined, async () => okBody());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { serverTime: '2026-12-12T10:00:00.000Z', events: [{ id: 'bc' }] });
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
});

test('API con error: 502', async () => {
  const res = await handleEvents('http://api', 'clave', undefined, async () => new Response('{}', { status: 429 }));
  assert.equal(res.status, 502);
});

test('API caída: 502', async () => {
  const res = await handleEvents('http://api', 'clave', undefined, async () => { throw new Error('caída'); });
  assert.equal(res.status, 502);
});
