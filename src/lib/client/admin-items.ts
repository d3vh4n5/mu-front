/**
 * Ítems de un personaje en el panel /admin: equipo, inventario, tienda personal y baúles, con las alertas que
 * calcula la API (serial repetido, opciones que el ítem no admite, nivel imposible...). Pensado para tickets
 * ("perdí tal ítem") y para encontrar ítems trucheados. Solo lectura.
 */
import './admin-items.css';

export type IssueLevel = 'danger' | 'warn' | 'info';

export interface AdminItem {
  slot: number;
  area: 'equipment' | 'bag' | 'shop' | 'warehouse';
  slotName?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
  section: number;
  number: number;
  name: string;
  level: number;
  durability: number;
  skill: boolean;
  luck: boolean;
  option: number;
  optionText: string;
  excellent: string[];
  ancient: string | null;
  serial: string | null;
  /** Serial como número: el server los da en orden, más bajo = más viejo. */
  serialNumber: number | null;
  hex: string;
  issues: { level: IssueLevel; text: string }[];
}

export interface CharacterItems {
  character: {
    name: string;
    account: string;
    classCode: number;
    className: string;
    level: number;
    money: number;
    online: boolean;
  };
  equipment: AdminItem[];
  bag: AdminItem[];
  shop: AdminItem[];
  vaults: { number: number; money: number | null; items: AdminItem[] }[];
  /** serialCounter: último serial que dio el server (0 = no se pudo leer). */
  summary: { items: number; danger: number; warn: number; serialCounter: number };
}

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmtNum = (n: number) => n.toLocaleString('es-AR');

/** Casilleros de equipo en el orden visual del juego. */
const EQUIP_LAYOUT: { slot: number; area: string; label: string }[] = [
  { slot: 8, area: 'pet', label: 'Mascota' },
  { slot: 2, area: 'helm', label: 'Casco' },
  { slot: 7, area: 'wings', label: 'Alas' },
  { slot: 0, area: 'right', label: 'Mano der.' },
  { slot: 3, area: 'armor', label: 'Armadura' },
  { slot: 1, area: 'left', label: 'Mano izq.' },
  { slot: 5, area: 'gloves', label: 'Guantes' },
  { slot: 4, area: 'pants', label: 'Pantalones' },
  { slot: 6, area: 'boots', label: 'Botas' },
  { slot: 10, area: 'ring1', label: 'Anillo' },
  { slot: 9, area: 'pend', label: 'Colgante' },
  { slot: 11, area: 'ring2', label: 'Anillo' },
];

const worst = (item: AdminItem): IssueLevel | null =>
  item.issues.some((i) => i.level === 'danger') ? 'danger' : item.issues.some((i) => i.level === 'warn') ? 'warn' : null;

/** Clase de color como en el juego: excelente verde, ancient turquesa, +7 o más dorado. */
function quality(item: AdminItem) {
  if (item.ancient && !item.ancient.startsWith('Ancient inválido')) return 'q-anc';
  if (item.excellent.length) return 'q-exc';
  if (item.level >= 7) return 'q-high';
  return 'q-normal';
}

/** Clave única de un ítem dentro de la vista. */
const keyOf = (item: AdminItem, vault?: number) =>
  `${item.area}${vault !== undefined ? `-${vault}` : ''}-${item.slot}`;

function cell(item: AdminItem, key: string, px: number) {
  const flag = worst(item);
  const style = `left:${item.x * px}px;top:${item.y * px}px;width:${item.width * px - 2}px;height:${item.height * px - 2}px`;
  return `<button type="button" class="it ${quality(item)} ${flag ? `it-${flag}` : ''}" style="${style}" data-key="${esc(key)}"
    title="${esc(`${item.name}${item.level ? ` +${item.level}` : ''}`)}">
    <span class="it-name">${esc(item.name)}</span>${item.level ? `<span class="it-lvl">+${item.level}</span>` : ''}
    ${flag ? `<span class="it-flag" aria-label="${flag === 'danger' ? 'Alerta' : 'Aviso'}">!</span>` : ''}
  </button>`;
}

function grid(items: AdminItem[], rows: number, vault?: number) {
  const px = 38;
  return `<div class="it-grid" style="width:${8 * px}px;height:${rows * px}px;--cell:${px}px">
    ${items.map((i) => cell(i, keyOf(i, vault), px)).join('')}
  </div>`;
}

