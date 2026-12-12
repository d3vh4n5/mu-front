import { GlobalRegistrator } from '@happy-dom/global-registrator';
GlobalRegistrator.register();

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const { createNewsEditor } = await import('../src/lib/client/news-editor.ts');
const { renderNewsMarkdown } = await import('../src/lib/server/news-markdown.ts');

const OWN = '/news-images/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c.png';

function createTestEditor(upload?: (file: File) => Promise<string>) {
  const element = document.createElement('div');
  const toolbar = document.createElement('div');
  const textarea = document.createElement('textarea');
  document.body.append(toolbar, element, textarea);
  const errors: string[] = [];
  const editor = createNewsEditor({
    element, toolbar, textarea,
    onError: (m) => errors.push(m),
    onUploadsChange: () => {},
    upload,
  });
  return { editor, element, toolbar, textarea, errors };
}

const dir = join(import.meta.dirname, 'fixtures');
for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
  const md = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
  test(`ida y vuelta sin cambios visibles: ${file}`, () => {
    const { editor } = createTestEditor();
    editor.setMarkdown(md);
    assert.equal(renderNewsMarkdown(editor.getMarkdown()), renderNewsMarkdown(md));
    editor.destroy();
  });
}

test('pegar HTML con imagen externa no la inserta', () => {
  const { editor, element } = createTestEditor();
  editor.setMarkdown('');
  const pm = element.querySelector('.ProseMirror')!;
  const data = new DataTransfer();
  data.setData('text/html', `<p>hola</p><img src="https://evil.example/x.png"><img src="${OWN}">`);
  pm.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  const md = editor.getMarkdown();
  assert.doesNotMatch(md, /evil\.example/);
  assert.match(md, /hola/);
  editor.destroy();
});

test('setMarkdown limpia Deshacer', () => {
  const { editor, toolbar } = createTestEditor();
  editor.setMarkdown('Noticia A');
  editor.setMarkdown('Noticia B');
  (toolbar.querySelector('[aria-label="Deshacer"]') as HTMLButtonElement).click();
  assert.match(editor.getMarkdown(), /Noticia B/);
  assert.doesNotMatch(editor.getMarkdown(), /Noticia A/);
  editor.destroy();
});

test('cambios llegan al textarea', () => {
  const { editor, toolbar, textarea } = createTestEditor();
  editor.setMarkdown('texto');
  editor.focus();
  (toolbar.querySelector('[aria-label="Título 2"]') as HTMLButtonElement).click();
  assert.equal(textarea.value.trim(), '## texto');
  editor.destroy();
});

test('imagen subida queda como ![](/news-images/...)', async () => {
  const { editor, toolbar } = createTestEditor(async () => OWN);
  editor.setMarkdown('');
  const input = toolbar.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 20));
  assert.match(editor.getMarkdown(), /!\[[^\]]*\]\(\/news-images\/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c\.png\)/);
  assert.equal(editor.pendingUploads(), 0);
  editor.destroy();
});

test('setMarkdown vuelve al editor visual si estaba en Ver Markdown', () => {
  const { editor, toolbar, element, textarea } = createTestEditor();
  editor.setMarkdown('Noticia A');
  (toolbar.querySelector('[aria-label="Ver Markdown"]') as HTMLButtonElement).click();
  editor.setMarkdown('Noticia B');
  assert.equal(element.hidden, false);
  assert.equal(textarea.hidden, true);
  assert.match(editor.getMarkdown(), /Noticia B/);
  editor.destroy();
});
