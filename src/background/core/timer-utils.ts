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