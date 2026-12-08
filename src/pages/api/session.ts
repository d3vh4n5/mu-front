import type { APIRoute } from 'astro';
import { fetchPlayAccess, fetchSession, json } from '../../lib/server/session';

export const prerender = false;
export const runtime = 'nodejs';

/** Devuelve el usuario de la sesión actual (validando el token contra la API). */
export const GET: APIRoute = async ({ cookies }) => {
  try {
    const [payload, canPlay] = await Promise.all([
      fetchSession(cookies),
      // Si falla, solo se oculta el link: /play vuelve a validar.
      fetchPlayAccess(cookies).then(
        (access) => access.allowed,
        () => false,
      ),
    ]);
    if (!payload) return json({ authenticated: false, canPlay });

    return json({
      authenticated: true,
      user: {
        username: payload.username,
        name: payload.name,
        email: payload.email,
        accountLevel: payload.accountLevel ?? 0,
        roles: Array.isArray(payload.roles) ? payload.roles : ['user'],
      },
      expiresAt: typeof payload.exp === 'number' ? payload.exp * 1000 : null,
      canPlay,
    });
  } catch (error) {
    console.error(error);
    return json({ authenticated: false, error: 'No se pudo validar la sesión' }, 502);
  }
};
