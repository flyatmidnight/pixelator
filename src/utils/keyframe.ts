/**
 * Calculates average GOP (keyframe interval) from indexed keyframes.
 * Falls back to 2.0s if keyframes are not available.
 */
export function getAverageGop(keyframes: number[] | null | undefined): number {
  if (!keyframes || keyframes.length < 2) return 2.0;
  const totalSpan = keyframes[keyframes.length - 1] - keyframes[0];
  return Math.max(0.5, totalSpan / (keyframes.length - 1));
}

/**
 * Finds the nearest keyframe to a given timestamp for instant scrub preview using O(log N) binary search.
 */
export function getNearestKeyframe(
  time: number,
  keyframes: number[] | null | undefined,
): number {
  if (!keyframes || keyframes.length === 0) return time;
  let left = 0;
  let right = keyframes.length - 1;

  while (left <= right) {
    const mid = (left + right) >> 1;
    if (keyframes[mid] === time) return keyframes[mid];
    if (keyframes[mid] < time) {
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }

  const prev = right >= 0 ? keyframes[right] : keyframes[0];
  const next =
    left < keyframes.length ? keyframes[left] : keyframes[keyframes.length - 1];
  return Math.abs(time - prev) <= Math.abs(time - next) ? prev : next;
}

/**
 * Calculates the maximum time gap between consecutive keyframes,
 * including the tail gap between the last keyframe and total duration.
 */
export function calculateMaxKeyframeGap(
  keyframes: number[] | null | undefined,
  duration?: number,
): number {
  if (!keyframes || keyframes.length === 0) {
    return duration && duration > 0 ? duration : 0;
  }
  let maxGap = 0;
  for (let i = 1; i < keyframes.length; i++) {
    const gap = keyframes[i] - keyframes[i - 1];
    if (gap > maxGap) maxGap = gap;
  }
  const lastKf = keyframes[keyframes.length - 1];
  if (duration && duration > lastKf) {
    const tailGap = duration - lastKf;
    if (tailGap > maxGap) maxGap = tailGap;
  }
  return maxGap;
}

/**
 * Calculates the preceding keyframe timestamp before a given time.
 */
function getPrecedingKeyframe(
  time: number,
  keyframes: number[] | null | undefined,
): number {
  if (!keyframes || keyframes.length === 0) return 0;
  let left = 0;
  let right = keyframes.length - 1;
  let best = 0;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (keyframes[mid] <= time + 1e-4) {
      best = keyframes[mid];
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }
  return best;
}

/**
 * Estimates the duration (in seconds of video) that must be decoded to seek to targetTime.
 * If targetTime is forward from fromTime in the same GOP, the browser only decodes the delta.
 * If targetTime is backward or across a GOP, the browser must decode from the preceding keyframe.
 */
function estimateDecodeDistance(
  fromTime: number,
  targetTime: number,
  keyframes: number[] | null | undefined,
): number {
  if (!keyframes || keyframes.length === 0) {
    return Math.abs(targetTime - fromTime);
  }
  const prevKf = getPrecedingKeyframe(targetTime, keyframes);
  // Forward seek within the same GOP:
  if (targetTime >= fromTime && fromTime >= prevKf) {
    return targetTime - fromTime;
  }
  // Backward seek or cross-GOP seek:
  return Math.max(0, targetTime - prevKf);
}

/**
 * Dynamically computes warm standby tolerance based on framerate.
 */
export function getDynamicWarmTolerance(fps = 30): number {
  const safeFps = Math.max(15, Math.min(120, fps));
  // ~8 video frames tolerance, clamped between 0.15s and 0.4s
  return Math.max(0.15, Math.min(0.4, 8 / safeFps));
}

/**
 * Dynamically calculates the lead time needed for Standby to pre-warm an upcoming cut exit
 * based on its actual GOP distance and hardware decode speed factor (~7x realtime).
 */
export function getDynamicCutPrewarmWindow(
  targetPrewarmTime: number,
  keyframes: number[] | null | undefined,
  isPaused: boolean,
  speed: number = 1.0,
): number {
  const decodeDist = estimateDecodeDistance(0, targetPrewarmTime, keyframes);
  // Screen recordings (VP8/VP9) and dense GOPs decode at ~3x - 5x realtime in browser
  const estimatedDecodeTime = Math.max(0.5, decodeDist / 4.0);
  const safeSpeed = Math.max(0.25, Math.min(4.0, speed));

  if (isPaused) {
    // When paused, allow Standby ample buffer for long GOP streams
    return Math.max(1.5, Math.min(10.0, estimatedDecodeTime + 1.0));
  }
  // When playing, allow Standby up to 25.0s lead time for long GOP streams (e.g. WebM screen recordings)
  const baseLeadWindow = Math.max(
    3.0,
    Math.min(25.0, estimatedDecodeTime + 2.0),
  );
  return baseLeadWindow * safeSpeed;
}
