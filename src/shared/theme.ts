/**
 * Appearance handling for the extension's pages.
 *
 * The preference lives in `localStorage` rather than `chrome.storage`, and
 * deliberately so: `chrome.storage` is async, which means the page would paint
 * in the wrong theme and then correct itself -- a visible flash on every open.
 * `localStorage` reads synchronously, so a small inline script in the page head
 * can apply the class before first paint.
 */

export type Theme = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'marinara-theme';

export function isTheme(value: unknown): value is Theme {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

/** Whether a given preference should render dark right now. */
export function resolvesToDark(theme: Theme): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Applies the preference to the document, without persisting it. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', resolvesToDark(theme));
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Persisting is best-effort; the class below still applies for this page.
  }
  applyTheme(theme);
}

/**
 * Re-applies the theme when the OS preference changes.
 *
 * Only has a visible effect while the preference is 'system'. Returns an
 * unsubscribe function.
 */
export function watchSystemTheme(): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => applyTheme(getStoredTheme());
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
