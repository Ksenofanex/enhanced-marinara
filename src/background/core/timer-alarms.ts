/**
 * Alarm scheduling for the timer.
 *
 * Manifest V3 service workers are terminated after roughly 30 seconds of
 * inactivity, which takes any `setInterval` down with them. `chrome.alarms` is
 * the only scheduling primitive that survives — Chrome wakes the worker to
 * deliver the alarm.
 *
 * Two alarms are used:
 *
 *  - **phase-end** — a one-shot alarm at the phase's `endTime`. This is the
 *    authoritative completion trigger and fires even if the worker was dead
 *    for the entire phase.
 *  - **tick** — refreshes the toolbar badge, once a minute, *anchored to the
 *    moment the badge's number actually changes*.
 *
 * The anchoring is the point. This used to fire every 30 seconds from whenever
 * the phase happened to start, which meant the badge was right at each tick and
 * wrong until the next one: it read "19m" while the popup counted down through
 * 18:59, resyncing around 18:55. A minute-long period aligned to the boundary
 * updates the badge as the displayed minute rolls over instead of up to half a
 * minute afterwards.
 *
 * MV3 puts a floor under this. Chrome may deliver an alarm late, and a first
 * firing scheduled less than 30 seconds out is not honoured for packed
 * extensions -- so this narrows the gap rather than closing it absolutely. The
 * badge still self-corrects on any other wake-up, so it degrades gracefully.
 */

export const PHASE_END_ALARM = 'marinara-phase-end';
export const TICK_ALARM = 'marinara-tick';

const TICK_PERIOD_MINUTES = 1;

/**
 * Fires a beat *after* the crossing rather than exactly on it.
 *
 * At the instant remaining hits a whole minute the label is still the old
 * number -- `floor(1140 / 60)` is 19 while the clock is about to read 18:59.
 * Waking a moment later means the recomputed value is already the new minute.
 */
const BADGE_TICK_LAG_MS = 250;

/**
 * The instant the badge's minute label next changes for a phase ending at
 * `endTime`.
 *
 * Under a minute remaining there is no further change to schedule -- the badge
 * reads "<1m" until the phase ends -- so this returns `endTime` itself.
 */
export function nextBadgeTick(endTime: number, now: number): number {
  const remainingMs = Math.max(0, endTime - now);
  const wholeMinutes = Math.floor(remainingMs / 60_000);

  if (wholeMinutes === 0) return endTime;
  return endTime - wholeMinutes * 60_000 + BADGE_TICK_LAG_MS;
}

/**
 * How close to the end a phase must be before a precise `setTimeout` is armed
 * alongside the alarm.
 *
 * Alarms are robust but coarse -- Chrome may deliver them late, and packed
 * extensions are clamped to a 30-second granularity. On its own that would ring
 * the bell up to half a minute after the timer actually ended. A short
 * `setTimeout` fires to the millisecond when the worker happens to still be
 * alive; the alarm remains the guaranteed backstop when it is not.
 *
 * Sized to comfortably exceed one tick period so a tick always arms it.
 */
export const PRECISION_WINDOW_MS = 90_000;

/** Schedules completion at `endTime` and starts periodic badge refreshes. */
export function schedulePhase(endTime: number): void {
  chrome.alarms.create(PHASE_END_ALARM, { when: endTime });
  // `when` anchors the first firing to the next minute rollover; the period
  // then keeps every subsequent one on that same beat.
  chrome.alarms.create(TICK_ALARM, {
    when: nextBadgeTick(endTime, Date.now()),
    periodInMinutes: TICK_PERIOD_MINUTES,
  });
}

/** Cancels both alarms. Safe to call when nothing is scheduled. */
export async function clearPhaseAlarms(): Promise<void> {
  await Promise.all([
    chrome.alarms.clear(PHASE_END_ALARM),
    chrome.alarms.clear(TICK_ALARM),
  ]);
}
