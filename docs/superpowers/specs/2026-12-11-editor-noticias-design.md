# Editor visual de noticias, imágenes subidas y miniaturas en el inicio

Fecha: 2026-12-11. Estado: diseño completo, a aprobar.
Repos que toca: `mu-front` (este) y `mu-api-backend`.

## Para qué

Escribir noticias en el admin hoy obliga a saber Markdown, no deja ver el resultado antes de publicar y las imágenes tienen que estar subidas en otro lado (se pega una URL). Se quiere:

1. Un editor visual (tipo Word) en el contenido de la noticia, con barra de formato: lo que se ve al escribir es lo que se publica.
2. Poder subir imágenes desde el admin, tanto dentro del texto como para la imagen de portada.
3. Que el inicio muestre la imagen de cada noticia en miniatura, como `/news`.

Quien lo usa: los admins del server, desde `/admin` → Noticias. Quien lo ve: los jugadores, en la web.

## Objetivos

- Editor visual Tiptap en el campo "Contenido" del formulario de noticias, con barra de botones.
- Subir imágenes (PNG, JPG, GIF, WEBP) desde el editor y desde el campo "Imagen" de portada; quedan guardadas en el servidor de la API.
- Las noticias se siguen guardando como Markdown. Las imágenes del texto se guardan como `![](/news-images/<archivo>)`.
- Las noticias existentes se abren en el editor sin perder formato.
- Botón "Ver Markdown" para editar el texto crudo.
- Miniatura en el inicio.

## Fuera de alcance

- Galería o administrador de imágenes subidas (ver, reutilizar, borrar).
- Borrar automáticamente imágenes que ya no usa ninguna noticia.
- Editar imágenes (recortar, girar) más allá de achicar las grandes al subir.
- Cambios al campo "Resumen" (sigue siendo texto simple).

## Sería un fracaso si

- Una noticia guardada desde el editor se ve distinta en la web de lo que se veía en el editor.
- Abrir y guardar una noticia vieja sin tocarla le cambia el formato.
- Alguien sin rol admin puede subir archivos, o se puede subir algo que no sea una imagen real.
- Las noticias pueden mostrar imágenes de sitios externos dentro del texto (rastreo de visitantes, contenido que cambia después de publicar).
- Cada visita a una noticia descarga la imagen desde el servidor de la API (tiene que salir de la caché de Vercel).
- La web pública carga la librería del editor.

## Restricciones encontradas

- La API no se usa directo desde el navegador: las rutas públicas (`GET /news`) y las descargas piden `x-api-key` (`ApiKeyGuard`). El front las llama del lado del servidor.
- El front reenvía al admin de la API solo rutas de una lista (`ALLOWED` en `src/pages/api/admin/[...path].ts`).
- Vercel corta pedidos de más de 4,5 MB; por eso los adjuntos de tickets viajan en base64 dentro del JSON con tope de 2 MB por archivo (`src/modules/tickets/attachments.ts` en la API). La API acepta JSON de hasta 5 MB.
- La API ya valida imágenes por sus primeros bytes y guarda archivos en `UPLOADS_DIR` (`ticket-files.ts`), sin servir esa carpeta como estática.
- `imageUrl` hoy solo acepta URLs `http(s)` absolutas (`news.dto.ts`).
- `renderNewsMarkdown` (`src/lib/server/news.ts`) hoy no permite `<img>`.

## Enfoques considerados

**Editor**
- **Tiptap + `tiptap-markdown` (elegido).** Editor visual sin diseño propio (la barra se arma con el estilo del admin), funciona con JS común dentro del `<script>` de `admin.astro`, convierte Markdown al abrir y al guardar. Riesgo: diferencias entre el Markdown que genera y lo que espera `marked`; se controla con pruebas.
- Milkdown: mejor fidelidad de Markdown, pero más complejo de configurar y estilizar.
- Toast UI Editor: trae todo, pero pesado, con diseño propio y poco mantenido.

**Dónde guardar las imágenes**
- **En el servidor de la API (elegido).** Reutiliza validación y guardado de los adjuntos de tickets; sin cuentas ni costos nuevos. En contra: ocupan disco del servidor y hay que incluirlas en los backups.
- Servicio externo (Vercel Blob, Cloudinary): CDN propio, pero cuenta, claves, posible costo y dependencia nueva.
- Imagen dentro del Markdown en base64: descartado, una foto supera el límite de 20.000 caracteres de la noticia.

## Diseño

### API (`mu-api-backend`)

**Subir:** `POST /api/v2/admin/news/images` en `NewsController` de admin (mismos guards: `ApiKeyGuard`, `JwtAuthGuard`, `AdminGuard`).
- Body: `{ name, type, data }` con `data` en base64, igual que un adjunto de ticket.
- Validación: reutilizar la de `attachments.ts`, restringida a `image/png`, `image/jpeg`, `image/gif`, `image/webp`; tipo comprobado por los primeros bytes; máximo 2 MB.
- Guardado: `UPLOADS_DIR/news/<uuid>.<ext>`, con la misma protección de rutas de `ticket-files.ts` (sin salir de la carpeta, sin pisar archivos).
- Respuesta: `{ url: "/news-images/<uuid>.<ext>" }`.
- Se registra en la auditoría del admin como `news.image.upload` (quién y qué archivo).

