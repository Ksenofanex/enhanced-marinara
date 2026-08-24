import {
  PomodoroSettings,
  DEFAULT_SETTINGS,
  createDefaultSettings,
  TIMER_TYPES,
  TimerType,
  TimerSettings,
  LongBreakSettings,
} from '../core/pomodoro-settings';
import { debugLogger } from '../services/debug-logger';

export type SettingsField = keyof TimerSettings | 'notifications.desktop' | 'notifications.tab' | 'notifications.sound' | 'interval';

/** Guard rails for user-entered values. */
const MIN_DURATION_MINUTES = 1;
const MAX_DURATION_MINUTES = 24 * 60;
const MAX_LONG_BREAK_INTERVAL = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.round(value), min), max);
}

class SettingsManager {
  private settings: PomodoroSettings = createDefaultSettings();
  private initialized: boolean = false;
  private initializationPromise: Promise<void> | null = null;

  constructor() {
    this.initializationPromise = this.initialize();
    this.setupMessageListener();
  }

  private async initialize(): Promise<void> {
    await this.loadSettings();
    this.initialized = true;
  }

  private async loadSettings(): Promise<void> {
    try {
      const result = (await chrome.storage.local.get(['settings'])) as Record<string, any>;
      if (result.settings) {
        this.settings = this.getValidatedSettings(result.settings);
      } else {
        await this.saveSettings(createDefaultSettings());
      }
    } catch (error) {
      console.error('Error loading settings:', error);
      await this.saveSettings(createDefaultSettings());
    }
  }

  public async waitForInitialization(): Promise<void> {
    if (this.initialized) return;
    if (this.initializationPromise) {
      await this.initializationPromise;
    }
  }

  /**
   * Coerces stored or user-supplied settings into a known-good shape,
   * substituting defaults for anything missing or malformed.
   */
  private getValidatedSettings(settings: any): PomodoroSettings {
    // Deep copy. A shallow spread shares the per-phase objects with
    // DEFAULT_SETTINGS, so the assignments below wrote straight into the
    // constant and permanently contaminated the fallbacks.
    const validatedSettings = createDefaultSettings();

    if (!settings || typeof settings !== 'object') {
      return validatedSettings;
    }

    for (const type of TIMER_TYPES) {
      const incoming = settings[type];
      if (!incoming) continue;

      // Durations are minutes; reject non-positive and absurd values rather
      // than letting them through to produce an un-cancellable timer.
      if (typeof incoming.duration === 'number' && Number.isFinite(incoming.duration)) {
        validatedSettings[type].duration = clamp(incoming.duration, MIN_DURATION_MINUTES, MAX_DURATION_MINUTES);
      }

      if (typeof incoming.timerSound === 'string' || incoming.timerSound === null) {
        validatedSettings[type].timerSound = incoming.timerSound;
      }

      if (incoming.notifications) {
        if (typeof incoming.notifications.desktop === 'boolean') {
          validatedSettings[type].notifications.desktop = incoming.notifications.desktop;
        }
        if (typeof incoming.notifications.tab === 'boolean') {
          validatedSettings[type].notifications.tab = incoming.notifications.tab;
        }
        // null is accepted so a sound can be cleared back to "none"; the
        // previous string-only check made the choice one-way.
        if (typeof incoming.notifications.sound === 'string' || incoming.notifications.sound === null) {
          validatedSettings[type].notifications.sound = incoming.notifications.sound;
        }
      }

      if (type === 'long-break' && typeof incoming.interval === 'number' && Number.isFinite(incoming.interval)) {
        // 0 disables long breaks entirely, which getNextType() already handles.
        (validatedSettings[type] as LongBreakSettings).interval = clamp(incoming.interval, 0, MAX_LONG_BREAK_INTERVAL);
      }
    }

    return validatedSettings;
  }

  public async saveSettings(settings: PomodoroSettings): Promise<void> {
    try {
      const validatedSettings = this.getValidatedSettings(settings);
      await chrome.storage.local.set({ settings: validatedSettings });
      this.settings = validatedSettings;
      await debugLogger.log('SettingsManager', 'saveSettings', 'settings saved', this.settings);
    } catch (error) {
      console.error('Error saving settings:', error);
    }
  }

  public async updateSetting(timerType: TimerType, timerField: SettingsField, updatedValue: any): Promise<void> {
    await debugLogger.log('SettingsManager', 'updateSetting', timerField, { timerType, updatedValue });
    try {
      const newSettings = { ...this.settings };

      // Handle nested fields (e.g., notifications.desktop)
      if (timerField.includes('.')) {
        const [category, field] = timerField.split('.') as ['notifications', 'desktop' | 'tab' | 'sound'];
        (newSettings[timerType][category] as any)[field] = updatedValue;
      } else {
        (newSettings[timerType] as any)[timerField] = updatedValue;
      }

      // Save settings first
      await this.saveSettings(newSettings);

      // Then let other contexts know. This rejects with "Could not establish
      // connection" whenever nothing else happens to be listening, which is not
      // a failure to update the setting -- so it must not propagate.
      chrome.runtime.sendMessage({ action: 'settingsChanged' }).catch(() => {});
    } catch (error) {
      console.error('Error updating setting:', error);
      throw error;
    }
  }

  public getSettings(): PomodoroSettings {
    return { ...this.settings };
  }

  public getTimerDurationInMinutes(timerType: TimerType): number {
    return this.settings[timerType].duration;
  }

  public getTimerDurationInSeconds(timerType: TimerType): number {
    return this.settings[timerType].duration * 60;
  }

  public getLongBreakInterval(): number {
    return this.settings['long-break'].interval;
  }

  /**
   * Reloads settings when another context reports a change.
   *
   * The listener is deliberately NOT `async`. An async listener returns a
   * Promise, and Chrome reads any truthy return value as "I will call
   * sendResponse later, hold the channel open". This one never responds, so
   * every message in the extension had a listener sitting in front of it
   * promising a reply that never came -- senders got `undefined` back.
   *
   * That surfaced as the completion page falling back to its default of
   * "0 Pomodoros today". Returning nothing lets other listeners answer.
   */
  private setupMessageListener(): void {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.action === 'settingsChanged') {
        this.loadSettings().catch(error =>
          console.error('[SettingsManager] Error reloading settings:', error)
        );
      }
      // No return value: this listener never sends a response.
    });
  }
}

// Create and export singleton instance
export const settingsManager = new SettingsManager(); 