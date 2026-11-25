import { useEditorStore } from "@/store/editorStore";
import { findClosestSnapPoint, ClosestSnapFinder } from "@/utils/timelineSnap";
import { calculateTimeFromPosition } from "@/utils/timeline";
import type { Mask, Cut } from "@/utils/types";
import { getPlaybackTimeOutsideCuts, TrackedMediaElement } from "@/utils/media";

/**
 * Calculates effective playback scrub time outside cuts from clientX and container rect.
 */
export function calculateScrubTargetTime(
  clientX: number,
  containerRect: DOMRect,
  duration: number,
): number {
  const rawTime = calculateTimeFromPosition(
    clientX,
    containerRect,
    duration,
    0,
  );
  const { cuts, cutsEnabled } = useEditorStore.getState();
  return cutsEnabled
    ? getPlaybackTimeOutsideCuts(rawTime, cuts, cutsEnabled, duration)
    : rawTime;
}

export interface PerformDropSnappingParams {
  pxDuration: number;
  isScrubbing: boolean;
  hasScrubMoved: boolean;
  lastScrubTimeRef?: { current: number | undefined };
  draggingMaskId: string | null;
  hasMaskDragMoved: boolean;
  draggingCutId: string | null;
  hasCutDragMoved: boolean;
  markers: Array<{ time: number }>;
  handleMaskDropSnap: (masks: Mask[], findClosest: ClosestSnapFinder) => void;
  handleCutDropSnap: (cuts: Cut[], findClosest: ClosestSnapFinder) => void;
}

/**
 * Snaps dropped scrubbers, masks, and cuts to nearby boundaries.
 */
export function performTimelineDropSnapping({
  pxDuration,
  isScrubbing,
  hasScrubMoved,
  lastScrubTimeRef,
  draggingMaskId,
  hasMaskDragMoved,
  draggingCutId,
  hasCutDragMoved,
  markers,
  handleMaskDropSnap,
  handleCutDropSnap,
}: PerformDropSnappingParams): void {
  if (
    pxDuration <= 0 ||
    !(
      (draggingMaskId && hasMaskDragMoved) ||
      (draggingCutId && hasCutDragMoved) ||
      (isScrubbing && hasScrubMoved)
    )
  ) {
    return;
  }

  const dropSnapTolerance = pxDuration * 1.5;
  const { masks: currentMasks, cuts: currentCuts } = useEditorStore.getState();

  const findClosest = (
    val: number,
    excludeId?: string,
    isCut: boolean = false,
  ) => {
    return findClosestSnapPoint(
      val,
      currentMasks,
      currentCuts,
      markers,
      dropSnapTolerance,
      excludeId,
      isCut,
    );
  };

  handleMaskDropSnap(currentMasks, findClosest);
  handleCutDropSnap(currentCuts, findClosest);

  if (isScrubbing && lastScrubTimeRef?.current !== undefined) {
    const match = findClosest(lastScrubTimeRef.current);
    if (match !== null) {
      lastScrubTimeRef.current = match;
    }
  }
}

/**
 * Resumes video playback smoothly following a scrub or drag interaction.
 */
export function resumePlaybackPostScrub(
  activeVideo: TrackedMediaElement | null,
  wasPlaying: boolean,
  finalSeekTime: number | undefined,
  lastScrubTimeRef?: { current: number | undefined },
  duration?: number,
): void {
  if (!activeVideo || !wasPlaying) return;

  if (!activeVideo.seeking && activeVideo.readyState >= 2) {
    activeVideo.__wasPlayingPriorToSeek = false;
    activeVideo.__isTransitioning = false;
    if (lastScrubTimeRef) {
      lastScrubTimeRef.current = undefined;
    }
    activeVideo.play().catch(() => {});
  } else {
    activeVideo.__wasPlayingPriorToSeek = true;
    activeVideo.__isTransitioning = true;
    if (finalSeekTime !== undefined && lastScrubTimeRef) {
      lastScrubTimeRef.current = finalSeekTime;
    }
  }

  if (
    !activeVideo.seeking &&
    !activeVideo.__isTransitioning &&
    (lastScrubTimeRef?.current === undefined ||
      (Math.abs(activeVideo.currentTime - lastScrubTimeRef.current) < 0.03 &&
        !(duration && duration > 0 && lastScrubTimeRef.current >= duration)))
  ) {
    if (lastScrubTimeRef) {
      lastScrubTimeRef.current = undefined;
    }
  }
}
