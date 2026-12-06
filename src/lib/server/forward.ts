/**
 * Headers para las rutas públicas que reenvían a la API (login, registro,
 * olvidé mi contraseña):
 *  - x-client-ip: IP real del jugador, para que el rate limit de la API sea por
 *    persona y no por la IP de Vercel (sin este header la API no limita al BFF).
 *  - x-captcha-token: token de Turnstile, que valida la API.
 */
export function publicForwardHeaders(
  apiKey: string,
  clientAddress: string | undefined,
  captchaToken: unknown,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
  };
  if (clientAddress) headers['x-client-ip'] = clientAddress;
  if (typeof captchaToken === 'string' && captchaToken) {
    headers['x-captcha-token'] = captchaToken;
  }
  return headers;
}

/**
 * Reenvía un POST público (sin sesión) a la API. Saca `captchaToken` del body
 * y lo manda por header (la API rechaza campos que no conoce).
 */
export async function forwardPublicPost(
  apiPath: string,
  request: Request,
  clientAddress: string | undefined,
  apiUrl: string,
  apiKey: string,
): Promise<Response> {
  try {
    const { captchaToken, ...body } = ((await request.json()) ?? {}) as Record<string, unknown>;
    const response = await fetch(`${apiUrl}/api/v2${apiPath}`, {
      method: 'POST',
      headers: publicForwardHeaders(apiKey, clientAddress, captchaToken),
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return new Response(text || '{}', {
      status: response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error(error);
    return new Response(JSON.stringify({ message: 'No se pudo conectar con la API' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
