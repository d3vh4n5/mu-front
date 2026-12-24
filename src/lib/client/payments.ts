import { localTimeSuffix } from './server-clock.ts';
// Pagos (Mercado Pago y USDT): tipos y textos compartidos entre la cuenta, la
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
  provider: 'mercadopago' | 'nowpayments';
  /** Número de operación en el proveedor que cobró. */
  operation: string | null;
  delivered: boolean;
  /** auto = lo acreditó el sistema solo; manual = un administrador. */
  deliveredMode: 'auto' | 'manual' | null;
  revoked: boolean;
  revokedMode: 'auto' | 'manual' | null;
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
  usdtbsc: 'USDT (BEP20)',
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
/**
 * Fecha del servidor tal cual (hora oficial del juego) y, si ya se cargó el
 * reloj del servidor (loadServerClock), la hora local de quien mira entre
 * paréntesis.
 */
export function formatServerDate(value: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  const server = date.toLocaleString('es-AR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${server}${localTimeSuffix(value)}`;
}

export function formatMoney(amount: number, currency = 'ARS'): string {
  // La API guarda los pagos en USDT como 'USD' (columna CHAR(3))
  if (currency === 'USD') return `${amount.toFixed(2).replace('.', ',')} USDT`;
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Texto corto del resultado para el jugador. */
export function deliveryText(p: Payment): string {
  if (p.revoked) {
    return p.revokedMode === 'manual' ? 'VIP quitado por un administrador' : 'VIP quitado';
  }
  if (p.delivered) {
    return p.deliveredMode === 'manual'
      ? 'VIP acreditado por un administrador'
      : 'VIP acreditado automáticamente';
  }
  if (p.status === 'approved') return 'Acreditando…';
  return '-';
}

export type MailStatus = 'sending' | 'delivered' | 'soft_bounce' | 'failed' | 'error' | 'no_email';

export const MAIL_STATUS_LABELS: Record<MailStatus, string> = {
  sending: 'Enviado',
  delivered: 'Entregado',
  soft_bounce: 'Rebote temporal',
  failed: 'No entregado',
  error: 'Error al enviar',
  no_email: 'Sin correo',
};

export const MAIL_STATUS_HELP: Record<MailStatus, string> = {
  sending: 'Brevo lo aceptó; todavía no confirmó la entrega',
  delivered: 'Llegó al buzón del jugador',
  soft_bounce: 'El servidor del jugador lo rechazó por ahora; Brevo reintenta',
  failed: 'No se pudo entregar (correo inexistente, dominio inválido o bloqueado)',
  error: 'Brevo no aceptó el envío',
  no_email: 'La cuenta no tiene un correo válido',
};

/** Clase de color (ok | warn | bad | muted) del estado del mail. */
export function mailTone(status: MailStatus): string {
  if (status === 'delivered') return 'ok';
  if (status === 'sending' || status === 'soft_bounce') return 'warn';
  return 'bad';
}
