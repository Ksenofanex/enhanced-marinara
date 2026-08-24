import { TimerState } from '../core/pomodoro-settings';
import { notifyTimerComplete } from '../notifications/completion-notifications';
import { addCompletedSession } from '../core/pomodoro-history';
import { settingsManager } from './settings-manager';
import { debugLogger } from '../services/debug-logger';
import { rememberCompletionTab, closeTrackedCompletionTabs } from './completion-tabs';

export class CompletionHandler {
  private lastState: TimerState | null = null;

  /**
   * Tracks transitions that only affect presentation.
   *
   * Completion is *not* detected here. `lastState` lives in memory and is lost
   * whenever the service worker is torn down, so diffing against it silently
   * missed completions that fired after a restart -- which, now that phases end
   * on an alarm, is the common case rather than the exception. The timer calls
   * {@link handlePhaseCompletion} explicitly instead.
   */
  public handleStateChange(newState: TimerState): void {
    // Close completion pages and clear notifications when starting any timer
    if (this.isTimerStartEvent(this.lastState, newState)) {
      this.closeCompletionPages().catch(error =>
        console.error('[CompletionHandler] Error closing completion pages:', error)
      );
      this.clearNotifications();
    }

    this.lastState = { ...newState };
  }

  private isTimerStartEvent(oldState: TimerState | null, newState: TimerState): boolean {
    // Close completion pages whenever a timer starts running
    return newState.timerStatus === 'running' && (
      oldState?.timerStatus === 'stopped' || 
      oldState?.timerStatus === 'paused' ||
      !oldState
    );
  }

  /**
   * Records the session and raises the completion notification.
   *
   * Called directly by the timer when a phase ends, so it works identically
   * whether the phase finished with the worker awake or was discovered on an
   * alarm wake-up long afterwards.
   */
  public async handlePhaseCompletion(completedState: TimerState): Promise<void> {
    if (!completedState.timerType) {
      await debugLogger.log('CompletionHandler', 'handlePhaseCompletion', 'no timer type - returning');
      return;
    }

    await debugLogger.log('CompletionHandler', 'handlePhaseCompletion', 'started', {
      type: completedState.timerType,
      initialDurationMinutes: completedState.initialDurationMinutes,
      endTime: completedState.endTime ? new Date(completedState.endTime).toISOString() : null
    });

    // Wait for settings to be loaded and get the current settings for this timer type
    await settingsManager.waitForInitialization();
    const settings = settingsManager.getSettings();
    const timerSettings = settings[completedState.timerType];

    // Store history for focus sessions FIRST (before notification so count is correct)
    if (completedState.timerType === 'focus') {
      // A missing or zero `initialDurationMinutes` used to skip the write
      // entirely, so a Pomodoro the user had just earned vanished without a
      // trace. `validateTimerState` only checks that the key is present, not
      // that it holds a usable number, so this was reachable from any state
      // written by an older build. Falling back to the configured duration
      // records a session that is slightly approximate rather than none at all.
      const recordedDuration =
        typeof completedState.initialDurationMinutes === 'number' && completedState.initialDurationMinutes > 0
          ? completedState.initialDurationMinutes
          : settingsManager.getTimerDurationInMinutes('focus');

      if (recordedDuration !== completedState.initialDurationMinutes) {
        await debugLogger.log('CompletionHandler', 'handlePhaseCompletion', 'missing duration on completed focus phase - using configured value', {
          initialDurationMinutes: completedState.initialDurationMinutes,
          recordedDuration,
        });
      }

      // Record against the moment the phase actually ended, not "now". A phase
      // that expired while the worker was asleep is only discovered on the next
      // wake-up, which can be minutes -- or a calendar day -- later.
      const completedAt = completedState.endTime ? new Date(completedState.endTime) : new Date();
      await addCompletedSession(recordedDuration, completedAt, completedState.endTime ?? undefined);
      await debugLogger.log('CompletionHandler', 'handlePhaseCompletion', 'focus session stored successfully');
    }

    // Show desktop notification and play sound if enabled (AFTER session is recorded)
    await notifyTimerComplete(completedState.timerType, timerSettings);

    await this.closeCompletionPages();

    if (timerSettings.notifications.tab) {
      await this.openCompletionPage();
    }

    await debugLogger.log('CompletionHandler', 'handlePhaseCompletion', 'completed');
  }

  private async closeCompletionPages(): Promise<void> {
    await closeTrackedCompletionTabs();
  }

  private async openCompletionPage(): Promise<void> {
    try {
      // Position the new tab next to the active one. `index` is not a
      // protected property, so this needs no "tabs" permission -- unlike
      // querying by URL, which is why the ids are tracked instead.
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

      const newTab = await chrome.tabs.create({
        url: chrome.runtime.getURL('phaseComplete.html'),
        active: true,
        index: activeTab ? activeTab.index + 1 : undefined
      });

      if (newTab.id !== undefined) {
        await rememberCompletionTab(newTab.id);
      }
    } catch (error) {
      console.error('[CompletionHandler] Error opening completion page:', error);

      const fallbackTab = await chrome.tabs.create({
        url: chrome.runtime.getURL('phaseComplete.html'),
        active: true
      });
      if (fallbackTab.id !== undefined) {
        await rememberCompletionTab(fallbackTab.id);
      }
    }
  }

  private clearNotifications(): void {
    // Clear any existing pomodoro completion notifications
    chrome.notifications.clear('pomodoro-complete');
  }

} 