function equipment(items: AdminItem[]) {
  const bySlot = new Map(items.map((i) => [i.slot, i]));
  return `<div class="it-equip">
    ${EQUIP_LAYOUT.map(({ slot, area, label }) => {
      const item = bySlot.get(slot);
      if (!item) return `<div class="eq-slot eq-empty" style="grid-area:${area}"><span>${label}</span></div>`;
      const flag = worst(item);
      return `<button type="button" class="eq-slot it ${quality(item)} ${flag ? `it-${flag}` : ''}" style="grid-area:${area}" data-key="${esc(keyOf(item))}">
        <span class="it-name">${esc(item.name)}</span>${item.level ? `<span class="it-lvl">+${item.level}</span>` : ''}
        ${flag ? '<span class="it-flag">!</span>' : ''}
      </button>`;
    }).join('')}
  </div>`;
}

/** "nº 480.424 de 814.786 (59%)": en qué momento de la vida del server se creó el ítem. */
function serialAge(item: AdminItem, counter: number) {
  const n = item.serialNumber;
  if (!n || !counter || n > counter) return '';
  const pct = Math.floor((n / counter) * 100);
  return `<span class="muted">nº ${fmtNum(n)} de ${fmtNum(counter)} (${pct}% de los creados hasta hoy)</span>`;
}

