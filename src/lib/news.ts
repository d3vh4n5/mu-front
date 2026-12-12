/** Tipos y etiquetas de noticias (servidor y navegador). */

export type NewsCategory = 'novedad' | 'evento' | 'mantenimiento' | 'votacion';

export const NEWS_CATEGORIES: { value: NewsCategory; label: string }[] = [
  { value: 'novedad', label: 'Novedad' },
  { value: 'evento', label: 'Evento' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
  { value: 'votacion', label: 'Votación' },
];

export const categoryLabel = (category: string) =>
  NEWS_CATEGORIES.find((c) => c.value === category)?.label ?? category;

export type PublicNews = {
  id: number;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  imageUrl: string | null;
  pinned: boolean;
  publishedAt: string;
  allowReactions: boolean;
  allowComments: boolean;
};

export type NewsPage = {
  page: number;
  limit: number;
  total: number;
  pages: number;
  items: PublicNews[];
};

export const formatNewsDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

/** Nombre de una imagen subida: <uuid v4>.<ext> (mismo formato que la API). */
export const NEWS_IMAGE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|gif|webp)$/;

const NEWS_IMAGE_PREFIX = '/news-images/';

/** true solo para imágenes subidas al servidor: /news-images/<uuid>.<ext>. */
export const isNewsImageSrc = (src: string) =>
  src.startsWith(NEWS_IMAGE_PREFIX) && NEWS_IMAGE_NAME.test(src.slice(NEWS_IMAGE_PREFIX.length));
