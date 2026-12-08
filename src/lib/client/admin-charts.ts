/**
 * Gráficos SVG livianos del panel /admin (sin dependencias).
 *
 * Una serie por gráfico (color validado contra la superficie oscura, #9a6cf0
 * sobre #0e0a16); el de conectados suma la del cliente web (#3cc4a8). Los textos usan los colores de texto del sitio,
 * nunca el de la serie. Cada gráfico tiene tooltip al pasar el mouse y una
 * tabla con los mismos datos (accesibilidad).
 */

const SERIES = '#9a6cf0';
const SERIES_WEB = '#3cc4a8';
const W = 720;
const PAD = { top: 16, right: 16, bottom: 26, left: 40 };

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Paso "redondo" para el eje Y (1, 2, 5, 10, 20, 50...). */
function niceMax(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  return { top: Math.ceil(max / step) * step, step: Math.max(1, Math.round(step)) };
}

function yAxis(top: number, step: number, h: number, y: (v: number) => number) {
  let out = '';
  for (let v = 0; v <= top; v += step) {
    out += `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/>`;
    out += `<text x="${PAD.left - 6}" y="${y(v) + 4}" text-anchor="end" class="ch-tick">${v.toLocaleString('es-AR')}</text>`;
  }
  return out + `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${h - PAD.bottom}" y2="${h - PAD.bottom}" class="ch-axis"/>`;
}

export type TimePoint = { t: string; avg: number; max: number; webAvg?: number; webMax?: number };

/**
 * Línea + área de cuentas conectadas (máximo de cada tramo). Las fechas son
 * hora del servidor (se formatean en UTC, ver server-clock.ts de la API).
 * Un hueco de más de 1,5 tramos corta la línea (la API no tomó muestras).
 * La segunda línea es la parte conectada con el cliente web (webMax).
 */
