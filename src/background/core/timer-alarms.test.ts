import { nextBadgeTick } from './timer-alarms';

/**
 * The badge has to change its number at the same moment the popup's clock
 * changes its minute digits.
 *
 * The bug these pin: a tick every 30 seconds from an arbitrary start left the
 * badge reading "19m" while the popup counted down through 18:59, resyncing
 * around 18:55. Each case below therefore asserts on the *remaining time at
 * the moment the tick fires*, which is what actually decides the label.
 */

const MINUTE = 60_000;

/** Remaining seconds at the instant the scheduled tick fires. */
function remainingAtTick(remainingMs: number): number {
  const now = 1_700_000_000_000;
  const endTime = now + remainingMs;
  return Math.floor((endTime - nextBadgeTick(endTime, now)) / 1000);
}

describe('nextBadgeTick', () => {
  it('fires just after the minute rolls over, not on it', () => {
    // 19:00.5 remaining: the next change is half a second away, and by the
    // time it fires the clock reads 18:59 -- so the badge recomputes to 18m.
    expect(Math.floor(remainingAtTick(19 * MINUTE + 500) / 60)).toBe(18);
  });

  it('lands on the boundary from anywhere inside a minute', () => {
    // Early, middle and late in the same minute all schedule the same crossing.
    for (const offsetMs of [1, 30_000, 59_000]) {
      expect(Math.floor(remainingAtTick(18 * MINUTE + offsetMs) / 60)).toBe(17);
    }
  });

  it('is always in the future for a live phase', () => {
    const now = 1_700_000_000_000;
    for (const remainingMs of [MINUTE + 1, 5 * MINUTE, 25 * MINUTE]) {
      expect(nextBadgeTick(now + remainingMs, now)).toBeGreaterThan(now);
    }
  });

  it('schedules nothing past the end once under a minute', () => {
    const now = 1_700_000_000_000;
    // "<1m" is the label for the whole final minute, so there is no further
    // change to wake for -- the phase-end alarm takes over.
    expect(nextBadgeTick(now + 59_000, now)).toBe(now + 59_000);
    expect(nextBadgeTick(now + 1, now)).toBe(now + 1);
  });

  it('does not run backwards on an endTime already past', () => {
    const now = 1_700_000_000_000;
    expect(nextBadgeTick(now - 5_000, now)).toBe(now - 5_000);
  });
});
