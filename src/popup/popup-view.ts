import {
  PomodoroSettings,
  TimerState,
  TimerType
} from '../background/core/pomodoro-settings';
import { calculateRemainingTime } from '../background/core/timer-utils';

/** Matches the r="70" circle in the popup mockup. */
export const RING_RADIUS = 70;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Pip sizes, and the count at which the row would wrap and has to shrink. */
export const PIP_LARGE = 23;
export const PIP_SMALL = 15;
export const PIP_LARGE_MAX = 10;

/**
 * The phase the popup is describing.
 *
 * The current one while a timer exists, the next one when stopped -- so the
 * stopped popup offers "Start Short Break" when a break is what the cycle owes
 * you, rather than always offering focus.
 */
export function displayPhase(timer: TimerState | null, nextType: TimerType): TimerType {
  if (timer && timer.timerStatus !== 'stopped' && timer.timerType) {
    return timer.timerType;
  }
  return nextType;
}

/**
 * Seconds to show on the clock.
 *
 * Running reads from `endTime` rather than `remainingTime`, because the service
 * worker is suspended while a phase runs and the stored counter goes stale --
 * `calculateRemainingTime` is the same helper the background uses for this.
 * Paused reads the frozen counter, which is authoritative precisely because no
 * time is passing. Stopped shows the configured duration, so the ring reads as
 * a full phase waiting to start.
 */
export function remainingSeconds(
  timer: TimerState | null,
  phase: TimerType,
  settings: PomodoroSettings
): number {
  if (!timer || timer.timerStatus === 'stopped') {
    return settings[phase].duration * 60;
  }
  if (timer.timerStatus === 'paused') {
    return timer.remainingTime ?? 0;
  }
  // `remainingTime` is the second choice rather than the first, but it is not
  // dead: `calculateRemainingTime` returns null on a falsy `endTime`, and
  // falling straight to 0 there would paint a running timer as 00:00 with an
  // empty ring. No current path writes `running` without an `endTime` -- both
  // `start` and `resume` set them in one update -- so this guards a state the
  // timer prevents by construction rather than one seen in practice.
  return calculateRemainingTime(timer.endTime) ?? timer.remainingTime ?? 0;
}

/**
 * Whether the ring should show a live countdown rather than an idle preview.
 *
 * The phase tabs are a selector, not an action: picking one previews that
 * phase without touching the timer. So the ring only counts down when the
 * phase being shown is the phase actually running -- select a different tab
 * mid-session and you get that phase's full duration, sitting idle, while the
 * real timer keeps running untouched in the background.
 */
export function isLivePhase(timer: TimerState | null, shownPhase: TimerType): boolean {
  if (!timer || timer.timerStatus === 'stopped') return false;
  return timer.timerType === shownPhase;
}

/** `25:00`. Minutes are not wrapped into hours; a 90 minute phase reads `90:00`. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * `stroke-dasharray` for the progress arc.
 *
 * The gap is a full circumference so the dash never repeats, and the fraction
 * is clamped: a phase whose duration was shortened mid-session can report more
 * remaining than total, which would otherwise overdraw the ring.
 */
export function arcDashArray(remaining: number, total: number): string {
  const gap = RING_CIRCUMFERENCE.toFixed(2);
  if (total <= 0) return `0 ${gap}`;

  const fraction = Math.min(1, Math.max(0, remaining / total));
  return `${(RING_CIRCUMFERENCE * fraction).toFixed(2)} ${gap}`;
}

/**
 * Tomato size for a given day's count.
 *
 * Never a cap and never a "+N" summary -- see the reasoning in
 * phaseCompletion.tsx, which tried that and rejected it for paying you less the
 * more you did. Bounded by shrinking instead: 10 fit across at 23px, 14 at 15px.
 */
export function pipSize(sessionsToday: number): number {
  return sessionsToday <= PIP_LARGE_MAX ? PIP_LARGE : PIP_SMALL;
}

/** The small caps label inside the ring. */
export function ringLabel(timer: TimerState | null, phase: TimerType): string {
  const status = timer?.timerStatus ?? 'stopped';
  if (status === 'stopped') return 'READY';
  if (status === 'paused') return 'PAUSED';

  switch (phase) {
    case 'focus':
      return 'FOCUSING';
    case 'short-break':
      return 'SHORT BREAK';
    case 'long-break':
      return 'LONG BREAK';
  }
}

/** The primary button's label. */
export function ctaLabel(timer: TimerState | null, phase: TimerType): string {
  const status = timer?.timerStatus ?? 'stopped';
  if (status === 'running') return 'Pause';
  if (status === 'paused') return 'Resume';

  switch (phase) {
    case 'focus':
      return 'Start Focusing';
    case 'short-break':
      return 'Start Short Break';
    case 'long-break':
      return 'Start Long Break';
  }
}

/**
 * The line under the rule.
 *
 * "Until long break" is meaningless on a break and when long breaks are
 * disabled, so both fall through to the day's total instead.
 */
export function subtitle(
  phase: TimerType,
  untilLongBreak: number,
  sessionsToday: number
): string {
  if (phase === 'focus' && untilLongBreak > 0) {
    const noun = untilLongBreak === 1 ? 'Pomodoro' : 'Pomodoros';
    return `${untilLongBreak} ${noun} until long break`;
  }

  const noun = sessionsToday === 1 ? 'Pomodoro' : 'Pomodoros';
  return `${sessionsToday} ${noun} today`;
}
