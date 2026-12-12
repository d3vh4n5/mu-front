import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { isNewsImageSrc } from '../news.ts';

/**
 * Markdown -> HTML seguro. El contenido lo escribe un admin, pero igual se
 * filtra: solo formato básico, links http(s), imágenes subidas al servidor
 * (/news-images/...) y nada de scripts, estilos ni iframes.
 */
export function renderNewsMarkdown(markdown: string): string {
  const html = marked.parse(markdown, { async: false, gfm: true, breaks: true });
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'br', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'blockquote',
      'code', 'pre', 'h2', 'h3', 'h4', 'a', 'hr', 'table', 'thead', 'tbody',
      'tr', 'th', 'td', 'img',
    ],
    allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    // Imágenes externas no: rastrean visitas y pueden cambiar después de publicar
    exclusiveFilter: (frame) => frame.tag === 'img' && !isNewsImageSrc(frame.attribs.src ?? ''),
    transformTags: {
      // El título de la página ya es el h1: los "#" del contenido bajan un nivel
      h1: 'h2',
      a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer nofollow' }),
    },
  });
}
