import React, { useState } from 'react';
import { TimerType } from '../background/core/pomodoro-settings';
import { settingsManager, SettingsField } from '../background/managers/settings-manager';
import { usePomodoroContext } from '../context/PomodoroContext';
import { audioPreview } from '../shared/audio-preview';
import { Theme, getStoredTheme, setTheme } from '../shared/theme';
import KeyboardShortcuts from './KeyboardShortcuts';

const PlayIcon = () => (
  <img src="/images/play.svg" alt="" width="16" height="16" className="inline-block dark:invert" />
);

/**
 * Inline so the disc can take the page accent.
 *
 * This was `check.svg` with a `dark:invert` class. That file hard-codes
 * `fill:#080`, and inverting green yields magenta -- the toast showed a purple
 * checkmark in dark mode. `currentColor` follows the wrapper's text colour
 * instead, which needs no per-theme filter and cannot invert into a hue that
 * appears nowhere else in the extension.
 */
const CheckIcon = () => (
  <svg viewBox="0 0 512 512" className="w-4 h-4 flex-none text-red-700 dark:text-red-500" aria-hidden="true">
    <circle cx="256" cy="256" r="233" fill="currentColor" />
    <g fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round">
      <line x1="154.7" y1="266.1" x2="228" y2="339.4" />
      <line x1="222" y1="339.4" x2="369.7" y2="188.2" />
    </g>
  </svg>
);

/**
 * `4` -> `4th`, `2` -> `2nd`.
 *
 * The interval dropdown hard-coded a `th` suffix, so the first two options read
 * "Every 2th break" and "Every 3th break".
 */
function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

const SectionHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-2xl font-normal text-red-700 dark:text-red-400 mb-3 pb-1 border-b border-gray-400 dark:border-gray-700">
    {children}
  </h2>
);

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-base text-gray-700 dark:text-gray-300 w-36 flex-none">{children}</span>
);

/**
 * Toggle switch standing in for a native checkbox.
 *
 * The visual is driven entirely by CSS sibling selectors on `.mk-track`, so the
 * real `<input>` stays in the DOM and keeps its keyboard and screen-reader
 * behaviour rather than being replaced by a clickable `<div>`.
 */
const Toggle: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <label className="flex items-center gap-3 cursor-pointer w-fit">
    <span className="mk-toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="mk-track" />
    </span>
    <span className="text-base text-gray-700 dark:text-gray-300">{label}</span>
  </label>
);

