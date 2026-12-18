import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TAB_PERMISSION, accessCss, canDo, type AdminMe } from '../src/lib/client/admin-access.ts';
import { csvCell, openRefundText, refundsCsv, type Refund } from '../src/lib/client/refunds-csv.ts';

const me = (permissions: string[], isOwner = false): AdminMe => ({ username: 'x', roleName: 'Rol', isOwner, permissions });

test('el Dueño ve todo; Equipo es solo suyo', () => {
  assert.equal(accessCss(me([], true)), '');
  assert.equal(canDo(me(['owner']), 'owner'), false);
});

test('oculta las secciones y los botones sin permiso', () => {
  const css = accessCss(me(['payments.view']));
  assert.ok(!css.includes('data-tab="payments"'));
  assert.ok(css.includes('data-tab="news"'));
  assert.ok(css.includes('data-pay-act="refund"'));
});

test('cada sección del panel tiene un permiso', () => {
  const page = readFileSync(new URL('../src/pages/admin.astro', import.meta.url), 'utf8');
  const nav = page.slice(page.indexOf('const NAV'), page.indexOf('<AdminLayout'));
  const ids = [...nav.matchAll(/\{ id: '(\w+)'/g)].map((m) => m[1]);
  assert.ok(ids.includes('team'));
  assert.deepEqual(ids.filter((id) => !TAB_PERMISSION[id]), []);
});

test('una devolución sin confirmar no entra en la tanda; una rechazada sí', () => {
  assert.ok(openRefundText('uncertain'));
  assert.equal(openRefundText('rejected'), null);
  assert.equal(openRefundText(null), null);
});

test('CSV: escapa separadores y no deja pasar fórmulas', () => {
  assert.equal(csvCell('a;"b"'), '"a;""b"""');
  assert.equal(csvCell('=HYPERLINK(1)'), "'=HYPERLINK(1)");
  assert.equal(csvCell(null), '');
});

test('CSV: una fila por devolución, con BOM y coma decimal', () => {
  const refund: Refund = {
    id: 1, paymentId: 'p', account: 'eva', payerEmail: 'e@x.com', days: 30, paymentMethod: 'visa', paidAt: '2026-12-01T10:00:00.000Z',
    mpPaymentId: '555', mpRefundId: '99', amount: 2500, currency: 'ARS', status: 'approved', reason: 'Relanzamiento', requestedBy: 'HansAdmin',
    requestedAt: '2026-12-17T10:00:00.000Z', completedAt: null, error: null, vipRevoked: true, mailTo: null, mailStatus: null, mailSentAt: null,
  };
  const csv = refundsCsv([refund]);
  assert.ok(csv.startsWith('\uFEFFCuenta;'));
  assert.equal(csv.trim().split('\r\n').length, 2);
  assert.ok(csv.includes(';2500,00;ARS;2026-12-01 10:00:00;555;99;Devuelto;'));
});
