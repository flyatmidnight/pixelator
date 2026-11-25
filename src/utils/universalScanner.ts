/**
 * Universal Video Keyframe Scanner for all browser-supported formats.
 * In-browser binary parser for:
 * - MP4, MOV, M4V, QuickTime (ISOBMFF stss/stts tables)
 * - WebM, MKV (EBML clusters)
 */

import {
  scanMP4Keyframes,
  scanMP4ContainerMetadata,
  ContainerVideoMetadata,
} from "@/utils/mp4Scanner";
import {
  scanWebMKeyframes,
  scanWebMContainerMetadata,
} from "@/utils/webmScanner";
import { calculateMaxKeyframeGap } from "@/utils/keyframe";

export type { ContainerVideoMetadata };

export interface UniversalScanResult {
  keyframes: number[];
  maxGap: number;
  hasSparseKeyframes: boolean;
  sparseReason: string | null;
  fps?: number;
}

/**
 * Universally scans any video file or blob for keyframe positions and cadence.
 */
export async function scanUniversalVideoKeyframes(
  file: Blob,
  fileName?: string,
  knownDuration?: number,
): Promise<UniversalScanResult> {
  const name = (
    fileName || (file instanceof File ? file.name : "")
  ).toLowerCase();
  const type = (file.type || "").toLowerCase();

  let keyframes: number[] = [];
  let maxGap = 0;
  let detectedFps: number | undefined;

  if (
    type.includes("webm") ||
    type.includes("mkv") ||
    name.endsWith(".webm") ||
    name.endsWith(".mkv")
  ) {
    keyframes = await scanWebMKeyframes(file);
  } else {
    // Default to ISOBMFF scanner (MP4, MOV, M4V, QuickTime, etc.)
    const mp4Res = await scanMP4Keyframes(file, knownDuration);
    keyframes = mp4Res.keyframes;
    maxGap = mp4Res.maxGap;
    detectedFps = mp4Res.fps;

    // Fallback: If MP4 box wasn't found, try WebM scanner just in case container type was mislabeled
    if (keyframes.length === 0) {
      keyframes = await scanWebMKeyframes(file);
    }
  }

  let duration = knownDuration;
  if (!duration) {
    const meta = await scanUniversalContainerMetadata(file, fileName);
    if (meta.duration && meta.duration > 0) {
      duration = meta.duration;
    }
  }

  maxGap = calculateMaxKeyframeGap(keyframes, duration);

  const hasSparse = keyframes.length >= 1 && maxGap > 3.0;
  const sparseReason = hasSparse
    ? `Sparse keyframes detected (~${maxGap.toFixed(1)}s gap between full frames)`
    : null;

  return {
    keyframes,
    maxGap: parseFloat(maxGap.toFixed(2)),
    hasSparseKeyframes: hasSparse,
    sparseReason,
    fps: detectedFps,
  };
}

/**
 * Universally scans any video file or blob container header for width, height, and duration.
 * Runs in pure JavaScript in < 5ms without creating any <video> DOM elements.
 */
export async function scanUniversalContainerMetadata(
  file: Blob,
  fileName?: string,
): Promise<ContainerVideoMetadata> {
  const name = (
    fileName || (file instanceof File ? file.name : "")
  ).toLowerCase();
  const type = (file.type || "").toLowerCase();

  if (
    type.includes("webm") ||
    type.includes("mkv") ||
    name.endsWith(".webm") ||
    name.endsWith(".mkv")
  ) {
    return scanWebMContainerMetadata(file);
  }

  const mp4Meta = await scanMP4ContainerMetadata(file);
  if (!mp4Meta.width || !mp4Meta.height) {
    const webmFallback = await scanWebMContainerMetadata(file);
    if (webmFallback.width && webmFallback.height) return webmFallback;
  }
  return mp4Meta;
}
