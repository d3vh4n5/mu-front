import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from './config/config';

export const prerender = false;
export const runtime = 'nodejs';

/** Hora del servidor del juego y su desfase con UTC (GET /health/time). */
export const GET: APIRoute = async () => {
  try {
    const response = await fetch(`${apiUrl}/api/v2/health/time`, {
      cache: 'no-store',
      headers: { 'x-api-key': apiKey },
    });
    const text = await response.text();
    return new Response(text || '{}', {
      status: response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(JSON.stringify({ message: 'No se pudo conectar con la API' }), { status: 502 });
  }
};
