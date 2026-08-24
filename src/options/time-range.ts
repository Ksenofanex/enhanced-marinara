/**
 * Formatting for the Daily Distribution tooltip.
 *
 * Extracted from the chart component so it can be tested. It shipped wrong in
 * two ways that were invisible at the 1 HR and 2 HR intervals and only showed
 * up at 15 and 30 minutes.
 */

/** A bucket's position within the day, as encoded on each chart data point. */
export interface BucketTime {
  /** Hour with a single-letter suffix, e.g. `7p` or `12a`. */
  hourWithAmPm: string;
  /** Minutes past that hour where the bucket starts. */
  minutesInToTheHour: number;
}

/** Converts `7p` / `12a` into a 24-hour number. */
export function parseHour(hourWithAmPm: string): number {
  const hour = parseInt(hourWithAmPm.slice(0, -1), 10);
  const isMorning = hourWithAmPm.slice(-1) === 'a';

  if (isMorning) return hour === 12 ? 0 : hour;
  return hour === 12 ? 12 : hour + 12;
}

/** `7:15pm`. Minutes are real, not assumed. */
export function formatClockTime(hours24: number, minutes: number): string {
  const suffix = hours24 >= 12 ? 'pm' : 'am';
  const displayHour = hours24 % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, '0')}${suffix}`;
}

/**
 * The span a bucket covers, e.g. `7:15pm-7:30pm`.
 *
 * Previously this read only the hour and hard-coded `:00` for the minutes, so
 * every 15-minute bucket inside the 7pm hour reported itself as
 * "7:00pm-7:00pm" -- the same start and end, and the same string for four
 * different buckets.
 */
export function formatTimeRange(bucket: BucketTime, intervalInMinutes: number): string {
  const startHour = parseHour(bucket.hourWithAmPm);
  const startMinutes = startHour * 60 + bucket.minutesInToTheHour;
  // Wrap past midnight so a late bucket ends at 12:00am rather than 24:00.
  const endMinutes = (startMinutes + intervalInMinutes) % (24 * 60);

  const start = formatClockTime(Math.floor(startMinutes / 60), startMinutes % 60);
  const end = formatClockTime(Math.floor(endMinutes / 60), endMinutes % 60);

  return `${start}-${end}`;
}
