import type { APIRoute } from 'astro';
import { fetchEffectiveAccountLevel, fetchSession, payloadIsAdmin } from '../../lib/server/session';

/** Además de los admins, entran las cuentas con este nivel VIP vigente. */
const PLAY_VIP_LEVEL = 3;

export const prerender = false;
export const runtime = 'nodejs';

/**
 * Cliente 3D en el navegador (beta: admins y VIP nivel 3 vigente).
 *
 * El build del cliente (repo mu-client-3d, `scripts/build-client3d.mjs`) deja los JS y config.json en
 * public/play/ y el index.html en src/generated/play.html, que solo se entrega acá, después de validar
 * la sesión. Para abrirlo a todos los jugadores: sacar el chequeo de acceso y usar `canPlay` del Header.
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

export const GET: APIRoute = async ({ cookies, redirect }) => {
  let session;
  try {
    session = await fetchSession(cookies);
  } catch (error) {
    console.error(error);
    return new Response('No se pudo validar la sesión', { status: 502, headers });
  }
  if (!session) return redirect('/#login', 302);
  if (!payloadIsAdmin(session)) {
    let level: number;
    try {
      level = await fetchEffectiveAccountLevel(cookies);
    } catch (error) {
      console.error(error);
      return new Response('No se pudo validar la cuenta', { status: 502, headers });
    }
    if (level < PLAY_VIP_LEVEL) return redirect('/vip', 302);
  }

  if (!page) return new Response('El cliente 3D no está compilado en este deploy', { status: 503, headers });

  // La página se pide como /play o /play/: <base> hace que ./assets y config.json resuelvan siempre a /play/.
  const html = page.replace(/<head>/i, '<head>\n    <base href="/play/" />');
  return new Response(html, { headers });
};
