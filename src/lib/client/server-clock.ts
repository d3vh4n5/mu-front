/**
 * Hora del servidor del juego. Las fechas que guarda la base (pagos, VIP...)
 * son la hora de pared del servidor sin zona horaria: la API las manda con
 * "Z" pero no son UTC. Con el desfase del servidor (utcOffsetMinutes) se pasan
 * a un instante real y de ahí a la hora local de quien mira la página.
 */
export type ServerClock = {
    /** Hora de pared del servidor al momento de consultar (con "Z" falsa). */
    serverTime: string;
    /** Minutos que el servidor está adelante de UTC (Argentina: -180). */
    utcOffsetMinutes: number;
    /** Date.now() cuando llegó la respuesta, para que el reloj siga andando. */
    receivedAt: number;
};

let offset: number | null = null;
let pending: Promise<ServerClock | null> | null = null;

/** Una sola consulta por página; si falla, se puede volver a intentar. */
export function loadServerClock(): Promise<ServerClock | null> {
    if (!pending) {
        pending = fetch('/api/server-time', { cache: 'no-store' })
            .then(async (response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = (await response.json()) as Omit<ServerClock, 'receivedAt'>;
                if (typeof data.utcOffsetMinutes !== 'number' || !data.serverTime) throw new Error('Respuesta inválida');
                offset = data.utcOffsetMinutes;
                return { ...data, receivedAt: Date.now() };
            })
            .catch(() => {
                pending = null;
                return null;
            });
    }
    return pending;
}

/** Desfase ya cargado (null si todavía no se consultó o falló). */
export function serverOffset(): number | null {
    return offset;
}

/** Fecha guardada en la base → instante real. */
export function serverWallToInstant(value: string | Date, utcOffsetMinutes: number): Date {
    const wall = typeof value === 'string' ? new Date(value) : value;
    return new Date(wall.getTime() - utcOffsetMinutes * 60_000);
}

const DATE_TIME: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
};

/**
 * "(hora local: ...)" para una fecha del servidor, o '' si no se conoce el
 * desfase. Si cae el mismo día que la del servidor, solo muestra la hora.
 */
export function localTimeSuffix(value: string | null | undefined): string {
    if (!value || offset === null) return '';
    const wall = new Date(value);
    if (Number.isNaN(wall.getTime())) return '';
    const local = serverWallToInstant(wall, offset);
    const serverDay = wall.toLocaleDateString('es-AR', { timeZone: 'UTC' });
    const localDay = local.toLocaleDateString('es-AR');
    const text =
        serverDay === localDay
            ? local.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
            : local.toLocaleString('es-AR', DATE_TIME);
    return ` (hora local: ${text})`;
}

/** "UTC-3" a partir del desfase en minutos. */
export function utcLabel(utcOffsetMinutes: number): string {
    if (utcOffsetMinutes === 0) return 'UTC';
    const sign = utcOffsetMinutes > 0 ? '+' : '-';
    const abs = Math.abs(utcOffsetMinutes);
    const hours = Math.floor(abs / 60);
    const minutes = abs % 60;
    return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}
