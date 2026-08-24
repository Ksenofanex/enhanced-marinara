// Manages offscreen document for audio playback in service worker

/**
 * Marker on every message bound for the offscreen document.
 *
 * `chrome.runtime.sendMessage` broadcasts to *all* extension contexts, so
 * without this the options page and phase-completion page also receive audio
 * traffic and have to filter it out.
 */
export const OFFSCREEN_TARGET = 'offscreen-audio';

class OffscreenAudioManager {
  private offscreenDocumentPath = 'offscreen.html';

  /**
   * In-flight creation, shared by concurrent callers.
   *
   * Two callers could otherwise both pass the `getContexts` check and race into
   * `createDocument`, which throws "Only a single offscreen document may be
   * created". Alarm wake-ups make concurrent calls likelier than they look.
   */
  private creating: Promise<void> | null = null;

  private async hasOffscreenDocument(): Promise<boolean> {
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType],
      documentUrls: [chrome.runtime.getURL(this.offscreenDocumentPath)],
    });
    return existingContexts.length > 0;
  }

  private async ensureOffscreenDocument(): Promise<void> {
    if (await this.hasOffscreenDocument()) return;

    if (!this.creating) {
      this.creating = chrome.offscreen
        .createDocument({
          url: this.offscreenDocumentPath,
          reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
          justification: 'Playing timer sounds and notification sounds',
        })
        .catch(async (error: Error) => {
          // Lost a race with another caller; that is fine as long as it exists.
          if (!(await this.hasOffscreenDocument())) throw error;
        })
        .finally(() => {
          this.creating = null;
        });
    }

    await this.creating;
  }

  private async sendMessage(action: string, data?: unknown): Promise<unknown> {
    await this.ensureOffscreenDocument();
    return chrome.runtime.sendMessage({ target: OFFSCREEN_TARGET, action, data });
  }

  /**
   * Sends only if the offscreen document already exists.
   *
   * Used for stop actions, so that stopping silence doesn't spin up a document
   * purely to tell it to do nothing.
   */
  private async sendIfPresent(action: string, data?: unknown): Promise<void> {
    if (!(await this.hasOffscreenDocument())) return;
    await chrome.runtime.sendMessage({ target: OFFSCREEN_TARGET, action, data });
  }

  public async startTimerSound(soundName: string): Promise<void> {
    await this.sendMessage('startTimerSound', { soundName });
  }

  public async stopTimerSound(): Promise<void> {
    await this.sendIfPresent('stopTimerSound');
  }

  public async startNoise(type: 'white' | 'pink' | 'brown', volume: number = 0.1): Promise<void> {
    await this.sendMessage('startNoise', { type, volume });
  }

  public async stopNoise(): Promise<void> {
    await this.sendIfPresent('stopNoise');
  }

  public async playNotificationSound(soundName: string): Promise<void> {
    await this.sendMessage('playNotificationSound', { soundName });
  }
}

export const offscreenAudioManager = new OffscreenAudioManager();
