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
