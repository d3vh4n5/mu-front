# Editor visual de noticias con imágenes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Editor visual Tiptap con barra de formato y subida de imágenes para las noticias del admin, imágenes guardadas en el servidor de la API y servidas por la web con caché, y miniaturas en el inicio.

**Architecture:** La API (`mu-api-backend`, NestJS) guarda imágenes en `UPLOADS_DIR/news/<uuid>.<ext>` con la validación de los adjuntos de tickets y las entrega por una ruta con API key. La web (`mu-front`, Astro) las sirve en `/news-images/<archivo>` con caché inmutable, permite esas imágenes en el Markdown de la noticia y reemplaza el textarea de contenido por un editor Tiptap que lee y escribe Markdown en el mismo textarea oculto.

**Tech Stack:** NestJS + Jest (API); Astro 5, TypeScript, `marked`, `sanitize-html`, Tiptap 2 + `tiptap-markdown`, `node --test` + `happy-dom` (web).

**Spec:** `docs/superpowers/specs/2026-12-11-editor-noticias-design.md` (en `mu-front`).

## Global Constraints

- Las noticias se guardan como Markdown; las imágenes del texto como `![](/news-images/<archivo>)`.
- Nombre de imagen: exactamente `<uuid v4 en minúsculas>.<png|jpg|gif|webp>`; regex única `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|gif|webp)$`.
- Tipos admitidos: `image/png`, `image/jpeg`, `image/gif`, `image/webp`; tipo verificado por los primeros bytes; máximo 2 MB por imagen.
- Imágenes en el texto: solo con `src` que empiece con `/news-images/`. La portada (`imageUrl`) acepta además URLs `http(s)`.
- Caché de `/news-images/*`: `Cache-Control: public, max-age=31536000, immutable`.
- Achicado en el navegador: si PNG/JPG/WEBP pesa más de 2 MB o mide más de 1600 px de ancho → 1600 px de ancho, JPG (WEBP si tiene transparencia). GIF de más de 2 MB → rechazo con mensaje.
- La librería del editor solo se importa desde el script de `src/pages/admin.astro`.
- Textos de la interfaz en español rioplatense, como el resto del admin.
- Commits con autor `Juan Basgall <juanangelbasgall@hotmail.com>` (`git -c user.name=... -c user.email=...`) y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin push hasta que el usuario lo pida.

## Review Focus

1. **Pegar desde otra web o Word con imágenes externas:** el editor no inserta `<img>` cuyo `src` no empiece con `/news-images/` (se descartan al pegar). Test en Task 6.
2. **Noticia vieja con `####`, tablas o saltos simples:** abrir y guardar sin tocar no cambia el HTML publicado. Test de ida y vuelta en Task 6 con fixtures que incluyen H4, tabla, saltos de línea simples y listas anidadas.
3. **Guardar mientras una imagen todavía sube:** el botón Guardar queda deshabilitado mientras haya subidas en curso. Paso manual en Task 7.
4. **Foto de celular en HEIC o archivo que no es imagen:** mensaje "Solo se aceptan imágenes PNG, JPG, GIF o WEBP" sin llamar a la API. Test en Task 5.
5. **Abrir el formulario para otra noticia después de editar una:** el editor muestra el contenido nuevo y Deshacer no vuelve al de la noticia anterior. Paso manual en Task 7.

---

## File Structure

**mu-api-backend**
- `src/modules/news/news-images.ts` (nuevo): validar, guardar y leer imágenes de noticias. Reutiliza `parseAttachments` y `absolutePath`/`uploadsRoot`.
- `src/modules/news/news-images.spec.ts` (nuevo).
- `src/modules/news/news.controller.ts`: endpoints de subir y servir.
- `src/modules/news/news.service.ts`: `uploadImage` con auditoría.
- `src/modules/news/dto/news.dto.ts`: `NewsImageUploadDto`; `imageUrl` acepta rutas `/news-images/…`.

