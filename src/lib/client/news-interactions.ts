/**
 * Votación, reacciones y comentarios en la página de una noticia.
 * Arranca con el estado público (lo trae el servidor) y, si hay sesión, pide
 * el de la cuenta. Cada acción devuelve el estado completo y se vuelve a pintar.
 * Todo texto escrito por usuarios se pinta con textContent.
 */
import { REACTIONS, type NewsInteractions, type ReactionCode } from '../news-interactions.ts';
import { nextReaction, percent, pollMode } from './news-interactions-logic.ts';

type El = HTMLElement;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; attrs?: Record<string, string> } = {},
  children: (Node | null)[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  for (const [key, value] of Object.entries(props.attrs ?? {})) el.setAttribute(key, value);
  for (const child of children) if (child) el.append(child);
  return el;
}

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

export function mountNewsInteractions(root: El, initial: NewsInteractions): void {
  let state = initial;
  let loggedIn = false;
  let busy = false;
  let error = '';
  let draft = '';
  let character = '';

  const base = `/api/account/news/${initial.newsId}`;

  async function send(path: string, method: string, body?: unknown) {
    if (busy) return;
    busy = true;
    error = '';
    render();
    try {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as NewsInteractions & { message?: unknown };
      if (response.status === 401) {
        loggedIn = false;
        error = 'Tu sesión venció: volvé a ingresar';
      } else if (!response.ok) {
        error = Array.isArray(data.message)
          ? String(data.message[0])
          : typeof data.message === 'string'
            ? data.message
            : 'No se pudo completar la acción';
      } else {
        state = data;
        return true;
      }
    } catch {
      error = 'No se pudo conectar. Probá de nuevo.';
    } finally {
      busy = false;
      render();
    }
    return false;
  }

  function loginLink(text: string) {
    return h('a', { class: 'ni-login', text, attrs: { href: '/#login' } });
  }

  function renderPoll(): El | null {
    const poll = state.poll;
    if (!poll) return null;
    const mode = pollMode(poll, loggedIn);
    const box = h('section', { class: 'ni-poll', attrs: { 'aria-label': 'Votación' } });
    const status = poll.closed
      ? 'Votación cerrada'
      : poll.closesAt
        ? `Cierra el ${formatDateTime(poll.closesAt)}`
        : 'Votación abierta';
    box.append(h('p', { class: 'ni-poll-status', text: status }));

    if (mode === 'results') {
      const results = poll.results!;
      const list = h('ul', { class: 'ni-results' });
      for (const option of poll.options) {
        const votes = results.counts.find((c) => c.optionId === option.id)?.votes ?? 0;
        const pct = percent(votes, results.total);
        const bar = h('span', { class: 'ni-bar' });
        bar.style.width = `${pct}%`;
        list.append(
          h('li', { class: option.id === poll.myVote ? 'mine' : '' }, [
            h('span', { class: 'ni-option', text: option.label + (option.id === poll.myVote ? ' (tu voto)' : '') }),
            h('span', { class: 'ni-pct', text: `${pct}%` }),
            h('span', { class: 'ni-track' }, [bar]),
          ]),
        );
      }
      box.append(list, h('p', { class: 'ni-muted', text: `${results.total} ${results.total === 1 ? 'voto' : 'votos'}` }));
      if (poll.myVote !== null) box.append(h('p', { class: 'ni-muted', text: 'Ya votaste' }));
      return box;
    }

    const form = h('form', { class: 'ni-vote' });
    const disabled = mode !== 'vote' || busy;
    for (const option of poll.options) {
      const input = h('input', { attrs: { type: 'radio', name: 'option', value: String(option.id) } });
      input.disabled = disabled;
      form.append(h('label', { class: 'ni-choice' }, [input, h('span', { text: option.label })]));
    }
    if (mode === 'login') {
      form.append(h('p', {}, [loginLink('Iniciá sesión para votar')]));
    } else if (mode === 'ineligible' && poll.eligibility && !poll.eligibility.ok) {
      form.append(h('p', { class: 'ni-reason', text: poll.eligibility.reason }));
    } else {
      const button = h('button', { class: 'btn', text: 'Votar', attrs: { type: 'submit' } });
      button.disabled = busy;
      form.append(h('p', { class: 'ni-muted', text: 'El voto no se puede cambiar.' }), button);
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const chosen = form.querySelector<HTMLInputElement>('input[name="option"]:checked');
      if (!chosen) {
        error = 'Elegí una opción';
        render();
        return;
      }
      void send('/vote', 'POST', { optionId: Number(chosen.value) });
    });
    box.append(form);
    return box;
  }

  function renderReactions(): El | null {
    const reactions = state.reactions;
    if (!reactions) return null;
    const bar = h('div', { class: 'ni-reactions', attrs: { role: 'group', 'aria-label': 'Reacciones' } });
    for (const { code, emoji, label } of REACTIONS) {
      const count = reactions.counts[code] ?? 0;
      const button = h('button', {
        class: `ni-reaction${reactions.mine === code ? ' mine' : ''}`,
        attrs: {
          type: 'button',
          title: loggedIn ? label : `${label} (ingresá para reaccionar)`,
          'aria-pressed': String(reactions.mine === code),
        },
      }, [h('span', { text: emoji, attrs: { 'aria-hidden': 'true' } }), h('span', { text: count ? String(count) : '' })]);
      button.setAttribute('aria-label', `${label}: ${count}`);
      button.disabled = busy || !loggedIn;
      button.addEventListener('click', () => {
        void send('/reaction', 'POST', { reaction: nextReaction(reactions.mine, code as ReactionCode) });
      });
      bar.append(button);
    }
    if (!loggedIn) bar.append(loginLink('Ingresá para reaccionar'));
    return bar;
  }

  function renderComments(): El | null {
    const comments = state.comments;
    if (!comments) return null;
    const box = h('section', { class: 'ni-comments', attrs: { 'aria-label': 'Comentarios' } });
    box.append(h('h2', { text: `Comentarios (${comments.total})` }));

    const list = h('ol', { class: 'ni-comment-list' });
    for (const comment of comments.items) {
      const item = h('li', {}, [
        h('div', { class: 'ni-comment-head' }, [
          h('strong', { text: comment.character }),
          h('time', { text: formatDateTime(comment.createdAt), attrs: { datetime: comment.createdAt } }),
        ]),
        h('p', { class: 'ni-comment-body', text: comment.body }),
      ]);
      if (comment.mine || state.viewer?.isAdmin) {
        const del = h('button', { class: 'link-button ni-delete', text: 'Borrar', attrs: { type: 'button' } });
        del.disabled = busy;
        del.addEventListener('click', () => {
          if (confirm('¿Borrar este comentario?')) void send(`/comments/${comment.id}`, 'DELETE');
        });
        item.querySelector('.ni-comment-head')!.append(del);
      }
      list.append(item);
    }
    if (!comments.items.length) box.append(h('p', { class: 'ni-muted', text: 'Todavía no hay comentarios.' }));
    box.append(list);

    if (comments.pages > 1) {
      const pager = h('nav', { class: 'ni-pager', attrs: { 'aria-label': 'Páginas de comentarios' } });
      for (let page = 1; page <= comments.pages; page++) {
        const button = h('button', {
          class: `link-button${page === comments.page ? ' current' : ''}`,
          text: String(page),
          attrs: { type: 'button' },
        });
        button.disabled = busy || page === comments.page;
        button.addEventListener('click', () => void load(page));
        pager.append(button);
      }
      box.append(pager);
    }

    const characters = state.viewer?.characters ?? [];
    if (!loggedIn) {
      box.append(h('p', {}, [loginLink('Ingresá para comentar')]));
    } else if (!characters.length) {
      box.append(h('p', { class: 'ni-muted', text: 'Necesitás un personaje para comentar.' }));
    } else {
      if (!characters.some((c) => c.name === character)) character = characters[0].name;
      const form = h('form', { class: 'ni-comment-form' });
      if (characters.length > 1) {
        const select = h('select', { attrs: { 'aria-label': 'Personaje que firma' } });
        for (const c of characters) {
          const option = h('option', { text: c.name, attrs: { value: c.name } });
          option.selected = c.name === character;
          select.append(option);
        }
        select.addEventListener('change', () => (character = select.value));
        form.append(h('label', { text: 'Firmás como ' }, [select]));
      } else {
        form.append(h('p', { class: 'ni-muted', text: `Firmás como ${character}` }));
      }
      const textarea = h('textarea', { attrs: { maxlength: '500', rows: '3', 'aria-label': 'Tu comentario' } });
      textarea.value = draft;
      const counter = h('span', { class: 'ni-muted', text: `${draft.length}/500` });
      textarea.addEventListener('input', () => {
        draft = textarea.value;
        counter.textContent = `${draft.length}/500`;
      });
      const button = h('button', { class: 'btn', text: 'Comentar', attrs: { type: 'submit' } });
      button.disabled = busy;
      form.append(textarea, h('div', { class: 'ni-comment-actions' }, [counter, button]));
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!draft.trim()) {
          error = 'Escribí un comentario';
          render();
          return;
        }
        if (await send('/comments', 'POST', { body: draft, character })) draft = '';
        render();
      });
      box.append(form);
    }
    return box;
  }

  function render() {
    const nodes = [renderPoll(), renderReactions(), renderComments()];
    root.replaceChildren(
      ...nodes.filter((n): n is El => n !== null),
      ...(error ? [h('p', { class: 'ni-error', text: error, attrs: { role: 'alert' } })] : []),
    );
  }

  /** Estado de la cuenta; con 401 (sin sesión) queda el público. */
  async function load(commentsPage = state.comments?.page ?? 1) {
    try {
      const response = await fetch(`${base}/interactions?commentsPage=${commentsPage}`);
      if (response.ok) {
        state = (await response.json()) as NewsInteractions;
        loggedIn = true;
      } else if (response.status === 401 && commentsPage !== (state.comments?.page ?? 1)) {
        const pub = await fetch(`/api/news-interactions/${initial.newsId}?commentsPage=${commentsPage}`);
        if (pub.ok) state = (await pub.json()) as NewsInteractions;
      }
    } catch {
      // Sin conexión: queda lo que había
    }
    render();
  }

  render();
  void load();
}
