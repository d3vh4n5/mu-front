import { Editor } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import Image from '@tiptap/extension-image';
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

const IMAGE_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp';
const LINK_OK = /^(https?:\/\/|mailto:)/i;

/** Solo imágenes subidas al servidor: las externas se descartan (al pegar o al abrir). */
const NewsImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs: (el) => (isNewsImageSrc((el as HTMLElement).getAttribute('src') ?? '') ? {} : false) }];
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
              state.text('\\\n', false);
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

  const editor = new Editor({
    element: opts.element,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        hardBreak: false,
        link: { openOnClick: false, autolink: false, linkOnPaste: false, protocols: ['http', 'https', 'mailto'] },
      }),
      NewsHardBreak,
      NewsImage,
      TableKit,
      Markdown.configure({ html: false, breaks: true, tightLists: true, bulletListMarker: '-', linkify: false }),
    ],
    editorProps: {
      handlePaste: (_view, event) => uploadFrom(event.clipboardData?.files),
      handleDrop: (_view, event) => uploadFrom((event as DragEvent).dataTransfer?.files),
    },
    onUpdate: () => syncTextarea(),
    onTransaction: () => refreshButtons(),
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
      if (!b.markdownToggle) elements[i].disabled = markdownMode;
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
  }

  /** true si había imágenes (el editor no debe procesar el evento por su cuenta). */
  function uploadFrom(list: FileList | File[] | null | undefined): boolean {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return false;
    for (const file of files) {
      setPending(1);
      upload(file)
        .then((src) => { editor.chain().focus().setImage({ src, alt: '' }).run(); })
        .catch((error: unknown) => opts.onError(error instanceof Error ? error.message : 'No se pudo subir la imagen'))
        .finally(() => setPending(-1));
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
