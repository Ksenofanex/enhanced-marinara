import { TimerState, TimerType } from '../core/pomodoro-settings';
import { remainingMinutesLabel } from '../core/timer-utils';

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

function updateBadgeColor(type: TimerType) {
  chrome.action.setBadgeBackgroundColor({ color: type === 'focus' ? BADGE_FOCUS : BADGE_BREAK });
  // Set explicitly rather than relying on Chrome's automatic contrast pick,
  // which varies by version.
  chrome.action.setBadgeTextColor?.({ color: BADGE_TEXT });
}

function updateBadgeText(timer: TimerState) {
  if (timer.timerStatus === 'paused') {
    chrome.action.setBadgeText({ text: '-' });
    return;
  }

  // `remainingTime` of 0 is a real value, not "unknown". Testing it for
  // truthiness left the previous minute count on the badge through the final
  // second of a phase.
  if (timer.timerStatus === 'running' && timer.remainingTime !== null && timer.remainingTime !== undefined) {
    // Shared with the context menu so the two never disagree, and floored so
    // the badge matches the minute digits in the popup's countdown.
    chrome.action.setBadgeText({ text: remainingMinutesLabel(timer.remainingTime) });
  }
}

export function clearBadge() {
  chrome.action.setBadgeText({ text: '' });
}
