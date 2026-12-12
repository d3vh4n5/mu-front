/**
 * Panel de votos de una votación en el admin: conteo, grupos de votos con la
 * misma IP, anular/restaurar y cerrar. Las IPs solo se ven acá.
 */
import type { AdminPoll } from '../news-interactions.ts';
import { groupSuspicious } from './news-poll-form.ts';

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type Confirm = (message: string, run: () => Promise<void>) => void;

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

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' });

export async function mountPollPanel(
  container: HTMLElement,
  newsId: number,
  deps: { api: Api; confirm: Confirm; title: string },
): Promise<void> {
  let poll: AdminPoll;
  let error = '';

  async function act(path: string) {
    try {
      poll = await deps.api<AdminPoll>(`news/${newsId}/poll/${path}`, { method: 'POST' });
      error = '';
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo completar la acción';
    }
    render();
  }

  function render() {
    const total = poll.total;
    const head = h('div', { class: 'poll-panel-head' }, [
      h('h3', { text: `Votos: ${deps.title}` }),
      h('span', {
        class: `badge-status ${poll.closed ? 'st-draft' : 'st-published'}`,
        text: poll.closed ? 'Cerrada' : poll.closesAt ? `Abierta hasta ${fmt(poll.closesAt)}` : 'Abierta',
      }),
    ]);

    const bars = h('ul', { class: 'poll-bars' });
    for (const c of poll.counts) {
      const pct = total ? Math.round((c.votes / total) * 100) : 0;
      const bar = h('span', { class: 'poll-bar' });
      bar.style.width = `${pct}%`;
      bars.append(h('li', {}, [
        h('span', { text: c.label }),
        h('span', { text: `${c.votes} (${pct}%)` }),
        h('span', { class: 'poll-track' }, [bar]),
      ]));
    }
    const summary = h('p', { class: 'muted', text: `${total} votos válidos · ${poll.annulled} anulados` });

    const groups = groupSuspicious(poll.votes);
    const accountOf = new Map(poll.votes.map((v) => [v.id, v.account]));
    const suspicious = groups.length
      ? h('div', { class: 'poll-suspicious' }, [
          h('strong', { text: 'Votos que comparten IP' }),
          h('ul', {}, groups.map((g) =>
            h('li', { text: `IP ${g.kind} ${g.ip}: ${g.voteIds.map((id) => accountOf.get(id)).join(', ')}` }),
          )),
        ])
      : h('p', { class: 'muted', text: 'Ningún voto comparte IP.' });

    const rows = poll.votes.map((v) => {
      const button = h('button', {
        class: `btn ${v.annulled ? 'btn-ghost' : 'btn-danger'}`,
        text: v.annulled ? 'Restaurar' : 'Anular',
        attrs: { type: 'button' },
      });
      button.addEventListener('click', () => void act(`votes/${v.id}/${v.annulled ? 'restore' : 'annul'}`));
      const state = v.annulled ? `Anulado por ${v.annulledBy ?? '?'}` : v.suspicious ? '⚠ Sospechoso' : 'Válido';
      return h('tr', { class: v.annulled ? 'annulled' : v.suspicious ? 'suspicious' : '' }, [
        h('td', { text: v.account }),
        h('td', { class: 'wrap', text: v.optionLabel }),
        h('td', { text: fmt(v.createdAt) }),
        h('td', { text: v.webIp ?? '—' }),
        h('td', { text: v.gameIp ?? '— (web)' }),
        h('td', { text: state }),
        h('td', {}, [button]),
      ]);
    });
    const table = poll.votes.length
      ? h('div', { class: 'table-scroll' }, [
          h('table', { class: 'adm-table' }, [
            h('thead', {}, [h('tr', {}, ['Cuenta', 'Opción', 'Fecha', 'IP web', 'IP juego', 'Estado', ''].map((t) => h('th', { text: t })))]),
            h('tbody', {}, rows),
          ]),
        ])
      : h('p', { class: 'result-empty', text: 'Todavía no hay votos.' });

    const actions = h('div', { class: 'dialog-actions' });
    const refresh = h('button', { class: 'btn btn-ghost', text: 'Actualizar', attrs: { type: 'button' } });
    refresh.addEventListener('click', () => void load());
    const hide = h('button', { class: 'btn btn-ghost', text: 'Cerrar panel', attrs: { type: 'button' } });
    hide.addEventListener('click', () => {
      container.hidden = true;
      container.replaceChildren();
    });
    actions.append(refresh, hide);
    if (!poll.closed) {
      const close = h('button', { class: 'btn btn-danger', text: 'Cerrar votación ahora', attrs: { type: 'button' } });
      close.addEventListener('click', () =>
        deps.confirm('Nadie más va a poder votar y los resultados quedan visibles para todos.', () => act('close')),
      );
      actions.append(close);
    }

    container.replaceChildren(
      head,
      bars,
      summary,
      suspicious,
      table,
      ...(error ? [h('p', { class: 'error', text: error })] : []),
      actions,
    );
  }

  async function load() {
    try {
      poll = await deps.api<AdminPoll>(`news/${newsId}/poll`);
      error = '';
      render();
    } catch (e) {
      container.replaceChildren(h('p', { class: 'error', text: e instanceof Error ? e.message : 'No se pudo cargar' }));
    }
  }

  container.hidden = false;
  container.replaceChildren(h('p', { class: 'result-empty', text: 'Cargando...' }));
  await load();
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
