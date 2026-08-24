import {
  toEpochMinutes,
  fromEpochMinutes,
  localDateKey,
  sessionDayKey,
  sessionLocalTime,
  dayKeyToLocalDate,
  startOfLocalWeek,
  startOfLocalMonth,
  formatTimezoneOffset,
} from './date-utils';

/**
 * `getTimezoneOffset()` returns minutes to ADD to local time to reach UTC, so
 * it is negative east of UTC. These constants make the test cases readable.
 */
const UTC_PLUS_3 = -180; // e.g. Istanbul
const UTC_MINUS_8 = 480; // e.g. Los Angeles (PST)
const UTC = 0;

describe('epoch minute conversion', () => {
  it('round-trips a date through epoch minutes', () => {
    const date = new Date('2026-08-04T01:00:00Z');
    expect(fromEpochMinutes(toEpochMinutes(date)).toISOString()).toBe('2026-08-04T01:00:00.000Z');
  });

  it('truncates sub-minute precision rather than rounding', () => {
    const date = new Date('2026-08-04T01:00:59.999Z');
    expect(fromEpochMinutes(toEpochMinutes(date)).toISOString()).toBe('2026-08-04T01:00:00.000Z');
  });
});

describe('sessionDayKey', () => {
  /**
   * The regression that started all of this. At UTC+3, a session completed at
   * 01:00 local on Aug 4 is 22:00Z on Aug 3. It must be filed under Aug 4 --
   * the day the user experienced -- not Aug 3.
   */
  it('files an early-morning UTC+3 session under the local day, not the UTC day', () => {
    const completedAt = new Date('2026-08-03T22:00:00Z'); // 2026-08-04 01:00 +03:00
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('2026-08-04');
  });

  it('files a late-evening UTC-8 session under the local day', () => {
    // 2026-08-04 23:00 -08:00 is 2026-08-05 07:00Z
    const completedAt = new Date('2026-08-05T07:00:00Z');
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC_MINUS_8)).toBe('2026-08-04');
  });

  it('agrees with the UTC date when the offset is zero', () => {
    const completedAt = new Date('2026-08-04T13:45:00Z');
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC)).toBe('2026-08-04');
  });

  it('handles the exact local midnight boundary', () => {
    // 2026-08-04 00:00 +03:00 is 2026-08-03 21:00Z
    const completedAt = new Date('2026-08-03T21:00:00Z');
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('2026-08-04');
  });

  it('handles one minute before local midnight', () => {
    const completedAt = new Date('2026-08-03T20:59:00Z'); // 23:59 +03:00 on Aug 3
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('2026-08-03');
  });

  it('uses the offset recorded at the time, not the current one', () => {
    // Same instant, two different recorded offsets: different calendar days.
    const instant = toEpochMinutes(new Date('2026-08-03T22:00:00Z'));
    expect(sessionDayKey(instant, UTC_PLUS_3)).toBe('2026-08-04');
    expect(sessionDayKey(instant, UTC_MINUS_8)).toBe('2026-08-03');
  });

  it('crosses a year boundary correctly', () => {
    const completedAt = new Date('2025-12-31T22:00:00Z'); // 2026-01-01 01:00 +03:00
    expect(sessionDayKey(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('2026-01-01');
  });

  it('produces keys that sort in calendar order', () => {
    const keys = ['2026-08-04', '2025-12-31', '2026-01-01', '2026-08-03'];
    expect([...keys].sort()).toEqual(['2025-12-31', '2026-01-01', '2026-08-03', '2026-08-04']);
  });
});

describe('sessionLocalTime', () => {
  it('reports the wall-clock time the user saw, not UTC', () => {
    const completedAt = new Date('2026-08-04T07:00:00Z'); // 10:00 +03:00
    expect(sessionLocalTime(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('10:00:00');
  });

  it('reports 01:00 for the early-morning UTC+3 regression case', () => {
    const completedAt = new Date('2026-08-03T22:00:00Z');
    expect(sessionLocalTime(toEpochMinutes(completedAt), UTC_PLUS_3)).toBe('01:00:00');
  });

  it('handles half-hour offsets', () => {
    const kolkata = -330; // UTC+5:30
    const completedAt = new Date('2026-08-04T06:00:00Z'); // 11:30 +05:30
    expect(sessionLocalTime(toEpochMinutes(completedAt), kolkata)).toBe('11:30:00');
  });
});

describe('localDateKey', () => {
  it('zero-pads month and day', () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('reflects local fields rather than the UTC date', () => {
    // Construct via local-time components so the assertion holds in any TZ.
    const date = new Date(2026, 7, 4, 1, 0, 0);
    expect(localDateKey(date)).toBe('2026-08-04');
  });

  it('round-trips through dayKeyToLocalDate', () => {
    const key = '2026-08-04';
    expect(localDateKey(dayKeyToLocalDate(key))).toBe(key);
  });
});

describe('period boundaries', () => {
  it('starts the week on Sunday by default', () => {
    const wednesday = new Date(2026, 7, 5); // 2026-08-05 is a Wednesday
    expect(localDateKey(startOfLocalWeek(wednesday))).toBe('2026-08-02');
  });

  it('supports a Monday week start', () => {
    const wednesday = new Date(2026, 7, 5);
    expect(localDateKey(startOfLocalWeek(wednesday, 1))).toBe('2026-08-03');
  });

  it('returns the same day when it is already the week start', () => {
    const sunday = new Date(2026, 7, 2);
    expect(localDateKey(startOfLocalWeek(sunday))).toBe('2026-08-02');
  });

  it('finds the first of the month', () => {
    expect(localDateKey(startOfLocalMonth(new Date(2026, 7, 31)))).toBe('2026-08-01');
  });
});

describe('formatTimezoneOffset', () => {
  it('renders east-of-UTC offsets with a plus sign', () => {
    expect(formatTimezoneOffset(UTC_PLUS_3)).toBe('+03:00');
  });

  it('renders west-of-UTC offsets with a minus sign', () => {
    expect(formatTimezoneOffset(UTC_MINUS_8)).toBe('-08:00');
  });

  it('renders UTC as +00:00', () => {
    expect(formatTimezoneOffset(UTC)).toBe('+00:00');
  });

  it('renders half-hour offsets', () => {
    expect(formatTimezoneOffset(-330)).toBe('+05:30');
  });
});
