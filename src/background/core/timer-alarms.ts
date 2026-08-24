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
 *  - **tick** — a periodic alarm that only refreshes the toolbar badge. The
 *    badge renders whole minutes, so a 30-second period is more than enough
 *    resolution; it exists so the badge doesn't sit visibly stale.
 *
 * Note that `periodInMinutes` below 1 is only honoured for unpacked
 * extensions. That is exactly our case, and the badge self-corrects on any
 * other wake-up anyway, so a clamped period would degrade gracefully.
 */

export const PHASE_END_ALARM = 'marinara-phase-end';
export const TICK_ALARM = 'marinara-tick';

const TICK_PERIOD_MINUTES = 0.5;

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
  chrome.alarms.create(TICK_ALARM, { periodInMinutes: TICK_PERIOD_MINUTES });
}

/** Cancels both alarms. Safe to call when nothing is scheduled. */
export async function clearPhaseAlarms(): Promise<void> {
  await Promise.all([
    chrome.alarms.clear(PHASE_END_ALARM),
    chrome.alarms.clear(TICK_ALARM),
  ]);
}
