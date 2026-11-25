import type {
  Dimensions,
  MediaElement,
  HardwareCapabilityResult,
  TrackedMediaElement,
} from "@/utils/types";
import { scanUniversalContainerMetadata } from "@/utils/universalScanner";

export type { TrackedMediaElement };

/**
 * Media extraction and capability utilities.
 */

function getMediaWidth(media: MediaElement): number {
  if (!media) return 0;
  if (media instanceof HTMLVideoElement) return media.videoWidth || 0;
  if (media instanceof HTMLImageElement) return media.naturalWidth || 0;
  return 0;
}

function getMediaHeight(media: MediaElement): number {
  if (!media) return 0;
  if (media instanceof HTMLVideoElement) return media.videoHeight || 0;
  if (media instanceof HTMLImageElement) return media.naturalHeight || 0;
  return 0;
}

export function getMediaDimensions(media: MediaElement): Dimensions {
  return { width: getMediaWidth(media), height: getMediaHeight(media) };
}

export function getMediaCurrentTime(media: MediaElement): number {
  return media instanceof HTMLVideoElement ? (media.currentTime ?? 0) : 0;
}

export function getMediaDuration(media: MediaElement): number {
  return media instanceof HTMLVideoElement ? (media.duration ?? 0) : 0;
}

export function getDynamicSeekTime(duration: number): number {
  const d = Math.max(duration, 0) || 100;
  return Math.max(1, Math.min(10, Math.round(d / 10)));
}

/**
 * Checks whether media playback has reached or passed its effective end,
 * taking into account video.ended, tracked playback flags, and duration boundary tolerances.
 */
export function isPlaybackEnded(
  video: HTMLVideoElement | TrackedMediaElement | null | undefined,
  duration: number,
  currentTime?: number,
  tolerance: number = 0.005,
): boolean {
  if (!video) return false;
  if (video.ended) return true;
  if (Boolean((video as TrackedMediaElement).__isPlaybackEnded)) return true;
  const ct = currentTime !== undefined ? currentTime : video.currentTime;
  return duration > 0 && ct >= duration - tolerance;
}

/**
 * Checks whether a pause event on an HTMLVideoElement was triggered by transient
 * browser activities (hardware decode buffer starvation, seeking, in-flight handoffs)
 * rather than an intentional user pause action.
 */
export function isTransientVideoPause(
  el: HTMLVideoElement | null | undefined,
  options?: { isHandoffActive?: boolean; lastUserSeekWallMs?: number },
): boolean {
  if (!el) return false;
  const tracked = el as TrackedMediaElement;
  if (
    tracked.seeking ||
    tracked.readyState < 3 ||
    Boolean(tracked.__wasPlayingPriorToSeek) ||
    Boolean(tracked.__isTransitioning) ||
    Boolean(tracked.__isTimelineDragging)
  ) {
    return true;
  }
  if (options?.isHandoffActive) return true;
  if (
    options?.lastUserSeekWallMs !== undefined &&
    performance.now() - options.lastUserSeekWallMs < 500
  ) {
    return true;
  }
  return false;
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
  if (file.type?.startsWith("video/") || file.type?.startsWith("image/"))
    return file;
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
  }
  return file;
}

/**
 * Checks hardware decoding capability via W3C Media Capabilities API.
 * Strategy 1: Uses pure binary header parsing (zero <video> DOM elements, zero hardware lock).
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

  const meta = await scanUniversalContainerMetadata(file, file.name);
  const width = meta.width || 1920;
  const height = meta.height || 1080;
  const duration =
    meta.duration && Number.isFinite(meta.duration) && meta.duration > 0
      ? meta.duration
      : 1;
  const bitrateBps = (file.size * 8) / duration;
  const bitrateMbps = parseFloat((bitrateBps / 1_000_000).toFixed(1));

  let isConstrained = false;

  if (
    typeof navigator !== "undefined" &&
    navigator.mediaCapabilities?.decodingInfo
  ) {
    try {
      const isWebm =
        file.type?.includes("webm") ||
        file.name.toLowerCase().endsWith(".webm");
      const info = await navigator.mediaCapabilities.decodingInfo({
        type: "file",
        video: {
          contentType: isWebm
            ? 'video/webm; codecs="vp09.00.10.08"'
            : 'video/mp4; codecs="avc1.640028"',
          width,
          height,
          bitrate: Math.max(1000, Math.round(bitrateBps)),
          framerate: 30,
        },
      });
      if (!info.supported || !info.smooth) isConstrained = true;
    } catch {}
  }

  return {
    supported: true,
    isHardwareConstrained: isConstrained,
    bitrateMbps,
    duration,
    needsProxy: isConstrained,
    width,
    height,
  };
}

export interface CoalescedCut {
  id: string;
  startTime: number;
  endTime: number;
  isEndCut: boolean;
  isStartCut: boolean;
  memberIds: string[];
}

/**
 * Coalesces overlapping and contiguous/adjacent cuts into disjoint unified bundles.
 * Identifies whether a bundle extends to the end of the video or starts at 0.
 */
