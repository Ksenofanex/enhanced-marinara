import { computeStats, getDailyGroups, CompletedSession, PomodoroHistory } from './pomodoro-history';
import { HistoryUtils } from '../utils/history-utils';
import { toEpochMinutes, localDateKey } from '../../shared/date-utils';

/** Tests run pinned to Europe/Istanbul (UTC+3); see jest.config.js. */
const UTC_PLUS_3 = -180;
const UTC_MINUS_8 = 480;

/** Builds a session completed at a given local wall-clock time in UTC+3. */
function sessionAtLocal(iso: string, duration = 25, tzOffset = UTC_PLUS_3): CompletedSession {
  // `iso` is a UTC instant; the caller picks one that lands on the intended
  // local time, keeping the arithmetic explicit rather than hidden in a helper.
  return { timestamp: toEpochMinutes(new Date(iso)), duration, tzOffset };
}

describe('computeStats', () => {
  const now = new Date('2026-08-04T12:00:00Z'); // 2026-08-04 15:00 +03:00, a Tuesday

  it('returns zeros for an empty history', () => {
    const stats = computeStats([], now);
    expect(stats).toEqual({
      daily: 0,
      weekly: 0,
      monthly: 0,
      dailyAvg: 0,
      weeklyAvg: 0,
      monthlyAvg: 0,
    });
  });

  it('counts a session completed earlier today', () => {
    const stats = computeStats([sessionAtLocal('2026-08-04T07:00:00Z')], now);
    expect(stats.daily).toBe(1);
    expect(stats.weekly).toBe(1);
    expect(stats.monthly).toBe(1);
  });

  /**
   * The headline regression. 22:00Z on Aug 3 is 01:00 local on Aug 4 at UTC+3,
   * so it belongs to today -- the old code filed it under yesterday.
   */
  it('counts an early-morning session as today, not yesterday', () => {
    const stats = computeStats([sessionAtLocal('2026-08-03T22:00:00Z')], now);
    expect(stats.daily).toBe(1);
  });

  it('does not count late-evening sessions from yesterday as today', () => {
    // 2026-08-03 23:00 +03:00 is 2026-08-03 20:00Z -- still yesterday locally.
    const stats = computeStats([sessionAtLocal('2026-08-03T20:00:00Z')], now);
    expect(stats.daily).toBe(0);
    expect(stats.weekly).toBe(1);
    expect(stats.monthly).toBe(1);
  });

  /**
   * The "In March" bug: the old counter compared only `getMonth()`, with no
   * year, so any session from the same month in *any* year inflated the total.
   */
  it('does not count a same-month session from a previous year', () => {
    const marchNow = new Date('2026-03-15T12:00:00Z');
    const twoYearsAgo = sessionAtLocal('2024-03-15T12:00:00Z');
    expect(computeStats([twoYearsAgo], marchNow).monthly).toBe(0);
  });

  it('counts sessions from earlier in the same month', () => {
    const stats = computeStats([sessionAtLocal('2026-08-01T09:00:00Z')], now);
    expect(stats.monthly).toBe(1);
    expect(stats.daily).toBe(0);
  });

  it('excludes sessions from the previous month', () => {
    const stats = computeStats([sessionAtLocal('2026-07-31T09:00:00Z')], now);
    expect(stats.monthly).toBe(0);
  });

  it('treats the week as starting on Sunday', () => {
    // 2026-08-04 is a Tuesday, so the week began Sunday 2026-08-02.
    const sunday = sessionAtLocal('2026-08-02T09:00:00Z');
    const saturdayBefore = sessionAtLocal('2026-08-01T09:00:00Z');

    expect(computeStats([sunday], now).weekly).toBe(1);
    expect(computeStats([saturdayBefore], now).weekly).toBe(0);
  });

  it('ignores sessions dated in the future', () => {
    const stats = computeStats([sessionAtLocal('2026-08-05T09:00:00Z')], now);
    expect(stats.daily).toBe(0);
    expect(stats.weekly).toBe(0);
    expect(stats.monthly).toBe(0);
  });

  it('counts several sessions on the same day individually', () => {
    const sessions = [
      sessionAtLocal('2026-08-04T06:00:00Z'),
      sessionAtLocal('2026-08-04T07:00:00Z'),
      sessionAtLocal('2026-08-04T08:00:00Z'),
    ];
    expect(computeStats(sessions, now).daily).toBe(3);
  });

  it('counts two sessions completing in the same minute', () => {
    // Minute-resolution de-duplication used to silently drop the second.
    const instant = '2026-08-04T07:00:00Z';
    const stats = computeStats([sessionAtLocal(instant), sessionAtLocal(instant)], now);
    expect(stats.daily).toBe(2);
  });

  it('honours each session\'s own recorded offset', () => {
    // Same instant; under UTC-8 it is still Aug 3 locally, so not "today".
    const instant = '2026-08-03T22:00:00Z';
    expect(computeStats([sessionAtLocal(instant, 25, UTC_PLUS_3)], now).daily).toBe(1);
    expect(computeStats([sessionAtLocal(instant, 25, UTC_MINUS_8)], now).daily).toBe(0);
  });

  it('computes averages against the span since the oldest session', () => {
    const sessions = [
      sessionAtLocal('2026-07-26T12:00:00Z'), // 9 days before now
      sessionAtLocal('2026-08-04T07:00:00Z'),
    ];
    const stats = computeStats(sessions, now);
    expect(stats.dailyAvg).toBeCloseTo(2 / 9, 2);
  });

  it('never divides by less than one day', () => {
    const stats = computeStats([sessionAtLocal('2026-08-04T11:00:00Z')], now);
    expect(stats.dailyAvg).toBe(1);
  });
});

