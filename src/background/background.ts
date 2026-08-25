import pomodoroTimer from './core/pomodoro-timer';
import { initializeContextMenu, handleContextMenuClick } from './ui/context-menu';
import { initializeMessageHandlers } from './messaging/messages';
import { deduplicateHistory } from './core/pomodoro-history';
import { debugLogger } from './services/debug-logger';
import { openOptionsAt } from './managers/options-tab';

/**
 * Every listener below is registered synchronously at the top level, which is
 * required in Manifest V3 -- the service worker is torn down when idle and
 * respawned by the event itself, so a listener added inside an async callback
 * can miss the very event that woke the worker.
 *
 * Handlers then await `pomodoroTimer.ready` before touching state, because at
 * the moment an event arrives the freshly-constructed timer still holds
 * default state and has not yet read storage.
 */

async function setupContextMenu(): Promise<void> {
  try {
    await initializeContextMenu();
  } catch (error) {
    console.error('[Background] Error initializing context menu:', error);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await debugLogger.log('Background', 'onInstalled', 'extension installed/updated');

  await setupContextMenu();

  // Clean up stale notifications from a previous extension session
  try {
    await chrome.notifications.clear('pomodoro-complete');
  } catch (error) {
    console.error('[Background] Error clearing notifications:', error);
  }

  // Repair any duplicates left by older builds. A no-op on fresh installs, but
  // the previous implementation of this routine corrupted the run-length arrays
  // rather than fixing them, so anything it touched needs re-encoding.
  try {
    const { removed } = await deduplicateHistory();
    if (removed > 0) {
      await debugLogger.log('Background', 'onInstalled', 'removed duplicate history entries', { removed });
    }
  } catch (error) {
    console.error('[Background] Error deduplicating history:', error);
  }
});

// Context menus do not survive a browser restart, so rebuild them on startup.
chrome.runtime.onStartup.addListener(async () => {
  await debugLogger.log('Background', 'onStartup', 'browser started');
  await setupContextMenu();
});

// Initialize message handlers
initializeMessageHandlers();

/**
 * Phase completion and badge refreshes both arrive here.
 *
 * This is the load-bearing listener: it is what makes a timer survive the
 * service worker being suspended mid-phase.
 */
chrome.alarms.onAlarm.addListener(async (alarm) => {
  try {
    await pomodoroTimer.handleAlarm(alarm.name);
  } catch (error) {
    console.error('[Background] Error handling alarm:', error);
  }
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info) => {
  try {
    await handleContextMenuClick(info);
  } catch (error) {
    console.error('[Background] Error handling context menu click:', error);
  }
});

/*
 * There is deliberately no `chrome.action.onClicked` listener.
 *
 * The manifest sets `action.default_popup`, and Chrome fires the popup or the
 * click listener, never both -- so a listener here would be dead code that
 * looks alive. Clicking the icon opens the popup; the popup's own button sends
 * `toggleTimer`. The one-click start/pause that used to live here is still
 * available through the keyboard shortcuts below and the context menu.
 */

/**
 * Keyboard shortcuts.
 *
 * The manifest only *suggests* bindings -- Chrome owns the real ones, and the
 * user may reassign or clear any of them at chrome://extensions/shortcuts. So
 * every branch here has to tolerate never being invoked, and none of them may
 * be the only route to their action. Each has an equivalent in the context
 * menu.
 *
 * Optional chaining guards the preview harness, where `chrome.commands` is not
 * present; in the real extension the manifest key guarantees it exists.
 */
chrome.commands?.onCommand.addListener(async (command) => {
  await debugLogger.log('Background', 'commands.onCommand', 'shortcut pressed', { command });

  try {
    switch (command) {
      case 'toggle-timer':
        await pomodoroTimer.toggleTimerState();
        break;
      case 'start-focus':
        // Ignores cycle position on purpose. The point of a dedicated key is to
        // start focusing right now, not to be told a break is owed first.
        await pomodoroTimer.start('focus');
        break;
      case 'stop-timer':
        await pomodoroTimer.stop();
        break;
      case 'open-history':
        await openOptionsAt('#/history');
        break;
    }
  } catch (error) {
    console.error('[Background] Error handling command:', error);
  }
});

// Handle notification clicks - start next timer
chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId !== 'pomodoro-complete') return;

  await debugLogger.log('Background', 'notifications.onClicked', 'NOTIFICATION CLICKED');
  try {
    await chrome.notifications.clear(notificationId);
    await pomodoroTimer.toggleTimerState();
  } catch (error) {
    console.error('[Background] Error handling notification click:', error);
  }
});
