/**
 * Canonical date/time conversions.
 *
 * Two units are in play across the extension and mixing them up has been the
 * source of several history bugs:
 *
 *  - **Epoch milliseconds** — what `Date.now()` and `Date#getTime()` return.
 *    Used for timer `endTime`.
 *  - **Epoch minutes** — `floor(epochMs / 60000)`. The on-disk unit for
 *    completion timestamps, kept for compactness and export compatibility.
 *
 * Everything that needs to answer "which calendar day did this happen on?"
 * must go through this module rather than hand-rolling `setHours(0,0,0,0)`.
 */

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

/** Converts a Date to epoch minutes, the on-disk unit for completion timestamps. */
export function toEpochMinutes(date: Date): number {
  return Math.floor(date.getTime() / MS_PER_MINUTE);
}

/** Converts epoch minutes back to a Date. */
export function fromEpochMinutes(epochMinutes: number): Date {
  return new Date(epochMinutes * MS_PER_MINUTE);
}

/**
 * Formats a Date's **local** calendar date as `YYYY-MM-DD`.
 *
 * Deliberately not `toISOString().split('T')[0]` — that yields the *UTC* date,
 * which rolls over at the wrong moment for anyone not on UTC. East of UTC it
 * rolls over early (03:00 local at UTC+3); west of UTC it rolls over late.
 */
export function localDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * The calendar day a recorded session belongs to, as `YYYY-MM-DD`.
 *
 * Uses the timezone offset captured *at completion time* rather than the
 * current one, so a session stays on the day it actually felt like even if you
 * later travel or the clocks shift for DST.
 *
 * `tzOffsetMinutes` follows the `Date#getTimezoneOffset()` convention:
 * minutes to ADD to local time to reach UTC, so it is negative east of UTC
 * (UTC+3 reports -180).
 */
export function sessionDayKey(epochMinutes: number, tzOffsetMinutes: number): string {
  // Shift into a Date whose UTC fields read as the original local wall clock.
  const shifted = new Date((epochMinutes - tzOffsetMinutes) * MS_PER_MINUTE);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The local wall-clock time a session was completed at, as `HH:MM:SS`. */
export function sessionLocalTime(epochMinutes: number, tzOffsetMinutes: number): string {
  const shifted = new Date((epochMinutes - tzOffsetMinutes) * MS_PER_MINUTE);
  const hours = String(shifted.getUTCHours()).padStart(2, '0');
  const minutes = String(shifted.getUTCMinutes()).padStart(2, '0');
  const seconds = String(shifted.getUTCSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/** Parses a `YYYY-MM-DD` key back into a Date at local midnight. */
export function dayKeyToLocalDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Local midnight at the start of the day containing `date`. */
export function startOfLocalDay(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Local midnight at the start of the week containing `date`.
 *
 * `weekStartsOn` uses `Date#getDay()` numbering: 0 = Sunday, 1 = Monday.
 */
export function startOfLocalWeek(date: Date = new Date(), weekStartsOn: number = 0): Date {
  const start = startOfLocalDay(date);
  const diff = (start.getDay() - weekStartsOn + 7) % 7;
  start.setDate(start.getDate() - diff);
  return start;
}

/** Local midnight on the first day of the month containing `date`. */
export function startOfLocalMonth(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Formats a `getTimezoneOffset()` value as an ISO-8601 suffix, e.g. `+03:00`. */
export function formatTimezoneOffset(offsetInMinutes: number): string {
  const sign = offsetInMinutes <= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetInMinutes);
  const hours = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const minutes = String(absOffset % 60).padStart(2, '0');
  return `${sign}${hours}:${minutes}`;
}

/**
 * Whole calendar days from `from`'s local date to `to`'s, ignoring time of day.
 *
 * Never divide a millisecond difference by 24 hours for this. A local day
 * lasts 23 or 25 hours across a DST change (23.5 or 24.5 in Lord Howe), so
 * the quotient drifts off whole numbers and anything that floors it lands on
 * the wrong day -- that is what left a blank column in the heatmap after the
 * November 2026 clock change. Re-reading both local dates as UTC midnights
 * compares them on a clock with no DST, where every day is the same length.
 */
export function calendarDaysBetween(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Zero-based column of `day` in a week-per-column grid that opens on the week
 * containing `start`. Weeks run Sunday to Saturday, matching `getDay()`.
 */
export function weekColumn(start: Date, day: Date): number {
  return Math.floor((calendarDaysBetween(start, day) + start.getDay()) / 7);
}
