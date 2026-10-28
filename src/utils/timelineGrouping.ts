import { Mask } from "@/utils/types";

/** Orders masks using nearest-neighbor greedy search on timeline coordinates. */
export function sortMasksByNearestNeighbor(
  masks: Mask[],
  previousOrder?: Mask[],
): Mask[] {
  if (masks.length <= 1) return masks;

  const unvisited = [...masks];
  const prevLaneIndex =
    previousOrder && previousOrder.length > 0
      ? new Map(previousOrder.map((m, idx) => [m.id, idx]))
      : new Map(masks.map((m, idx) => [m.id, idx]));

  // Sort by earliest start time, preserving existing lane order on ties
  unvisited.sort((a, b) => {
    const timeDiff = a.startTime - b.startTime;
    if (Math.abs(timeDiff) > 0.001) {
      return timeDiff;
    }
    const laneA = prevLaneIndex.get(a.id) ?? 999999;
    const laneB = prevLaneIndex.get(b.id) ?? 999999;
    return laneA - laneB;
  });

  const ordered: Mask[] = [unvisited.shift()!];

  while (unvisited.length > 0) {
    const last = ordered[ordered.length - 1];
    let bestIndex = 0;
    let minDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const candidate = unvisited[i];
      const distance =
        candidate.startTime >= last.endTime
          ? candidate.startTime - last.endTime
          : Math.abs(candidate.startTime - last.startTime) * 0.5;

      if (distance < minDistance) {
        minDistance = distance;
        bestIndex = i;
      }
    }

    ordered.push(unvisited.splice(bestIndex, 1)[0]);
  }

  return ordered;
}
