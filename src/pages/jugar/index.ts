import type { APIRoute } from 'astro';
import { fetchSession, payloadIsAdmin } from '../../lib/server/session';

export const prerender = false;
export const runtime = 'nodejs';

/**
 * Cliente 3D en el navegador (beta, solo admins).
 *
 * El build del cliente (repo mu-client-3d, `scripts/build-client3d.mjs`) deja los JS y config.json en
 * public/jugar/ y el index.html en src/generated/jugar.html, que solo se entrega acá, después de validar
 * la sesión. Para abrirlo a todos los jugadores: sacar el chequeo de admin y el `admin: true` del Header.
 */
const pages = import.meta.glob<string>('../../generated/jugar.html', {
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

export const GET: APIRoute = async ({ cookies, redirect }) => {
  let session;
  try {
    session = await fetchSession(cookies);
  } catch (error) {
    console.error(error);
    return new Response('No se pudo validar la sesión', { status: 502, headers });
  }
  if (!session) return redirect('/#login', 302);
  if (!payloadIsAdmin(session)) return redirect('/', 302);

  if (!page) return new Response('El cliente 3D no está compilado en este deploy', { status: 503, headers });

  // La página se pide como /jugar o /jugar/: <base> hace que ./assets y config.json resuelvan siempre a /jugar/.
  const html = page.replace(/<head>/i, '<head>\n    <base href="/jugar/" />');
  return new Response(html, { headers });
};
