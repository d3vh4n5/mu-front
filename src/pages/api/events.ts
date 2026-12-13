import type { APIRoute } from 'astro';
import { apiUrl } from './config/config';

export const prerender = false;
export const runtime = 'nodejs';

/**
 * Próximos eventos del servidor (GET /launcher/status de la API, pública).
 * Los horarios salen de Data/Event/*.dat del GameServer. Responde solo
 * { serverTime, events }: lo que necesitan los banners.
 */
export const GET: APIRoute = async () => {
  try {
    const response = await fetch(`${apiUrl}/api/v2/launcher/status`, { cache: 'no-store' });
    if (!response.ok) {
      return new Response(JSON.stringify({ message: 'La API no respondió' }), { status: 502 });
    }
    const { serverTime, events } = (await response.json()) as { serverTime?: unknown; events?: unknown };
    return new Response(JSON.stringify({ serverTime, events: Array.isArray(events) ? events : [] }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(JSON.stringify({ message: 'No se pudo conectar con la API' }), { status: 502 });
  }
};
