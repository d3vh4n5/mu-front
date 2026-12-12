import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planImage } from '../src/lib/client/news-image-upload.ts';

const MB = 1024 * 1024;

test('PNG chico: keep', () => {
  assert.deepEqual(planImage({ type: 'image/png', size: 500_000, width: 800, height: 600, hasAlpha: false }), { action: 'keep' });
});

test('JPG ancho: resize a 1600 manteniendo proporción', () => {
  assert.deepEqual(
    planImage({ type: 'image/jpeg', size: 900_000, width: 3200, height: 1800, hasAlpha: false }),
    { action: 'resize', width: 1600, height: 900, type: 'image/jpeg' },
  );
});

test('PNG pesado con transparencia: resize a WEBP', () => {
  assert.deepEqual(
    planImage({ type: 'image/png', size: 3 * MB, width: 2000, height: 1000, hasAlpha: true }),
    { action: 'resize', width: 1600, height: 800, type: 'image/webp' },
  );
});

test('PNG de 3 MB y 1200 px: resize sin agrandar', () => {
  assert.deepEqual(
    planImage({ type: 'image/png', size: 3 * MB, width: 1200, height: 900, hasAlpha: false }),
    { action: 'resize', width: 1200, height: 900, type: 'image/jpeg' },
  );
});

test('GIF de 3 MB: reject', () => {
  assert.deepEqual(
    planImage({ type: 'image/gif', size: 3 * MB, width: 400, height: 300, hasAlpha: false }),
    { action: 'reject', message: 'El GIF pesa más de 2 MB' },
  );
});

test('GIF chico: keep aunque sea ancho', () => {
  assert.deepEqual(planImage({ type: 'image/gif', size: 1 * MB, width: 2000, height: 300, hasAlpha: false }), { action: 'keep' });
});

test('HEIC: reject', () => {
  assert.deepEqual(
    planImage({ type: 'image/heic', size: 1 * MB, width: 400, height: 300, hasAlpha: false }),
    { action: 'reject', message: 'Solo se aceptan imágenes PNG, JPG, GIF o WEBP' },
  );
});
