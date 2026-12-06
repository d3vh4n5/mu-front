import type { APIRoute } from 'astro';
import { encodePath, json, proxyAuthenticated } from '../../../lib/server/session';

export const prerender = false;
export const runtime = 'nodejs';

// Solo estas rutas se reenvían a la API (/api/v2/account/...)
const ALLOWED: Record<string, RegExp[]> = {
  GET: [/^$/, /^profile$/, /^tickets$/, /^tickets\/TCK-[A-Z0-9]{8}\/attachments\/\d{1,9}$/, /^payments$/, /^payments\/[0-9a-fA-F-]{36}$/],
  PATCH: [/^profile$/],
  POST: [/^characters\/[^/]{1,10}\/(reset|add-points|pk-clear|unstuck)$/, /^payments\/checkout$/, /^password$/, /^email\/verify$/, /^tickets$/, /^tickets\/TCK-[A-Z0-9]{8}\/reply$/],
};

const forward: APIRoute = async ({ params, request, cookies, clientAddress }) => {
  const path = params.path ?? '';
  const method = request.method.toUpperCase();

  if (!ALLOWED[method]?.some((pattern) => pattern.test(path))) {
    return json({ message: 'Ruta no permitida' }, 404);
  }

  // Solo la lista de pagos acepta query (paginación)
  const search = method === 'GET' && path === 'payments' ? new URL(request.url).search : '';

  return proxyAuthenticated({
    path: `/account${path ? `/${encodePath(path)}` : ''}${search}`,
    method,
    request,
    cookies,
    clientAddress,
  });
};

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