export function renderOnlineChart(
  container: HTMLElement,
  points: TimePoint[],
  opts: { from: string; to: string; bucketMinutes: number },
) {
  if (!points.length) {
    container.innerHTML = '<p class="result-empty">Todavía no hay muestras en este período. La API guarda una cada 5 minutos.</p>';
    return;
  }
  const H = 240;
  const from = new Date(opts.from).getTime();
  const to = new Date(opts.to).getTime();
  const bucket = opts.bucketMinutes * 60_000;
  const { top, step } = niceMax(Math.max(...points.map((p) => p.max)));
  const x = (t: number) => PAD.left + ((t - from) / (to - from)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);

  // Segmentos continuos
  const segments: { t: number; v: number; w: number }[][] = [];
  let prev = -Infinity;
  for (const p of points) {
    const t = new Date(p.t).getTime() + bucket / 2;
    if (t - prev > bucket * 1.5) segments.push([]);
    segments[segments.length - 1].push({ t, v: p.max, w: p.webMax ?? 0 });
    prev = t;
  }
  const hasWeb = points.some((p) => (p.webMax ?? 0) > 0);
  const base = y(0);
  const paths = segments
    .map((seg) => {
      const line = seg.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
      const area = seg.length > 1
        ? `<path d="${line}L${x(seg[seg.length - 1].t).toFixed(1)},${base}L${x(seg[0].t).toFixed(1)},${base}Z" fill="${SERIES}" fill-opacity="0.1"/>`
        : '';
      const dot = seg.length === 1 ? `<circle cx="${x(seg[0].t)}" cy="${y(seg[0].v)}" r="4" fill="${SERIES}" stroke="#0e0a16" stroke-width="2"/>` : '';
      const web = hasWeb && seg.length > 1
        ? `<path d="${seg.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.w).toFixed(1)}`).join('')}" fill="none" stroke="${SERIES_WEB}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
        : '';
      return `${area}<path d="${line}" fill="none" stroke="${SERIES}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dot}${web}`;
    })
    .join('');
  const legend = hasWeb
    ? `<p class="ch-legend"><span><i style="background:${SERIES}"></i>Total</span><span><i style="background:${SERIES_WEB}"></i>Cliente web</span></p>`
    : '';

  // Eje X: ~6 marcas
  const span = to - from;
  const fmtTick = (t: number) =>
    new Date(t).toLocaleString('es-AR', span <= 36 * 3600_000
      ? { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' }
      : { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
  let xTicks = '';
  for (let i = 0; i <= 5; i++) {
    const t = from + (span * i) / 5;
    xTicks += `<text x="${x(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}" class="ch-tick">${esc(fmtTick(t))}</text>`;
  }

  // Valor final rotulado (el único número sobre la serie)
  const last = segments[segments.length - 1].at(-1)!;
  const endLabel = `<text x="${Math.min(x(last.t) + 6, W - PAD.right)}" y="${y(last.v) - 8}" text-anchor="end" class="ch-label">${last.v}</text>`;

  container.innerHTML = `${legend}
    <div class="ch-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="ch-svg" role="img" aria-label="Cuentas conectadas en el tiempo">
        ${yAxis(top, step, H, y)}${paths}${endLabel}${xTicks}
        <line class="ch-cross" x1="0" x2="0" y1="${PAD.top}" y2="${base}" visibility="hidden"/>
        <circle class="ch-hover-dot" r="5" fill="${SERIES}" stroke="#0e0a16" stroke-width="2" visibility="hidden"/>
        <rect class="ch-hit" x="${PAD.left}" y="${PAD.top}" width="${W - PAD.left - PAD.right}" height="${base - PAD.top}" fill="transparent"/>
      </svg>
      <div class="ch-tip" hidden></div>
    </div>
    <details class="ch-table"><summary>Ver como tabla</summary>
      <div class="table-scroll"><table class="adm-table">
        <thead><tr><th>Desde (hora del servidor)</th><th>Máximo</th><th>Promedio</th><th>Máximo web</th></tr></thead>
        <tbody>${points.slice().reverse().map((p) => `<tr><td>${esc(fmtFull(p.t))}</td><td>${p.max}</td><td>${p.avg}</td><td>${p.webMax ?? 0}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>`;

  // Crosshair + tooltip
  const svg = container.querySelector<SVGSVGElement>('svg')!;
  const tip = container.querySelector<HTMLElement>('.ch-tip')!;
  const cross = svg.querySelector<SVGLineElement>('.ch-cross')!;
  const dot = svg.querySelector<SVGCircleElement>('.ch-hover-dot')!;
  const hit = svg.querySelector<SVGRectElement>('.ch-hit')!;
  const centers = points.map((p) => new Date(p.t).getTime() + bucket / 2);
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
  hit.addEventListener('pointerleave', hide);
  hit.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    const sx = ((event.clientX - box.left) / box.width) * W;
    const t = from + ((sx - PAD.left) / (W - PAD.left - PAD.right)) * span;
    let i = 0;
    for (let k = 1; k < centers.length; k++) if (Math.abs(centers[k] - t) < Math.abs(centers[i] - t)) i = k;
    const p = points[i];
    const px = x(centers[i]);
    cross.setAttribute('x1', String(px)); cross.setAttribute('x2', String(px)); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', String(px)); dot.setAttribute('cy', String(y(p.max))); dot.setAttribute('visibility', 'visible');
    tip.innerHTML = `<strong>${esc(fmtFull(p.t))}</strong><br>Máximo: ${p.max}${opts.bucketMinutes > 5 ? `<br>Promedio: ${p.avg}` : ''}${hasWeb ? `<br>Web (máx.): ${p.webMax ?? 0}` : ''}`;
    tip.hidden = false;
    const left = (px / W) * box.width;
    tip.style.left = `${Math.min(Math.max(left, 70), box.width - 70)}px`;
  });
}

function fmtFull(iso: string) {
  return new Date(iso).toLocaleString('es-AR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Columnas de altas por día (últimos 30 días). */
export function renderDailyBars(container: HTMLElement, days: { day: string; count: number }[]) {
  renderBars(
    container,
    days.map((d) => ({ t: `${d.day}T00:00:00Z`, value: d.count })),
    { bucket: 'day', aria: 'Cuentas creadas por día', column: 'Cuentas nuevas', unit: ['cuenta nueva', 'cuentas nuevas'] },
  );
}

export type BarOptions = {
  /** Tamaño de cada columna: define cómo se rotula la fecha. */
  bucket: 'hour' | 'day';
  /** Descripción del gráfico para lectores de pantalla. */
  aria: string;
  /** Encabezado de la columna de valores en la tabla. */
  column: string;
  /** Unidad en el tooltip: singular y plural. */
  unit: [string, string];
};

/**
 * Columnas de una sola serie por hora o por día. Las fechas son hora del
 * servidor (se formatean en UTC, ver server-clock.ts de la API).
 */
export function renderBars(container: HTMLElement, points: { t: string; value: number }[], opts: BarOptions) {
  if (!points.length) {
    container.innerHTML = '<p class="result-empty">Sin datos en este período.</p>';
    return;
  }
  const H = 180;
  const { top, step } = niceMax(Math.max(...points.map((d) => d.value)));
  const slot = (W - PAD.left - PAD.right) / points.length;
  const bw = Math.max(2, Math.min(24, slot - 2));
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const base = y(0);
  const label = (iso: string) => {
    const d = new Date(iso);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    return opts.bucket === 'hour' ? `${String(d.getUTCHours()).padStart(2, '0')}:00` : `${dd}/${mm}`;
  };
  const fullLabel = (iso: string) => {
    const d = new Date(iso);
    const day = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return opts.bucket === 'hour' ? `${day} ${label(iso)}` : day;
  };
  const every = Math.max(1, Math.ceil(points.length / 8));
  const unit = (n: number) => `${n.toLocaleString('es-AR')} ${n === 1 ? opts.unit[0] : opts.unit[1]}`;
  const bars = points
    .map((d, i) => {
      const cx = PAD.left + slot * i + slot / 2;
      const h = base - y(d.value);
      const r = Math.min(4, h, bw / 2);
      const x0 = cx - bw / 2;
      // Columna con extremo redondeado (4px) y base recta
      const path = h > 0
        ? `<path d="M${x0},${base}V${base - h + r}Q${x0},${base - h} ${x0 + r},${base - h}H${x0 + bw - r}Q${x0 + bw},${base - h} ${x0 + bw},${base - h + r}V${base}Z" fill="${SERIES}"/>`
        : '';
      const tick = (points.length - 1 - i) % every === 0
        ? `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ch-tick">${label(d.t)}</text>` : '';
      return `<g class="ch-bar" data-i="${i}">${path}<rect x="${cx - slot / 2}" y="${PAD.top}" width="${slot}" height="${base - PAD.top}" fill="transparent"/>${tick}</g>`;
    })
    .join('');

  container.innerHTML = `
    <div class="ch-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="ch-svg" role="img" aria-label="${esc(opts.aria)}">
        ${yAxis(top, step, H, y)}${bars}
      </svg>
      <div class="ch-tip" hidden></div>
    </div>
    <details class="ch-table"><summary>Ver como tabla</summary>
      <div class="table-scroll"><table class="adm-table">
        <thead><tr><th>${opts.bucket === 'hour' ? 'Hora' : 'Día'}</th><th>${esc(opts.column)}</th></tr></thead>
        <tbody>${points.slice().reverse().map((d) => `<tr><td>${esc(fullLabel(d.t))}</td><td>${d.value.toLocaleString('es-AR')}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>`;

  const svg = container.querySelector<SVGSVGElement>('svg')!;
  const tip = container.querySelector<HTMLElement>('.ch-tip')!;
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  svg.querySelectorAll<SVGGElement>('.ch-bar').forEach((g) => {
    g.addEventListener('pointerenter', () => {
      const i = Number(g.dataset.i);
      const d = points[i];
      const box = svg.getBoundingClientRect();
      const cx = PAD.left + slot * i + slot / 2;
      tip.innerHTML = `<strong>${esc(fullLabel(d.t))}</strong><br>${esc(unit(d.value))}`;
      tip.hidden = false;
      tip.style.left = `${Math.min(Math.max((cx / W) * box.width, 70), box.width - 70)}px`;
    });
  });
}
