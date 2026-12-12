import type { APIRoute } from 'astro';
import { json } from '../../../lib/server/session';
import { fetchPublicInteractions } from '../../../lib/server/news-interactions';

export const prerender = false;
export const runtime = 'nodejs';

/** Estado público de una noticia (para paginar comentarios sin sesión). */
export const GET: APIRoute = async ({ params, url }) => {
  const id = Number.parseInt(params.id ?? '', 10);
  const page = Number.parseInt(url.searchParams.get('commentsPage') ?? '1', 10);
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(page) || page < 1 || page > 1000) {
    return json({ message: 'Noticia no encontrada' }, 404);
  }
  const state = await fetchPublicInteractions(id, page);
  return state ? json(state) : json({ message: 'Noticia no encontrada' }, 404);
};