**mu-front**
- `src/lib/news.ts`: `NEWS_IMAGE_NAME` y `isNewsImageSrc` (compartidos server/cliente).
- `src/lib/server/news-markdown.ts` (nuevo): `renderNewsMarkdown` movido acá (sin importar config), con `<img>` propias.
- `src/lib/server/news.ts`: re-exporta `renderNewsMarkdown`.
- `src/pages/news-images/[file].ts` (nuevo): proxy público con caché.
- `src/pages/api/admin/[...path].ts`: permitir `POST news/images`.
- `src/lib/client/news-image-upload.ts` (nuevo): decidir achicado, preparar y subir.
- `src/lib/client/news-editor.ts` (nuevo): crear el editor Tiptap, barra, pegar/arrastrar imágenes.
- `src/styles/news-content.css` (nuevo): estilos de contenido compartidos por la noticia y el editor.
- `src/pages/admin.astro`: formulario (barra, contenedor del editor, subir portada, vista previa).
- `src/pages/news/[id].astro`: usar `news-content.css`.
- `src/components/NewsList.astro`, `src/pages/index.astro`: miniatura chica.
- `test/*.test.ts` (nuevo): tests con `node --test`.

Nota: la imagen para redes ya es absoluta (`Layout.astro:46` hace `new URL(image, site.url)`), no requiere cambios.

---

### Task 1: API — validar, guardar y leer imágenes de noticias

**Files:**
- Create: `mu-api-backend/src/modules/news/news-images.ts`
- Test: `mu-api-backend/src/modules/news/news-images.spec.ts`

**Interfaces:**
- Consumes: `parseAttachments(input, 0)` y `AttachmentInput` de `../tickets/attachments`; `uploadsRoot()` y `absolutePath()` de `../tickets/ticket-files`.
- Produces:
  - `NEWS_IMAGE_NAME: RegExp` (regex de Global Constraints).
  - `parseNewsImage(input: AttachmentInput): CleanAttachment` — 400 si el tipo no es una de las 4 imágenes (mensaje `Solo se aceptan imágenes PNG, JPG, GIF o WEBP`), y los mismos 400 que `parseAttachments` (vacío, > 2 MB, bytes que no coinciden).
  - `storeNewsImage(file: CleanAttachment): Promise<string>` — escribe `news/<uuid>.<ext>` con flag `wx` y devuelve el nombre de archivo (`<uuid>.<ext>`).
  - `readNewsImage(name: string): Promise<{ data: Buffer; contentType: string }>` — `NotFoundException` si el nombre no cumple `NEWS_IMAGE_NAME` o el archivo no existe.

- [ ] **Step 1: Write the failing tests** (patrón de `ticket-files.spec.ts`: `UPLOADS_DIR` a una carpeta temporal en `beforeEach`)

```ts
it('acepta un PNG real y lo guarda en news/', async () => {
  const name = await storeNewsImage(parseNewsImage({ name: 'a.png', type: 'image/png', data: PNG_1PX_BASE64 }));
  expect(name).toMatch(NEWS_IMAGE_NAME);
  expect(existsSync(join(dir, 'news', name))).toBe(true);
});
it('rechaza PDF aunque sea válido', () => {
  expect(() => parseNewsImage({ name: 'a.pdf', type: 'application/pdf', data: PDF_BASE64 }))
    .toThrow('Solo se aceptan imágenes PNG, JPG, GIF o WEBP');
});
it('rechaza un texto con tipo image/png', () => {
  expect(() => parseNewsImage({ name: 'a.png', type: 'image/png', data: Buffer.from('hola').toString('base64') }))
    .toThrow('no es un archivo PNG válido');
});
it('rechaza más de 2 MB', () => { /* PNG header + relleno hasta 2 MB + 1 byte */ expect(...).toThrow('pesa más de 2 MB'); });
it('readNewsImage devuelve datos y tipo', async () => { /* guardar y leer: contentType 'image/png' */ });
it('readNewsImage rechaza ../ y nombres que no son uuid', async () => {
  await expect(readNewsImage('../tickets/x.png')).rejects.toThrow(NotFoundException);
  await expect(readNewsImage('foto.png')).rejects.toThrow(NotFoundException);
});
it('readNewsImage da 404 si no existe', async () => {
  await expect(readNewsImage('3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c.png')).rejects.toThrow(NotFoundException);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd mu-api-backend && npx jest src/modules/news/news-images.spec.ts`
Expected: FAIL, `Cannot find module './news-images'`.

- [ ] **Step 3: Implement `news-images.ts`** con las firmas de Interfaces. `contentType` se deduce de la extensión (`png→image/png`, `jpg→image/jpeg`, `gif→image/gif`, `webp→image/webp`).

- [ ] **Step 4: Run to verify they pass**

