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

// ---------------------------------------------------------------- revisión final

function deferred() {
  let resolve!: (v: string) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<string>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function pickFiles(toolbar: HTMLElement, files: File[]) {
  const input = toolbar.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
}

const png = () => new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
const tick = () => new Promise((r) => setTimeout(r, 20));

function pressKey(element: HTMLElement, key: string, init: KeyboardEventInit = {}) {
  const pm = element.querySelector('.ProseMirror') as HTMLElement;
  pm.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
}

test('imagen subida al abrir una noticia no rompe el título que sigue', async () => {
  const { editor, toolbar } = createTestEditor(async () => OWN);
  editor.setMarkdown('## Título\n\nTexto');
  pickFiles(toolbar, [png()]);
  await tick();
  const html = renderNewsMarkdown(editor.getMarkdown());
  assert.match(html, /<h2>Título<\/h2>/);
  assert.match(html, /<img src="\/news-images\//);
  editor.destroy();
});

test('párrafos vacíos (Enter dos veces) se ven también en la web', () => {
  const { editor, element } = createTestEditor();
  editor.setMarkdown('a');
  editor.focus();
  pressKey(element, 'Enter');
  pressKey(element, 'Enter');
  const html = renderNewsMarkdown(editor.getMarkdown());
  assert.equal((html.match(/<p>/g) ?? []).length, 3, html);
  editor.destroy();
});

test('Ver Markdown queda deshabilitado mientras sube una imagen', async () => {
  const d = deferred();
  const { editor, toolbar } = createTestEditor(() => d.promise);
  editor.setMarkdown('texto');
  pickFiles(toolbar, [png()]);
  const md = toolbar.querySelector('[aria-label="Ver Markdown"]') as HTMLButtonElement;
  assert.equal(md.disabled, true);
  d.resolve(OWN);
  await tick();
  assert.equal(md.disabled, false);
  assert.match(editor.getMarkdown(), /news-images/);
  editor.destroy();
});

test('una subida que termina después de abrir otra noticia no se inserta en ella', async () => {
  const d = deferred();
  const { editor, toolbar } = createTestEditor(() => d.promise);
  editor.setMarkdown('Noticia A');
  pickFiles(toolbar, [png()]);
  editor.setMarkdown('Noticia B');
  d.resolve(OWN);
  await tick();
  assert.doesNotMatch(editor.getMarkdown(), /news-images/);
  assert.equal(editor.pendingUploads(), 0);
  editor.destroy();
});

test('una subida que termina con texto seleccionado no borra ese texto', async () => {
  const d = deferred();
  const { editor, toolbar, element } = createTestEditor(() => d.promise);
  editor.setMarkdown('hola mundo');
  editor.focus();
  pickFiles(toolbar, [png()]);
  pressKey(element, 'a', { ctrlKey: true });
  d.resolve(OWN);
  await tick();
  const md = editor.getMarkdown();
  assert.match(md, /hola mundo/);
  assert.match(md, /news-images/);
  editor.destroy();
});

test('pegar desde Word (HTML + imagen) pega el texto y no sube nada', () => {
  let uploads = 0;
  const { editor, element } = createTestEditor(async () => { uploads++; return OWN; });
  editor.setMarkdown('');
  const data = new DataTransfer();
  data.setData('text/html', '<p>celda de excel</p>');
  data.setData('text/plain', 'celda de excel');
  data.items.add(png());
  const pm = element.querySelector('.ProseMirror')!;
  pm.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  assert.equal(uploads, 0);
  assert.match(editor.getMarkdown(), /celda de excel/);
  editor.destroy();
});

test('elegir un archivo que no es imagen avisa y no lo sube', async () => {
  let uploads = 0;
  const { editor, toolbar, errors } = createTestEditor(async () => { uploads++; return OWN; });
  editor.setMarkdown('');
  pickFiles(toolbar, [new File(['x'], 'doc.pdf', { type: 'application/pdf' }), new File(['x'], 'foto.heic', { type: '' })]);
  await tick();
  assert.equal(uploads, 0);
  assert.deepEqual(errors, ['Solo se aceptan imágenes PNG, JPG, GIF o WEBP', 'Solo se aceptan imágenes PNG, JPG, GIF o WEBP']);
  editor.destroy();
});
