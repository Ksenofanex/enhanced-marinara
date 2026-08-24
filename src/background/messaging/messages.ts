import { TimerType } from '../core/pomodoro-settings';
import pomodoroTimer from '../core/pomodoro-timer';
import { TimerError } from '../core/timer-utils';
import { getHistoricalStats } from '../core/pomodoro-history';

interface NextPhaseInfo {
  type: TimerType;
  sessionsToday: number;
}

type MessageAction =
  | { action: 'getNextPhaseInfo' }
  | { action: 'getCurrentTimer' }
  | { action: 'toggleTimer' }
  | { action: 'openHistory' }
  | { action: 'settingsChanged' };

const HANDLED_ACTIONS = [
  'getNextPhaseInfo',
  'getCurrentTimer',
  'toggleTimer',
  'openHistory',
  'settingsChanged',
] as const;

function isMessageAction(message: unknown): message is MessageAction {
  if (!message || typeof message !== 'object') return false;
  const { action } = message as { action: unknown };
  return typeof action === 'string' && (HANDLED_ACTIONS as readonly string[]).includes(action);
}

export function initializeMessageHandlers() {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    // Messages broadcast to every extension context, so this listener also sees
    // traffic bound for the offscreen document and the settings manager.
    // Returning without calling sendResponse leaves the channel free for the
    // intended recipient -- replying here would hijack it.
    if (!isMessageAction(message)) {
      return false;
    }

    try {
      switch (message.action) {
        case 'getNextPhaseInfo': {
          (async () => {
            try {
              // Gate on ready: a page asking right after a worker restart would
              // otherwise be told the timer is stopped with nothing recorded.
              await pomodoroTimer.ready;
              const nextType = pomodoroTimer.getNextType();
              const stats = await getHistoricalStats();

              const response: NextPhaseInfo = {
                type: nextType,
                sessionsToday: stats.daily
              };
              sendResponse(response);
          } catch (error) {
            console.error('Error getting next phase info:', error);
            sendResponse({
              error: error instanceof Error ? error.message : 'Unknown error getting next phase info'
            });
          }
          })();
          return true; // Indicate async response
        }

        case 'getCurrentTimer':
          (async () => {
            try {
              await pomodoroTimer.ready;
              sendResponse(pomodoroTimer.getCurrentState());
            } catch (error) {
              console.error('Error getting current timer:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error getting timer state'
              });
            }
          })();
          return true;

        case 'toggleTimer':
          (async () => {
            try {
              await pomodoroTimer.toggleTimerState();
              sendResponse();
            } catch (error) {
              console.error('Error toggling timer:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error toggling timer'
              });
            }
          })();
          return true;

        case 'openHistory':
          try {
            // Open options page to the history route
            const optionsUrl = chrome.runtime.getURL('options.html#/history');
            chrome.tabs.create({ url: optionsUrl });
            sendResponse();
          } catch (error) {
            console.error('Error opening history:', error);
            sendResponse({ 
              error: error instanceof Error ? error.message : 'Unknown error opening history'
            });
          }
          break;

        case 'settingsChanged':
          // Already a broadcast; re-broadcasting here would loop. The settings
          // manager listens for this directly.
          return false;

        default:
          throw new TimerError(`Unknown action: ${(message as any).action}`);
      }
    } catch (error) {
      console.error('Error handling message:', error);
      sendResponse({ 
        error: error instanceof Error ? error.message : 'Unknown error handling message'
      });
    }
    return true;
  });
} 