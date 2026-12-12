import type { APIRoute } from 'astro';
import { apiKey, apiUrl } from '../api/config/config';
import { handleNewsImage } from '../../lib/server/news-image-proxy.ts';

export const prerender = false;
export const runtime = 'nodejs';

export const GET: APIRoute = ({ params }) =>
  handleNewsImage(params.file ?? '', fetch, { url: apiUrl, key: apiKey });
