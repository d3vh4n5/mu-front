/** Devoluciones en la sección Pagos: en tanda, historial y CSV. */
import { formatMoney, formatServerDate, MAIL_STATUS_LABELS, type MailStatus } from './payments';
import { openRefundText, REFUND_LABELS, refundsCsv, refundTone, type Refund, type RefundStatus } from './refunds-csv';

type Candidate = {
  id: string; account: string; amount: number; currency: string; days: number; paidAt: string | null;
  mpPaymentId: string | null; refundBlocker: string | null; refundStatus: RefundStatus | null;
};

type Deps = {
  api: <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
  esc: (value: unknown) => string;
  setFlash: (text: string, type?: 'success' | 'error' | '') => void;
  askConfirm: (
    opts: { title: string; message: string; reasonRequired: boolean; confirmLabel: string; danger?: boolean },
    run: (reason: string) => Promise<void>,
  ) => void;
  /** Se llama cuando cambió algún pago. */
  onChange: () => Promise<void>;
};

const PAGE = 100;
/** Pausa entre devoluciones: no saturar a MP ni el límite de pedidos de la API. */
const GAP_MS = 700;
/** Con tantos errores seguidos se frena (p. ej. sin saldo en Mercado Pago). */
const MAX_ERRORS = 3;

export const receiptUrl = (paymentId: string) => `/admin/comprobante?pago=${encodeURIComponent(paymentId)}`;

