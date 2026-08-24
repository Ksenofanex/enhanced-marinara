import { offscreenAudioManager } from './offscreen-audio-manager';

/**
 * Ticking-sound control for the running phase.
 *
 * Deliberately holds no "is it playing?" flag. The offscreen document outlives
 * the service worker, so any such flag would be wrong exactly when it matters
 * most -- after a restart, with audio still playing and the worker convinced
 * nothing is. The offscreen document is the single source of truth and treats a
 * repeat request for the sound it is already playing as a no-op.
 */
export class TimerAudioService {
  public async startTimerSound(soundName: string): Promise<void> {
    if (!soundName) {
      await this.stopTimerSound();
      return;
    }

    try {
      await offscreenAudioManager.startTimerSound(soundName);
    } catch (error) {
      console.error(`Error starting timer sound ${soundName}:`, error);
    }
  }

  public async stopTimerSound(): Promise<void> {
    try {
      await offscreenAudioManager.stopTimerSound();
    } catch (error) {
      console.error('Error stopping timer sound:', error);
    }
  }
}

// Create and export singleton instance
export const timerAudioService = new TimerAudioService();