describe('getDailyGroups', () => {
  /**
   * The heatmap indexes these buckets by formatting the key with a *local*
   * formatter. It previously read them back with `toISOString()`, which shifted
   * every square to the previous day at any timezone east of UTC.
   *
   * Dates are derived from "now" so the assertion holds whenever it runs.
   */
  function historyFor(dates: Date[]): PomodoroHistory {
    return HistoryUtils.encodeHistory(
      dates.map(date => ({
        timestamp: toEpochMinutes(date),
        duration: 25,
        tzOffset: date.getTimezoneOffset(),
      })),
      1
    );
  }

  function localMidnight(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  }

  it('keys buckets by the epoch millis of local midnight', () => {
    const now = new Date();
    // 01:00 local yesterday -- the hour that lands on the previous UTC day.
    const yesterdayEarly = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 1, 0, 0);
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);

    const groups = getDailyGroups(historyFor([yesterdayEarly]), since);

    expect(groups[localMidnight(yesterdayEarly)]).toBe(1);
  });

  it('produces keys whose local date matches the session day', () => {
    const now = new Date();
    const lateEvening = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 23, 30, 0);
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);

    const groups = getDailyGroups(historyFor([lateEvening]), since);
    const [key] = Object.keys(groups);

    expect(localDateKey(new Date(Number(key)))).toBe(localDateKey(lateEvening));
  });

  it('accumulates several sessions onto one day', () => {
    const now = new Date();
    const day = now.getDate() - 1;
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const sessions = [9, 13, 17].map(hour => new Date(now.getFullYear(), now.getMonth(), day, hour));

    const groups = getDailyGroups(historyFor(sessions), since);

    expect(groups[localMidnight(sessions[0])]).toBe(3);
  });

  it('excludes days before the since boundary', () => {
    const now = new Date();
    const old = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30, 12, 0, 0);
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);

    expect(getDailyGroups(historyFor([old]), since)).toEqual({});
  });
});

