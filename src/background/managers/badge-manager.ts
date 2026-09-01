import { TimerState } from '../core/pomodoro-settings';
import { updateBadge, clearBadge, paintOpeningBadge } from '../ui/extension-badge';

export class BadgeManager {
  public handleStateChange(newState: TimerState): void {
    if (newState.timerStatus === 'stopped') {
      clearBadge();
    } else {
      updateBadge(newState);
    }
  }

  /** The opening paint for a phase that has just begun. See `paintOpeningBadge`. */
  public showOpeningPhase(newState: TimerState): void {
    paintOpeningBadge(newState);
  }
}
