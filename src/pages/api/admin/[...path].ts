import type { APIRoute } from 'astro';
import { encodePath, json, proxyAuthenticated } from '../../../lib/server/session';

export const prerender = false;
export const runtime = 'nodejs';

// Solo estas rutas se reenvían a la API (/api/v2/admin/...).
// La autorización real (rol admin verificado en la base) la hace la API.
const ALLOWED: Record<string, RegExp[]> = {
  GET: [
    /^search$/, /^online$/, /^audit$/, /^updates$/, /^vips$/, /^accounts\/[^/]{1,10}$/, /^characters\/[^/]{1,10}$/,
    /^characters\/[^/]{1,10}\/items$/,
    /^news$/, /^news\/\d{1,9}$/, /^news\/\d{1,9}\/poll$/, /^benefits$/, /^payments$/, /^payments\/[0-9a-fA-F-]{36}$/, /^stats$/, /^stats\/online$/, /^stats\/web$/,
    /^tickets$/, /^tickets\/summary$/, /^tickets\/\d{1,9}$/, /^tickets\/\d{1,9}\/attachments\/\d{1,9}$/,
    /^notices$/,
    /^play-access$/,
    /^me$/, /^team$/, /^refunds$/, /^refunds\/[0-9a-fA-F-]{36}$/,
  ],
  POST: [
    /^roles$/, /^team$/, /^refunds\/[0-9a-fA-F-]{36}$/,
    /^accounts\/[^/]{1,10}\/(ban|unban|vip|verify-email)$/,
    /^characters\/[^/]{1,10}\/(ban|unban|gm|ungm|edit)$/,
    /^news$/, /^news\/images$/,
    /^news\/\d{1,9}\/poll\/(close|votes\/\d{1,9}\/(annul|restore))$/,
    /^promotions$/,
    /^promotions\/\d{1,9}\/cancel$/,
    /^payments\/[0-9a-fA-F-]{36}\/(recheck|deliver|revoke|resend-mail)$/,
    /^tickets\/\d{1,9}\/(reply|reopen)$/,
    /^notices$/,
    /^play-access\/accounts$/,
  ],
  PUT: [/^roles\/\d{1,9}$/, /^news\/\d{1,9}$/, /^benefits\/default$/, /^promotions\/\d{1,9}$/, /^play-access\/mode$/],
  DELETE: [/^roles\/\d{1,9}$/, /^team\/[^/]{1,10}$/, /^news\/\d{1,9}$/, /^promotions\/\d{1,9}$/, /^play-access\/accounts\/[^/]{1,10}$/, /^notices\/\d{1,9}$/],
};

const forward: APIRoute = async ({ params, request, cookies, clientAddress }) => {
  const path = params.path ?? '';
  const method = request.method.toUpperCase();

  if (!ALLOWED[method]?.some((pattern) => pattern.test(path))) {
    return json({ message: 'Ruta no permitida' }, 404);
  }

  const search = method === 'GET' ? new URL(request.url).search : '';

  return proxyAuthenticated({
    path: `/admin/${encodePath(path)}${search}`,
    method,
    request,
    cookies,
    clientAddress,
  });
};

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const DELETE = forward;
