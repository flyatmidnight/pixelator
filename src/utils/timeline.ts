import type {
  CalculateRulerTicksParams,
  CalculateRulerTicksResult,
  UpdateRegionTimeBoundsParams,
  UpdateRegionTimeBoundsResult,
  TimelineContainerRect,
  RegionPercentage,
} from "@/utils/types";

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
  containerRect: TimelineContainerRect,
  duration: number,
  snapThresholdPx: number = 6,
): number {
  if (duration <= 0 || containerRect.width <= 0) return 0;
  const clampedX = Math.max(
    0,
    Math.min(clientX - containerRect.left, containerRect.width),
  );
  const rawTime = (clampedX / containerRect.width) * duration;

  if (clampedX <= snapThresholdPx) return 0;
  if (containerRect.width - clampedX <= snapThresholdPx) return duration;

  const pxPerSec = containerRect.width / duration;
  const snapThresholdSec = snapThresholdPx / pxPerSec;

  const candidateIntervals = [10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.01];
  for (const interval of candidateIntervals) {
    if (interval * pxPerSec >= 20) {
      const nearestTick = Math.round(rawTime / interval) * interval;
      if (Math.abs(rawTime - nearestTick) <= snapThresholdSec) {
        return Number(nearestTick.toFixed(4));
      }
    }
  }

  return rawTime;
}

export function calculateRegionPercentage(
  startTime: number,
  endTime: number,
  duration: number,
): RegionPercentage {
  if (duration <= 0) return { leftPct: 0, widthPct: 0 };
  const leftPct = (startTime / duration) * 100;
  const widthPct = ((endTime - startTime) / duration) * 100;
  return { leftPct, widthPct };
}

export function calculateRulerTicks(
  params: CalculateRulerTicksParams,
): CalculateRulerTicksResult {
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

    const stepRatio = t / majorInterval;
    const isMajor = Math.abs(stepRatio - Math.round(stepRatio)) < 0.0001;

    // Boundary tick clearance
    if (
      !isMajor &&
      Math.abs(duration - t) < Math.max(0.0001, tickClearanceTime)
    ) {
      continue;
    }

    if (isMajor) {
      majorMarkers.push(t);
    } else {
      minorMarkers.push(t);
    }
  }

  return { majorMarkers, minorMarkers };
}

export function updateRegionTimeBounds(
  params: UpdateRegionTimeBoundsParams,
): UpdateRegionTimeBoundsResult {
  const {
    startTime,
    endTime,
    dragType,
    timeAtCursor,
    dt,
    minBound,
    maxBound,
    leadingSide,
  } = params;

  if (dragType === "start") {
    const newStart = Math.min(endTime, Math.max(minBound, timeAtCursor));
    return {
      startTime: newStart,
      endTime,
      newDragType: "start",
      scrubTime: newStart,
    };
  }

  if (dragType === "end") {
    const newEnd = Math.max(startTime, Math.min(maxBound, timeAtCursor));
    return {
      startTime,
      endTime: newEnd,
      newDragType: "end",
      scrubTime: newEnd,
    };
  }

  const width = endTime - startTime;
  const newStart = Math.max(
    minBound,
    Math.min(startTime + dt, maxBound - width),
  );
  const newEnd = Math.min(maxBound, newStart + width);
  const side = leadingSide ?? (dt < 0 ? "start" : dt > 0 ? "end" : null);
  const atStart = newStart <= minBound + 0.005;
  const atEnd = newEnd >= maxBound - 0.005;
  const scrubTime =
    side === "start"
      ? atStart && !atEnd
        ? newEnd
        : newStart
      : side === "end"
        ? atEnd && !atStart
          ? newStart
          : newEnd
        : timeAtCursor;
  return {
    startTime: newStart,
    endTime: newEnd,
    newDragType: "both",
    scrubTime,
  };
}

// Enforces global cursor and disables text selection during drag operations
export function setDragCursor(cursor?: string): void {
  if (typeof document === "undefined") return;
  document.body.style.cursor = cursor || "";
  document.body.style.userSelect = cursor ? "none" : "";
  let styleEl = document.getElementById("timeline-drag-cursor");
  if (cursor) {
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "timeline-drag-cursor";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `* { cursor: ${cursor} !important; }`;
  } else if (styleEl) {
    styleEl.remove();
  }
}

export function capturePointer(e: {
  stopPropagation: () => void;
  currentTarget: { setPointerCapture?: (id: number) => void };
  pointerId: number;
}): void {
  e.stopPropagation();
  e.currentTarget.setPointerCapture?.(e.pointerId);
}
