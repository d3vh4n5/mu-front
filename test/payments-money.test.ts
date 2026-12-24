import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from '../src/lib/client/payments.ts';

test('formatMoney: los pagos en USDT se guardan como USD y se muestran como USDT', () => {
  assert.equal(formatMoney(3, 'USD'), '3,00 USDT');
});

test('formatMoney: los pesos no cambian', () => {
  assert.match(formatMoney(2500, 'ARS'), /^\$\s2\.500$/);
});
