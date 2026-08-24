export type TimerType = 'focus' | 'short-break' | 'long-break';
export type TimerStatus = 'running' | 'paused' | 'stopped';

export interface TimerSettings {
  duration: number; // Duration in minutes
  timerSound: string | null;
  notifications: {
    desktop: boolean;
    tab: boolean;
    sound: string | null;
  };
}

export interface LongBreakSettings extends TimerSettings {
  interval: number;
}

export interface PomodoroSettings {
  focus: TimerSettings;
  'short-break': TimerSettings;
  'long-break': LongBreakSettings;
}

/** The three timer types, in cycle order. */
export const TIMER_TYPES: TimerType[] = ['focus', 'short-break', 'long-break'];

export type CompletionReason = 'natural' | 'manual' | 'none';

export interface TimerState {
  version: number;      // Version of the timer state format
  timerStatus: TimerStatus;
  timerType: TimerType | null;
  lastCompletedPhaseType: TimerType | null;
  endTime: number | null;
  remainingTime: number | null;  // Remaining time in seconds
  initialDurationMinutes: number | null;  // Duration in minutes that was set when timer started
  sessionsSinceLastLongBreak: number;  // Add this field
  lastSessionDate: string;    // ISO date string of the last completed session
  completionReason: CompletionReason; // Track why timer was stopped
}

/**
 * Default settings.
 *
 * Notification sounds are deliberately non-null. They shipped as `null`, which
 * made every phase transition silent unless you went hunting in the options
 * page -- audio notifications being one of the original's headline features.
 * Ticking stays off by default, since that one is genuinely a matter of taste.
 *
 * Treat this object as immutable; use `createDefaultSettings()` when you need
 * something writable.
 */
export const DEFAULT_SETTINGS: PomodoroSettings = {
  focus: {
    duration: 25, // 25 minutes
    timerSound: null,
    notifications: {
      desktop: true,
      tab: true,
      sound: 'bell'
    }
  },
  'short-break': {
    duration: 5, // 5 minutes
    timerSound: null,
    notifications: {
      desktop: true,
      tab: true,
      sound: 'chime'
    }
  },
  'long-break': {
    duration: 15, // 15 minutes
    interval: 4,
    timerSound: null,
    notifications: {
      desktop: true,
      tab: true,
      sound: 'chime'
    }
  }
};

/**
 * A deep, writable copy of the defaults.
 *
 * Spreading `DEFAULT_SETTINGS` only copies the top level, so the per-phase
 * objects stay shared -- writing to `copy.focus.duration` mutated the constant
 * itself and permanently contaminated the fallbacks.
 */
export function createDefaultSettings(): PomodoroSettings {
  return structuredClone(DEFAULT_SETTINGS);
}
