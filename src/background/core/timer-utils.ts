import { TimerType } from './pomodoro-settings';

export class TimerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimerError';
  }
}

export function calculateRemainingTime(endTime: number | null): number | null {
  if (!endTime) return null;
  
  if (typeof endTime !== 'number' || isNaN(endTime)) {
    throw new TimerError('Invalid end time provided');
  }

  // An endTime already in the past is expected, not suspicious: the service
  // worker is suspended while a phase runs, so it routinely wakes up late and
  // `reconcileRunningPhase` settles the difference.
  return Math.max(0, Math.floor((endTime - Date.now()) / 1000));
}

/**
 * How much time is left, for the badge and the context menu.
 *
 * Floors rather than rounding up, so the number always equals the minute digits
 * of the countdown the popup is showing. Rounding up disagreed with it for 59
 * seconds out of every 60 -- at 24:53 the badge read "25m" -- and matched only
 * on the exact minute boundary.
 *
 * The usual argument for rounding up is to stop the badge sitting at "0m"
 * through the final minute. The sub-minute case is handled explicitly instead,
 * which costs nothing and keeps the two surfaces in agreement.
 */
export function remainingMinutesLabel(seconds: number): string {
  if (seconds < 60) return '<1m';
  return `${Math.floor(seconds / 60)}m`;
}

// Validation functions
export function validateTimerState(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  
  const requiredFields = [
    'version',
    'timerStatus',
    'timerType',
    'lastCompletedPhaseType',
    'endTime',
    'remainingTime',
    'lastSessionDate'
  ];
  
  return requiredFields.every(field => field in (state as object));
} 