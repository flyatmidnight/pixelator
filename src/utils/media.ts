/**
 * Media extraction and capability utilities.
 */

export function getMediaWidth(
  media: HTMLVideoElement | HTMLImageElement | null | undefined,
): number {
  if (!media) return 1;
  if (media instanceof HTMLVideoElement) {
    return media.videoWidth || 1;
  }
  if (media instanceof HTMLImageElement) {
    return media.naturalWidth || 1;
  }
  return 1;
}

export function getMediaHeight(
  media: HTMLVideoElement | HTMLImageElement | null | undefined,
): number {
  if (!media) return 1;
  if (media instanceof HTMLVideoElement) {
    return media.videoHeight || 1;
  }
  if (media instanceof HTMLImageElement) {
    return media.naturalHeight || 1;
  }
  return 1;
}

export function getMediaCurrentTime(
  media: HTMLVideoElement | HTMLImageElement | null | undefined,
): number {
  if (!media) return 0;
  if (media instanceof HTMLVideoElement) {
    return media.currentTime ?? 0;
  }
  return 0;
}

export function getMediaDuration(
  media: HTMLVideoElement | HTMLImageElement | null | undefined,
): number {
  if (!media) return 0;
  if (media instanceof HTMLVideoElement) {
    return media.duration ?? 0;
  }
  return 0;
}

export function getDynamicSeekTime(duration: number): number {
  const d = Math.max(duration, 0) || 100;
  return Math.max(1, Math.min(10, Math.round(d / 10)));
}

export function getMediaPaused(
  media: HTMLVideoElement | HTMLImageElement | null | undefined,
): boolean {
  if (!media) return true;
  if (media instanceof HTMLVideoElement) {
    return media.paused ?? true;
  }
  return true;
}

/**
 * Normalizes file MIME type based on extension for mobile browsers that drop MIME types.
 */
export function resolveMediaFile(file: File): File {
  if (file.type.startsWith("video/") || file.type.startsWith("image/")) {
    return file;
  }

  if (/\.(mp4|webm|mov|avi|mkv|m4v|3gp)$/i.test(file.name)) {
    Object.defineProperty(file, "type", {
      value: "video/mp4",
      writable: false,
    });
    return file;
  }
  if (/\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|tiff|avif)$/i.test(file.name)) {
    Object.defineProperty(file, "type", {
      value: "image/jpeg",
      writable: false,
    });
    return file;
  }
  return file;
}

/**
 * Checks whether the browser's native media pipeline can decode and play the file directly.
 */
export async function canBrowserPlay(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(url);
    const timeout = setTimeout(() => {
      cleanup();
      resolve(false);
    }, 3000);
    video.onloadedmetadata = () => {
      clearTimeout(timeout);
      cleanup();
      resolve(true);
    };
    video.onerror = () => {
      clearTimeout(timeout);
      cleanup();
      resolve(false);
    };
    video.src = url;
    video.load();
  });
}
