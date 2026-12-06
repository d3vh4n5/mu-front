import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from './config/config';
import { publicForwardHeaders } from '../../lib/server/forward';
import { SESSION_COOKIE } from '../../lib/server/session';

export const prerender = false;
export const runtime = 'nodejs';

/** Campos que manda el script del sitio (src/lib/client/analytics.ts). */
const FIELDS = ['type', 'path', 'label', 'target', 'area', 'referrer', 'source', 'session', 'entry', 'durationMs', 'scroll', 'width'] as const;

const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/**
 * Eventos de medición del sitio. Agrega lo que el navegador no manda
 * (User-Agent, país de Vercel, si hay sesión) y los reenvía a la API.
 * Siempre responde 204: la medición nunca debe romper la página.
 */
export const POST: APIRoute = async ({ request, clientAddress, cookies }) => {
  try {
    const text = await request.text();
    if (!text || text.length > 4096) return done();
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') return done();

    const event: Record<string, unknown> = {};
    for (const field of FIELDS) {
      if (raw[field] !== undefined && raw[field] !== null && raw[field] !== '') event[field] = raw[field];
    }
    const userAgent = request.headers.get('user-agent');
    if (userAgent) event.userAgent = userAgent.slice(0, 400);
    const country = request.headers.get('x-vercel-ip-country');
    if (country && /^[A-Z]{2}$/.test(country)) event.country = country;
    event.loggedIn = Boolean(cookies.get(SESSION_COOKIE)?.value);

    await fetch(`${apiUrl}/api/v2/analytics/event`, {
      method: 'POST',
      headers: publicForwardHeaders(apiKey, clientAddress, undefined),
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // JSON inválido o API caída: se pierde el evento y listo
  }
  return done();
};
