/**
 * Lightweight console logging for the background worker.
 *
 * This used to persist every entry to `chrome.storage.local`, doing a full
 * read-modify-write of a 1000-entry array on each call -- several times per
 * state change, on every alarm tick and every menu click. The Debug tab that
 * consumed those logs is gone, so the storage round-trip was pure overhead on
 * the hot path.
 *
 * The async signature is kept so call sites can continue to `await` it.
 */
class DebugLogger {
  /**
   * Flip to true while diagnosing something; output goes to the service
   * worker console (chrome://extensions -> "service worker").
   */
  private enabled = false;

  public async log(component: string, functionName: string, message: string, data?: unknown): Promise<void> {
    if (!this.enabled) return;
    console.log(`[${component}][${functionName}] ${message}`, data ?? '');
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }
}

export const debugLogger = new DebugLogger();
