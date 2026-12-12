import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextReaction, percent, pollMode, visibleReactions } from '../src/lib/client/news-interactions-logic.ts';
import type { PollState } from '../src/lib/news-interactions.ts';

function poll(overrides: Partial<PollState> = {}): PollState {
  return {
    options: [
      { id: 10, label: 'Sí' },
      { id: 11, label: 'No' },
    ],
    closesAt: null,
    closed: false,
    requirements: { minAccountAgeDays: 7, minResets: 0, minOnlineHours: 0, accountCreatedBefore: null },
    myVote: null,
    eligibility: null,
    results: null,
    ...overrides,
  };
}

test('pollMode: con resultados muestra resultados', () => {
  assert.equal(pollMode(poll({ results: { total: 1, counts: [] }, myVote: 10 }), true), 'results');
  assert.equal(pollMode(poll({ results: { total: 0, counts: [] }, closed: true }), false), 'results');
});

test('pollMode: sin sesión pide iniciar sesión', () => {
  assert.equal(pollMode(poll(), false), 'login');
});

test('pollMode: sin cumplir requisitos', () => {
  assert.equal(pollMode(poll({ eligibility: { ok: false, reason: 'x' } }), true), 'ineligible');
});

test('pollMode: puede votar', () => {
  assert.equal(pollMode(poll({ eligibility: { ok: true } }), true), 'vote');
});

test('nextReaction: tocar la misma la saca, otra la cambia', () => {
  assert.equal(nextReaction('fire', 'fire'), null);
  assert.equal(nextReaction('fire', 'love'), 'love');
  assert.equal(nextReaction(null, 'like'), 'like');
});

test('percent: entero redondeado y 0 sin votos', () => {
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(2, 3), 67);
  assert.equal(percent(0, 0), 0);
});

test('visibleReactions: solo las que tienen gente, en el orden de la lista', () => {
  const counts = { like: 0, dislike: 0, love: 3, haha: 0, wow: 0, sad: 0, angry: 0, fire: 1, party: 0, think: 0 };
  assert.deepEqual(visibleReactions(counts, null).map((r) => [r.code, r.count]), [['love', 3], ['fire', 1]]);
});

test('visibleReactions: sin reacciones no muestra nada', () => {
  const counts = { like: 0, dislike: 0, love: 0, haha: 0, wow: 0, sad: 0, angry: 0, fire: 0, party: 0, think: 0 };
  assert.deepEqual(visibleReactions(counts, null), []);
});

test('visibleReactions: marca la propia', () => {
  const counts = { like: 2, dislike: 0, love: 1, haha: 0, wow: 0, sad: 0, angry: 0, fire: 0, party: 0, think: 0 };
  assert.deepEqual(visibleReactions(counts, 'love').map((r) => [r.code, r.mine]), [['like', false], ['love', true]]);
});
