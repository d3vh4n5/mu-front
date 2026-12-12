import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderNewsMarkdown } from '../src/lib/server/news-markdown.ts';
import { isNewsImageSrc } from '../src/lib/news.ts';

const OWN = '/news-images/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c.png';

test('mantiene imagen propia', () => {
  const html = renderNewsMarkdown(`![mapa](${OWN})`);
  assert.match(html, /<img src="\/news-images\/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c\.png" alt="mapa"/);
});

test('quita imagen externa', () => {
  assert.doesNotMatch(renderNewsMarkdown('![x](https://evil.example/x.png)'), /<img/);
});

test('quita /news-images con nombre inválido', () => {
  assert.doesNotMatch(renderNewsMarkdown('![x](/news-images/../secreto.png)'), /<img/);
});

test('sigue igual lo demás: h1 baja a h2 y links con target _blank', () => {
  const html = renderNewsMarkdown('# Título\n\n[web](https://example.com)');
  assert.match(html, /<h2>Título<\/h2>/);
  assert.match(html, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer nofollow">web<\/a>/);
});

test('isNewsImageSrc solo acepta /news-images/<uuid>.<ext>', () => {
  assert.equal(isNewsImageSrc(OWN), true);
  assert.equal(isNewsImageSrc('/news-images/foto.png'), false);
  assert.equal(isNewsImageSrc('https://example.com' + OWN), false);
});