export function getCoalescedCuts(
  cuts: Array<{ id?: string; startTime: number; endTime: number }>,
  duration: number,
  tolerance = 0.05,
): CoalescedCut[] {
  if (!cuts || cuts.length === 0) return [];
  const valid = cuts
    .map((c) => ({
      id: c.id || `cut_${Math.min(c.startTime, c.endTime).toFixed(2)}`,
      startTime: Math.max(0, Math.min(c.startTime, c.endTime)),
      endTime: Math.min(
        duration > 0 ? duration : Infinity,
        Math.max(c.startTime, c.endTime),
      ),
    }))
    .filter((c) => c.endTime - c.startTime > 0.01)
    .sort((a, b) => a.startTime - b.startTime);

  if (valid.length === 0) return [];
  const bundles: CoalescedCut[] = [];

  for (const c of valid) {
    if (bundles.length === 0) {
      bundles.push({
        id: c.id,
        startTime: c.startTime,
        endTime: c.endTime,
        isEndCut: duration > 0 && c.endTime >= duration - 0.08,
        isStartCut: c.startTime <= 0.08,
        memberIds: [c.id],
      });
    } else {
      const prev = bundles[bundles.length - 1];
      if (c.startTime <= prev.endTime + tolerance) {
        prev.endTime = Math.max(prev.endTime, c.endTime);
        prev.memberIds.push(c.id);
        prev.isEndCut = duration > 0 && prev.endTime >= duration - 0.08;
      } else {
        bundles.push({
          id: c.id,
          startTime: c.startTime,
          endTime: c.endTime,
          isEndCut: duration > 0 && c.endTime >= duration - 0.08,
          isStartCut: c.startTime <= 0.08,
          memberIds: [c.id],
        });
      }
    }
  }
  return bundles;
}

/**
 * Given a timestamp, if it falls inside any enabled cut region, returns the exit time of the cut bundle.
 * If the coalesced bundle extends to or past the end of the video, returns the bundle's start time (or 0).
 */
export function getPlaybackTimeOutsideCuts(
  time: number,
  cuts: Array<{ id?: string; startTime: number; endTime: number }>,
  cutsEnabled: boolean,
  duration: number,
): number {
  if (!cutsEnabled || cuts.length === 0) return time;

  const bundles = getCoalescedCuts(cuts, duration);
  if (bundles.length === 0) return time;

  const result = time;
  for (const b of bundles) {
    const inEndCut =
      b.isEndCut && result >= b.startTime - 1e-4 && result <= duration + 1e-4;
    const inStartCut =
      b.isStartCut && result >= -1e-4 && result <= b.endTime + 1e-4;
    const inNormalCut =
      !b.isEndCut &&
      !b.isStartCut &&
      result > b.startTime - 1e-4 &&
      result < b.endTime - 1e-4;

    if (inEndCut || inStartCut || inNormalCut) {
      if (b.isEndCut) {
        return Math.max(0, b.startTime);
      }
      if (b.isStartCut) {
        return Math.min(duration, b.endTime);
      }
      const mid = (b.startTime + b.endTime) / 2;
      return result < mid
        ? Math.max(0, b.startTime)
        : Math.min(duration, b.endTime);
    }
  }

  return result;
}

/**
 * Calculates the elapsed output time and total output duration after deducting cut intervals.
 */
export function getOutputTimeAfterCuts(
  rawTime: number,
  cuts: Array<{ startTime: number; endTime: number }>,
  cutsEnabled: boolean,
  duration: number,
): { outputTime: number; outputDuration: number } {
  if (!cutsEnabled || cuts.length === 0 || duration <= 0) {
    return {
      outputTime: Math.max(0, Math.min(rawTime, duration)),
      outputDuration: Math.max(0, duration),
    };
  }

  const bundles = getCoalescedCuts(cuts, duration);

  let totalCutTime = 0;
  let elapsedCutTime = 0;
  const clampedTime = Math.max(0, Math.min(rawTime, duration));

  for (const c of bundles) {
    totalCutTime += c.endTime - c.startTime;
    if (clampedTime > c.endTime) {
      elapsedCutTime += c.endTime - c.startTime;
    } else if (clampedTime > c.startTime) {
      elapsedCutTime += clampedTime - c.startTime;
    }
  }

  const outputDuration = Math.max(0, duration - totalCutTime);
  const outputTime = Math.max(
    0,
    Math.min(outputDuration, clampedTime - elapsedCutTime),
  );

  return { outputTime, outputDuration };
}
