/**
 * Tracks the phase-completion tabs this extension opened.
 *
 * Finding them with `chrome.tabs.query({ url })` requires the broad "tabs"
 * permission, which grants read access to the URL and title of every tab you
 * have open -- far more than a Pomodoro timer needs. Recording the id at
 * creation gets the same result with no permission at all.
 *
 * Ids live in storage rather than memory because the service worker is torn
 * down between phases, taking any in-memory list with it.
 */

const COMPLETION_TABS_KEY = 'completionTabIds';

async function readTabIds(): Promise<number[]> {
  try {
    const result = (await chrome.storage.local.get(COMPLETION_TABS_KEY)) as Record<string, any>;
    const ids = result[COMPLETION_TABS_KEY];
    return Array.isArray(ids) ? ids.filter((id): id is number => typeof id === 'number') : [];
  } catch (error) {
    console.error('[CompletionTabs] Error reading tab ids:', error);
    return [];
  }
}

async function writeTabIds(ids: number[]): Promise<void> {
  try {
    await chrome.storage.local.set({ [COMPLETION_TABS_KEY]: ids });
  } catch (error) {
    console.error('[CompletionTabs] Error writing tab ids:', error);
  }
}

export async function rememberCompletionTab(tabId: number): Promise<void> {
  const ids = await readTabIds();
  if (!ids.includes(tabId)) {
    await writeTabIds([...ids, tabId]);
  }
}

/**
 * Closes every tracked completion tab.
 *
 * Tabs the user already closed themselves make `remove` reject; that is the
 * expected case rather than an error, so each is swallowed individually.
 */
export async function closeTrackedCompletionTabs(): Promise<void> {
  const ids = await readTabIds();
  if (ids.length === 0) return;

  await Promise.all(
    ids.map(id => chrome.tabs.remove(id).catch(() => {}))
  );

  await writeTabIds([]);
}
