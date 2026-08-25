/**
 * Opens the options page at a route, reusing the tab we last opened.
 *
 * Two opposite bugs made this necessary.
 *
 * The popup's Options button used `chrome.runtime.openOptionsPage()`, which
 * *focuses* an already-open options tab rather than navigating it -- and Chrome
 * matches the options page by path, ignoring the fragment. So with the History
 * route open at `options.html#/history`, pressing Options focused a tab that
 * was already focused and left the hash alone: the button appeared dead.
 *
 * Everywhere else did the reverse, calling `chrome.tabs.create` unconditionally,
 * so every press of History from the popup, the context menu or the keyboard
 * shortcut opened another duplicate tab.
 *
 * Finding the existing tab with `chrome.tabs.query({ url })` would need the
 * broad "tabs" permission, which grants read access to the URL and title of
 * every tab the user has open -- far more than a Pomodoro timer should ask for.
 * Recording the id at creation gets the same result with no permission, exactly
 * as `completion-tabs.ts` does for the phase-completion pages.
 *
 * The id lives in storage rather than memory because the service worker is torn
 * down between events, taking any in-memory value with it.
 */

const OPTIONS_TAB_KEY = 'optionsTabId';

export type OptionsRoute = '#/options' | '#/history';

async function readTabId(): Promise<number | null> {
  try {
    const result = (await chrome.storage.local.get(OPTIONS_TAB_KEY)) as Record<string, unknown>;
    const id = result[OPTIONS_TAB_KEY];
    return typeof id === 'number' ? id : null;
  } catch (error) {
    console.error('[OptionsTab] Error reading tab id:', error);
    return null;
  }
}

async function writeTabId(id: number): Promise<void> {
  try {
    await chrome.storage.local.set({ [OPTIONS_TAB_KEY]: id });
  } catch (error) {
    console.error('[OptionsTab] Error writing tab id:', error);
  }
}

/**
 * Navigates the tracked options tab to `route`, or opens one if there isn't a
 * live tab to reuse.
 *
 * `chrome.tabs.update` rejects when the id refers to a tab the user has since
 * closed, which is the ordinary case rather than an error -- so that path falls
 * through to creating a fresh tab instead of surfacing a failure.
 */
export async function openOptionsAt(route: OptionsRoute): Promise<void> {
  const url = chrome.runtime.getURL(`options.html${route}`);
  const existingId = await readTabId();

  if (existingId !== null) {
    try {
      const tab = await chrome.tabs.update(existingId, { url, active: true });
      // Activating a tab does not raise its window, so a page sitting behind
      // another window would still look like nothing happened.
      if (tab?.windowId !== undefined) {
        await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      }
      return;
    } catch {
      // Tab is gone; fall through and open a new one.
    }
  }

  const tab = await chrome.tabs.create({ url, active: true });
  if (tab.id !== undefined) {
    await writeTabId(tab.id);
  }
}
