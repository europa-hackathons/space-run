import { describe, expect, it } from 'vitest';
import { afterRound, beats, dayOf, emptyRecord, parseRecord } from './record';

const TODAY = '2026-12-05';

describe('dayOf', () => {
  it('formats the local calendar day', () => {
    expect(dayOf(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(dayOf(new Date(2026, 0, 9, 0, 1))).toBe('2026-01-09');
  });
});

describe('parseRecord', () => {
  it('reads a record saved today', () => {
    expect(parseRecord(JSON.stringify({ score: 3200, pilot: 'zuri', day: TODAY }), TODAY)).toEqual({ score: 3200, pilot: 'zuri', day: TODAY });
  });

  it('starts fresh on a new day', () => {
    expect(parseRecord(JSON.stringify({ score: 3200, pilot: 'zuri', day: '2026-12-04' }), TODAY)).toEqual(emptyRecord(TODAY));
  });

  it('ignores anything malformed', () => {
    expect(parseRecord(null, TODAY)).toEqual(emptyRecord(TODAY));
    expect(parseRecord('nonsense', TODAY)).toEqual(emptyRecord(TODAY));
    expect(parseRecord(JSON.stringify({ score: -4, day: TODAY }), TODAY)).toEqual(emptyRecord(TODAY));
    expect(parseRecord(JSON.stringify({ score: 500, pilot: 'someone', day: TODAY }), TODAY).pilot).toBeNull();
  });
});

describe('beats', () => {
  it('needs a strictly higher score, and more than zero', () => {
    const record = { score: 2000, pilot: 'bolt' as const, day: TODAY };
    expect(beats(2010, record)).toBe(true);
    expect(beats(2000, record)).toBe(false);
    expect(beats(1500, record)).toBe(false);
    expect(beats(0, emptyRecord(TODAY))).toBe(false);
    expect(beats(10, emptyRecord(TODAY))).toBe(true);
  });
});

describe('afterRound', () => {
  it('takes over when the score is higher', () => {
    const record = { score: 2000, pilot: 'bolt' as const, day: TODAY };
    expect(afterRound(record, 2500, 'nova', TODAY)).toEqual({ score: 2500, pilot: 'nova', day: TODAY });
  });

  it('keeps the record otherwise', () => {
    const record = { score: 2000, pilot: 'bolt' as const, day: TODAY };
    expect(afterRound(record, 1800, 'nova', TODAY)).toBe(record);
  });

  it('drops a record from an earlier day before comparing', () => {
    const old = { score: 9000, pilot: 'bolt' as const, day: '2026-12-04' };
    expect(afterRound(old, 300, 'zuri', TODAY)).toEqual({ score: 300, pilot: 'zuri', day: TODAY });
  });
});
