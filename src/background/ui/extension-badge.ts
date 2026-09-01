import { TimerState, TimerType } from '../core/pomodoro-settings';
import { calculateRemainingTime, remainingMinutesLabel } from '../core/timer-utils';

/**
 * Badge colours.
 *
 * These were `#ff0000` and `#00ff00` -- pure sRGB primaries, which appear
 * nowhere else in the extension and are not the tomato the rest of the UI is
 * built on. Pure lime was also the worst offender for legibility: white badge
 * text on `#00ff00` is a 1.4:1 contrast ratio, effectively unreadable at 11px.
 *
 * These are the design system's own shades (Tailwind red-700 / green-700),
 * which carry white text at 6.5:1 and 5.0:1 respectively.
 */
const BADGE_FOCUS = '#b91c1c';
const BADGE_BREAK = '#15803d';
const BADGE_TEXT = '#ffffff';

export function updateBadge(timer: TimerState) {
  if (!timer.timerType) {
    chrome.action.setBadgeText({ text: '' });
    return;
  }

  updateBadgeColor(timer.timerType);
  updateBadgeText(timer);
}

/**
 * Paints a phase's opening minute -- the configured duration, before any of it
 * has visibly elapsed.
 *
 * The one place the badge deliberately does *not* read the clock. Starting a
 * 25-minute phase should show "25m" for a beat and then settle to "24m", so the
 * badge confirms the length you started with. Derived from the clock that is a
 * coin toss: `endTime - Date.now()` is still the whole duration only when the
 * storage write ahead of it happened to land inside the same millisecond, so
 * the opening number appeared perhaps half the time. Taking it from the stored
 * count makes it certain; the timer repaints from the clock a fraction of a
 * second later.
 */
export function paintOpeningBadge(timer: TimerState) {
  if (!timer.timerType || timer.timerStatus !== 'running') return;
  if (timer.remainingTime === null || timer.remainingTime === undefined) return;

  updateBadgeColor(timer.timerType);
  chrome.action.setBadgeText({ text: remainingMinutesLabel(timer.remainingTime) });
}

function updateBadgeColor(type: TimerType) {
  chrome.action.setBadgeBackgroundColor({ color: type === 'focus' ? BADGE_FOCUS : BADGE_BREAK });
  // Set explicitly rather than relying on Chrome's automatic contrast pick,
  // which varies by version.
  chrome.action.setBadgeTextColor?.({ color: BADGE_TEXT });
}

function updateBadgeText(timer: TimerState) {
  if (timer.timerStatus === 'paused') {
    // The stored count is the only truth here, precisely because no time is
    // passing: `endTime` still names a moment that will never arrive.
    chrome.action.setBadgeText({ text: '-' });
    return;
  }

  if (timer.timerStatus !== 'running') return;

  /*
   * Read the clock, not `timer.remainingTime`.
   *
   * The stored count is a snapshot, and `start()` writes it as the whole
   * configured duration *before* awaiting a storage write. By the time the
   * badge painted, 25:00 was already 24:59 -- so the badge read "25m" while
   * the popup read 24:59, and the next repaint a minute later computed fresh
   * and produced "23m". The badge appeared to skip a number; what it actually
   * did was spend 24's minute displaying a stale 25.
   *
   * The context menu has always derived from `endTime`
   * (`context-menu-items.ts`). Both surfaces call `remainingMinutesLabel`, so
   * it is sharing the *input* -- not the helper -- that keeps them agreeing.
   */
  const remaining = calculateRemainingTime(timer.endTime) ?? timer.remainingTime;

  // 0 is a real value, not "unknown". Testing for truthiness left the previous
  // minute count on the badge through the final second of a phase.
  if (remaining !== null && remaining !== undefined) {
    chrome.action.setBadgeText({ text: remainingMinutesLabel(remaining) });
  }
}

export function clearBadge() {
  chrome.action.setBadgeText({ text: '' });
}
