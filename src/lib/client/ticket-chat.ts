/**
 * Conversación de un ticket como chat (Mi cuenta y panel admin) y adjuntos.
 *
 * Los adjuntos viajan en base64 dentro del JSON, a través del proxy de Astro
 * en Vercel (corta requests de más de 4,5 MB). Por eso hay límites chicos y
 * las fotos grandes se achican en el navegador antes de mandarlas.
 * Los estilos están en assets/styles/ticket-chat.css (globales: este HTML se
 * arma con innerHTML y no recibe los estilos con scope de Astro).
 */

export type ChatAttachment = { id: number; name: string; type: string; size: number };
export type ChatMessage = {
  author: 'player' | 'staff';
  authorName: string | null;
  body: string;
  attachments: ChatAttachment[];
  createdAt: string;
};
export type OutgoingFile = { name: string; type: string; data: string };

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 2.5 * 1024 * 1024;
export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain';
const ALLOWED = new Set(ACCEPT.split(','));
/** Fotos más grandes que esto (peso o lado) se re-codifican como JPEG. */
const SHRINK_OVER_BYTES = 900 * 1024;
const MAX_SIDE = 1920;

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

// Las fechas son hora del servidor serializada como UTC: se muestran en UTC
const dayKey = (iso: string) => iso.slice(0, 10);
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });

const fileIcon = (type: string) => (type === 'application/pdf' ? 'PDF' : type === 'text/plain' ? 'TXT' : 'ARCH');

function renderAttachments(files: ChatAttachment[], fileUrl: (id: number) => string): string {
  if (!files.length) return '';
  const images = files.filter((f) => f.type.startsWith('image/'));
  const others = files.filter((f) => !f.type.startsWith('image/'));
  return `
    ${images.length ? `<div class="tchat-images">${images
      .map((f) => `
        <a href="${esc(fileUrl(f.id))}" target="_blank" rel="noopener" class="tchat-image" title="${esc(f.name)} (${formatSize(f.size)})">
          <img src="${esc(fileUrl(f.id))}" alt="${esc(f.name)}" loading="lazy">
        </a>`)
      .join('')}</div>` : ''}
    ${others.length ? `<div class="tchat-docs">${others
      .map((f) => `
        <a href="${esc(fileUrl(f.id))}" target="_blank" rel="noopener" class="tchat-doc" download="${esc(f.name)}">
          <span class="tchat-doc-icon">${fileIcon(f.type)}</span>
          <span class="tchat-doc-name">${esc(f.name)}</span>
          <span class="tchat-doc-size">${formatSize(f.size)}</span>
        </a>`)
      .join('')}</div>` : ''}`;
}

/**
 * Burbujas tipo chat. viewer decide de qué lado va cada uno: lo propio a la
 * derecha. Separadores por día y nombre solo cuando cambia quién escribe.
 */
export function renderChat(
  messages: ChatMessage[],
  opts: {
    viewer: 'player' | 'staff';
    fileUrl: (id: number) => string;
    /** Nombre a mostrar sobre un grupo de mensajes. */
    label: (m: ChatMessage) => string;
    /** Fecha completa para el tooltip (ej. formatServerDate). */
    fullDate?: (iso: string) => string;
  },
): string {
  let lastDay = '';
  let lastAuthor = '';
  const parts = messages.map((m) => {
    const out: string[] = [];
    const day = dayKey(m.createdAt);
    if (day !== lastDay) {
      out.push(`<div class="tchat-day"><span>${esc(dayLabel(m.createdAt))}</span></div>`);
      lastDay = day;
      lastAuthor = '';
    }
    const mine = m.author === opts.viewer;
    const groupKey = `${m.author}:${m.authorName ?? ''}`;
    const showName = groupKey !== lastAuthor;
    lastAuthor = groupKey;
    out.push(`
      <div class="tchat-row ${mine ? 'is-mine' : 'is-other'} from-${m.author}${showName ? ' new-group' : ''}">
        <div class="tchat-bubble">
          ${showName ? `<span class="tchat-name">${esc(opts.label(m))}</span>` : ''}
          ${m.body ? `<p class="tchat-text">${esc(m.body)}</p>` : ''}
          ${renderAttachments(m.attachments ?? [], opts.fileUrl)}
          <span class="tchat-time" title="${esc(opts.fullDate?.(m.createdAt) ?? '')}">${esc(timeLabel(m.createdAt))}</span>
        </div>
      </div>`);
    return out.join('');
  });
  return `<div class="tchat-log" data-tchat-log>${parts.join('')}</div>`;
}

/** Deja cada conversación mostrando el último mensaje. */
export function scrollChatsToBottom(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-tchat-log]').forEach((log) => {
    log.scrollTop = log.scrollHeight;
  });
}

// ------------------------------------------------------------- adjuntos