Run: `cd mu-api-backend && npx jest src/modules/news/news-images.spec.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit** (`feat(news): guardar y leer imagenes de noticias`)

---

### Task 2: API — endpoints de subir y servir, y portada con ruta propia

**Files:**
- Modify: `mu-api-backend/src/modules/news/news.controller.ts`
- Modify: `mu-api-backend/src/modules/news/news.service.ts`
- Modify: `mu-api-backend/src/modules/news/dto/news.dto.ts:46-54`
- Test: `mu-api-backend/src/modules/news/news.service.spec.ts`, `mu-api-backend/src/modules/news/dto/news.dto.spec.ts` (crear si no existe)

**Interfaces:**
- Consumes: Task 1 (`parseNewsImage`, `storeNewsImage`, `readNewsImage`, `NEWS_IMAGE_NAME`).
- Produces:
  - `POST /api/v2/admin/news/images` (guards de `AdminNewsController`), body `NewsImageUploadDto { name: string (1-120); type: string (1-60); data: string (base64, hasta 2.800.000 caracteres) }`, respuesta `{ url: '/news-images/<archivo>' }`.
  - `GET /api/v2/news/images/:file` en `NewsController` (`ApiKeyGuard`): responde el archivo con `Content-Type` y `X-Content-Type-Options: nosniff`; 404 si no existe o el nombre es inválido.
  - `NewsService.uploadImage(actor: AdminActor, dto: NewsImageUploadDto): Promise<{ url: string }>` — audita `news.image.upload` con `targetType: 'news'`, `target: <archivo>`, `details: { name: dto.name, size }`.
  - `imageUrl` válido si es URL `http(s)` o `/news-images/` + nombre que cumple `NEWS_IMAGE_NAME`.

- [ ] **Step 1: Write the failing tests**

```ts
// news.service.spec.ts
it('uploadImage guarda y audita news.image.upload', async () => {
  const result = await service.uploadImage(actor, { name: 'a.png', type: 'image/png', data: PNG_1PX_BASE64 });
  expect(result.url).toMatch(/^\/news-images\/[0-9a-f-]{36}\.png$/);
  expect(auditCalls[0]).toMatchObject({ action: 'news.image.upload', targetType: 'news' });
});
// news.dto.spec.ts (validate() de class-validator sobre CreateNewsDto)
it('imageUrl acepta /news-images/<uuid>.webp', ...);   // sin errores
it('imageUrl rechaza /news-images/../x.png y /otra/ruta.png', ...); // error en imageUrl
it('imageUrl sigue aceptando https://...', ...);
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd mu-api-backend && npx jest src/modules/news`
Expected: FAIL (`uploadImage is not a function`, validación de `imageUrl`).

- [ ] **Step 3: Implement** `NewsImageUploadDto`, el validador de `imageUrl` (reemplazar `@IsUrl` por un validador propio que acepte ambos casos, mensaje `La imagen debe ser una URL http(s) o una imagen subida`), `NewsService.uploadImage`, y los dos endpoints. El `GET` usa `@Res()` de Express y `res.type(contentType).set('X-Content-Type-Options', 'nosniff').send(data)`. Ruta `@Get('images/:file')` declarada antes de `@Get(':id')`.

- [ ] **Step 4: Run to verify they pass**

Run: `cd mu-api-backend && npx jest src/modules/news && npm run build`
Expected: PASS y build sin errores.

- [ ] **Step 5: Commit** (`feat(news): subir y servir imagenes de noticias`)

---

### Task 3: Web — tests, imágenes propias en el Markdown publicado

**Files:**
- Modify: `mu-front/package.json` (script `"test": "node --test test/"`, devDependency `happy-dom`)
- Modify: `mu-front/src/lib/news.ts`
- Create: `mu-front/src/lib/server/news-markdown.ts`
- Modify: `mu-front/src/lib/server/news.ts` (borrar `renderNewsMarkdown`, re-exportarlo desde `./news-markdown`)
- Test: `mu-front/test/news-markdown.test.ts`

**Interfaces:**
- Produces:
  - `NEWS_IMAGE_NAME: RegExp` y `isNewsImageSrc(src: string): boolean` en `src/lib/news.ts` (true solo para `/news-images/` + nombre válido).
  - `renderNewsMarkdown(markdown: string): string` en `src/lib/server/news-markdown.ts`, igual que hoy más `img` con `src` y `alt`, filtrando `src` con `isNewsImageSrc`.

- [ ] **Step 1: Write the failing tests** (`node:test` + `assert`; importar con extensión `.ts`)

```ts
test('mantiene imagen propia', () => {
  const html = renderNewsMarkdown('![mapa](/news-images/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c.png)');
  assert.match(html, /<img src="\/news-images\/3f2a1b4c-1d2e-4f3a-8b9c-0d1e2f3a4b5c\.png" alt="mapa"/);
});
test('quita imagen externa', () => {
  assert.doesNotMatch(renderNewsMarkdown('![x](https://evil.example/x.png)'), /<img/);
});
test('quita /news-images con nombre inválido', () => {
  assert.doesNotMatch(renderNewsMarkdown('![x](/news-images/../secreto.png)'), /<img/);
});
test('sigue igual lo demás: h1 baja a h2 y links con target _blank', () => { ... });
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd mu-front && npm install -D happy-dom && npm test`
Expected: FAIL (módulo `news-markdown.ts` no existe).

- [ ] **Step 3: Implement** según Interfaces. En `sanitize-html`, usar `exclusiveFilter` para descartar `img` cuyo `src` no pase `isNewsImageSrc`, y `allowedSchemesAppliedToAttributes` que no bloquee rutas relativas (`allowProtocolRelative: false`).

- [ ] **Step 4: Run to verify they pass**

Run: `cd mu-front && npm test && npm run build:site`
Expected: PASS y build sin errores.

- [ ] **Step 5: Commit** (`feat(news): permitir imagenes propias en el contenido`)

---

### Task 4: Web — servir `/news-images/*` y permitir la subida en el proxy del admin

**Files:**
- Create: `mu-front/src/pages/news-images/[file].ts`
- Modify: `mu-front/src/pages/api/admin/[...path].ts` (agregar `/^news\/images$/` a `POST`)
- Test: `mu-front/test/news-images-route.test.ts`

**Interfaces:**
- Consumes: `NEWS_IMAGE_NAME` (Task 3); `GET /api/v2/news/images/:file` (Task 2); `apiKey`, `apiUrl` de `src/pages/api/config/config`.
- Produces: `GET /news-images/:file` → 200 con los bytes, `Content-Type` de la API y `Cache-Control: public, max-age=31536000, immutable`; 404 sin llamar a la API si el nombre es inválido; 404 si la API responde 404; 502 si la API no responde (timeout 8000 ms), sin caché.
- La lógica va en `handleNewsImage(file: string, fetchFn: typeof fetch): Promise<Response>` exportada del mismo archivo, para testearla sin Astro.

- [ ] **Step 1: Write the failing tests** con un `fetchFn` falso:

```ts
test('nombre inválido: 404 y no llama a la API', ...);
test('ok: copia Content-Type y pone caché inmutable', ...);
test('API 404: responde 404', ...);
test('API caída: 502 con Cache-Control no-store', ...);
```

- [ ] **Step 2: Run to verify they fail** — `cd mu-front && npm test` → FAIL.
- [ ] **Step 3: Implement** `handleNewsImage` y el `GET` de Astro (`prerender = false`, `runtime = 'nodejs'`, como el proxy del admin).
- [ ] **Step 4: Run to verify they pass** — `npm test && npm run build:site` → PASS.
- [ ] **Step 5: Commit** (`feat(news): servir imagenes de noticias con cache`)

---

### Task 5: Web — preparar y subir imágenes desde el navegador

**Files:**
- Create: `mu-front/src/lib/client/news-image-upload.ts`
- Test: `mu-front/test/news-image-upload.test.ts`

**Interfaces:**
- Produces:
  - `type ResizePlan = { action: 'keep' } | { action: 'resize'; width: number; height: number; type: 'image/jpeg' | 'image/webp' } | { action: 'reject'; message: string }`
  - `planImage(info: { type: string; size: number; width: number; height: number; hasAlpha: boolean }): ResizePlan` (función pura).
  - `prepareImage(file: File): Promise<{ name: string; type: string; data: string }>` — lee dimensiones, aplica `planImage`, achica con `<canvas>` (`toBlob`, calidad 0.85) y devuelve base64 sin prefijo `data:`; lanza `Error(message)` en `reject`.
  - `uploadNewsImage(file: File): Promise<string>` — `prepareImage` + `POST /api/admin/news/images` (mismo formato y manejo de errores que `api()` de `admin.astro`); devuelve la `url`.

- [ ] **Step 1: Write the failing tests** para `planImage`:

```ts
test('PNG chico: keep', () => assert.deepEqual(planImage({ type: 'image/png', size: 500_000, width: 800, height: 600, hasAlpha: false }), { action: 'keep' }));
test('JPG ancho: resize a 1600 manteniendo proporción', () =>
  assert.deepEqual(planImage({ type: 'image/jpeg', size: 900_000, width: 3200, height: 1800, hasAlpha: false }),
    { action: 'resize', width: 1600, height: 900, type: 'image/jpeg' }));
test('PNG pesado con transparencia: resize a WEBP', ...);       // type 'image/webp'
test('PNG de 3 MB y 1200 px: resize sin agrandar (1200 de ancho)', ...);
test('GIF de 3 MB: reject "El GIF pesa más de 2 MB"', ...);
test('GIF chico: keep', ...);
test('HEIC: reject "Solo se aceptan imágenes PNG, JPG, GIF o WEBP"', ...);
```

- [ ] **Step 2: Run to verify they fail** — `cd mu-front && npm test` → FAIL.
- [ ] **Step 3: Implement** según Interfaces. `hasAlpha`: solo para PNG/WEBP, revisando el canal alfa del canvas dibujado.
- [ ] **Step 4: Run to verify they pass** — `npm test` → PASS.
- [ ] **Step 5: Commit** (`feat(news): preparar y subir imagenes desde el admin`)

---

### Task 6: Web — editor Tiptap con barra y Markdown de ida y vuelta

**Files:**
- Modify: `mu-front/package.json` (dependencias `@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-image`, `@tiptap/extension-table`, `@tiptap/extension-table-row`, `@tiptap/extension-table-header`, `@tiptap/extension-table-cell`, `tiptap-markdown`)
- Create: `mu-front/src/lib/client/news-editor.ts`
- Create: `mu-front/test/fixtures/news-*.md` (al menos 3: todos los formatos; tabla + H4 + listas anidadas; saltos de línea simples y párrafos)
- Test: `mu-front/test/news-editor.test.ts` (con `happy-dom` registrado globalmente)

**Interfaces:**
- Consumes: `isNewsImageSrc` (Task 3); `uploadNewsImage` (Task 5).
- Produces:
  - `type NewsEditor = { setMarkdown(md: string): void; getMarkdown(): string; focus(): void; destroy(): void; pendingUploads(): number }`
  - `createNewsEditor(opts: { element: HTMLElement; toolbar: HTMLElement; textarea: HTMLTextAreaElement; onError(message: string): void; onUploadsChange(pending: number): void; upload?: (file: File) => Promise<string> }): NewsEditor`
  - `setMarkdown` reemplaza el contenido y limpia el historial de Deshacer.
  - En cada cambio escribe `getMarkdown()` en `opts.textarea.value`.
  - Barra: el módulo crea los botones dentro de `toolbar`, en este orden: Negrita, Cursiva, Tachado, H2, H3, Lista, Lista numerada, Cita, Link, Imagen, Separador, Deshacer, Rehacer, y a la derecha "Ver Markdown". Cada botón tiene `aria-label` y `aria-pressed` según el formato activo.
  - Link: `prompt('URL del link')`, acepta solo `http(s)://` o `mailto:`; si no, `onError('El link tiene que empezar con http://, https:// o mailto:')`.
  - Imagen: botón con `<input type="file" accept="image/png,image/jpeg,image/gif,image/webp">`, más pegar y arrastrar; cada archivo pasa por `opts.upload ?? uploadNewsImage` y se inserta al terminar; errores a `onError`. Mientras haya subidas en curso, la barra muestra al final el texto "Subiendo imagen…" (`aria-live="polite"`).
  - Pegar HTML con `<img>` cuyo `src` no pase `isNewsImageSrc`: esas imágenes se descartan.
  - "Ver Markdown": oculta el editor y muestra el textarea; al volver, `setMarkdown(textarea.value)`.
  - Configuración de `tiptap-markdown`: `html: false`, `breaks: true`, `tightLists: true`, `bulletListMarker: '-'`, `linkify: false`; encabezados niveles 2 a 4.

- [ ] **Step 1: Write the failing tests**

```ts
for (const fixture of fixtures) {
  test(`ida y vuelta sin cambios visibles: ${fixture.name}`, () => {
    const editor = createTestEditor();        // createNewsEditor sobre elementos de happy-dom
    editor.setMarkdown(fixture.md);
    assert.equal(renderNewsMarkdown(editor.getMarkdown()), renderNewsMarkdown(fixture.md));
  });
}
test('pegar HTML con imagen externa no la inserta', ...);       // dispara paste con text/html
test('setMarkdown limpia Deshacer', ...);                        // tras setMarkdown, undo() no recupera el texto anterior
test('cambios llegan al textarea', ...);
test('imagen subida queda como ![](/news-images/...)', ...);     // upload falso que resuelve una url válida
```

- [ ] **Step 2: Run to verify they fail** — `cd mu-front && npm install && npm test` → FAIL.
- [ ] **Step 3: Implement** `news-editor.ts` según Interfaces.
- [ ] **Step 4: Run to verify they pass** — `npm test` → PASS. Si alguna fixture no da igual, ajustar la configuración de `tiptap-markdown` (no las fixtures) y anotar el cambio en el commit.
- [ ] **Step 5: Commit** (`feat(news): editor visual con markdown de ida y vuelta`)

---

### Task 7: Web — integrar el editor y la subida de portada en el admin

**Files:**
- Create: `mu-front/src/styles/news-content.css` (mover las reglas de contenido de `src/pages/news/[id].astro:57-66` y sumar `img { max-width: 100%; height: auto; border-radius: 6px; }`)
- Modify: `mu-front/src/pages/news/[id].astro` (importar `news-content.css`; quitar las reglas movidas)
- Modify: `mu-front/src/pages/admin.astro:514-519` (markup), script de noticias (`openNewsForm`, `closeNewsForm`, submit), estilos `.news-form`

**Interfaces:**
- Consumes: `createNewsEditor` (Task 6); `uploadNewsImage` (Task 5).
- Produces (markup en el formulario):
  - Contenido: `<div class="news-editor"><div id="newsToolbar" role="toolbar" aria-label="Formato"></div><div id="newsEditor" class="news-content"></div><textarea name="content" hidden ...></textarea></div>`; se quita la línea de ayuda de Markdown.
  - Portada: botón `#newsImageUpload` "Subir imagen" junto al campo `imageUrl` (input file oculto) y `<img id="newsImagePreview" hidden>` debajo, que se actualiza al subir o al escribir una URL.

- [ ] **Step 1: Implement** el markup y los estilos (`.news-editor` con el mismo borde y fondo que los textarea del formulario; barra con `.adm-small`; `.is-active` para `aria-pressed="true"`).
- [ ] **Step 2: Implement** en el script: crear el editor una vez (al primer `openNewsForm`), `setMarkdown(news?.content ?? '')` en cada apertura; `onError` escribe en `#newsFormError`; `onUploadsChange` deshabilita `#newsSave` mientras `pending > 0`; subida de portada con `uploadNewsImage` que completa `imageUrl` y la vista previa; `closeNewsForm` vuelve a "editor visible".
- [ ] **Step 3: Verify build** — `cd mu-front && npm test && npm run build:site` → PASS.
- [ ] **Step 4: Verify manually** con `npm run dev` y la API local:
  - Crear una noticia con todos los botones, una imagen subida y una pegada; guardar; abrir `/news/<id>` y comparar con el editor.
  - Abrir una noticia vieja, guardar sin tocar, y comprobar que el contenido guardado no cambió (comparar en "Ver Markdown" antes y después).
  - Subir una imagen y apretar Guardar mientras sube: el botón está deshabilitado.
  - Editar la noticia A, cerrar, abrir la B: se ve B y Deshacer no trae A.
  - Subir portada: el campo se completa y se ve la vista previa.
- [ ] **Step 5: Commit** (`feat(admin): editor visual y subida de imagenes en noticias`)

---

### Task 8: Web — miniaturas en el inicio

**Files:**
- Modify: `mu-front/src/components/NewsList.astro`
- Modify: `mu-front/src/pages/index.astro:31`

**Interfaces:**
- Produces: prop `thumb?: 'large' | 'small'` en `NewsList` (default `'large'`, el de hoy). `'small'`: miniatura de 96×64 px, también al costado en celular (no pasa a columna). Se elimina `showImages`.

- [ ] **Step 1: Implement** la prop y en el inicio `<NewsList items={latestNews} thumb="small" />`.
- [ ] **Step 2: Verify** — `npm run build:site` → PASS; con `npm run dev`, el inicio muestra miniaturas de 96×64 en escritorio y en un ancho de 400 px, y las noticias sin imagen se ven como antes.
- [ ] **Step 3: Commit** (`feat(home): miniaturas de noticias en el inicio`)
