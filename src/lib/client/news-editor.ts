import { Editor } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import Heading from '@tiptap/extension-heading';
import Image from '@tiptap/extension-image';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { TableKit } from '@tiptap/extension-table';
import { Markdown } from 'tiptap-markdown';
import { isNewsImageSrc } from '../news.ts';
import { uploadNewsImage } from './news-image-upload.ts';

/**
 * Editor visual de noticias (Tiptap). La noticia se sigue guardando como
 * Markdown: el editor lee y escribe el <textarea name="content"> del
 * formulario, que es lo que se envía. "Ver Markdown" muestra ese textarea.
 */

export type NewsEditor = {
  setMarkdown(md: string): void;
  getMarkdown(): string;
  focus(): void;
  destroy(): void;
  pendingUploads(): number;
};

type Options = {
  element: HTMLElement;
  toolbar: HTMLElement;
  textarea: HTMLTextAreaElement;
  onError(message: string): void;
  onUploadsChange(pending: number): void;
  upload?: (file: File) => Promise<string>;
};

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const IMAGE_ACCEPT = IMAGE_TYPES.join(',');
const IMAGE_TYPE_ERROR = 'Solo se aceptan imágenes PNG, JPG, GIF o WEBP';

/* Partes del estado del serializador de Markdown que usan los nodos de acá. */
type MdState = {
  inTable?: boolean;
  write(text: string): void;
  text(text: string, escape?: boolean): void;
  esc(text: string): string;
  renderInline(node: unknown): void;
  closeBlock(node: unknown): void;
};
type MdNode = { type: unknown; attrs: Record<string, string>; text?: string; textContent: string; childCount: number };
const LINK_OK = /^(https?:\/\/|mailto:)/i;

/**
 * Solo imágenes subidas al servidor: las externas se descartan (al pegar o al abrir).
 * Es un bloque: se cierra como tal para que lo que sigue no quede pegado en su línea.
 */
const NewsImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs: (el) => (isNewsImageSrc((el as HTMLElement).getAttribute('src') ?? '') ? {} : false) }];
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: MdNode) {
          state.write(`![${state.esc(node.attrs.alt || '')}](${node.attrs.src.replace(/[()]/g, (c) => `\\${c}`)})`);
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/** Un párrafo vacío (Enter dos veces) se guarda como &nbsp; para que la web también lo muestre. */
const NewsParagraph = Paragraph.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: MdNode, parent: { childCount: number; child(i: number): MdNode }, index: number) {
          const isEmpty = (n: MdNode) => n.type === node.type && n.childCount <= 1 && /^\u00a0*$/.test(n.textContent);
          if (isEmpty(node)) {
            // Los vac\u00edos del final (Tiptap deja uno debajo de tablas e im\u00e1genes) no se guardan
            let contentAfter = false;
            for (let i = index + 1; i < parent.childCount; i++) if (!isEmpty(parent.child(i))) contentAfter = true;
            if (contentAfter) state.write('&nbsp;');
          } else {
            state.renderInline(node);
          }
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/** "#" de noticias viejas: la web lo muestra como h2, el editor también. */
const NewsHeading = Heading.extend({
  parseHTML() {
    return [
      { tag: 'h1', attrs: { level: 2 } },
      ...[2, 3, 4].map((level) => ({ tag: `h${level}`, attrs: { level } })),
    ];
  },
}).configure({ levels: [2, 3, 4] });

/** Dentro de una tabla, "|" se escapa para no partir la celda. */
const NewsText = Text.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: MdNode) {
          let text = (node.text ?? '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          if (state.inTable) {
            // esc() de prosemirror-markdown no toca "|": se escapa acá y se marca sin re-escapar
            text = state.esc(text).replace(/\|/g, '\\|');
            state.text(text, false);
            return;
          }
          state.text(text);
        },
        parse: {},
      },
    };
  },
});

/**
 * Salto de línea (Shift+Enter). El serializador de tiptap-markdown 0.9 escribe
 * directo a la salida y prosemirror-markdown 1.14 junta el texto del párrafo
 * en un buffer: el salto salía antes que el texto y el párrafo se pegaba al
 * bloque anterior. Acá se agrega al buffer, en orden.
 */
