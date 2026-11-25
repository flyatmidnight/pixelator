import {
  useEffect,
  useRef,
  useCallback,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import type {
  UseTimelineInteractionsProps,
  UseTimelineInteractionsResult,
} from "@/utils/types";
import { calculateTimeFromPosition, setDragCursor } from "@/utils/timeline";
import { getPlaybackTimeOutsideCuts, TrackedMediaElement } from "@/utils/media";
import { getNearestKeyframe } from "@/utils/keyframe";
import {
  calculateScrubTargetTime,
  performTimelineDropSnapping,
  resumePlaybackPostScrub,
} from "@/utils/timelineDropSnap";
import { useTimelineAutoScroll } from "@/hooks/useTimelineAutoScroll";
import { useTimelineVideoSeek } from "@/hooks/useTimelineVideoSeek";
import { useTimelineMarkerInteractions } from "@/hooks/useTimelineMarkerInteractions";
import { useTimelineMaskInteractions } from "@/hooks/useTimelineMaskInteractions";
import { useTimelineCutInteractions } from "@/hooks/useTimelineCutInteractions";

/**
 * Timeline interaction coordinator.
 * Composes marker, mask, and cut interactions with 60fps playhead scrubbing and auto-scroll.
 */
export function useTimelineInteractions({
  containerRef,
  playerRef,
  duration,
  markers,
  setMarkers,
  setMasks,
  setCuts,
  lastScrubTimeRef,
  scrollContainerRef,
}: UseTimelineInteractionsProps): UseTimelineInteractionsResult {
  const isScrubbingRef = useRef(false);
  const isDraggingRef = useRef<boolean>(false);
  const cachedContainerRectRef = useRef<DOMRect | null>(null);
  const bothDragActiveSideRef = useRef<"start" | "end" | null>(null);
  const dragInitialXRef = useRef<number>(0);
  const hasScrubMovedRef = useRef<boolean>(false);
  const currentMouseXRef = useRef<number>(0);

  const { seekVideo } = useTimelineVideoSeek(playerRef);

  const {
    markersRef,
    draggingMarkerIdRef,
    startMarkerDrag,
    handleMarkerMouseMove,
    startMarkerLongPress,
    handleRulerDoubleTap,
    resetMarkerDrag,
  } = useTimelineMarkerInteractions({
    markers,
    setMarkers,
    containerRef,
    cachedContainerRectRef,
    seekVideo,
    lastScrubTimeRef,
  });

  const sharedDragContext = {
    containerRef,
    cachedContainerRectRef,
    playerRef,
    duration,
    seekVideo,
    lastScrubTimeRef,
    isDraggingRef,
    bothDragActiveSideRef,
    dragInitialXRef,
  };

  const {
    draggingIdRef,
    draggingMaskId,
    draggingTypeRef,
    hasMaskDragMovedRef,
    startDrag,
    handleMaskMouseMove,
    handleMaskDropSnap,
    cleanupCollapsedMasks,
    resetMaskDrag,
  } = useTimelineMaskInteractions({ ...sharedDragContext, setMasks });

  const {
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    pendingCutCreateRef,
    startCutDrag,
    handleCutsTrackMouseDown,
    handleCutCreationDrag,
    handleCutMouseMove,
    handleCutDropSnap,
    cleanupCollapsedCuts,
    resetCutDrag,
  } = useTimelineCutInteractions({ ...sharedDragContext, setCuts });

  const performDragUpdateRef = useRef<
    | ((e: PointerEvent | { clientX: number }, scrollDelta?: number) => void)
    | null
  >(null);

  useTimelineAutoScroll({
    scrollContainerRef,
    isDragging: useCallback(
      () =>
        Boolean(
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current ||
          isScrubbingRef.current,
        ),
      [draggingIdRef, draggingCutIdRef, draggingMarkerIdRef],
    ),
    onScroll: useCallback(() => {
      pendingCutCreateRef.current = null;
    }, [pendingCutCreateRef]),
    onAutoScrollStep: useCallback((scrollDelta: number) => {
      performDragUpdateRef.current?.(
        { clientX: currentMouseXRef.current },
        scrollDelta,
      );
    }, []),
    getMouseX: useCallback(() => currentMouseXRef.current, []),
  });

  const handleTimelineMouseDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (!containerRef.current || !playerRef.current || duration <= 0) return;

      isScrubbingRef.current = true;
      hasScrubMovedRef.current = false;
      cachedContainerRectRef.current =
        containerRef.current.getBoundingClientRect();

      const rect = cachedContainerRectRef.current;
      const time = calculateScrubTargetTime(e.clientX, rect, duration);

      startMarkerLongPress(e.clientX, e.clientY);
      handleRulerDoubleTap(time);

      lastScrubTimeRef.current = time;
      seekVideo(time);
    },
    [
      containerRef,
      playerRef,
      duration,
      lastScrubTimeRef,
      seekVideo,
      startMarkerLongPress,
      handleRulerDoubleTap,
    ],
  );

  useEffect(() => {
    const performDragUpdate = (
      e: PointerEvent | { clientX: number },
      scrollDelta = 0,
    ) => {
      if (!containerRef.current || duration <= 0) return;
      if (scrollDelta !== 0) {
        cachedContainerRectRef.current = null;
      }
      const rect =
        cachedContainerRectRef.current ||
        containerRef.current.getBoundingClientRect();
      const timeAtCursor = calculateTimeFromPosition(
        e.clientX,
        rect,
        duration,
        0,
      );

      if (handleMarkerMouseMove(timeAtCursor)) return;

      if (isScrubbingRef.current && playerRef.current) {
        hasScrubMovedRef.current = true;
        if (playerRef.current instanceof HTMLVideoElement) {
          (playerRef.current as TrackedMediaElement).__isTimelineDragging =
            true;
        }
        const effectiveTime = calculateScrubTargetTime(
          e.clientX,
          rect,
          duration,
        );
        lastScrubTimeRef.current = effectiveTime;
        const { videoKeyframes: kfs } = useEditorStore.getState();
        const previewTime =
          isDraggingRef.current && kfs && kfs.length > 0
            ? getNearestKeyframe(effectiveTime, kfs)
            : effectiveTime;
        seekVideo(previewTime, true);
      }

      handleMaskMouseMove(e as PointerEvent, rect, scrollDelta);
      handleCutCreationDrag(e as PointerEvent);
      handleCutMouseMove(e as PointerEvent, rect, scrollDelta);
    };

    performDragUpdateRef.current = performDragUpdate;

    const onMouseMove = (e: PointerEvent) => {
      const isAnyActive =
        isScrubbingRef.current ||
        draggingIdRef.current ||
        draggingCutIdRef.current ||
        draggingMarkerIdRef.current;
      if (e.buttons === 0 && (isAnyActive || pendingCutCreateRef.current)) {
        pendingCutCreateRef.current = null;
        if (isAnyActive) onMouseUp();
        return;
      }

      currentMouseXRef.current = e.clientX;
      performDragUpdate(e, 0);
    };

    const onMouseUp = () => {
      cachedContainerRectRef.current = null;
      pendingCutCreateRef.current = null;

      const isAnyActive =
        isDraggingRef.current ||
        isScrubbingRef.current ||
        hasCutDragMovedRef.current ||
        hasMaskDragMovedRef.current ||
        draggingCutIdRef.current ||
        draggingIdRef.current ||
        draggingMarkerIdRef.current;

      if (!isAnyActive) return;

      const cw = containerRef.current?.getBoundingClientRect().width || 0;
      const pxDuration = cw > 0 && duration > 0 ? duration / cw : 0;

      performTimelineDropSnapping({
        pxDuration,
        isScrubbing: isScrubbingRef.current,
        hasScrubMoved: hasScrubMovedRef.current,
        lastScrubTimeRef,
        draggingMaskId: draggingIdRef.current,
        hasMaskDragMoved: hasMaskDragMovedRef.current,
        draggingCutId: draggingCutIdRef.current,
        hasCutDragMoved: hasCutDragMovedRef.current,
        markers: markersRef.current,
        handleMaskDropSnap,
        handleCutDropSnap,
      });

      const didMove =
        hasCutDragMovedRef.current ||
        hasMaskDragMovedRef.current ||
        hasScrubMovedRef.current ||
        draggingMarkerIdRef.current !== null;

      const video =
        playerRef.current instanceof HTMLVideoElement
          ? (playerRef.current as TrackedMediaElement)
          : null;
      const wasPlaying = Boolean(video?.__wasPlayingPriorToSeek);

      const isRegionOrMarker = Boolean(
        draggingIdRef.current ||
        hasMaskDragMovedRef.current ||
        draggingCutIdRef.current ||
        hasCutDragMovedRef.current ||
        draggingMarkerIdRef.current !== null,
      );

      let finalSeekTime = lastScrubTimeRef.current;
      const { cuts, cutsEnabled } = useEditorStore.getState();
      if (cutsEnabled && (wasPlaying || !isRegionOrMarker)) {
        if (finalSeekTime !== undefined) {
          finalSeekTime = getPlaybackTimeOutsideCuts(
            finalSeekTime,
            cuts,
            cutsEnabled,
            duration,
          );
        } else if (video && !video.seeking) {
          const curTime = video.currentTime;
          const validCurTime = getPlaybackTimeOutsideCuts(
            curTime,
            cuts,
            cutsEnabled,
            duration,
          );
          if (Math.abs(validCurTime - curTime) > 0.01) {
            finalSeekTime = validCurTime;
          }
        }
      }

      const deleteThreshold = Math.max(1e-4, pxDuration * 4);
      cleanupCollapsedCuts(deleteThreshold);
      cleanupCollapsedMasks(deleteThreshold);

      bothDragActiveSideRef.current = null;
      hasScrubMovedRef.current = false;
      isScrubbingRef.current = false;
      isDraggingRef.current = false;

      resetCutDrag();
      resetMaskDrag();
      resetMarkerDrag();

      if (video) {
        video.__isTimelineDragging = false;
        video.__draggingCutId = null;
      }

      if (didMove && finalSeekTime !== undefined && playerRef.current) {
        lastScrubTimeRef.current = finalSeekTime;
        seekVideo(finalSeekTime, false);
      }

      const activeVideo =
        playerRef.current instanceof HTMLVideoElement
          ? (playerRef.current as TrackedMediaElement)
          : video;

      resumePlaybackPostScrub(
        activeVideo,
        wasPlaying,
        finalSeekTime,
        lastScrubTimeRef,
        duration,
      );
      setDragCursor();
    };

    document.addEventListener("pointermove", onMouseMove);
    document.addEventListener("pointerup", onMouseUp);
    document.addEventListener("pointercancel", onMouseUp);
    window.addEventListener("blur", onMouseUp);
    return () => {
      setDragCursor();
      document.removeEventListener("pointermove", onMouseMove);
      document.removeEventListener("pointerup", onMouseUp);
      document.removeEventListener("pointercancel", onMouseUp);
      window.removeEventListener("blur", onMouseUp);
    };
  }, [
    duration,
    playerRef,
    containerRef,
    lastScrubTimeRef,
    seekVideo,
    handleMarkerMouseMove,
    handleMaskMouseMove,
    handleCutCreationDrag,
    handleCutMouseMove,
    handleMaskDropSnap,
    handleCutDropSnap,
    cleanupCollapsedCuts,
    cleanupCollapsedMasks,
    resetCutDrag,
    resetMaskDrag,
    resetMarkerDrag,
    draggingCutIdRef,
    draggingIdRef,
    draggingMarkerIdRef,
    hasCutDragMovedRef,
    hasMaskDragMovedRef,
    markersRef,
    pendingCutCreateRef,
  ]);

  return {
    handleTimelineMouseDown,
    handleCutsTrackMouseDown,
    startDrag,
    startCutDrag,
    startMarkerDrag,
    draggingMaskId,
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    draggingIdRef,
    draggingTypeRef,
  };
}
