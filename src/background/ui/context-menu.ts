import pomodoroTimer from '../core/pomodoro-timer';
import { MenuIds } from './context-menu-ids';
import { menuStructure, MenuItem } from './context-menu-items';
import { withMutex, Mutex } from './mutex';
import { debugLogger } from '../services/debug-logger';
import { openOptionsAt } from '../managers/options-tab';

const menuMutex = new Mutex();

/**
 * Whether this service worker has built the menu yet.
 *
 * Chrome keeps context menu items alive across worker restarts, so re-creating
 * them unconditionally throws "Cannot create item with duplicate id". Building
 * once per worker lifetime -- after clearing whatever a previous worker left
 * behind -- keeps both cases correct.
 */
let menuBuilt = false;

/**
 * Creates one menu item, surfacing failures.
 *
 * `chrome.contextMenus.create` returns the new id *synchronously* and reports
 * problems through `chrome.runtime.lastError` in its callback -- it never
 * throws. The previous version awaited the returned string inside a try/catch,
 * so a failed create (a duplicate id, a missing parent) was silently swallowed
 * and the menu was left half-built with no indication why.
 */
function createMenuItem(item: MenuItem): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.contextMenus.create(
      {
        id: item.id,
        title: item.getTitle?.() ?? item.title,
        type: item.type || 'normal',
        contexts: ['action'],
        parentId: item.parentId,
        visible: item.parentId ? true : false,
      },
      () => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(`Could not create menu item "${item.id}": ${error.message}`));
        else resolve();
      }
    );
  });
}

/** Builds the menu from scratch, discarding anything already registered. */
export async function initializeContextMenu(): Promise<void> {
  await withMutex(menuMutex, async () => {
    try {
      await chrome.contextMenus.removeAll();

      for (const group of menuStructure) {
        for (const item of group.items) {
          await createMenuItem(item);
        }
      }

      menuBuilt = true;
      await applyMenuState();
    } catch (error) {
      menuBuilt = false;
      console.error('Error initializing context menu:', error);
    }
  });
}

/**
 * Syncs visibility and titles with current timer state.
 *
 * Called on every state change, so it must stay cheap -- this used to delegate
 * to a full teardown-and-rebuild, which ran on every timer tick.
 */
export async function refreshContextMenu(): Promise<void> {
  if (!menuBuilt) {
    await initializeContextMenu();
    return;
  }

  await withMutex(menuMutex, async () => {
    try {
      await applyMenuState();
    } catch (error) {
      // The menu was probably cleared out from under us; rebuild next time.
      menuBuilt = false;
      console.error('Error refreshing context menu:', error);
    }
  });
}

async function applyMenuState(): Promise<void> {
  for (const group of menuStructure) {
    const groupVisible = group.isVisible?.() ?? true;

    for (const item of group.items) {
      const visible = groupVisible && (item.isVisible?.() ?? true);
      const title = item.getTitle?.() ?? item.title;

      await chrome.contextMenus.update(item.id,
        item.type === 'separator' ? { visible } : { visible, title }
      );
    }
  }
}

export async function handleContextMenuClick(info: chrome.contextMenus.OnClickData): Promise<void> {
  await debugLogger.log('ContextMenu', 'handleContextMenuClick', 'clicked', {
    menuItemId: info.menuItemId,
  });

  // Every branch is awaited. These were fire-and-forget, so the service worker
  // could be torn down before the action finished persisting.
  switch (info.menuItemId) {
    case MenuIds.PAUSE:
      await pomodoroTimer.pause();
      break;
    case MenuIds.RESUME:
      await pomodoroTimer.resume();
      break;
    case MenuIds.STOP:
      await pomodoroTimer.stop();
      break;
    case MenuIds.START_CYCLE:
    case MenuIds.RESTART_CYCLE:
      await pomodoroTimer.resetCycle();
      break;
    case MenuIds.START.FOCUS:
    case MenuIds.RESTART.FOCUS:
      await pomodoroTimer.start('focus');
      break;
    case MenuIds.START.SHORT_BREAK:
    case MenuIds.RESTART.SHORT_BREAK:
      await pomodoroTimer.start('short-break');
      break;
    case MenuIds.START.LONG_BREAK:
    case MenuIds.RESTART.LONG_BREAK:
      await pomodoroTimer.start('long-break');
      break;
    // Reuses the options tab rather than creating one, so repeated visits
    // navigate the page you already have open instead of stacking duplicates.
    // There is no Options case: the browser supplies that item itself.
    case MenuIds.VIEW_HISTORY:
      await openOptionsAt('#/history');
      break;
  }
}
