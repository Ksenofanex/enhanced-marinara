import { TimerType } from './pomodoro-settings';

/**
 * Everything that decides which phase comes next.
 *
 * Kept as a pure function, separate from the timer, because the rule is small,
 * fiddly, and easy to get subtly wrong -- the day-rollover case shipped broken
 * precisely because it lived inline where nothing could test it.
 */
export interface CycleState {
  /** The phase that last ran to completion, or null for a fresh cycle. */
  lastCompletedPhaseType: TimerType | null;
  /** Focus sessions completed since the last long break. */
  sessionsSinceLastLongBreak: number;
  /** Focus sessions per long break. Zero disables long breaks entirely. */
  longBreakInterval: number;
  /**
   * Whether the local calendar day has rolled over since the last session.
   *
   * A new day always starts with focus. Yesterday's trailing phase should not
   * decide today's first one: finishing a focus session in the evening left
   * `lastCompletedPhaseType` set to 'focus', so the next morning's first click
   * on the toolbar icon offered a short break.
   */
  isNewDay: boolean;
}

export function nextPhaseType(state: CycleState): TimerType {
  if (state.isNewDay) {
    return 'focus';
  }

  // Always return to focus after any break.
  if (state.lastCompletedPhaseType === 'short-break' || state.lastCompletedPhaseType === 'long-break') {
    return 'focus';
  }

  // Nothing completed yet: start the cycle.
  if (!state.lastCompletedPhaseType) {
    return 'focus';
  }

  // A focus session just finished, so a break is owed.
  if (state.longBreakInterval > 0 && state.sessionsSinceLastLongBreak >= state.longBreakInterval) {
    return 'long-break';
  }

  return 'short-break';
}
