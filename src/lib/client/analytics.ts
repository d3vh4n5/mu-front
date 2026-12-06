/**
 * Medición anónima del sitio (se carga en el Layout).
 *
 * Manda a /api/e: la vista de cada página, los clicks en links y botones,
 * las descargas del cliente, los links a otros sitios y, al salir, el tiempo
 * que la página estuvo visible y cuánto se scrolleó.
 *
 * Sin cookies: la visita es un id al azar en sessionStorage (vive lo que la
 * pestaña). Nunca manda lo que se escribe en formularios ni la query de la URL
 * (puede traer tokens). /admin no se mide.
 *
 * Marcar elementos:
 *   data-track="Nombre"          nombre fijo para el click (en vez del texto)
 *   data-track="download:MEGA"   cuenta como descarga del cliente
 *   data-no-track                no medir clicks adentro de este elemento
 */

const ENDPOINT = '/api/e';
const SESSION_KEY = 'mc_visit';

type EventType = 'view' | 'click' | 'download' | 'outbound' | 'leave';
type Area = 'header' | 'nav' | 'footer' | 'main';
type Payload = {
  type: EventType;
  label?: string;
  target?: string;
  area?: Area;
  referrer?: string;
  source?: string;
  entry?: boolean;
  durationMs?: number;
  scroll?: number;
  width?: number;
};

const path = location.pathname.replace(/\/+$/, '') || '/';

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
}

/** Id de la visita y si esta página es la primera de la visita. */
function visit(): { id: string; entry: boolean } {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) return { id: saved, entry: false };
    const id = randomId();
    sessionStorage.setItem(SESSION_KEY, id);
    return { id, entry: true };
  } catch {
    return { id: randomId(), entry: true };
  }
}

const { id: session, entry } = visit();

function send(event: Payload) {
  const body = JSON.stringify({ ...event, path, session });
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
  } catch {
    /* sigue con fetch */
  }
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
}

/** Host del sitio de origen si viene de afuera. */
function externalReferrer(): string | undefined {
  try {
    if (!document.referrer) return undefined;
    const url = new URL(document.referrer);
    return url.origin === location.origin ? undefined : url.hostname;
  } catch {
    return undefined;
  }
}

/** Campaña: utm_source, o el sitio deducido de los ids de click de anuncios. */
function campaign(): string | undefined {
  const params = new URLSearchParams(location.search);
  const utm = params.get('utm_source') ?? params.get('ref') ?? params.get('source');
  if (utm) return utm.slice(0, 60);
  if (params.has('fbclid')) return 'facebook';
  if (params.has('gclid')) return 'google ads';
  if (params.has('ttclid')) return 'tiktok';
  return undefined;
}

function areaOf(el: Element): Area {
  if (el.closest('footer')) return 'footer';
  if (el.closest('header')) return 'header';
  if (el.closest('nav')) return 'nav';
  return 'main';
}

function textOf(el: Element): string {
  const label = el.getAttribute('aria-label') ?? el.getAttribute('title') ?? (el as HTMLElement).innerText ?? el.textContent ?? '';
  return label.replace(/\s+/g, ' ').trim().slice(0, 80) || el.tagName.toLowerCase();
}

function onClick(event: MouseEvent) {
  // Solo click principal y del medio (abrir en otra pestaña)
  if (event.button > 1) return;
  const el = (event.target as Element | null)?.closest?.('a[href], button, [data-track]');
  if (!el || el.closest('[data-no-track]')) return;

  const explicit = el.getAttribute('data-track') ?? undefined;
  const payload: Payload = { type: 'click', area: areaOf(el) };

  if (el instanceof HTMLAnchorElement) {
    let url: URL | null = null;
    try {
      url = new URL(el.href, location.href);
    } catch {
      /* href inválido */
    }
    if (url && /^https?:$/.test(url.protocol) && url.origin !== location.origin) {
      payload.type = 'outbound';
      payload.label = url.hostname.replace(/^www\./, '');
      payload.target = `${url.hostname}${url.pathname}`;
    } else if (url && /^https?:$/.test(url.protocol)) {
      payload.target = url.pathname;
    } else if (url) {
      // mailto:, tel:, etc. Nunca la dirección completa
      payload.type = 'outbound';
      payload.label = url.protocol.replace(':', '');
    }
  }

  if (explicit?.startsWith('download:')) {
    payload.type = 'download';
    payload.label = explicit.slice('download:'.length);
  } else if (payload.type === 'click') {
    payload.label = explicit ?? textOf(el);
  }

  send(payload);
}

// ---------------------------------------------------------------- tiempo y scroll
let visibleSince = document.visibilityState === 'visible' ? performance.now() : 0;
let visibleMs = 0;
let maxScroll = 0;
let left = false;

function trackScroll() {
  // Porcentaje de la página que llegó a verse (una página corta cuenta 100)
  const height = document.documentElement.scrollHeight;
  const pct = height <= 0 ? 100 : Math.round(((scrollY + innerHeight) / height) * 100);
  if (pct > maxScroll) maxScroll = Math.min(100, Math.max(0, pct));
}

function leave() {
  if (left) return;
  if (visibleSince) visibleMs += performance.now() - visibleSince;
  visibleSince = 0;
  left = true;
  send({ type: 'leave', durationMs: Math.round(Math.min(visibleMs, 24 * 3600_000)), scroll: maxScroll });
}

function init() {
  send({
    type: 'view',
    entry,
    referrer: entry ? externalReferrer() : undefined,
    source: entry ? campaign() : undefined,
    width: innerWidth,
  });

  document.addEventListener('click', onClick, { capture: true });
  document.addEventListener('auxclick', onClick, { capture: true });

  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { trackScroll(); ticking = false; });
  }, { passive: true });
  trackScroll();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      leave();
    } else if (!left && !visibleSince) {
      visibleSince = performance.now();
    }
  });
  addEventListener('pagehide', leave);
}

if (!path.startsWith('/admin')) init();
