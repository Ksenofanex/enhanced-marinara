import { DEFAULT_SETTINGS, createDefaultSettings } from './pomodoro-settings';

describe('createDefaultSettings', () => {
  /**
   * The regression this exists for: settings validation used to start from
   * `{ ...DEFAULT_SETTINGS }`, which shares the per-phase objects with the
   * constant. Writing a custom duration therefore rewrote the default itself,
   * and every later "fall back to defaults" returned the contaminated value.
   */
  it('does not share nested objects with DEFAULT_SETTINGS', () => {
    const settings = createDefaultSettings();
    settings.focus.duration = 99;
    settings['long-break'].interval = 99;
    settings.focus.notifications.desktop = false;

    expect(DEFAULT_SETTINGS.focus.duration).toBe(25);
    expect(DEFAULT_SETTINGS['long-break'].interval).toBe(4);
    expect(DEFAULT_SETTINGS.focus.notifications.desktop).toBe(true);
  });

  it('returns independent copies on each call', () => {
    const first = createDefaultSettings();
    const second = createDefaultSettings();
    first.focus.duration = 1;

    expect(second.focus.duration).toBe(25);
  });

  it('matches the defaults it was cloned from', () => {
    expect(createDefaultSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('ships the classic 25/5/15 cycle with a long break every 4th', () => {
    const settings = createDefaultSettings();
    expect(settings.focus.duration).toBe(25);
    expect(settings['short-break'].duration).toBe(5);
    expect(settings['long-break'].duration).toBe(15);
    expect(settings['long-break'].interval).toBe(4);
  });

  it('gives every phase an audible completion sound', () => {
    // These shipped as null, making every transition silent by default.
    const settings = createDefaultSettings();
    expect(settings.focus.notifications.sound).toBeTruthy();
    expect(settings['short-break'].notifications.sound).toBeTruthy();
    expect(settings['long-break'].notifications.sound).toBeTruthy();
  });

  it('leaves ticking off', () => {
    expect(createDefaultSettings().focus.timerSound).toBeNull();
  });
});
