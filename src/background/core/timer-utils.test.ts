import { remainingMinutesLabel } from './timer-utils';

/**
 * The badge and the popup countdown have to agree.
 *
 * These pin the boundary rather than the happy path: the bug that prompted
 * them showed "25m" on the badge while the popup read 24:53, because the old
 * implementation rounded up and so matched only on the exact minute.
 */
describe('remainingMinutesLabel', () => {
  it('matches the minute digits the popup clock shows', () => {
    // 24:53 -- the case that was reported as "25m" on the badge.
    expect(remainingMinutesLabel(1493)).toBe('24m');
    expect(remainingMinutesLabel(1500)).toBe('25m');
    expect(remainingMinutesLabel(1499)).toBe('24m');
  });

  it('does not round up mid-minute', () => {
    expect(remainingMinutesLabel(61)).toBe('1m');
    expect(remainingMinutesLabel(119)).toBe('1m');
  });

  it('holds at the minute boundary', () => {
    expect(remainingMinutesLabel(120)).toBe('2m');
    expect(remainingMinutesLabel(60)).toBe('1m');
  });

  it('says under a minute rather than falling to 0m', () => {
    expect(remainingMinutesLabel(59)).toBe('<1m');
    expect(remainingMinutesLabel(1)).toBe('<1m');
    expect(remainingMinutesLabel(0)).toBe('<1m');
  });

  it('survives the longest phase settings allow', () => {
    // MAX_DURATION_MINUTES is 24 * 60.
    expect(remainingMinutesLabel(24 * 60 * 60)).toBe('1440m');
  });
});
