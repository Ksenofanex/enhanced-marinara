import { TimerState } from '../core/pomodoro-settings';
import { refreshContextMenu } from '../ui/context-menu';

export class ContextMenuManager {
  public async handleStateChange(_newState: TimerState): Promise<void> {
    try {
      // Update in place. This used to rebuild the whole menu from scratch on
      // every state change -- which, on the old one-second tick, meant tearing
      // it down and recreating all thirteen items sixty times a minute.
      await refreshContextMenu();
    } catch (error) {
      console.error('Error updating context menu:', error);
    }
  }
}
