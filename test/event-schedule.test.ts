import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctedNow, eventState, formatWait, localClock } from '../src/lib/client/event-schedule.ts';

const START = Date.parse('2026-12-13T01:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

test('eventState: en curso hasta start + duración, exclusivo', () => {
    assert.equal(eventState([iso(START)], 15, START + 14 * 60_000).running, true);
    assert.deepEqual(eventState([iso(START)], 15, START + 15 * 60_000), { running: false, nextStartMs: null });
});

test('eventState: empieza justo ahora cuenta como en curso', () => {
    assert.equal(eventState([iso(START)], 15, START).running, true);
});

test('eventState: próximo inicio futuro, salteando uno terminado', () => {
    const next = START + 2 * 3_600_000;
    assert.deepEqual(eventState([iso(START), iso(next)], 15, START + 30 * 60_000), {
        running: false,
        nextStartMs: next,
    });
});

test('eventState: en curso y con otro después, informa ambos', () => {
    const next = START + 2 * 3_600_000;
    assert.deepEqual(eventState([iso(START), iso(next)], 15, START + 60_000), { running: true, nextStartMs: next });
});

test('correctedNow: PC 3 h atrasada', () => {
    assert.equal(correctedNow('2026-12-13T12:00:00Z', 1000, 61_000), Date.parse('2026-12-13T12:00:00Z') + 60_000);
});

test('correctedNow: serverTime inválido usa el reloj local', () => {
    assert.equal(correctedNow('basura', 1000, 61_000), 61_000);
});

test('formatWait: misma salida que antes', () => {
    const plain = (m: number) => formatWait(m).replace(/ /g, ' ');
    assert.equal(plain(0), 'ahora');
    assert.equal(plain(12), 'en 12 min');
    assert.equal(plain(72), 'en 1 h 12 min');
    assert.equal(plain(120), 'en 2 h');
});

test('localClock: HH:MM en hora local', () => {
    const d = new Date(2026, 11, 13, 9, 5);
    assert.equal(localClock(d.getTime()), '09:05');
});
