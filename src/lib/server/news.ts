import { apiKey, apiUrl } from '../../pages/api/config/config';
import type { NewsPage, PublicNews } from '../news';
export { renderNewsMarkdown } from './news-markdown.ts';

/** Si la API no responde a tiempo, la página se muestra igual (sin noticias). */
const TIMEOUT_MS = 4000;

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiUrl}/api/v2${path}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch (error) {
    console.error(`Noticias: no se pudo leer ${path}`, error);
    return null;
  }
}

/** null = la API no respondió (distinto de "no hay noticias"). */
export function fetchNewsPage(page = 1, limit = 10) {
  return getJson<NewsPage>(`/news?page=${page}&limit=${limit}`);
}

export function fetchNews(id: number) {
  return getJson<PublicNews>(`/news/${id}`);
}
