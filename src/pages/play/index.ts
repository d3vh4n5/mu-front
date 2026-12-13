import type { APIRoute } from 'astro';
import { fetchPlayAccess } from '../../lib/server/session';
import { loginHref } from '../../lib/login-redirect';

export const prerender = false;
export const runtime = 'nodejs';

/**
 * Cliente 3D en el navegador. Quién entra lo elige un admin en /admin (pestaña Cliente 3D): solo admins,
 * admins + cuentas habilitadas, o todos (con o sin sesión). Los admins entran siempre.
 *
 * El build del cliente (repo mu-client-3d, `scripts/build-client3d.mjs`) deja los JS y config.json en
 * public/play/ y el index.html en src/generated/play.html, que solo se entrega acá, después de validar
 * el acceso.
 */
const pages = import.meta.glob<string>('../../generated/play.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const page = Object.values(pages)[0];

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
};

const DENIED = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cliente 3D · MU Campana</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0f;color:#e8e2d0;font-family:system-ui,sans-serif;text-align:center">
<main><h1 style="font-weight:600">El cliente 3D todavía no está habilitado para tu cuenta</h1>
<p>Por ahora lo pueden usar solo algunas cuentas. <a href="/" style="color:#d9b15a">Volver al inicio</a></p></main></body></html>`;

export const GET: APIRoute = async ({ cookies, redirect }) => {
  let access;
  try {
    access = await fetchPlayAccess(cookies);
  } catch (error) {
    console.error(error);
    return new Response('No se pudo validar el acceso', { status: 502, headers });
  }
  if (!access.allowed) {
    if (!access.authenticated) return redirect(loginHref('/play'), 302);
    return new Response(DENIED, { status: 403, headers });
  }

  if (!page) return new Response('El cliente 3D no está compilado en este deploy', { status: 503, headers });

  // La página se pide como /play o /play/: <base> hace que ./assets y config.json resuelvan siempre a /play/.
  const html = page.replace(/<head>/i, '<head>\n    <base href="/play/" />');
  return new Response(html, { headers });
};
