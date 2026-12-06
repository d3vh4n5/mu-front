import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from './config/config';
import { forwardPublicPost } from '../../lib/server/forward';

export const prerender = false;
export const runtime = 'nodejs';

export const POST: APIRoute = ({ request, clientAddress }) =>
  forwardPublicPost('/auth/resend-verification', request, clientAddress, apiUrl, apiKey);
