import type {
  Dimensions,
  MediaElement,
  HardwareCapabilityResult,
} from "@/utils/types";

/**
 * Media extraction and capability utilities.
 */

function getMediaWidth(media: MediaElement): number {
  if (!media) return 1;
  if (media instanceof HTMLVideoElement) {
    return media.videoWidth || 1;
  }
  if (media instanceof HTMLImageElement) {
    return media.naturalWidth || 1;
  }
  return 1;
}

function getMediaHeight(media: MediaElement): number {
  if (!media) return 1;
  if (media instanceof HTMLVideoElement) {
    return media.videoHeight || 1;
  }
  if (media instanceof HTMLImageElement) {
    return media.naturalHeight || 1;
  }
  return 1;
}

export function getMediaDimensions(media: MediaElement): Dimensions {
  return {
    width: getMediaWidth(media),
    height: getMediaHeight(media),
  };
}

export function getMediaCurrentTime(media: MediaElement): number {
  if (!media) return 0;
  if (media instanceof HTMLVideoElement) {
    return media.currentTime ?? 0;
  }
  return 0;
}

export function getMediaDuration(media: MediaElement): number {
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

export function getMediaPaused(media: MediaElement): boolean {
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
 * Checks hardware decoding capability via W3C Media Capabilities API.
 */
export async function checkHardwarePlaybackCapability(
  file: File,
): Promise<HardwareCapabilityResult> {
  if (!file?.type?.startsWith("video/")) {
    return {
      supported: true,
      isHardwareConstrained: false,
      bitrateMbps: 0,
    };
  }

  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    let isDone = false;

    const cleanup = () => {
      if (isDone) return;
      isDone = true;
      clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onerror = null;
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };

    const timeout = setTimeout(() => {
      if (isDone) return;
      cleanup();
      resolve({
        supported: false,
        isHardwareConstrained: true,
        bitrateMbps: 0,
      });
    }, 8000);

    video.onerror = () => {
      if (isDone) return;
      cleanup();
      resolve({
        supported: false,
        isHardwareConstrained: true,
        bitrateMbps: 0,
      });
    };

    video.onloadedmetadata = async () => {
      if (isDone) return;
      const duration =
        video.duration && Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : 1;
      const bitrateBps = (file.size * 8) / duration;
      const bitrateMbps = bitrateBps / 1_000_000;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;

      let isConstrained = false;

      if (
        typeof navigator !== "undefined" &&
        navigator.mediaCapabilities &&
        typeof navigator.mediaCapabilities.decodingInfo === "function"
      ) {
        try {
          let contentType = file.type || "video/mp4";
          if (!contentType.includes("codecs")) {
            if (contentType.includes("webm")) {
              contentType = 'video/webm; codecs="vp9"';
            } else {
              contentType = 'video/mp4; codecs="avc1.640028"';
            }
          }

          const config: MediaDecodingConfiguration = {
            type: "file",
            video: {
              contentType,
              width,
              height,
              bitrate: Math.max(1000, Math.round(bitrateBps)),
              framerate: 30,
            },
          };
          const info = await navigator.mediaCapabilities.decodingInfo(config);

          if (!info.supported || !info.smooth) {
            isConstrained = true;
          }
        } catch {
          /* ignore unsupported codec query */
        }
      }

      cleanup();
      const result: HardwareCapabilityResult = {
        supported: true,
        isHardwareConstrained: isConstrained,
        bitrateMbps,
        duration,
      };
      resolve(result);
    };

    video.preload = "metadata";
    video.src = url;
    video.load();
  });
}
