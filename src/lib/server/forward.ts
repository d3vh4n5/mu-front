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