**Servir:** `GET /api/v2/news/images/:file` con `ApiKeyGuard` (como el resto de rutas públicas).
- `:file` tiene que ser exactamente `<uuid>.<png|jpg|gif|webp>`; cualquier otra cosa da 404.
- Devuelve el archivo con su `Content-Type` y `X-Content-Type-Options: nosniff`.

**Imagen de portada:** el DTO de `imageUrl` acepta, además de URLs `http(s)`, rutas `/news-images/<uuid>.<ext>`.

Sin tabla nueva en la base: el archivo en disco es la fuente de verdad.

### Web (`mu-front`)

**Servir imágenes públicas:** ruta nueva `src/pages/news-images/[file].ts`.
- Valida el nombre con el mismo formato que la API, pide el archivo a `GET /news/images/:file` con la clave de la API (como `fetchNews`) y lo devuelve.
- `Cache-Control: public, max-age=31536000, immutable` (el nombre es un uuid, nunca cambia de contenido), para que Vercel lo guarde en caché y no vuelva a pedirlo.

**Subir desde el admin:** agregar `POST news/images` a `ALLOWED` en `src/pages/api/admin/[...path].ts`.

**Mostrar en la noticia:** `renderNewsMarkdown` permite `<img>` con `src` y `alt`, pero solo si `src` empieza con `/news-images/`; cualquier otra imagen se quita. Estilo: `max-width: 100%`, alto automático, bordes redondeados como la imagen de portada.

**Editor (admin → Noticias → Contenido)**
- Dependencias, solo usadas en el script del admin: `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-image`, extensión de tablas de Tiptap, `tiptap-markdown`.
- El `<textarea name="content">` queda oculto y sigue siendo lo que se envía; el editor lo actualiza en cada cambio. La lógica actual de cargar y guardar `newsForm` casi no cambia.
- Formatos: párrafo, salto de línea, negrita, cursiva, tachado, H2, H3, listas con viñetas y numeradas, cita, código, separador, links, tablas e imágenes (los que permite `renderNewsMarkdown`).
- Barra: Negrita, Cursiva, Tachado, H2, H3, Lista, Lista numerada, Cita, Link, Imagen, Separador, Deshacer, Rehacer y, a la derecha, "Ver Markdown". Cada botón se marca si el formato está activo donde está el cursor.
- Link: pide la URL; solo acepta `http(s)://` o `mailto:`.
- Imagen: botón que abre el selector de archivos; también se puede pegar o arrastrar una imagen al editor. Mientras sube se ve un aviso "Subiendo imagen…"; si falla, el error aparece en el mensaje de error del formulario y no se inserta nada.
- "Ver Markdown": alterna entre el editor y el textarea visible; al volver, el editor relee el texto.
- El editor usa los mismos estilos de contenido que la página de la noticia, para que se vea igual.
- Saltos de línea: la web usa `breaks: true`. El editor tiene que producir Markdown que `marked` muestre igual que el editor.

**Imagen de portada:** junto al campo "Imagen" se agrega el botón "Subir imagen", que sube el archivo y completa el campo con la ruta devuelta. Debajo, una vista previa chica de la imagen elegida (subida o pegada como URL).

**Subida desde el navegador:** antes de enviar, si una imagen PNG, JPG o WEBP pesa más de 2 MB o mide más de 1600 px de ancho, se achica en el navegador a 1600 px de ancho y se convierte a JPG (o WEBP si tiene transparencia). Los GIF no se tocan (perderían la animación): si pesan más de 2 MB se rechazan con un mensaje claro.

**Inicio:** `NewsList` en `src/pages/index.astro` pasa a mostrar imágenes, con una miniatura más chica que en `/news` para que siga compacto. Las noticias sin imagen se ven como hoy.

**Vista previa al compartir:** la página de la noticia usa `imageUrl` como imagen para redes. Si es una ruta `/news-images/…`, se convierte en URL absoluta con el dominio del sitio.

## Decisiones mías (a revisar)

- Tablas: se soportan para no perder las de noticias existentes, pero sin botón para crearlas (se escriben desde "Ver Markdown").
- Sin botón de "código".
- Miniatura del inicio de unos 96×64 px, también al costado en celular.
- Dentro del texto solo se permiten imágenes subidas al servidor (no URLs externas). La portada sigue aceptando URLs externas, como hoy.
- Las imágenes subidas no se borran nunca automáticamente, aunque se borre la noticia.
- Las imágenes grandes se achican en el navegador antes de subir (1600 px de ancho).

## Para el despliegue

- La carpeta `UPLOADS_DIR/news` tiene que entrar en los backups del servidor, junto con los adjuntos de tickets.
- Hay que desplegar la API antes que el front: el front nuevo usa las rutas nuevas.

## Para quien lo construya

- Probar ida y vuelta Markdown → editor → Markdown con las noticias actuales y con un texto que use todos los formatos, comparando el HTML de `renderNewsMarkdown` antes y después.
- Elegir la configuración de `tiptap-markdown` (saltos de línea, viñetas) que mantenga esa equivalencia.
- Tests en la API para la subida (tipo falso, archivo grande, sin admin) y para el formato de nombre al servir.
- Tests de `renderNewsMarkdown` para imágenes propias permitidas y externas quitadas.
