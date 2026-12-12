import { NEWS_IMAGE_NAME } from '../news.ts';

const TIMEOUT_MS = 8000;

/**
 * Imagen de noticia para /news-images/<archivo>: se pide a la API (con API key)
 * y se devuelve con caché inmutable para que Vercel la guarde y no vuelva a
 * pedirla (el nombre es un uuid, su contenido nunca cambia).
 */
export async function handleNewsImage(
  file: string,
  fetchFn: typeof fetch,
  api: { url: string; key: string } = { url: '', key: '' },
): Promise<Response> {
  if (!NEWS_IMAGE_NAME.test(file)) return new Response('Not found', { status: 404 });
  try {
    const response = await fetchFn(`${api.url}/api/v2/news/images/${file}`, {
      headers: { 'x-api-key': api.key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return new Response('Not found', { status: 404 });
    if (!response.ok) throw new Error(`API respondió ${response.status}`);
    return new Response(await response.arrayBuffer(), {
      status: 200,
      headers: {
        'Content-Type': response.headers.get('Content-Type') ?? 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        // Cache-Control solo lo guarda el navegador: la CDN de Vercel necesita este
        'CDN-Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error(`Imagen de noticia ${file}: no se pudo leer`, error);
    return new Response('Bad gateway', { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
