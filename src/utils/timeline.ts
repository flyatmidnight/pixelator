/**
 * Timeline, ruler, and playback marker calculations.
 */

/**
 * Calculates a dynamic, human-friendly "nice" time interval using logarithmic progression.
 */
export function getDynamicInterval(target: number): number {
  if (target <= 0) return 1;

  const exponent = Math.floor(Math.log10(target));
  const fraction = target / Math.pow(10, exponent);

  const nice =
    fraction < Math.SQRT2
      ? 1
      : fraction < Math.sqrt(10)
        ? 2
        : fraction < Math.sqrt(50)
          ? 5
          : 10;

  const raw = nice * Math.pow(10, exponent);
  return exponent < 0
    ? Number(raw.toFixed(Math.abs(exponent) + 2))
    : Number(raw.toPrecision(12));
}

/**
 * Calculates minor tick subdivisions that divide cleanly into the major interval.
 */
export function getMinorInterval(major: number, minGap: number): number {
  if (major <= 0) return 1;
  const exponent = Math.floor(Math.log10(major));
  const fraction = Math.round(major / Math.pow(10, exponent));

  const divisors = fraction === 5 ? [5] : fraction === 2 ? [4, 2] : [10, 5, 2];

  for (const div of divisors) {
    const candidate = major / div;
    if (candidate >= minGap) {
      return Number(candidate.toPrecision(12));
    }
  }
  return major;
}

/**
 * Converts a client pointer horizontal position into timeline seconds with tick proximity snapping.
 */
export function calculateTimeFromPosition(
  clientX: number,
  containerRect: { left: number; width: number },
  duration: number,
  snapThresholdPx: number = 6,
): number {
  if (duration <= 0 || containerRect.width <= 0) return 0;
  const clampedX = Math.max(
    0,
    Math.min(clientX - containerRect.left, containerRect.width),
  );
  const rawTime = (clampedX / containerRect.width) * duration;

  // Snap to start / end boundaries within threshold
  if (clampedX <= snapThresholdPx) return 0;
  if (containerRect.width - clampedX <= snapThresholdPx) return duration;

  // Intelligent tick snapping: snap to clean 1s, 0.5s, 0.25s, 0.1s, or 0.05s intervals if within snap threshold
  const pxPerSec = containerRect.width / duration;
  const snapThresholdSec = snapThresholdPx / pxPerSec;

  const candidateIntervals = [10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.01];
  for (const interval of candidateIntervals) {
    if (interval * pxPerSec >= 20) {
      // The tick interval is at least 20px apart visually
      const nearestTick = Math.round(rawTime / interval) * interval;
      if (Math.abs(rawTime - nearestTick) <= snapThresholdSec) {
        return Number(nearestTick.toFixed(4));
      }
    }
  }

  return rawTime;
}

/**
 * Computes left and width percentage for a timeline region (mask or cut).
 */
export function calculateRegionPercentage(
  startTime: number,
  endTime: number,
  duration: number,
): { leftPct: number; widthPct: number } {
  if (duration <= 0) return { leftPct: 0, widthPct: 0 };
  const leftPct = (startTime / duration) * 100;
  const widthPct = ((endTime - startTime) / duration) * 100;
  return { leftPct, widthPct };
}

/**
 * Calculates ruler major and minor tick positions for a given duration and viewport step range.
 */
export function calculateRulerTicks(params: {
  duration: number;
  majorInterval: number;
  minorInterval: number;
  startStep: number;
  endStep: number;
  timePerPixel: number;
}): { majorMarkers: number[]; minorMarkers: number[] } {
  const {
    duration,
    majorInterval,
    minorInterval,
    startStep,
    endStep,
    timePerPixel,
  } = params;
  const majorMarkers: number[] = [];
  const minorMarkers: number[] = [];
  const tickClearanceTime = 4 * timePerPixel;

  for (let step = startStep; step <= endStep; step++) {
    const t = Math.round(step * minorInterval * 1000000) / 1000000;
    if (t > duration) break;

    if (Math.abs(duration - t) < Math.max(0.0001, tickClearanceTime)) {
      continue;
    }

    const stepRatio = t / majorInterval;
    const isMajor = Math.abs(stepRatio - Math.round(stepRatio)) < 0.0001;

    if (isMajor) {
      majorMarkers.push(t);
    } else {
      minorMarkers.push(t);
    }
  }

  return { majorMarkers, minorMarkers };
}

/**
 * Calculates label skipping stride so timeline ruler text labels do not collide.
 */
export function calculateLabelStride(
  pixelsPerMajorTick: number,
  estimatedLabelPx: number,
  maxStride: number = 64,
): number {
  let labelStride = 1;
  while (
    pixelsPerMajorTick / labelStride < estimatedLabelPx &&
    labelStride < maxStride
  ) {
    labelStride *= 2;
  }
  return labelStride;
}

/**
 * Determines whether a region overlaps adjacent regions on its left or right boundaries.
 */
export function detectRegionOverlaps(
  items: { id: string; startTime: number; endTime: number }[],
  currentItem: { id: string; startTime: number; endTime: number },
  threshold: number,
): { leftOverlaps: boolean; rightOverlaps: boolean } {
  const leftOverlaps = items.some(
    (m) =>
      m.id !== currentItem.id &&
      (Math.abs(m.startTime - currentItem.startTime) <= threshold ||
        Math.abs(m.endTime - currentItem.startTime) <= threshold),
  );
  const rightOverlaps = items.some(
    (m) =>
      m.id !== currentItem.id &&
      (Math.abs(m.startTime - currentItem.endTime) <= threshold ||
        Math.abs(m.endTime - currentItem.endTime) <= threshold),
  );

  return { leftOverlaps, rightOverlaps };
}
