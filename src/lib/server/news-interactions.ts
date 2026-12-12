import { apiKey, apiUrl } from '../../pages/api/config/config';
import type { NewsInteractions } from '../news-interactions';

/** Igual que las noticias: si la API no responde a tiempo, la página se muestra sin interacciones. */
const TIMEOUT_MS = 4000;

/** Estado público (sin sesión). Lo de la cuenta lo pide el navegador por el BFF. */
export async function fetchPublicInteractions(id: number, commentsPage = 1): Promise<NewsInteractions | null> {
  try {
    const response = await fetch(`${apiUrl}/api/v2/news/${id}/interactions?commentsPage=${commentsPage}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return (await response.json()) as NewsInteractions;
  } catch (error) {
    console.error(`Noticias: no se pudieron leer las interacciones de ${id}`, error);
    return null;
  }
}
