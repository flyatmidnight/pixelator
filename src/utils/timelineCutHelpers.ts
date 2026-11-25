import { getCoalescedCuts } from "@/utils/media";
import { updateRegionTimeBounds } from "@/utils/timeline";
import type { RegionDragHandle } from "@/utils/types";

export interface CutBounds {
  id: string;
  startTime: number;
  endTime: number;
}

/**
 * Calculates the bounding clamping constraints between adjacent cut regions.
 */
function getCutNeighborBounds(
  cuts: CutBounds[],
  excludeId: string,
  startTime: number,
  endTime: number,
  duration: number,
): { minBound: number; maxBound: number } {
  const others = cuts.filter((o) => o.id !== excludeId);
  const leftBounds = others
    .filter((o) => o.endTime <= startTime + 1e-4)
    .map((o) => o.endTime);
  const rightBounds = others
    .filter((o) => o.startTime >= endTime - 1e-4)
    .map((o) => o.startTime);

  const minBound = leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
  const maxBound = rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

  return { minBound, maxBound };
}

/**
 * Calculates new start and end bounds when actively dragging to create a new cut.
 */
function calculateCutCreationBounds(
  cuts: CutBounds[],
  currentCutId: string,
  anchor: number,
  effectiveTime: number,
  duration: number,
): { startTime: number; endTime: number } {
  const others = cuts.filter((o) => o.id !== currentCutId);
  const leftBounds = others
    .filter((o) => o.endTime <= anchor)
    .map((o) => o.endTime);
  const rightBounds = others
    .filter((o) => o.startTime >= anchor)
    .map((o) => o.startTime);

  const minBound = leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
  const maxBound = rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

  const draggingLeft = effectiveTime < anchor;

  if (draggingLeft) {
    const fixedEnd = Math.min(maxBound, anchor);
    const newStart = Math.max(minBound, Math.min(effectiveTime, fixedEnd));
    return { startTime: newStart, endTime: fixedEnd };
  } else {
    const fixedStart = Math.max(minBound, anchor);
    const newEnd = Math.min(maxBound, Math.max(effectiveTime, fixedStart));
    return { startTime: fixedStart, endTime: newEnd };
  }
}

/**
 * Calculates updated bounds and drag type for active cut drag / creation.
 */
export function calculateActiveCutBounds({
  dragType,
  currentCuts,
  targetCut,
  anchor,
  effectiveTime,
  duration,
  dt,
  leadingSide,
}: {
  dragType: RegionDragHandle;
  currentCuts: CutBounds[];
  targetCut: CutBounds;
  anchor: number;
  effectiveTime: number;
  duration: number;
  dt: number;
  leadingSide: "start" | "end" | null;
}): {
  startTime: number;
  endTime: number;
  scrubTime?: number;
  newDragType?: RegionDragHandle;
} {
  if (dragType === "create") {
    const creationBounds = calculateCutCreationBounds(
      currentCuts,
      targetCut.id,
      anchor,
      effectiveTime,
      duration,
    );
    const scrubTime =
      effectiveTime < anchor
        ? creationBounds.startTime
        : creationBounds.endTime;
    return { ...creationBounds, scrubTime, newDragType: "create" };
  }

  const { minBound, maxBound } = getCutNeighborBounds(
    currentCuts,
    targetCut.id,
    targetCut.startTime,
    targetCut.endTime,
    duration,
  );

  return updateRegionTimeBounds({
    startTime: targetCut.startTime,
    endTime: targetCut.endTime,
    dragType,
    timeAtCursor: effectiveTime,
    dt,
    minBound,
    maxBound,
    duration,
    leadingSide,
  });
}

/**
 * Resolves the real-time scrub/playhead time during cut drag or creation.
 */
export function getCutDragScrubTime({
  dragType,
  bounds,
  effectiveTime,
  creationAnchor,
  duration,
  leadingSide,
}: {
  dragType: RegionDragHandle | null;
  bounds: { startTime: number; endTime: number; scrubTime?: number };
  effectiveTime: number;
  creationAnchor?: number;
  duration: number;
  leadingSide?: "start" | "end" | null;
}): number {
  if (bounds.scrubTime !== undefined) {
    return bounds.scrubTime;
  }
  if (dragType === "create") {
    return creationAnchor !== undefined && effectiveTime < creationAnchor
      ? bounds.startTime
      : bounds.endTime;
  }
  if (dragType === "start") return bounds.startTime;
  if (dragType === "end") return bounds.endTime;
  if (leadingSide === "start") return bounds.startTime;
  const isEndCut = bounds.endTime >= duration - 0.08;
  return !isEndCut ? bounds.endTime : bounds.startTime;
}

/**
 * Calculates drop-snapped bounds and scrub position for cut drop interactions.
 */
export function resolveCutDropBounds(
  target: CutBounds,
  dragType: "start" | "end" | "both" | "create" | null,
  duration: number,
  findClosest: (
    val: number,
    excludeId?: string,
    isCut?: boolean,
  ) => number | null,
  allCuts?: CutBounds[],
  leadingSide?: "start" | "end" | null,
  creationAnchor?: number,
): { newStart: number; newEnd: number; scrubTime: number } {
  let newStart = target.startTime;
  let newEnd = target.endTime;

  const isCreatedLeft =
    dragType === "create" &&
    creationAnchor !== undefined &&
    target.startTime < creationAnchor - 1e-4;

  if (dragType === "start" || isCreatedLeft) {
    const match = findClosest(target.startTime, target.id, true);
    if (match !== null && match <= target.endTime) {
      newStart = match;
    }
  } else if (dragType === "end" || dragType === "create") {
    const match = findClosest(target.endTime, target.id, true);
    if (match !== null && match >= target.startTime) {
      newEnd = match;
    }
  }

  const updatedList: CutBounds[] = allCuts
    ? allCuts.map((c) =>
        c.id === target.id ? { ...c, startTime: newStart, endTime: newEnd } : c,
      )
    : [{ id: target.id, startTime: newStart, endTime: newEnd }];

  const bundles = getCoalescedCuts(updatedList, duration);
  const bundle = bundles.find((b) => b.memberIds.includes(target.id));

  let scrubTime: number;
  const isMovingLeft =
    dragType === "start" ||
    (dragType === "both" && leadingSide === "start") ||
    isCreatedLeft;

  if (bundle) {
    if (bundle.isEndCut) {
      scrubTime = Math.max(0, bundle.startTime);
    } else if (bundle.isStartCut) {
      scrubTime = Math.min(duration, bundle.endTime);
    } else {
      scrubTime = isMovingLeft
        ? Math.max(0, bundle.startTime)
        : Math.min(duration, bundle.endTime);
    }
  } else {
    const isEndCut = Math.max(newStart, newEnd) >= duration - 0.08;
    const isStartCut = Math.min(newStart, newEnd) <= 0.08;
    scrubTime = isEndCut
      ? Math.max(0, newStart)
      : isStartCut
        ? Math.min(duration, newEnd)
        : isMovingLeft
          ? Math.max(0, newStart)
          : Math.min(duration, newEnd);
  }

  return { newStart, newEnd, scrubTime };
}
