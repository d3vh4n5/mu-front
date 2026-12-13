/**
 * Próximos eventos del servidor (Blood Castle, Devil Square, Chaos Castle,
 * invasiones). Los horarios salen de Data/Event/*.dat del GameServer vía la API
 * (/launcher/status) como instantes UTC: acá solo se compara contra "ahora".
 */
export type ApiEvent = {
    id: string;
    name: string;
    /** Tipo de invasión; null en los demás eventos. */
    label: string | null;
    durationMinutes: number;
    /** Inicios en ISO UTC, ascendentes (el en curso, si hay, primero). */
    starts: string[];
};

export type EventsResponse = { serverTime: string; events: ApiEvent[] };

/**
 * "Ahora" según el reloj del servidor: la PC de quien mira puede estar corrida.
 * `receivedAtMs` es el reloj local cuando llegó `serverTimeIso`.
 */
export function correctedNow(serverTimeIso: string, receivedAtMs: number, localNowMs: number): number {
    const server = Date.parse(serverTimeIso);
    if (Number.isNaN(server)) return localNowMs;
    return server + (localNowMs - receivedAtMs);
}

/** Si hay uno en curso (empezó hace menos que su duración) y cuándo es el próximo. */
export function eventState(
    starts: string[],
    durationMinutes: number,
    nowMs: number,
): { running: boolean; nextStartMs: number | null } {
    const durationMs = durationMinutes * 60_000;
    const times = starts.map((s) => Date.parse(s)).filter((t) => !Number.isNaN(t));
    const running = times.some((t) => t <= nowMs && nowMs < t + durationMs);
    const future = times.filter((t) => t > nowMs);
    return { running, nextStartMs: future.length ? Math.min(...future) : null };
}

/** "en 12 min", "en 1 h 12 min", "en 2 h", "ahora" (con espacios que no cortan línea). */
export function formatWait(minutes: number): string {
    if (minutes < 1) return 'ahora';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const text = !h ? `en ${m} min` : m ? `en ${h} h ${m} min` : `en ${h} h`;
    return text.replace(/ /g, ' ');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** HH:MM en la hora local de quien mira. */
export function localClock(ms: number): string {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