const Settings: React.FC = () => {
  const [showSettingsSaved, setShowSettingsSaved] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() => getStoredTheme());
  const { settings, updateSettings } = usePomodoroContext();

  // Local state for input values during editing
  // null = not editing, string = user is editing (including empty string)
  const [inputValues, setInputValues] = useState<{
    focusDuration: string | null;
    shortBreakDuration: string | null;
    longBreakDuration: string | null;
    longBreakInterval: string | null;
  }>({
    focusDuration: null,
    shortBreakDuration: null,
    longBreakDuration: null,
    longBreakInterval: null
  });

  // Helper functions
  const isEmpty = (value: string): boolean => value.trim() === '';

  const isValidNumber = (value: string): boolean => {
    if (isEmpty(value)) return false; // Empty is not valid but not an error
    const num = parseInt(value);
    return !isNaN(num) && num >= 1;
  };

  const isInvalidNumber = (field: keyof typeof inputValues): boolean => {
    const value = inputValues[field];
    if (value === null) return false; // Not editing
    return !isEmpty(value) && !isValidNumber(value);
  };

  const getDisplayValue = (field: keyof typeof inputValues, settingsValue: number): string => {
    // If user is editing (local value is not null), show exactly what they typed
    if (inputValues[field] !== null) return inputValues[field];
    // Otherwise show the stored settings value
    return String(settingsValue || '');
  };

  const handleInputChange = (field: keyof typeof inputValues, value: string) => {
    setInputValues(prev => ({ ...prev, [field]: value }));
  };

  const handleInputBlur = async (
    field: keyof typeof inputValues,
    timerType: TimerType,
    settingsField: SettingsField,
    value: string,
    currentValue: number
  ) => {
    const trimmedValue = value.trim();

    if (isEmpty(trimmedValue)) {
      // User left it empty - revert to stored value
      setInputValues(prev => ({ ...prev, [field]: null }));
      return;
    }

    if (isValidNumber(trimmedValue)) {
      // Only write when the number actually differs. Merely focusing a field
      // and clicking away is not an edit, and treating it as one wrote an
      // identical value to storage and flashed "Settings saved" at someone who
      // had changed nothing.
      if (parseInt(trimmedValue) !== currentValue) {
        await handleSettingChange(timerType, settingsField, parseInt(trimmedValue));
      }
      setInputValues(prev => ({ ...prev, [field]: null }));
    } else {
      // Invalid value - keep it visible briefly with error styling, then revert
      setTimeout(() => {
        setInputValues(prev => ({ ...prev, [field]: null }));
      }, 1500);
    }
  };

  const flashSaved = () => {
    setShowSettingsSaved(true);
    setTimeout(() => setShowSettingsSaved(false), 3000);
  };

  const handleSettingChange = async (
    timerType: TimerType,
    field: SettingsField,
    value: any
  ) => {
    try {
      await settingsManager.updateSetting(timerType, field, value);
      await updateSettings();
      flashSaved();
    } catch (error) {
      console.error('Error updating setting:', error);
    }
  };

  const handleSoundChange = async (
    timerType: TimerType,
    field: SettingsField,
    value: string | null
  ) => {
    await handleSettingChange(timerType, field, value);

    // Play sound preview in background (fire and forget)
    if (value) {
      audioPreview.playSound(value).catch(error => {
        console.error('Error playing sound preview:', error);
      });
    }
  };

  const handleThemeChange = (next: Theme) => {
    setTheme(next);
    setThemeState(next);
  };

  const timerSounds = [
    { name: 'None', value: '' },
    { name: 'Stopwatch', value: 'stopwatch' },
    { name: 'Wristwatch', value: 'wristwatch' },
    { name: 'Clock', value: 'clock' },
    { name: 'Wall Clock', value: 'wall-clock' },
    { name: 'Desk Clock', value: 'desk-clock' },
    { name: 'Wind-up Clock', value: 'wind-up-clock' },
    { name: 'Metronome', value: 'metronome' },
    { name: 'Wood Block', value: 'wood-block' },
    { name: 'Pulse', value: 'pulse' },
    { name: 'Mechanical', value: 'tick1' },
    { name: 'White Noise', value: 'white-noise' },
    { name: 'Pink Noise', value: 'pink-noise' },
    { name: 'Brown Noise', value: 'brown-noise' }
  ];

  const notificationSounds = [
    { name: 'None', value: '' },
    { name: 'Tone', value: 'tone' },
    { name: 'Digital Watch', value: 'digital-watch' },
    { name: 'Analog Alarm Clock', value: 'analog-alarm-clock' },
    { name: 'Digital Alarm Clock', value: 'digital-alarm-clock' },
    { name: 'Electronic Chime', value: 'chime' },
    { name: 'Gong 1', value: 'gong' },
    { name: 'Gong 2', value: 'gong-2' },
    { name: 'Computer Magic', value: 'computer-magic' },
    { name: 'Fire Pager', value: 'fire-pager' },
    { name: 'Glass Ping', value: 'glass-ping' },
    { name: 'Music Box', value: 'music-box' },
    { name: 'Pin Drop', value: 'pin-drop' },
    { name: 'Robot Blip 1', value: 'robot-blip-1' },
    { name: 'Robot Blip 2', value: 'robot-blip' },
    { name: 'Ship Bell', value: 'bell' },
    { name: 'Train Horn', value: 'train-horn' },
    { name: 'Bike Horn', value: 'bike-horn' },
    { name: 'Ding', value: 'ding' }
  ];

  // Prevent rendering with undefined settings
  if (!settings || !settings.focus || !settings['short-break'] || !settings['long-break']) {
    return (
      <div className="mt-2 max-w-2xl mx-auto text-center py-8">
        <div className="text-gray-600 dark:text-gray-400">Loading settings...</div>
      </div>
    );
  }

  // No autoFocus. Opening a settings page should not put a caret in a field --
  // it stole the cursor on every visit, and the first click anywhere else blurred
  // the input, which counted as an edit and raised a "Settings saved" toast for
  // a change nobody made.
  const durationField = (field: keyof typeof inputValues, timerType: TimerType) => (
    <div className="flex items-center gap-3">
      <FieldLabel>Duration</FieldLabel>
      <input
        type="number"
        min="1"
        max="999"
        className={`mk-input w-20 ${isInvalidNumber(field) ? 'border-red-500 bg-red-50 dark:bg-red-950' : ''}`}
        value={getDisplayValue(field, settings[timerType].duration)}
        onChange={e => handleInputChange(field, e.target.value)}
        onBlur={e => handleInputBlur(field, timerType, 'duration', e.target.value, settings[timerType].duration)}
      />
      <span className="text-base text-gray-500 dark:text-gray-400">minutes</span>
    </div>
  );

  const completionBlock = (timerType: TimerType) => (
    <div>
      <div className="text-base mb-2 text-gray-700 dark:text-gray-300">When complete:</div>
      <div className="space-y-2.5 pl-6">
        <Toggle
          checked={settings[timerType].notifications.desktop}
          onChange={checked => handleSettingChange(timerType, 'notifications.desktop', checked)}
          label="Show desktop notification"
        />
        <Toggle
          checked={settings[timerType].notifications.tab}
          onChange={checked => handleSettingChange(timerType, 'notifications.tab', checked)}
          label="Show new tab notification"
        />
        <div className="flex items-center gap-3">
          <span className="text-base text-gray-700 dark:text-gray-300">Play sound</span>
          <select
            value={settings[timerType].notifications.sound || ''}
            onChange={e => handleSoundChange(timerType, 'notifications.sound', e.target.value || null)}
            className="mk-input min-w-[12rem]"
          >
            {notificationSounds.map(sound => (
              <option key={sound.value || 'none'} value={sound.value}>
                {sound.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  const themeOptions: { value: Theme; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' }
  ];

  return (
    <form className="mt-2 max-w-2xl mx-auto">
      {/* Appearance sits first: it is a single row, so it costs almost no
          vertical space, and below the three phase sections it was far enough
          down that the theme control could be missed entirely. */}
      <div className="mb-8">
        <SectionHeading>Appearance</SectionHeading>
        <div className="flex items-center gap-3">
          <FieldLabel>Theme</FieldLabel>
          <div className="inline-flex rounded-md border border-gray-300 dark:border-gray-600 overflow-hidden">
            {themeOptions.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleThemeChange(option.value)}
                aria-pressed={theme === option.value}
                className={`px-4 py-1.5 text-sm transition-colors ${
                  theme === option.value
                    ? 'bg-red-700 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Focus Section */}
      <div className="mb-8">
        <SectionHeading>Focus</SectionHeading>
        <div className="space-y-4">
          {durationField('focusDuration', 'focus')}

          <div className="flex items-center gap-3">
            <FieldLabel>Timer sound</FieldLabel>
            <select
              value={settings.focus.timerSound || ''}
              onChange={e => handleSoundChange('focus', 'timerSound', e.target.value || null)}
              className="mk-input w-64"
            >
              <option value="">None</option>
              <optgroup label="Periodic Beat">
                {timerSounds.slice(1, -3).map(sound => (
                  <option key={sound.value} value={sound.value}>{sound.name}</option>
                ))}
              </optgroup>
              <optgroup label="Ambient Noise">
                {timerSounds.slice(-3).map(sound => (
                  <option key={sound.value} value={sound.value}>{sound.name}</option>
                ))}
              </optgroup>
            </select>
            {settings.focus.timerSound && (
              <button
                type="button"
                aria-label="Preview timer sound"
                className="mk-input px-2.5 grid place-items-center"
                onClick={() => audioPreview.playSound(settings.focus.timerSound!).catch(console.error)}
              >
                <PlayIcon />
              </button>
            )}
          </div>

          {completionBlock('focus')}
        </div>
      </div>

      {/* Short Break Section */}
      <div className="mb-8">
        <SectionHeading>Short Break</SectionHeading>
        <div className="space-y-4">
          {durationField('shortBreakDuration', 'short-break')}
          {completionBlock('short-break')}
        </div>
      </div>

      {/* Long Break Section */}
      <div className="mb-8">
        <SectionHeading>Long Break</SectionHeading>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <FieldLabel>Take a long break</FieldLabel>
            <select
              value={settings['long-break'].interval}
              onChange={e => handleSettingChange('long-break', 'interval', parseInt(e.target.value))}
              className="mk-input w-64"
            >
              <option value={0}>Never</option>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                <option key={num} value={num}>Every {ordinal(num)} break</option>
              ))}
            </select>
          </div>

          <fieldset
            disabled={settings['long-break'].interval === 0}
            className="space-y-4 disabled:opacity-50"
          >
            {durationField('longBreakDuration', 'long-break')}
            {completionBlock('long-break')}
          </fieldset>
        </div>
      </div>

      {/* Last: this is about the settings rather than being one, so it should
          not sit between the phases it describes. */}
      <div className="mb-8">
        <SectionHeading>Keyboard Shortcuts</SectionHeading>
        <KeyboardShortcuts />
      </div>

      {/*
        Saved confirmation. Deliberately quiet: settings save on every keystroke
        commit, so this fires constantly, and a large green pill with a 32px
        checkmark was celebrating something entirely routine.
      */}
      {showSettingsSaved && (
        <div
          role="status"
          className="fixed bottom-6 right-6 flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-sm text-gray-600 shadow-sm cursor-pointer dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
          onClick={() => setShowSettingsSaved(false)}
        >
          <CheckIcon />
          Settings saved
        </div>
      )}
    </form>
  );
};

export default Settings;
