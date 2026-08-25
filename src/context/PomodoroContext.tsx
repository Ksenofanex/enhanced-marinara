import React, { createContext, useContext, useState, useEffect } from 'react';
import { PomodoroSettings, TimerState, TimerType, DEFAULT_SETTINGS } from '../background/core/pomodoro-settings';
import { settingsManager } from '../background/managers/settings-manager';

interface PomodoroContextType {
  settings: PomodoroSettings;
  currentTimer: TimerState | null;
  timerInfo: { type: TimerType; sessionsToday: number } | null;
  updateSettings: () => Promise<void>;
}

const PomodoroContext = createContext<PomodoroContextType | undefined>(undefined);

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PomodoroSettings>(DEFAULT_SETTINGS);
  const [currentTimer, setCurrentTimer] = useState<TimerState | null>(null);
  const [timerInfo, setTimerInfo] = useState<{ type: TimerType; sessionsToday: number } | null>(null);

  const updateSettings = async () => {
    await settingsManager.waitForInitialization();
    setSettings(settingsManager.getSettings());
  };

  /**
   * Asks the background for the next phase and today's count.
   *
   * Falling back to `sessionsToday: 0` is a last resort -- it renders a
   * confident but wrong "0 Pomodoros today" -- so the failure is logged
   * loudly and the fetch is repeated whenever history changes.
   */
  const refreshTimerInfo = () => {
    chrome.runtime.sendMessage({ action: 'getNextPhaseInfo' }, (response: any) => {
      if (chrome.runtime.lastError) {
        console.error('[Pomodoro] Error getting timer info:', chrome.runtime.lastError.message);
        setTimerInfo(prev => prev ?? { type: 'focus', sessionsToday: 0 });
        return;
      }
      if (!response || 'error' in response) {
        console.error('[Pomodoro] Invalid response getting timer info:', response);
        setTimerInfo(prev => prev ?? { type: 'focus', sessionsToday: 0 });
        return;
      }
      setTimerInfo(response as { type: TimerType; sessionsToday: number });
    });
  };

  useEffect(() => {
    // Load initial settings
    updateSettings();

    refreshTimerInfo();

    /*
     * Timer state comes from storage, not from a message.
     *
     * `getCurrentTimer` awaits `pomodoroTimer.ready` in the service worker, and
     * MV3 tears that worker down after ~30s idle -- so asking it means waiting
     * for a cold boot before anything can paint. For the popup, "idle for 30
     * seconds" is the normal case rather than an edge case.
     *
     * `chrome.storage.local` is served by the browser process and skips the
     * worker entirely. It is already treated as the source of truth by the
     * onChanged listener below, which the background feeds through
     * `TimerStateStorage.saveState` on every change.
     */
    chrome.storage.local.get(['timer'], (result: { timer?: TimerState }) => {
      if (chrome.runtime.lastError) {
        console.error('Error reading timer from storage:', chrome.runtime.lastError.message);
        return;
      }
      // Only seed; never clobber a fresher value the onChanged listener may
      // have already delivered while this read was in flight.
      setCurrentTimer(prev => prev ?? result.timer ?? null);
    });

    /*
     * Settings are seeded the same way. `settingsManager.waitForInitialization`
     * reads the same `settings` key, but going through the manager means
     * waiting on its init; this is a direct read purely so the ring can show
     * the right duration on frame one. `updateSettings()` above still runs and
     * remains authoritative.
     */
    chrome.storage.local.get(['settings'], (result: { settings?: PomodoroSettings }) => {
      if (chrome.runtime.lastError) {
        console.error('Error reading settings from storage:', chrome.runtime.lastError.message);
        return;
      }
      if (result.settings) {
        setSettings(prev => (prev === DEFAULT_SETTINGS ? result.settings! : prev));
      }
    });

    const handleMessage = (message: any) => {
      if (message.action === 'settingsChanged') {
        updateSettings();
      }
    };

    chrome.runtime.onMessage.addListener(handleMessage);

    /**
     * Storage is the live feed for both the timer and the session count.
     *
     * This used to listen for a `timerStateChanged` broadcast, which nothing in
     * the extension ever sent -- so `currentTimer` was fetched once on mount and
     * then frozen. Starting a phase from this page left the button still
     * reading "Start Focusing". It went unnoticed because starting a timer also
     * closes the completion tab, which hid the stale render unless the "new tab
     * notification" setting was off.
     *
     * The background already persists every state change through
     * `TimerStateStorage.saveState`, so watching the `timer` key needs no new
     * broadcast and cannot drift from what the background actually did.
     */
    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.timer) {
        setCurrentTimer((changes.timer.newValue as TimerState) ?? null);
      }
      // Re-read the count whenever a session lands, so a page that was opened a
      // moment too early corrects itself instead of showing a stale zero.
      if (changes.pomodoroHistory) {
        refreshTimerInfo();
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const value = {
    settings,
    currentTimer,
    timerInfo,
    updateSettings
  };

  return (
    <PomodoroContext.Provider value={value}>
      {children}
    </PomodoroContext.Provider>
  );
}

export function usePomodoroContext() {
  const context = useContext(PomodoroContext);
  if (context === undefined) {
    throw new Error('usePomodoroContext must be used within a PomodoroProvider');
  }
  return context;
} 