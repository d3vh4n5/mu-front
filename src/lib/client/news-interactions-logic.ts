/** Decisiones de la vista de interacciones, sin DOM (se prueban con node --test). */
import { REACTIONS, type PollState, type ReactionCode } from '../news-interactions.ts';

export type PollMode = 'results' | 'login' | 'ineligible' | 'vote';

export function pollMode(poll: PollState, loggedIn: boolean): PollMode {
  if (poll.results) return 'results';
  if (!loggedIn) return 'login';
  if (poll.eligibility && !poll.eligibility.ok) return 'ineligible';
  return 'vote';
}

/** Tocar la reacción propia la saca; otra la reemplaza. */
export function nextReaction(mine: ReactionCode | null, clicked: ReactionCode): ReactionCode | null {
  return mine === clicked ? null : clicked;
}

export function percent(votes: number, total: number): number {
  return total > 0 ? Math.round((votes / total) * 100) : 0;
}

export interface VisibleReaction {
  code: ReactionCode;
  emoji: string;
  label: string;
  count: number;
  mine: boolean;
}

/** Las reacciones que ya usó alguien (como en Slack), en el orden fijo de la lista. */
export function visibleReactions(counts: Record<ReactionCode, number>, mine: ReactionCode | null): VisibleReaction[] {
  return REACTIONS.filter(({ code }) => (counts[code] ?? 0) > 0).map((r) => ({
    ...r,
    count: counts[r.code],
    mine: r.code === mine,
  }));
}
