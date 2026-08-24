/**
 * Browser file download and upload helpers, shared by the export/import panels.
 *
 * Extracted so the settings panel does not need a second copy of the file
 * dialog dance -- in particular the cancellation handling, which has no
 * reliable native event and is easy to get subtly wrong twice.
 */

/** Offers `content` to the user as a download named `filename`. */
export function downloadFile(content: string, filename: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Prompts for a file and resolves with its text, or null if cancelled.
 *
 * `oncancel` is not fired by every Chrome version, so dismissing the dialog can
 * leave the promise pending forever. The `focusin` fallback notices the page
 * regaining focus and settles as null once the input is still empty a moment
 * later.
 */
export function readTextFile(acceptFileType: string): Promise<string | null> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = acceptFileType;
  input.style.cssText = 'display: none; width: 0; height: 0';

  let cancelTimeout: ReturnType<typeof setTimeout> | null = null;
  let onBodyFocusIn: (() => void) | null = null;

  const cleanup = () => {
    if (cancelTimeout) clearTimeout(cancelTimeout);
    if (input.parentNode) document.body.removeChild(input);
    if (onBodyFocusIn) document.body.removeEventListener('focusin', onBodyFocusIn);
  };

  return new Promise<string | null>((resolve, reject) => {
    input.onchange = e => {
      if (cancelTimeout) clearTimeout(cancelTimeout);

      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) {
        resolve(null);
        return;
      }

      const reader = new FileReader();
      reader.onload = f => resolve(f.target?.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    };

    input.onabort = () => resolve(null);
    input.oncancel = () => resolve(null);
    input.onerror = e => reject(e);

    onBodyFocusIn = () => {
      if (!cancelTimeout) {
        cancelTimeout = setTimeout(() => {
          if (input.value.length === 0) resolve(null);
        }, 5000);
      }
    };

    document.body.addEventListener('focusin', onBodyFocusIn);
    document.body.appendChild(input);
    input.click();
  }).finally(cleanup);
}
