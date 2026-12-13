import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNext, loginHref } from '../src/lib/login-redirect.ts';

test('safeNext: sin valor va a /account', () => {
  assert.equal(safeNext(null), '/account');
  assert.equal(safeNext(undefined), '/account');
  assert.equal(safeNext(''), '/account');
});

test('safeNext: ruta interna se conserva, con query', () => {
  assert.equal(safeNext('/vip'), '/vip');
  assert.equal(safeNext('/news/12?page=2'), '/news/12?page=2');
});

test('safeNext: externas y protocol-relative caen en /account', () => {
  for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', 'vip']) {
    assert.equal(safeNext(bad), '/account', bad);
  }
});

test('safeNext: /login no es destino válido', () => {
  assert.equal(safeNext('/login'), '/account');
  assert.equal(safeNext('/login/'), '/account');
  assert.equal(safeNext('/login?next=/vip'), '/account');
});

test('loginHref: arma el link codificado', () => {
  assert.equal(loginHref(), '/login');
  assert.equal(loginHref(''), '/login');
  assert.equal(loginHref('/news/12?page=2'), '/login?next=%2Fnews%2F12%3Fpage%3D2');
});
