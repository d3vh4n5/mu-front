/** Devoluciones: tipos, textos y exportación a CSV (sin dependencias, con tests). */
export type RefundStatus = 'processing' | 'in_process' | 'approved' | 'rejected' | 'uncertain';

export type Refund = {
  id: number;
  paymentId: string;
  account: string;
  payerEmail: string | null;
  days: number;
  paymentMethod: string | null;
  paidAt: string | null;
  mpPaymentId: string;
  mpRefundId: string | null;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  completedAt: string | null;
  error: string | null;
  vipRevoked: boolean;
  mailTo: string | null;
  mailStatus: string | null;
  mailSentAt: string | null;
};

export const REFUND_LABELS: Record<RefundStatus, string> = {
  processing: 'En curso',
  in_process: 'Procesando en MP',
  approved: 'Devuelto',
  rejected: 'Rechazada',
  uncertain: 'Incierta (se consulta sola)',
};

/** Devolución pedida y sin resultado firme: no va en una tanda. */
export function openRefundText(status: RefundStatus | null): string | null {
  return status === 'uncertain' || status === 'processing' || status === 'in_process'
    ? 'Tiene una devolución sin confirmar: se consulta sola cada 5 minutos'
    : null;
}

/** Clase de color del badge: ok | warn | bad. */
export function refundTone(status: RefundStatus): string {
  if (status === 'approved') return 'ok';
  return status === 'rejected' ? 'bad' : 'warn';
}

/**
 * Celda de CSV. Un texto que empieza con = + - @ se antecede con ' para que
 * Excel no lo ejecute como fórmula.
 */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Fecha del servidor (viene serializada como UTC) sin corrimiento. */
const date = (value: string | null) => (value ? value.slice(0, 19).replace('T', ' ') : '');

/** Separado por ; y con BOM: Excel en español lo abre bien con doble clic. */
export function refundsCsv(items: Refund[]): string {
  const header = [
    'Cuenta', 'Correo del pagador', 'Monto', 'Moneda', 'Fecha de pago', 'Operación MP', 'Devolución MP', 'Estado',
    'Pedida', 'Confirmada', 'Hecha por', 'Motivo', 'VIP quitado', 'Mail a', 'Estado del mail', 'Mail enviado', 'Error', 'Orden',
  ];
  const rows = items.map((r) => [
    r.account, r.payerEmail, r.amount.toFixed(2).replace('.', ','), r.currency, date(r.paidAt), r.mpPaymentId, r.mpRefundId,
    REFUND_LABELS[r.status] ?? r.status, date(r.requestedAt), date(r.completedAt), r.requestedBy, r.reason,
    r.vipRevoked ? 'Sí' : 'No', r.mailTo, r.mailStatus, date(r.mailSentAt), r.error, r.paymentId,
  ]);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