describe('run-length encoding', () => {
  it('collapses consecutive repeats', () => {
    expect(HistoryUtils.encodeCountedValues([25, 25, 25, 50, 25])).toEqual([
      { value: 25, count: 3 },
      { value: 50, count: 1 },
      { value: 25, count: 1 },
    ]);
  });

  it('round-trips an arbitrary sequence', () => {
    const values = [25, 25, 5, 5, 5, 50, 25];
    expect(HistoryUtils.expandCountedValues(HistoryUtils.encodeCountedValues(values))).toEqual(values);
  });

  it('round-trips an empty sequence', () => {
    expect(HistoryUtils.expandCountedValues(HistoryUtils.encodeCountedValues([]))).toEqual([]);
  });

  it('extends the trailing run rather than appending a duplicate', () => {
    const encoded = [{ value: 25, count: 2 }];
    HistoryUtils.updateCountedValues(encoded, 25);
    expect(encoded).toEqual([{ value: 25, count: 3 }]);
  });
});

describe('decodeHistory', () => {
  const history: PomodoroHistory = {
    completion_timestamps: [100, 200, 300],
    durations: [
      { value: 25, count: 2 },
      { value: 50, count: 1 },
    ],
    timezones: [{ value: UTC_PLUS_3, count: 3 }],
    version: 1,
  };

  it('aligns each timestamp with its own duration and offset', () => {
    expect(HistoryUtils.decodeHistory(history)).toEqual([
      { timestamp: 100, duration: 25, tzOffset: UTC_PLUS_3 },
      { timestamp: 200, duration: 25, tzOffset: UTC_PLUS_3 },
      { timestamp: 300, duration: 50, tzOffset: UTC_PLUS_3 },
    ]);
  });

  it('round-trips through encodeHistory', () => {
    const sessions = HistoryUtils.decodeHistory(history);
    const reencoded = HistoryUtils.encodeHistory(sessions, 1);
    expect(HistoryUtils.decodeHistory(reencoded)).toEqual(sessions);
    expect(reencoded.completion_timestamps).toEqual(history.completion_timestamps);
  });

  it('falls back to the last known value when encoded runs are short', () => {
    // Older builds could leave the runs misaligned with the timestamps; decode
    // must degrade to a sane value rather than yielding undefined.
    const truncated: PomodoroHistory = {
      completion_timestamps: [100, 200, 300],
      durations: [{ value: 25, count: 1 }],
      timezones: [{ value: UTC_PLUS_3, count: 1 }],
      version: 1,
    };
    const decoded = HistoryUtils.decodeHistory(truncated);
    expect(decoded.map(s => s.duration)).toEqual([25, 25, 25]);
    expect(decoded.map(s => s.tzOffset)).toEqual([UTC_PLUS_3, UTC_PLUS_3, UTC_PLUS_3]);
  });

  it('returns nothing for an empty history', () => {
    expect(
      HistoryUtils.decodeHistory({
        completion_timestamps: [],
        durations: [],
        timezones: [],
        version: 1,
      })
    ).toEqual([]);
  });

  it('keeps runs aligned when duplicates are filtered out', () => {
    // What deduplicateHistory does. The old version dropped timestamps while
    // leaving both encoded arrays untouched, misaligning every later read.
    const withDuplicate: PomodoroHistory = {
      completion_timestamps: [100, 100, 300],
      durations: [
        { value: 25, count: 2 },
        { value: 50, count: 1 },
      ],
      timezones: [{ value: UTC_PLUS_3, count: 3 }],
      version: 1,
    };

    const seen = new Set<number>();
    const deduped = HistoryUtils.decodeHistory(withDuplicate).filter(s => {
      if (seen.has(s.timestamp)) return false;
      seen.add(s.timestamp);
      return true;
    });

    const cleaned = HistoryUtils.encodeHistory(deduped, 1);
    expect(cleaned.completion_timestamps).toEqual([100, 300]);
    expect(HistoryUtils.decodeHistory(cleaned)).toEqual([
      { timestamp: 100, duration: 25, tzOffset: UTC_PLUS_3 },
      { timestamp: 300, duration: 50, tzOffset: UTC_PLUS_3 },
    ]);
  });
});
