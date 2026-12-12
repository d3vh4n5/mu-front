/** Decisiones de la vista de interacciones, sin DOM (se prueban con node --test). */
import type { PollState, ReactionCode } from '../news-interactions.ts';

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
