import { formatTimeRange, formatClockTime, parseHour } from './time-range';

describe('parseHour', () => {
  it('maps morning hours', () => {
    expect(parseHour('7a')).toBe(7);
    expect(parseHour('11a')).toBe(11);
  });

  it('maps afternoon hours', () => {
    expect(parseHour('7p')).toBe(19);
    expect(parseHour('11p')).toBe(23);
  });

  it('handles both noons', () => {
    expect(parseHour('12a')).toBe(0);
    expect(parseHour('12p')).toBe(12);
  });
});

describe('formatClockTime', () => {
  it('shows real minutes rather than assuming :00', () => {
    expect(formatClockTime(19, 15)).toBe('7:15pm');
    expect(formatClockTime(19, 45)).toBe('7:45pm');
  });

  it('zero-pads minutes', () => {
    expect(formatClockTime(9, 5)).toBe('9:05am');
  });

  it('renders midnight and noon as 12', () => {
    expect(formatClockTime(0, 0)).toBe('12:00am');
    expect(formatClockTime(12, 0)).toBe('12:00pm');
  });
});

describe('formatTimeRange', () => {
  /**
   * The reported bug. Every 15-minute bucket in the 7pm hour rendered
   * "7:00pm-7:00pm" -- identical start and end, and identical across all four
   * buckets -- because the minutes were hard-coded to :00.
   */
  it('distinguishes the four quarter-hour buckets in one hour', () => {
    const quarters = [0, 15, 30, 45].map(minutesInToTheHour =>
      formatTimeRange({ hourWithAmPm: '7p', minutesInToTheHour }, 15)
    );

    expect(quarters).toEqual([
      '7:00pm-7:15pm',
      '7:15pm-7:30pm',
      '7:30pm-7:45pm',
      '7:45pm-8:00pm',
    ]);
    expect(new Set(quarters).size).toBe(4);
  });

  it('never reports the same start and end', () => {
    for (const interval of [15, 30, 60, 120]) {
      for (const minutesInToTheHour of [0, 15, 30, 45]) {
        const range = formatTimeRange({ hourWithAmPm: '8p', minutesInToTheHour }, interval);
        const [start, end] = range.split('-');
        expect(start).not.toBe(end);
      }
    }
  });

  it('handles the half-hour buckets', () => {
    expect(formatTimeRange({ hourWithAmPm: '8p', minutesInToTheHour: 0 }, 30)).toBe('8:00pm-8:30pm');
    expect(formatTimeRange({ hourWithAmPm: '8p', minutesInToTheHour: 30 }, 30)).toBe('8:30pm-9:00pm');
  });

  it('still formats the hourly intervals it used to get right by accident', () => {
    expect(formatTimeRange({ hourWithAmPm: '7p', minutesInToTheHour: 0 }, 60)).toBe('7:00pm-8:00pm');
    expect(formatTimeRange({ hourWithAmPm: '7p', minutesInToTheHour: 0 }, 120)).toBe('7:00pm-9:00pm');
  });

  it('wraps past midnight instead of running to 24:00', () => {
    expect(formatTimeRange({ hourWithAmPm: '11p', minutesInToTheHour: 45 }, 15)).toBe('11:45pm-12:00am');
    expect(formatTimeRange({ hourWithAmPm: '11p', minutesInToTheHour: 0 }, 120)).toBe('11:00pm-1:00am');
  });

  it('formats the first bucket of the day', () => {
    expect(formatTimeRange({ hourWithAmPm: '12a', minutesInToTheHour: 0 }, 15)).toBe('12:00am-12:15am');
  });
});
