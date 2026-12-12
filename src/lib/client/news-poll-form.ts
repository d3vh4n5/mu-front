/** Votaciones en el admin, sin DOM (se prueban con node --test). */
import type { AdminPollVote, NewsPollDto } from '../news-interactions.ts';

export const POLL_DEFAULTS = { minAccountAgeDays: 7, minResets: 0, minOnlineHours: 0 };

const numberOr = (raw: string, fallback: number) => {
  const value = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(value) ? value : fallback;
};

/** Valores del formulario -> `poll` de la API. datetime-local está en hora local. */
export function pollFromInputs(raw: {
  options: string[];
  closesAt: string;
  minAccountAgeDays: string;
  minResets: string;
  minOnlineHours: string;
}): NewsPollDto {
  return {
    options: raw.options.map((o) => o.trim()).filter(Boolean),
    closesAt: raw.closesAt ? new Date(raw.closesAt).toISOString() : null,
    minAccountAgeDays: numberOr(raw.minAccountAgeDays, POLL_DEFAULTS.minAccountAgeDays),
    minResets: numberOr(raw.minResets, POLL_DEFAULTS.minResets),
    minOnlineHours: numberOr(raw.minOnlineHours, POLL_DEFAULTS.minOnlineHours),
  };
}

export type SuspiciousGroup = { ip: string; kind: 'web' | 'juego'; voteIds: number[] };

/** Una entrada por IP compartida por 2 votos o más: primero las web, después las del juego. */
export function groupSuspicious(votes: AdminPollVote[]): SuspiciousGroup[] {
  const groups: SuspiciousGroup[] = [];
  for (const [key, kind] of [['webIp', 'web'], ['gameIp', 'juego']] as const) {
    const byIp = new Map<string, number[]>();
    for (const vote of votes) {
      const ip = vote[key];
      if (ip) byIp.set(ip, [...(byIp.get(ip) ?? []), vote.id]);
    }
    for (const [ip, voteIds] of byIp) if (voteIds.length > 1) groups.push({ ip, kind, voteIds });
  }
  return groups;
}
