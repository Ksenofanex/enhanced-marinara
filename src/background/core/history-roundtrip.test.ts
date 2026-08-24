import { addCompletedSession, getHistoricalStats, getSessionHistory, clearSessionHistory } from './pomodoro-history';

/**
 * End-to-end check of the record -> read path.
 *
 * The unit tests cover `computeStats` against hand-built sessions, which passes
 * happily even if nothing is actually persisted. This exercises the real
 * storage round trip: the completion page reported "0 Pomodoros today"
 * immediately after a session finished.
 */
describe('recording a session then reading stats back', () => {
  beforeEach(async () => {
    await clearSessionHistory();
  });

  it('persists a completed session', async () => {
    await addCompletedSession(25, new Date(), 1000);

    const history = await getSessionHistory();
    expect(history.completion_timestamps).toHaveLength(1);
    expect(history.durations).toEqual([{ value: 25, count: 1 }]);
    expect(history.timezones).toHaveLength(1);
  });

  it('counts a session recorded just now as today', async () => {
    await addCompletedSession(25, new Date(), 1000);

    const stats = await getHistoricalStats();
    expect(stats.daily).toBe(1);
  });

  it('counts several sessions from today', async () => {
    // Anchored to fixed hours of the current local day rather than offset back
    // from "now". Subtracting 90 minutes from the wall clock crosses into
    // yesterday whenever the suite runs shortly after midnight, which made this
    // fail once a day -- the exact day-boundary class of bug these tests exist
    // to catch, reintroduced in the test itself.
    const atHour = (hour: number) => {
      const date = new Date();
      date.setHours(hour, 0, 0, 0);
      return date;
    };

    await addCompletedSession(25, atHour(9), 1);
    await addCompletedSession(25, atHour(10), 2);
    await addCompletedSession(25, atHour(11), 3);

    const stats = await getHistoricalStats();
    expect(stats.daily).toBe(3);
  });

  it('ignores a replayed phase end', async () => {
    await addCompletedSession(25, new Date(), 4242);
    await addCompletedSession(25, new Date(), 4242);

    const stats = await getHistoricalStats();
    expect(stats.daily).toBe(1);
  });

  it('still records when no idempotency key is supplied', async () => {
    await addCompletedSession(25, new Date());
    await addCompletedSession(25, new Date());

    const stats = await getHistoricalStats();
    expect(stats.daily).toBe(2);
  });
});
