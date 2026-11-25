import { MutableRefObject, RefObject } from "react";
import { useEditorStore } from "@/store/editorStore";
import { getCoalescedCuts, TrackedMediaElement } from "@/utils/media";
import { getDynamicWarmTolerance } from "@/utils/keyframe";
import { getDynamicSeekDelayThreshold } from "@/utils/hardwareCapabilities";

export interface PerformDelegatedSeekParams {
  time: number;
  isDrag?: boolean;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRefA: RefObject<HTMLVideoElement | null>;
  videoRefB: RefObject<HTMLVideoElement | null>;
  seekGenerationRef: MutableRefObject<number>;
  skipCutIdRef: MutableRefObject<string | null>;
  seekResolvedTargetTimeRef: MutableRefObject<number>;
  lastUserSeekWallMsRef: MutableRefObject<number>;
  lastUserSeekTimeRef: MutableRefObject<number>;
  lastHandoffTimeRef: MutableRefObject<number>;
  playbackStartAnchorRef: MutableRefObject<number>;
  pendingSeekRef: MutableRefObject<{
    target: number;
    generation: number;
    standbyPlayer: "A" | "B";
    isCutAdvance?: boolean;
  } | null>;
  pendingDragSeekRef: MutableRefObject<number | null>;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  preseekIdRef: MutableRefObject<string | null>;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  duration: number;
  executeHandoff: (
    fromPlayer: HTMLVideoElement,
    toPlayer: HTMLVideoElement,
    cutId: string | null,
    reason: string,
  ) => void;
  setIsFrameLoading?: (val: boolean) => void;
}

/**
 * Delegated seek implementation.
 * Enables instantaneous seek handoffs when standby is warm, handles snapping outside cuts,
 * and eliminates duplicate hardware decode flushes.
 */
