/**
 * Destino después de ingresar (`/login?next=...`). Sirve en servidor y navegador.
 * Solo rutas del propio sitio: cualquier otra cosa, o volver al login, va a Mi cuenta.
 */
const DEFAULT_NEXT = '/account';

export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return DEFAULT_NEXT;
  // El navegador borra tabs y saltos de línea antes de resolver: "/\t/evil.com" sería "//evil.com"
  if (/[\x00-\x1f\x7f]/.test(raw)) return DEFAULT_NEXT;
  const path = raw.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (path === '/login') return DEFAULT_NEXT;
  return raw;
}

/** Link a la página de login que vuelve a `next` al terminar. */
export function loginHref(next?: string): string {
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login';
}
