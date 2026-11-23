import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from './config/config';
import { publicForwardHeaders } from '../../lib/server/forward';

export const prerender = false;
export const runtime = 'nodejs';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  try {
    // El token del captcha va por header: la API rechaza campos que no conoce
    const { captchaToken, ...body } = (await request.json()) ?? {};

    // Reenvío al API real
    const response = await fetch(`${apiUrl}/api/v2/auth/register`, {
      method: 'POST',
      headers: publicForwardHeaders(apiKey, clientAddress, captchaToken),
      body: JSON.stringify(body),
    });

    const result = await response.json();

    return new Response(JSON.stringify(result), {
      status: response.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.log(err)
    return new Response(JSON.stringify({ error: 'No se pudo conectar con la API' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