function detail(item: AdminItem | undefined, where: string, counter = 0) {
  if (!item) return '<p class="muted it-hint">Elegí un ítem para ver sus opciones, serial y alertas.</p>';
  const lines: string[] = [];
  if (item.skill) lines.push('<li>Skill</li>');
  if (item.luck) lines.push('<li>Suerte (+5% éxito en Soul, +5% crítico)</li>');
  if (item.optionText) lines.push(`<li>${esc(item.optionText)}</li>`);
  return `
    <h3 class="${quality(item)}">${esc(item.name)}${item.level ? ` +${item.level}` : ''}</h3>
    <p class="muted">${esc(where)} · ítem ${item.section},${item.number} · durabilidad ${item.durability}</p>
    ${item.issues.length ? `<ul class="it-issues">${item.issues.map((i) => `<li class="iss-${i.level}">${esc(i.text)}</li>`).join('')}</ul>` : ''}
    ${lines.length ? `<ul class="it-opts">${lines.join('')}</ul>` : ''}
    ${item.excellent.length ? `<ul class="it-opts q-exc">${item.excellent.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
    ${item.ancient ? `<p class="q-anc">Ancient: ${esc(item.ancient)}</p>` : ''}
    <dl class="it-meta">
      <div><dt>Serial</dt><dd>${item.serial ? `<code>${esc(item.serial)}</code> <button type="button" class="link-button" data-copy="${esc(item.serial)}">copiar</button>` : '<span class="muted">sin serial</span>'}</dd></div>
      ${serialAge(item, counter) ? `<div><dt>Creado</dt><dd>${serialAge(item, counter)}</dd></div>` : ''}
      <div><dt>Bytes</dt><dd><code>${esc(item.hex)}</code></dd></div>
    </dl>`;
}

function whereText(item: AdminItem, vault?: number) {
  switch (item.area) {
    case 'equipment': return `Equipado: ${item.slotName ?? ''}`;
    case 'bag': return `Inventario (${item.x + 1}, ${item.y + 1})`;
    case 'shop': return `Tienda personal (${item.x + 1}, ${item.y + 1})`;
    default: return `${vault ? `Baúl extra ${vault}` : 'Baúl'} (${item.x + 1}, ${item.y + 1})`;
  }
}

/**
 * Dibuja la vista dentro de `root` y maneja la selección. `viewer3d` arma la URL del visor 3D (o null si no hay).
 */
export function mountItemsView(root: HTMLElement, data: CharacterItems, viewer3d: string | null) {
  const entries = new Map<string, { item: AdminItem; where: string }>();
  const add = (item: AdminItem, vault?: number) => entries.set(keyOf(item, vault), { item, where: whereText(item, vault) });
  [...data.equipment, ...data.bag, ...data.shop].forEach((i) => add(i));
  data.vaults.forEach((v) => v.items.forEach((i) => add(i, v.number)));

  const flagged = [...entries.entries()].filter(([, e]) => worst(e.item));
  flagged.sort(([, a], [, b]) => (worst(a.item) === 'danger' ? 0 : 1) - (worst(b.item) === 'danger' ? 0 : 1));

  const c = data.character;
  const tabs = [
    { id: 'char', label: `Personaje (${data.equipment.length + data.bag.length + data.shop.length})` },
    ...data.vaults.map((v) => ({ id: `vault-${v.number}`, label: `${v.number ? `Baúl extra ${v.number}` : 'Baúl'} (${v.items.length})` })),
    ...(viewer3d ? [{ id: '3d', label: 'Ver en 3D' }] : []),
  ];

  root.innerHTML = `
    <div class="it-head">
      <div>
        <h2>${esc(c.name)} <span class="muted">· ${esc(c.className)} nivel ${c.level} · cuenta ${esc(c.account)}</span></h2>
        <p class="muted">${data.summary.items} ítems · zen ${fmtNum(c.money)}${data.vaults[0]?.money != null ? ` · zen en baúl ${fmtNum(data.vaults[0].money)}` : ''}</p>
      </div>
      <div class="it-sum">
        ${data.summary.danger ? `<span class="chip chip-danger">${data.summary.danger} con alerta</span>` : '<span class="chip chip-ok">Sin alertas</span>'}
        ${data.summary.warn ? `<span class="chip chip-warn">${data.summary.warn} con aviso</span>` : ''}
      </div>
    </div>
    ${c.online ? '<p class="notice warn">El personaje está online: esto es lo último que guardó el servidor y puede estar unos minutos atrás.</p>' : ''}
    ${flagged.length ? `<details class="it-alerts" open><summary>Ítems sospechosos (${flagged.length})</summary><ul>
      ${flagged.map(([key, e]) => `<li><button type="button" class="link-button iss-${worst(e.item)}" data-key="${esc(key)}">${esc(e.item.name)}${e.item.level ? ` +${e.item.level}` : ''}</button> <span class="muted">${esc(e.where)}</span> — ${esc(e.item.issues.filter((i) => i.level !== 'info').map((i) => i.text).join(' · '))}</li>`).join('')}
    </ul></details>` : ''}
    <div class="it-tabs" role="tablist">
      ${tabs.map((t, n) => `<button type="button" role="tab" class="it-tab" data-itab="${t.id}" aria-selected="${n === 0}">${esc(t.label)}</button>`).join('')}
    </div>
    <div class="it-body">
      <div class="it-panes">
        <section data-ipane="char">
          <div class="it-char">
            <div><h4>Equipo</h4>${equipment(data.equipment)}</div>
            <div><h4>Inventario</h4>${grid(data.bag, 8)}</div>
            ${data.shop.length ? `<div><h4>Tienda personal</h4>${grid(data.shop, 4)}</div>` : ''}
          </div>
        </section>
        ${data.vaults.map((v) => `<section data-ipane="vault-${v.number}" hidden>${grid(v.items, 15, v.number)}</section>`).join('')}
        ${viewer3d ? '<section data-ipane="3d" hidden><div class="it-3d" data-src="' + esc(viewer3d) + '"></div></section>' : ''}
      </div>
      <aside class="it-detail" aria-live="polite">${detail(undefined, '')}</aside>
    </div>`;

  const detailBox = root.querySelector<HTMLElement>('.it-detail')!;
  const paneOf = (key: string) => (key.startsWith('warehouse-') ? `vault-${key.split('-')[1]}` : 'char');

  function showTab(id: string) {
    root.querySelectorAll<HTMLElement>('[data-itab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.itab === id)));
    root.querySelectorAll<HTMLElement>('[data-ipane]').forEach((p) => { p.hidden = p.dataset.ipane !== id; });
    detailBox.hidden = id === '3d';
    if (id === '3d') {
      const box = root.querySelector<HTMLElement>('.it-3d');
      if (box && !box.querySelector('iframe')) {
        box.innerHTML = `<iframe title="Vista 3D de ${esc(c.name)}" src="${esc(box.dataset.src)}" allow="fullscreen"></iframe>`;
      }
    }
  }

  function select(key: string) {
    const entry = entries.get(key);
    if (!entry) return;
    showTab(paneOf(key));
    root.querySelectorAll('.it.sel').forEach((el) => el.classList.remove('sel'));
    root.querySelectorAll<HTMLElement>(`.it[data-key="${CSS.escape(key)}"]`).forEach((el) => {
      el.classList.add('sel');
      el.scrollIntoView({ block: 'nearest' });
    });
    detailBox.innerHTML = detail(entry.item, entry.where, data.summary.serialCounter);
  }

  root.addEventListener('click', async (event) => {
    const target = event.target as HTMLElement;
    const copy = target.closest<HTMLElement>('[data-copy]');
    if (copy) {
      await navigator.clipboard?.writeText(copy.dataset.copy ?? '').catch(() => undefined);
      copy.textContent = 'copiado';
      return;
    }
    const tab = target.closest<HTMLElement>('[data-itab]');
    if (tab) return showTab(tab.dataset.itab!);
    const item = target.closest<HTMLElement>('[data-key]');
    if (item) select(item.dataset.key!);
  });
}