type Pending = { file: File; name: string; type: string; size: number; blob: Blob };
const pending = new WeakMap<HTMLFormElement, Pending[]>();

/** Botón "Adjuntar" + lista de archivos elegidos. Va dentro del <form>. */
export function fileControls(idPrefix: string): string {
  return `
    <div class="tchat-files" data-tchat-files></div>
    <label class="tchat-attach" for="${esc(idPrefix)}-files" title="Imágenes, PDF o TXT. Hasta ${MAX_FILES} archivos de 2 MB.">
      <span aria-hidden="true">📎</span> Adjuntar
      <input id="${esc(idPrefix)}-files" type="file" multiple accept="${ACCEPT}" data-tchat-input hidden>
    </label>`;
}

function renderPending(form: HTMLFormElement) {
  const box = form.querySelector<HTMLElement>('[data-tchat-files]');
  if (!box) return;
  const list = pending.get(form) ?? [];
  box.innerHTML = list
    .map((p, i) => `
      <span class="tchat-chip">
        <span class="tchat-chip-name">${esc(p.name)}</span>
        <span class="tchat-chip-size">${formatSize(p.size)}</span>
        <button type="button" class="tchat-chip-remove" data-tchat-remove="${i}" aria-label="Quitar ${esc(p.name)}">×</button>
      </span>`)
    .join('');
}

/** Achica fotos pesadas o enormes (JPEG, lado máximo 1920 px). GIF queda igual. */
async function shrinkImage(file: File): Promise<{ blob: Blob; type: string; name: string }> {
  const keep = { blob: file as Blob, type: file.type, name: file.name };
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return keep;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return keep;
  }
  const big = Math.max(bitmap.width, bitmap.height) > MAX_SIDE;
  if (!big && file.size <= SHRINK_OVER_BYTES) {
    bitmap.close();
    return keep;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return keep;
  ctx.fillStyle = '#fff'; // PNG con transparencia -> fondo blanco en JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob || blob.size >= file.size) return keep;
  return { blob, type: 'image/jpeg', name: file.name.replace(/\.[^.]*$/, '') + '.jpg' };
}

async function addFiles(form: HTMLFormElement, files: FileList, onError: (text: string) => void) {
  const list = pending.get(form) ?? [];
  for (const file of Array.from(files)) {
    if (list.length >= MAX_FILES) {
      onError(`Podés adjuntar hasta ${MAX_FILES} archivos por mensaje.`);
      break;
    }
    if (!ALLOWED.has(file.type)) {
      onError(`"${file.name}": solo imágenes (PNG, JPG, WEBP, GIF), PDF o TXT.`);
      continue;
    }
    const ready = await shrinkImage(file);
    if (ready.blob.size > MAX_FILE_BYTES) {
      onError(`"${file.name}" pesa ${formatSize(ready.blob.size)}: el máximo es 2 MB.`);
      continue;
    }
    const total = list.reduce((sum, p) => sum + p.size, 0) + ready.blob.size;
    if (total > MAX_TOTAL_BYTES) {
      onError('Los adjuntos de un mensaje no pueden sumar más de 2,5 MB.');
      continue;
    }
    list.push({ file, name: ready.name, type: ready.type, size: ready.blob.size, blob: ready.blob });
  }
  pending.set(form, list);
  renderPending(form);
}

/**
 * Engancha (una vez, por delegación) los controles de adjuntos de todos los
 * formularios dentro de root. onError recibe el form y el texto a mostrar.
 */
export function wireFileControls(root: HTMLElement, onError: (form: HTMLFormElement, text: string) => void) {
  root.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (!input.matches?.('[data-tchat-input]') || !input.files?.length) return;
    const form = input.closest('form');
    if (!form) return;
    const files = input.files;
    addFiles(form, files, (text) => onError(form, text)).finally(() => (input.value = ''));
  });
  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tchat-remove]');
    const form = button?.closest('form');
    if (!button || !form) return;
    const list = pending.get(form) ?? [];
    list.splice(Number(button.dataset.tchatRemove), 1);
    renderPending(form);
  });
  // Ctrl/Cmd + Enter envía
  root.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || target.tagName !== 'TEXTAREA') return;
    const form = target.closest('form');
    if (form) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}

export function hasFiles(form: HTMLFormElement): boolean {
  return (pending.get(form)?.length ?? 0) > 0;
}

export function clearFiles(form: HTMLFormElement) {
  pending.delete(form);
  renderPending(form);
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(blob);
  });
}

/** Archivos elegidos, listos para el body de la API. */
export async function takeFiles(form: HTMLFormElement): Promise<OutgoingFile[]> {
  const list = pending.get(form) ?? [];
  return Promise.all(list.map(async (p) => ({ name: p.name, type: p.type, data: await toBase64(p.blob) })));
}
