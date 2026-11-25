/**
 * Checks if document is currently in fullscreen mode (standard or webkit).
 */
export function isFullscreenActive(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as unknown as {
    fullscreenElement?: Element;
    webkitFullscreenElement?: Element;
  };
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Requests fullscreen for an element with webkit fallback.
 */
export async function requestElementFullscreen(el: HTMLElement): Promise<void> {
  if (isFullscreenActive()) return;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else {
      const webkitEl = el as unknown as {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      await webkitEl.webkitRequestFullscreen?.();
    }
  } catch {
    // Browser may reject without user gesture; fullscreen state still applies
  }
}

/**
 * Exits fullscreen on document with webkit fallback.
 */
export async function exitDocumentFullscreen(): Promise<void> {
  if (!isFullscreenActive() || typeof document === "undefined") return;
  try {
    const doc = document as unknown as {
      exitFullscreen?: () => Promise<void>;
      webkitExitFullscreen?: () => Promise<void>;
    };
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else {
      await doc.webkitExitFullscreen?.();
    }
  } catch {}
}
