/*
 * Applies the saved theme before first paint, so no page flashes the wrong one.
 *
 * This lived inline in each page's <head> and never ran once. Manifest V3
 * enforces `script-src 'self'` on extension pages, which forbids inline
 * scripts -- and unlike MV2 you cannot opt out, since Chrome rejects a manifest
 * carrying 'unsafe-inline'. Every load logged a CSP violation and fell through
 * to `applyTheme(getStoredTheme())` in the page bundle, which runs after the
 * bundle has parsed: precisely the flash this is meant to prevent.
 *
 * An external same-origin file satisfies 'self'. Loaded as a plain synchronous
 * <script src> in <head>, it still blocks parsing and therefore still runs
 * before anything is painted, so the original intent survives intact.
 *
 * Deliberately duplicates the logic in src/shared/theme.ts rather than
 * importing it: this has to execute before any bundle loads, so it cannot be
 * part of one. Keep the two in sync -- THEME_STORAGE_KEY and the 'system'
 * default are the parts that matter.
 */
(function () {
  try {
    var stored = localStorage.getItem('marinara-theme') || 'system';
    var dark = stored === 'dark' || (stored === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