const NewsHardBreak = HardBreak.extend({
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { text(text: string, escape?: boolean): void },
          node: { type: unknown },
          parent: { childCount: number; child(i: number): { type: unknown } },
          index: number,
        ) {
          // Un salto al final del párrafo no se escribe (igual que el original)
          for (let i = index + 1; i < parent.childCount; i++) {
            if (parent.child(i).type !== node.type) {
              // En una celda de tabla un salto de línea partiría la fila
              state.text((state as MdState).inTable ? '<br>' : '\\\n', false);
              return;
            }
          }
        },
        parse: {},
      },
    };
  },
});

export function createNewsEditor(opts: Options): NewsEditor {
  const upload = opts.upload ?? uploadNewsImage;
  let pending = 0;
  let markdownMode = false;
  // Cambia al abrir otra noticia: las subidas que terminan después se descartan
  let generation = 0;
  // Lugar donde va cada subida en curso (se corre con cada cambio del documento)
  const slots = new Set<{ pos: number }>();

  const editor = new Editor({
    element: opts.element,
    extensions: [
      StarterKit.configure({
        heading: false,
        paragraph: false,
        text: false,
        hardBreak: false,
        link: { openOnClick: false, autolink: false, linkOnPaste: false, protocols: ['http', 'https', 'mailto'] },
      }),
      NewsParagraph,
      NewsText,
      NewsHeading,
      NewsHardBreak,
      NewsImage,
      TableKit,
      // html: true para leer el HTML de noticias viejas (<br>): lo que el editor no
      // conoce queda como texto, y la web lo filtra igual con sanitize-html
      Markdown.configure({ html: true, breaks: true, tightLists: true, bulletListMarker: '-', linkify: false }),
    ],
    editorProps: {
      handlePaste: (_view, event) => pasteImages(event.clipboardData),
      handleDrop: (_view, event) => uploadFrom((event as DragEvent).dataTransfer?.files),
    },
    onUpdate: () => syncTextarea(),
    onTransaction: ({ transaction }) => {
      for (const slot of slots) slot.pos = transaction.mapping.map(slot.pos);
      refreshButtons();
    },
  });

  // ------------------------------------------------------------- barra
  const status = document.createElement('span');
  status.className = 'news-editor-status';
  status.setAttribute('aria-live', 'polite');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = IMAGE_ACCEPT;
  fileInput.multiple = true;
  fileInput.hidden = true;
  fileInput.addEventListener('change', () => {
    uploadFrom(fileInput.files);
    fileInput.value = '';
  });

  type Button = { label: string; text: string; run(): void; active?(): boolean; markdownToggle?: boolean };
  const chain = () => editor.chain().focus();
  const buttons: Button[] = [
    { label: 'Negrita', text: 'B', run: () => chain().toggleBold().run(), active: () => editor.isActive('bold') },
    { label: 'Cursiva', text: 'I', run: () => chain().toggleItalic().run(), active: () => editor.isActive('italic') },
    { label: 'Tachado', text: 'S', run: () => chain().toggleStrike().run(), active: () => editor.isActive('strike') },
    { label: 'Título 2', text: 'H2', run: () => chain().toggleHeading({ level: 2 }).run(), active: () => editor.isActive('heading', { level: 2 }) },
    { label: 'Título 3', text: 'H3', run: () => chain().toggleHeading({ level: 3 }).run(), active: () => editor.isActive('heading', { level: 3 }) },
    { label: 'Lista', text: '•', run: () => chain().toggleBulletList().run(), active: () => editor.isActive('bulletList') },
    { label: 'Lista numerada', text: '1.', run: () => chain().toggleOrderedList().run(), active: () => editor.isActive('orderedList') },
    { label: 'Cita', text: '❝', run: () => chain().toggleBlockquote().run(), active: () => editor.isActive('blockquote') },
    { label: 'Link', text: '🔗', run: () => editLink(), active: () => editor.isActive('link') },
    { label: 'Imagen', text: '🖼', run: () => fileInput.click() },
    { label: 'Separador', text: '―', run: () => chain().setHorizontalRule().run() },
    { label: 'Deshacer', text: '↶', run: () => chain().undo().run() },
    { label: 'Rehacer', text: '↷', run: () => chain().redo().run() },
    { label: 'Ver Markdown', text: 'Ver Markdown', run: () => toggleMarkdown(), markdownToggle: true },
  ];

  const elements = buttons.map((b) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn-ghost adm-small news-editor-btn';
    el.textContent = b.text;
    el.setAttribute('aria-label', b.label);
    el.title = b.label;
    if (b.active) el.setAttribute('aria-pressed', 'false');
    if (b.markdownToggle) el.classList.add('news-editor-md');
    el.addEventListener('click', () => b.run());
    return el;
  });
  opts.toolbar.replaceChildren(...elements.slice(0, -1), status, elements[elements.length - 1], fileInput);

  function refreshButtons() {
    buttons.forEach((b, i) => {
      if (b.active) elements[i].setAttribute('aria-pressed', String(!markdownMode && b.active()));
      // Con subidas en curso no se cambia de modo: la imagen caería en el documento oculto
      elements[i].disabled = b.markdownToggle ? pending > 0 : markdownMode;
    });
    elements[elements.length - 1].textContent = markdownMode ? 'Ver editor' : 'Ver Markdown';
  }

  function syncTextarea() {
    opts.textarea.value = getMarkdown();
  }

  function getMarkdown(): string {
    if (markdownMode) return opts.textarea.value;
    return (editor.storage as unknown as { markdown: { getMarkdown(): string } }).markdown.getMarkdown();
  }

  function setMarkdown(md: string) {
    // Siempre vuelve al editor visual (al abrir otra noticia, o al salir de "Ver Markdown")
    markdownMode = false;
    generation++;
    slots.clear();
    opts.textarea.hidden = true;
    opts.element.hidden = false;
    editor.commands.setContent(md, { emitUpdate: false });
    // Estado nuevo con el mismo documento: Deshacer no vuelve a la noticia anterior
    editor.view.updateState(EditorState.create({ doc: editor.state.doc, plugins: editor.state.plugins }));
    syncTextarea();
    refreshButtons();
  }

  function editLink() {
    const current = editor.getAttributes('link').href as string | undefined;
    const url = prompt('URL del link', current ?? 'https://');
    if (url === null) return;
    if (url.trim() === '') { chain().extendMarkRange('link').unsetLink().run(); return; }
    if (!LINK_OK.test(url.trim())) {
      opts.onError('El link tiene que empezar con http://, https:// o mailto:');
      return;
    }
    chain().extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  function toggleMarkdown() {
    if (markdownMode) {
      setMarkdown(opts.textarea.value);
    } else {
      syncTextarea();
      markdownMode = true;
      opts.element.hidden = true;
      opts.textarea.hidden = false;
      opts.textarea.focus();
    }
    refreshButtons();
  }

  function setPending(delta: number) {
    pending += delta;
    status.textContent = pending > 0 ? 'Subiendo imagen…' : '';
    opts.onUploadsChange(pending);
    refreshButtons();
  }

  /**
   * Pegar: solo se suben imágenes si el portapapeles no trae texto. Word y Excel
   * agregan una captura de lo copiado: ahí se pega el texto, no la captura.
   */
  function pasteImages(data: DataTransfer | null): boolean {
    if (!data) return false;
    const html = data.getData('text/html');
    const hasText = html
      ? html.replace(/<img\b[^>]*>/gi, '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== ''
      : data.getData('text/plain').trim() !== '';
    if (hasText) return false;
    const images = Array.from(data.files ?? []).filter((f) => IMAGE_TYPES.includes(f.type));
    return images.length ? uploadFrom(images) : false;
  }

  /** true si había archivos (el editor no debe procesar el evento por su cuenta). */
  function uploadFrom(list: FileList | File[] | null | undefined): boolean {
    const files = Array.from(list ?? []);
    if (!files.length) return false;
    for (const file of files) {
      if (!IMAGE_TYPES.includes(file.type)) {
        opts.onError(IMAGE_TYPE_ERROR);
        continue;
      }
      const started = generation;
      const slot = { pos: editor.state.selection.to };
      slots.add(slot);
      setPending(1);
      upload(file)
        .then((src) => {
          if (started !== generation || markdownMode) return;
          const pos = Math.min(slot.pos, editor.state.doc.content.size);
          editor.chain().focus().setTextSelection(pos).setImage({ src, alt: '' }).run();
        })
        .catch((error: unknown) => {
          if (started === generation) opts.onError(error instanceof Error ? error.message : 'No se pudo subir la imagen');
        })
        .finally(() => {
          slots.delete(slot);
          setPending(-1);
        });
    }
    return true;
  }

  refreshButtons();

  return {
    setMarkdown,
    getMarkdown,
    focus: () => editor.commands.focus(),
    destroy: () => editor.destroy(),
    pendingUploads: () => pending,
  };
}
