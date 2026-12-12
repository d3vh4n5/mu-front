import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSuspicious, pollFromInputs } from '../src/lib/client/news-poll-form.ts';
import type { AdminPollVote } from '../src/lib/news-interactions.ts';

test('pollFromInputs: recorta, descarta vacías y usa los valores por defecto', () => {
  assert.deepEqual(
    pollFromInputs({ options: [' A ', '', 'B'], closesAt: '', minAccountAgeDays: '', minResets: '2', minOnlineHours: '' }),
    { options: ['A', 'B'], closesAt: null, minAccountAgeDays: 7, minResets: 2, minOnlineHours: 0 },
  );
});

test('pollFromInputs: la fecha local de cierre sale en ISO', () => {
  const poll = pollFromInputs({ options: ['A', 'B'], closesAt: '2030-01-02T03:04', minAccountAgeDays: '0', minResets: '0', minOnlineHours: '0' });
  assert.equal(poll.closesAt, new Date('2030-01-02T03:04').toISOString());
  assert.equal(poll.minAccountAgeDays, 0);
});

function vote(id: number, webIp: string | null, gameIp: string | null): AdminPollVote {
  return {
    id, account: `a${id}`, optionId: 1, optionLabel: 'A', createdAt: '2026-12-01T00:00:00Z',
    webIp, gameIp, annulled: false, annulledBy: null, annulledAt: null, suspicious: true,
  };
}

test('groupSuspicious: agrupa por IP web y por IP de juego, sin null ni únicos', () => {
  const groups = groupSuspicious([
    vote(1, 'w1', null),
    vote(2, 'w1', 'g1'),
    vote(3, 'w3', 'g1'),
    vote(4, 'w4', null),
  ]);
  assert.deepEqual(groups, [
    { ip: 'w1', kind: 'web', voteIds: [1, 2] },
    { ip: 'g1', kind: 'juego', voteIds: [2, 3] },
  ]);
});