export function mountRefunds({ api, esc, setFlash, askConfirm, onChange }: Deps) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const bulk = $('refundBulk')!;
  const list = $('refundList')!;
  let candidates: Candidate[] = [];
  let running = false;
  let stop = false;

  async function loadList() {
    try {
      const { items } = await api<{ items: Refund[] }>('refunds');
      const done = items.filter((r) => r.status === 'approved');
      const total = done.reduce((sum, r) => sum + r.amount, 0);
      $('refundExport')!.toggleAttribute('hidden', !items.length);
      list.innerHTML = items.length
        ? `<p class="muted stats-note">${done.length} devuelta(s) por ${esc(formatMoney(total, items[0].currency))}. El comprobante oficial es el de tu cuenta de Mercado Pago.</p>
          <div class="table-scroll"><table class="adm-table">
            <thead><tr><th>Pedida</th><th>Cuenta</th><th>Monto</th><th>Estado</th><th>Operación</th><th>Devolución</th><th>Hecha por</th><th>Mail</th><th>Motivo</th><th></th></tr></thead>
            <tbody>${items.map((r) => `<tr>
              <td>${esc(formatServerDate(r.requestedAt))}</td>
              <td><strong>${esc(r.account)}</strong></td>
              <td>${esc(formatMoney(r.amount, r.currency))}</td>
              <td><span class="badge-status st-pay-${refundTone(r.status)}" title="${esc(r.error ?? '')}">${esc(REFUND_LABELS[r.status])}</span></td>
              <td>${esc(r.mpPaymentId)}</td>
              <td>${esc(r.mpRefundId ?? '-')}</td>
              <td>${esc(r.requestedBy)}</td>
              <td>${esc(r.mailStatus ? (MAIL_STATUS_LABELS[r.mailStatus as MailStatus] ?? r.mailStatus) : '-')}</td>
              <td class="wrap">${esc(r.reason)}${r.error ? `<br><small class="error">${esc(r.error)}</small>` : ''}</td>
              <td>${r.status === 'approved' ? `<a class="btn btn-ghost adm-small" href="${esc(receiptUrl(r.paymentId))}" target="_blank" rel="noopener">Comprobante</a>` : ''}</td>
            </tr>`).join('')}</tbody></table></div>`
        : '<p class="result-empty">Todavía no hay devoluciones.</p>';
    } catch (error) {
      list.innerHTML = `<p class="error">${esc((error as Error).message)}</p>`;
    }
  }

  async function exportCsv() {
    const { items } = await api<{ items: Refund[] }>('refunds');
    const url = URL.createObjectURL(new Blob([refundsCsv(items)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `devoluciones-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------------------------------------------------------------- tanda

  const boxes = () => [...bulk.querySelectorAll<HTMLInputElement>('[data-refund-pick]')];
  const picked = () => {
    const ids = new Set(boxes().filter((b) => b.checked).map((b) => b.value));
    return candidates.filter((c) => ids.has(c.id));
  };

  function refreshTotal() {
    const items = picked();
    const total = items.reduce((sum, c) => sum + c.amount, 0);
    bulk.querySelector('[data-refund-total]')!.textContent = items.length
      ? `${items.length} pago(s) · ${formatMoney(total, items[0].currency)}`
      : 'Ningún pago elegido';
    bulk.querySelector<HTMLButtonElement>('[data-refund-run]')!.disabled = !items.length || running;
  }

  async function openBulk() {
    if (running) return;
    bulk.hidden = false;
    bulk.innerHTML = '<p>Cargando pagos aprobados...</p>';
    const all: Candidate[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await api<{ items: Candidate[]; total: number }>(`payments?status=approved&limit=${PAGE}&offset=${offset}`);
      all.push(...page.items.map((c) => ({ ...c, refundBlocker: c.refundBlocker ?? openRefundText(c.refundStatus) })));
      if (!page.items.length || all.length >= page.total) break;
    }
    candidates = all.filter((c) => !c.refundBlocker);
    const excluded = all.filter((c) => c.refundBlocker);
    bulk.innerHTML = `
      <div class="detail-head"><h3>Devolver varios pagos</h3>
        <div class="row-actions"><button type="button" class="btn btn-ghost adm-small" data-refund-close>Cerrar</button></div></div>
      <p class="muted stats-note">Cada pago se devuelve completo por Mercado Pago, se le quita el VIP y se avisa por mail. Necesitás saldo disponible en tu cuenta. Probá primero con uno solo.</p>
      ${candidates.length ? `<div class="table-scroll refund-scroll"><table class="adm-table">
        <thead><tr><th><input type="checkbox" data-refund-all aria-label="Elegir todos"></th><th>Cuenta</th><th>Monto</th><th>Pagado</th><th>Operación</th><th>Resultado</th></tr></thead>
        <tbody>${candidates.map((c) => `<tr data-refund-row="${esc(c.id)}">
          <td><input type="checkbox" data-refund-pick value="${esc(c.id)}" aria-label="Elegir el pago de ${esc(c.account)}"></td>
          <td><strong>${esc(c.account)}</strong></td><td>${esc(formatMoney(c.amount, c.currency))}</td>
          <td>${esc(formatServerDate(c.paidAt))}</td><td>${esc(c.mpPaymentId)}</td><td class="wrap" data-refund-result></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="result-empty">No hay pagos aprobados para devolver.</p>'}
      ${excluded.length ? `<details><summary>${excluded.length} pago(s) para revisar a mano</summary><ul>${excluded
        .map((c) => `<li><strong>${esc(c.account)}</strong> · ${esc(formatMoney(c.amount, c.currency))} · operación ${esc(c.mpPaymentId ?? '-')}: ${esc(c.refundBlocker)}</li>`)
        .join('')}</ul></details>` : ''}
      <div class="refund-foot"><strong data-refund-total></strong>
        <button type="button" class="btn btn-ghost adm-small" data-refund-stop hidden>Frenar</button>
        <button type="button" class="btn btn-danger adm-small" data-refund-run disabled>Devolver los elegidos</button></div>`;
    refreshTotal();
    bulk.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function run(items: Candidate[], reason: string) {
    running = true;
    stop = false;
    const stopButton = bulk.querySelector<HTMLButtonElement>('[data-refund-stop]')!;
    stopButton.hidden = false;
    stopButton.disabled = false;
    bulk.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((b) => (b.disabled = true));
    refreshTotal();
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    let ok = 0;
    let failed = 0;
    let streak = 0;
    for (const item of items) {
      if (stop || streak >= MAX_ERRORS) break;
      const row = bulk.querySelector(`[data-refund-row="${CSS.escape(item.id)}"]`);
      const cell = row?.querySelector('[data-refund-result]');
      if (cell) cell.textContent = 'Devolviendo...';
      try {
        const result = await api<{ message: string }>(`refunds/${encodeURIComponent(item.id)}`, { method: 'POST', body: { reason } });
        ok += 1;
        streak = 0;
        if (cell) cell.innerHTML = `<span class="st-pay-ok">${esc(result.message)}</span>`;
      } catch (error) {
        failed += 1;
        streak += 1;
        if (cell) cell.innerHTML = `<span class="st-pay-bad">${esc((error as Error).message)}</span>`;
      }
      const pick = row?.querySelector<HTMLInputElement>('[data-refund-pick]');
      if (pick) pick.checked = false;
      await new Promise((resolve) => setTimeout(resolve, GAP_MS));
    }
    window.removeEventListener('beforeunload', warn);
    running = false;
    stopButton.hidden = true;
    const left = items.length - ok - failed;
    setFlash(
      `${ok} devuelta(s) o en proceso${failed ? `, ${failed} con error` : ''}${left ? `, ${left} sin intentar` : ''}.${streak >= MAX_ERRORS ? ' Frené por varios errores seguidos: revisá el saldo en Mercado Pago.' : ''}`,
      failed || left ? 'error' : 'success',
    );
    refreshTotal();
    await Promise.all([loadList(), onChange()]);
  }

  bulk.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches('[data-refund-all]')) boxes().forEach((b) => (b.checked = target.checked));
    refreshTotal();
  });
  bulk.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-refund-close]') && !running) bulk.hidden = true;
    if (target.closest('[data-refund-stop]')) {
      stop = true;
      (target as HTMLButtonElement).disabled = true;
    }
    if (target.closest('[data-refund-run]')) {
      const items = picked();
      const total = formatMoney(items.reduce((sum, c) => sum + c.amount, 0), items[0]?.currency);
      askConfirm(
        {
          title: `Devolver ${items.length} pago(s)`,
          message: `Vas a devolver ${total} en total por Mercado Pago. No se puede deshacer. El motivo lo va a leer cada jugador en el mail.`,
          reasonRequired: true, confirmLabel: `Devolver ${total}`, danger: true,
        },
        // Sigue en segundo plano: el avance se ve en la tabla
        async (reason) => void run(items, reason),
      );
    }
  });
  $('refundBulkOpen')?.addEventListener('click', () => openBulk().catch((e: Error) => setFlash(e.message, 'error')));
  $('refundExport')?.addEventListener('click', () => exportCsv().catch((e: Error) => setFlash(e.message, 'error')));

  return { loadList };
}
