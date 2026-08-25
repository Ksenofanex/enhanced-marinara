import { MenuIds } from './context-menu-ids';
import pomodoroTimer from '../core/pomodoro-timer';
import { settingsManager } from '../managers/settings-manager';
import { TimerType } from '../core/pomodoro-settings';
import { calculateRemainingTime, remainingMinutesLabel } from '../core/timer-utils';

export interface MenuItem {
  id: string;
  title: string;
  parentId?: string;
  type?: 'normal' | 'separator';
  isVisible?: () => boolean;
  /** Computed title, re-evaluated on every state change. Falls back to `title`. */
  getTitle?: () => string;
}

export interface MenuGroup {
  items: MenuItem[];
  isVisible?: () => boolean;
}

// Define menu visibility conditions
const isTimerSet = () => pomodoroTimer.isRunning() || pomodoroTimer.isPaused();
const isTimerNotSet = () => !isTimerSet();

/** `"Start Focusing (25m)"` -- surfaces the configured length without a trip to options. */
function withDuration(label: string, type: TimerType): () => string {
  return () => {
    try {
      return `${label} (${settingsManager.getTimerDurationInMinutes(type)}m)`;
    } catch {
      return label;
    }
  };
}

/** `"Pause Timer (12m left)"` -- the badge only has room for the number. */
function withRemaining(label: string): () => string {
  return () => {
    const { endTime } = pomodoroTimer.getCurrentState();
    const remaining = endTime ? calculateRemainingTime(endTime) : null;
    if (remaining === null) return label;

    // Same helper as the badge, so the menu cannot drift a minute away from it.
    return `${label} (${remainingMinutesLabel(remaining)} left)`;
  };
}

// Define menu structure with visibility rules and actions
export const menuStructure: MenuGroup[] = [
  {
    items: [
      {
        id: MenuIds.PAUSE,
        title: 'Pause Timer',
        getTitle: withRemaining('Pause Timer'),
        isVisible: () => pomodoroTimer.isRunning()
      },
      {
        id: MenuIds.RESUME,
        title: 'Resume Timer',
        getTitle: withRemaining('Resume Timer'),
        isVisible: () => pomodoroTimer.isPaused()
      },
      {
        id: MenuIds.STOP,
        title: 'Stop Timer',
        isVisible: () => isTimerSet()
      }
    ],
    isVisible: () => isTimerSet()
  },
  {
    items: [
      {
        id: MenuIds.START_CYCLE,
        title: 'Start Pomodoro Cycle'
      },
      {
        id: MenuIds.START.FOCUS,
        title: 'Start Focusing',
        getTitle: withDuration('Start Focusing', 'focus')
      },
      {
        id: MenuIds.START.SHORT_BREAK,
        title: 'Start Short Break',
        getTitle: withDuration('Start Short Break', 'short-break')
      },
      {
        id: MenuIds.START.LONG_BREAK,
        title: 'Start Long Break',
        getTitle: withDuration('Start Long Break', 'long-break')
      }
    ],
    isVisible: isTimerNotSet
  },
  {
    items: [
      {
        id: MenuIds.RESTART.MENU,
        title: 'Restart Timer',
        isVisible: () => isTimerSet()
      },
      {
        id: MenuIds.RESTART.FOCUS,
        title: 'Start Focusing',
        getTitle: withDuration('Start Focusing', 'focus'),
        parentId: MenuIds.RESTART.MENU
      },
      {
        id: MenuIds.RESTART.SHORT_BREAK,
        title: 'Start Short Break',
        getTitle: withDuration('Start Short Break', 'short-break'),
        parentId: MenuIds.RESTART.MENU
      },
      {
        id: MenuIds.RESTART.LONG_BREAK,
        title: 'Start Long Break',
        getTitle: withDuration('Start Long Break', 'long-break'),
        parentId: MenuIds.RESTART.MENU
      }
    ],
    isVisible: () => isTimerSet()
  },
  {
    items: [
      {
        id: MenuIds.RESTART_CYCLE,
        title: 'Restart Pomodoro Cycle',
        isVisible: () => isTimerSet()
      }
    ]
  },
  {
    items: [
      {
        id: MenuIds.SEPARATOR,
        title: '',
        type: 'separator'
      },
      {
        id: MenuIds.VIEW_HISTORY,
        title: 'Pomodoro History'
      }
      /*
       * No Options entry here on purpose.
       *
       * Chrome and Brave add their own "Options" item to an action's context
       * menu for any extension declaring `options_ui`, so ours only ever
       * duplicated it under a second name. Note the browser's version focuses
       * an already-open options tab without navigating it -- so with the
       * History route open it appears to do nothing. The popup's own button
       * goes through `openOptionsAt` instead, which navigates properly.
       */
    ]
  }
];
