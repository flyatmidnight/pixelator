import type { RegionDragHandle } from "@/utils/types";

export interface RegionBounds {
  id: string;
  startTime: number;
  endTime: number;
}

/**
 * Finds the closest snap timestamp within snapTolerance across masks, cuts, and markers.
 */
export function findClosestSnapPoint(
  val: number,
  masks: RegionBounds[],
  cuts: RegionBounds[],
  markers: Array<{ time: number }>,
  snapTolerance: number,
  excludeId?: string,
  isCut: boolean = false,
): number | null {
  let closest: number | null = null;
  let minDiff = snapTolerance;

  const check = (candidate: number) => {
    const d = Math.abs(val - candidate);
    if (d <= minDiff) {
      minDiff = d;
      closest = candidate;
    }
  };

  for (const m of masks) {
    if (!isCut && m.id === excludeId) continue;
    check(m.startTime);
    check(m.endTime);
  }
  for (const c of cuts) {
    if (isCut && c.id === excludeId) continue;
    check(c.startTime);
    check(c.endTime);
  }
  for (const marker of markers) {
    check(marker.time);
  }
  return closest;
}

export type ClosestSnapFinder = (
  val: number,
  excludeId?: string,
  isCut?: boolean,
) => number | null;

/**
 * Computes snapped start and end times for a dropped region handle.
 */
export function calculateSnappedRegion<T extends RegionBounds>(
  target: T,
  dragType: RegionDragHandle | null,
  isCut: boolean,
  findClosest: ClosestSnapFinder,
): { newStart: number; newEnd: number; snappedPoint: number | null } {
  let newStart = target.startTime;
  let newEnd = target.endTime;
  let snappedPoint: number | null = null;

  if (dragType === "start") {
    const match = findClosest(target.startTime, target.id, isCut);
    if (match !== null && match <= target.endTime) {
      newStart = match;
      snappedPoint = match;
    }
  } else if (dragType === "end" || dragType === "create") {
    const match = findClosest(target.endTime, target.id, isCut);
    if (match !== null && match >= target.startTime) {
      newEnd = match;
      snappedPoint = match;
    }
  } else if (dragType === "both") {
    const len = target.endTime - target.startTime;
    const matchStart = findClosest(target.startTime, target.id, isCut);
    const matchEnd = findClosest(target.endTime, target.id, isCut);
    const diffStart =
      matchStart !== null ? Math.abs(target.startTime - matchStart) : Infinity;
    const diffEnd =
      matchEnd !== null ? Math.abs(target.endTime - matchEnd) : Infinity;

    if (matchStart !== null && diffStart <= diffEnd) {
      newStart = matchStart;
      newEnd = matchStart + len;
      snappedPoint = matchStart;
    } else if (matchEnd !== null) {
      newEnd = matchEnd;
      newStart = Math.max(0, matchEnd - len);
      snappedPoint = matchEnd;
    }
  }

  return { newStart, newEnd, snappedPoint };
}