export function performDelegatedSeek({
  time,
  isDrag,
  playerRef,
  videoRefA,
  videoRefB,
  seekGenerationRef,
  skipCutIdRef,
  seekResolvedTargetTimeRef,
  lastUserSeekWallMsRef,
  lastUserSeekTimeRef,
  lastHandoffTimeRef,
  playbackStartAnchorRef,
  pendingSeekRef,
  pendingDragSeekRef,
  lastScrubTimeRef,
  preseekIdRef,
  isPaused,
  setIsPaused,
  duration,
  executeHandoff,
  setIsFrameLoading,
}: PerformDelegatedSeekParams): void {
  const curActive =
    playerRef.current instanceof HTMLVideoElement
      ? playerRef.current
      : videoRefA.current;
  const curStandby =
    curActive === videoRefA.current ? videoRefB.current : videoRefA.current;
  if (!curActive || !curStandby) return;

  seekGenerationRef.current += 1;

  const { cuts: cList, cutsEnabled: cEnabled } = useEditorStore.getState();
  const effectiveDuration =
    Number.isFinite(curActive.duration) && curActive.duration > 0
      ? curActive.duration
      : duration;

  const coalescedCuts = cEnabled
    ? getCoalescedCuts(cList, effectiveDuration)
    : [];

  const trackedActive = curActive as TrackedMediaElement;
  const trackedStandby = curStandby as TrackedMediaElement;
  trackedActive.__isPlaybackEnded = false;
  trackedStandby.__isPlaybackEnded = false;

  // STRICT cut containment check: time must be strictly inside a valid coalesced cut bundle
  const cutAtTarget = coalescedCuts.find((c) => {
    if (
      c.memberIds.includes(skipCutIdRef.current || "") &&
      time >= c.endTime - 0.15
    ) {
      return false;
    }
    if (c.isEndCut) {
      return time >= c.startTime - 1e-4 && time <= effectiveDuration + 1e-4;
    }
    if (c.isStartCut) {
      return time >= -1e-4 && time <= c.endTime + 1e-4;
    }
    return time > c.startTime + 1e-4 && time < c.endTime - 1e-4;
  });

  const isPlaying = !curActive.paused && !isPaused;
  const isEndCut = cutAtTarget ? cutAtTarget.isEndCut : false;
  const isStartCut = cutAtTarget ? cutAtTarget.isStartCut : false;
  const isDragging = Boolean(isDrag || trackedActive.__isTimelineDragging);

  // Snapping: when not dragging, snap clicks inside cuts to outside the cut bundle
  const targetTime =
    !isDragging && cutAtTarget
      ? isEndCut
        ? Math.max(0, cutAtTarget.startTime)
        : isStartCut
          ? Math.min(effectiveDuration, cutAtTarget.endTime)
          : time < (cutAtTarget.startTime + cutAtTarget.endTime) / 2
            ? Math.max(0, cutAtTarget.startTime)
            : Math.min(effectiveDuration, cutAtTarget.endTime)
      : time;

  // Prevent redundant hardware decode flush if already at target or seeking there:
  const curActiveDiff = Math.abs(curActive.currentTime - targetTime);
  const timeSinceHandoff = performance.now() - lastHandoffTimeRef.current;
  const shouldResumePlayback =
    isPlaying || Boolean(trackedActive.__wasPlayingPriorToSeek);

  const frameTolerance = isDrag
    ? Math.max(0.08, 3 / (useEditorStore.getState().originalFps ?? 30))
    : 0.005;
  if (
    !curActive.seeking &&
    (curActiveDiff < frameTolerance ||
      (isPlaying && timeSinceHandoff < 450 && curActiveDiff < 0.5))
  ) {
    if (shouldResumePlayback && !isDragging) {
      if (lastScrubTimeRef) {
        lastScrubTimeRef.current = undefined;
      }
      trackedActive.__wasPlayingPriorToSeek = false;
      trackedActive.__isTransitioning = false;
      setIsPaused(false);
      curActive.play().catch(() => {});
    } else if (!isDragging) {
      if (lastScrubTimeRef) {
        lastScrubTimeRef.current = targetTime;
      }
      setIsFrameLoading?.(false);
    }
    return;
  }

  // If drag seek is already in flight, store latest drag target and coalesce:
  if (isDrag && curActive.seeking) {
    if (lastScrubTimeRef) {
      lastScrubTimeRef.current = targetTime;
    }
    pendingDragSeekRef.current = targetTime;
    return;
  }

  // If a commit seek arrives while player is seeking:
  if (!isDrag && curActive.seeking) {
    const isAlreadySeekingTarget =
      seekResolvedTargetTimeRef.current >= 0 &&
      Math.abs(seekResolvedTargetTimeRef.current - targetTime) < frameTolerance;

    if (isAlreadySeekingTarget) {
      if (lastScrubTimeRef) {
        lastScrubTimeRef.current = targetTime;
      }
      pendingDragSeekRef.current = null;
      return;
    }
    // On mouseup commit seek, abort the obsolete in-flight drag seek and directly seek to the target frame
  }

  seekResolvedTargetTimeRef.current = targetTime;
  lastUserSeekWallMsRef.current = performance.now();
  lastUserSeekTimeRef.current = targetTime;

  const { originalFps } = useEditorStore.getState();
  // When playing, standby pre-warm can be within 8-10 frames (~0.2-0.4s).
  // But when paused (user scrubbing/seeking to inspect a frame), standby MUST be right at the target frame (< frameTolerance),
  // otherwise it would falsely hand off to an un-warmed standby sitting seconds or tenths away!
  const warmTolerance = isPlaying
    ? getDynamicWarmTolerance(originalFps ?? 30)
    : frameTolerance;

  const isBackwardSeek = targetTime < curActive.currentTime;
  const standbyDiff = Math.abs(curStandby.currentTime - targetTime);

  // Standby can serve this seek immediately if warm and NOT sitting inside a cut bundle:
  const isStandbyInCut = coalescedCuts.some(
    (c) =>
      curStandby.currentTime > c.startTime + 1e-4 &&
      curStandby.currentTime < c.endTime - 1e-4,
  );
  const standbyIsWarm =
    !isStandbyInCut &&
    curStandby.readyState >= 2 &&
    !curStandby.seeking &&
    standbyDiff < warmTolerance;

  if (standbyIsWarm && !isDrag) {
    pendingSeekRef.current = null;
    pendingDragSeekRef.current = null;
    playbackStartAnchorRef.current = targetTime;
    if (cutAtTarget) {
      skipCutIdRef.current = cutAtTarget.id;
    }
    const reason = isBackwardSeek
      ? "ReplayAnchorInstantWarm"
      : "DelegatedInstantWarm";
    executeHandoff(
      curActive,
      curStandby,
      cutAtTarget ? cutAtTarget.id : null,
      reason,
    );
    return;
  }

  // Standby is not warm for this position:
  const isDraggingCut = Boolean(trackedActive.__draggingCutId);
  if (!isDraggingCut) {
    pendingSeekRef.current = null;
  }
  playbackStartAnchorRef.current = targetTime;

  // Since we are issuing a direct seek to targetTime, pendingDrag must be cleared
  // so onSeeked doesn't duplicate the seek upon resolution:
  pendingDragSeekRef.current = null;

  const shouldPlayOnResolution =
    isPlaying || Boolean(trackedActive.__wasPlayingPriorToSeek);

  if (!isDrag && !isDraggingCut) {
    curStandby.pause();
    curStandby.muted = true;
    preseekIdRef.current = null;
  }

  if (shouldPlayOnResolution && !isDrag) {
    trackedActive.__wasPlayingPriorToSeek = true;
    trackedActive.__isTransitioning = true;
  }

  if (!isDrag) {
    trackedActive.__directSeekStartTime = performance.now();
  }

  if (lastScrubTimeRef) {
    lastScrubTimeRef.current = targetTime;
  }
  const currentGen = seekGenerationRef.current;
  curActive.currentTime = targetTime;

  // Speculative scrub previews during drag should not show the loader.
  // When settling or seeking (!isDrag), only show loader if the seek exceeds
  // the dynamic capability threshold of the hardware/browser and video.
  if (!isDrag) {
    const { videoKeyframes, originalFps, isHardwareConstrained } =
      useEditorStore.getState();

    const delayThresholdMs = getDynamicSeekDelayThreshold({
      video: curActive,
      targetTime,
      keyframes: videoKeyframes,
      fps: originalFps,
      isHardwareConstrained,
    });

    const dispatchTime = performance.now();
    const checkDelay = () => {
      if (seekGenerationRef.current !== currentGen) return;
      if (!curActive.seeking) return;

      const elapsed = performance.now() - dispatchTime;
      if (elapsed >= delayThresholdMs) {
        setIsFrameLoading?.(true);
      } else {
        requestAnimationFrame(checkDelay);
      }
    };

    requestAnimationFrame(checkDelay);
  }
}
