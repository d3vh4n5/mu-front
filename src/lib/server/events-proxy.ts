import { publicForwardHeaders } from './forward.ts';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/**
 * Próximos eventos del servidor (GET /launcher/status de la API).
 * Manda la api key y la IP del jugador: sin ellas la API limita por la IP de
 * Vercel, compartida por todos los visitantes. Responde solo { serverTime, events }.
 */
export async function handleEvents(
  apiUrl: string,
  apiKey: string,
  clientAddress: string | undefined,
  doFetch: Fetch = fetch,
): Promise<Response> {
  try {
    const response = await doFetch(`${apiUrl}/api/v2/launcher/status`, {
      cache: 'no-store',
      headers: publicForwardHeaders(apiKey, clientAddress, undefined),
    });
    if (!response.ok) return json({ message: 'La API no respondió' }, 502);
    const { serverTime, events } = (await response.json()) as { serverTime?: unknown; events?: unknown };
    return json({ serverTime, events: Array.isArray(events) ? events : [] });
  } catch {
    return json({ message: 'No se pudo conectar con la API' }, 502);
  }
}
