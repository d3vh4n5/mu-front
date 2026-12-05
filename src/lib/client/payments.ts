// Pagos con Mercado Pago: tipos y textos compartidos entre la cuenta, la
// página de retorno y el panel de admin.

export type PaymentStatus =
  | 'created'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'refunded'
  | 'charged_back'
  | 'expired';

export type Payment = {
  id: string;
  product: string;
  planLevel: number;
  days: number;
  amount: number;
  currency: string;
  status: PaymentStatus;
  statusDetail: string | null;
  paymentMethod: string | null;
  mpPaymentId: string | null;
  delivered: boolean;
  revoked: boolean;
  vipExpiresAfter: string | null;
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
};

export const STATUS_LABELS: Record<PaymentStatus, string> = {
  created: 'Sin completar',
  pending: 'Pendiente',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
  charged_back: 'Contracargo',
  expired: 'Vencido',
};

/** Clase de color del badge: ok | warn | bad | muted. */
export function statusTone(status: PaymentStatus): string {
  if (status === 'approved') return 'ok';
  if (status === 'pending') return 'warn';
  if (status === 'rejected' || status === 'refunded' || status === 'charged_back') return 'bad';
  return 'muted';
}

const METHOD_LABELS: Record<string, string> = {
  account_money: 'Dinero en cuenta',
  visa: 'Visa',
  master: 'Mastercard',
  amex: 'American Express',
  debvisa: 'Visa Débito',
  debmaster: 'Mastercard Débito',
  maestro: 'Maestro',
  cabal: 'Cabal',
  debcabal: 'Cabal Débito',
  naranja: 'Naranja',
  consumer_credits: 'Cuotas sin tarjeta',
};

export function methodLabel(method: string | null): string {
  if (!method) return '-';
  return METHOD_LABELS[method] ?? method;
}

/**
 * Las fechas de la API vienen en hora del servidor del juego, serializadas
 * como UTC (el adaptador de SQL Server trata DATETIME como UTC): se muestran
 * con timeZone UTC para no correrlas.
 */
export function formatServerDate(value: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('es-AR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMoney(amount: number, currency = 'ARS'): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Texto corto del resultado para el jugador. */
export function deliveryText(p: Payment): string {
  if (p.revoked) return 'VIP quitado';
  if (p.delivered) return 'VIP acreditado';
  if (p.status === 'approved') return 'Acreditando…';
  return '-';
}
