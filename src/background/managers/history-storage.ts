import { PomodoroHistory } from '../core/pomodoro-history';

const STORAGE_KEY = 'pomodoroHistory';

/**
 * `endTime` of the most recently recorded phase.
 *
 * Kept outside the history object so it never leaks into export files, and
 * persisted rather than held in memory because the service worker that would
 * hold it is torn down between phases.
 */
const LAST_PHASE_END_KEY = 'lastRecordedPhaseEnd';

const CURRENT_VERSION = 1;

export class PomodoroHistoryStorage {
  /**
   * Creates empty history object with initialized arrays
   */
  private createEmptyHistory(): PomodoroHistory {
    return {
      completion_timestamps: [],
      durations: [],
      timezones: [],
      version: CURRENT_VERSION
    };
  }

  public async saveHistory(history: PomodoroHistory): Promise<void> {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: history });
    } catch (error) {
      console.error('Error saving history:', error);
      throw error;
    }
  }

  public async loadHistory(): Promise<PomodoroHistory> {
    try {
      const result = (await chrome.storage.local.get(STORAGE_KEY)) as Record<string, any>;
      const history = result[STORAGE_KEY];
      
      if (!history) {
        return this.createEmptyHistory();
      }
      
      // Ensure all required arrays exist and have the correct structure
      return {
        completion_timestamps: Array.isArray(history.completion_timestamps) ? history.completion_timestamps : [],
        durations: Array.isArray(history.durations) ? history.durations : [],
        timezones: Array.isArray(history.timezones) ? history.timezones : [],
        version: history.version || CURRENT_VERSION
      };
    } catch (error) {
      console.error('Error loading history:', error);
      return this.createEmptyHistory();
    }
  }

  public async clearHistory(): Promise<void> {
    try {
      await chrome.storage.local.remove([STORAGE_KEY, LAST_PHASE_END_KEY]);
    } catch (error) {
      console.error('Error clearing history:', error);
      throw error;
    }
  }

  /** `endTime` of the last phase written to history, or null if none. */
  public async getLastRecordedPhaseEnd(): Promise<number | null> {
    try {
      const result = (await chrome.storage.local.get(LAST_PHASE_END_KEY)) as Record<string, any>;
      const value = result[LAST_PHASE_END_KEY];
      return typeof value === 'number' ? value : null;
    } catch (error) {
      console.error('Error loading last recorded phase end:', error);
      return null;
    }
  }

  public async setLastRecordedPhaseEnd(endTime: number): Promise<void> {
    try {
      await chrome.storage.local.set({ [LAST_PHASE_END_KEY]: endTime });
    } catch (error) {
      console.error('Error saving last recorded phase end:', error);
    }
  }
}
