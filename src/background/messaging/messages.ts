import { TimerType } from '../core/pomodoro-settings';
import pomodoroTimer from '../core/pomodoro-timer';
import { TimerError } from '../core/timer-utils';
import { getHistoricalStats } from '../core/pomodoro-history';
import { openOptionsAt } from '../managers/options-tab';

interface NextPhaseInfo {
  type: TimerType;
  sessionsToday: number;
}

type MessageAction =
  | { action: 'getNextPhaseInfo' }
  | { action: 'getCurrentTimer' }
  | { action: 'toggleTimer' }
  | { action: 'stopTimer' }
  | { action: 'startPhase'; type: TimerType }
  | { action: 'openHistory' }
  | { action: 'openOptions' }
  | { action: 'settingsChanged' };

const HANDLED_ACTIONS = [
  'getNextPhaseInfo',
  'getCurrentTimer',
  'toggleTimer',
  'stopTimer',
  'startPhase',
  'openHistory',
  'openOptions',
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

        case 'stopTimer':
          (async () => {
            try {
              // No argument: `stop(reason)` defaults to 'manual', which is
              // correct here. Passing 'natural' would record the phase as
              // having run to completion.
              await pomodoroTimer.stop();
              sendResponse();
            } catch (error) {
              console.error('Error stopping timer:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error stopping timer'
              });
            }
          })();
          return true;

        case 'startPhase':
          (async () => {
            try {
              // Deliberately ignores cycle position, matching the `start-focus`
              // keyboard shortcut: picking a phase by name means starting that
              // phase, not being told a different one is owed first.
              await pomodoroTimer.start(message.type);
              sendResponse();
            } catch (error) {
              console.error('Error starting phase:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error starting phase'
              });
            }
          })();
          return true;

        case 'openHistory':
          (async () => {
            try {
              await openOptionsAt('#/history');
              sendResponse();
            } catch (error) {
              console.error('Error opening history:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error opening history'
              });
            }
          })();
          return true;

        case 'openOptions':
          (async () => {
            try {
              // Not `chrome.runtime.openOptionsPage()`: that focuses an already
              // open options tab without navigating it, so pressing Options
              // while the History route was open did nothing at all.
              await openOptionsAt('#/options');
              sendResponse();
            } catch (error) {
              console.error('Error opening options:', error);
              sendResponse({
                error: error instanceof Error ? error.message : 'Unknown error opening options'
              });
            }
          })();
          return true;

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