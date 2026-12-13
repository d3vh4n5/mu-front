import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from './config/config';
import { handleEvents } from '../../lib/server/events-proxy';

export const prerender = false;
export const runtime = 'nodejs';

/** Próximos eventos del servidor: los horarios salen de Data/Event/*.dat del GameServer. */
export const GET: APIRoute = ({ clientAddress }) => handleEvents(apiUrl, apiKey, clientAddress);
