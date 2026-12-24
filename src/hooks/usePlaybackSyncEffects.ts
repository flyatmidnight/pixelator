import { useEffect, useRef, MutableRefObject } from "react";
import { useEditorStore } from "@/store/editorStore";
import { getCoalescedCuts, TrackedMediaElement } from "@/utils/media";
import { getAverageGop, getDynamicWarmTolerance } from "@/utils/keyframe";
import { updateStandbyPrewarm } from "@/utils/dualPlayerPrewarm";
import { performDelegatedSeek } from "@/utils/dualPlayerSeek";

export interface UsePlaybackSyncEffectsParams {
  isVideo: boolean;
  mediaFile: File | null;
  mediaUrl: string;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  setIsFrameLoading?: (val: boolean) => void;
  duration: number;
  activePlayer: "A" | "B";
  setActivePlayer: (val: "A" | "B") => void;
  activePlayerRef: MutableRefObject<"A" | "B">;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRefA: MutableRefObject<HTMLVideoElement | null>;
  videoRefB: MutableRefObject<HTMLVideoElement | null>;
  savedTimeRef: MutableRefObject<number>;
  prevUrlRef: MutableRefObject<string>;
  wasPlayingRef: MutableRefObject<boolean>;
  isHandoffRef: MutableRefObject<boolean>;
  preseekIdRef: MutableRefObject<string | null>;
  skipCutIdRef: MutableRefObject<string | null>;
  lastUserSeekTimeRef: MutableRefObject<number>;
  lastUserSeekWallMsRef: MutableRefObject<number>;
  lastHandoffTimeRef: MutableRefObject<number>;
  cutWaitStartTimeRef: MutableRefObject<number>;
  cutJumpStartTimeRef: MutableRefObject<{
    time: number;
    from: number;
    to: number;
    type: "DualPlayerHandoff" | "DirectSeek";
  } | null>;
  delegatedSeekRef: MutableRefObject<
    ((time: number, isDrag?: boolean) => void) | null
  >;
  pendingSeekRef: MutableRefObject<{
    target: number;
    generation: number;
    standbyPlayer: "A" | "B";
    isCutAdvance?: boolean;
  } | null>;
  seekGenerationRef: MutableRefObject<number>;
  playbackStartAnchorRef: MutableRefObject<number>;
  seekResolvedTargetTimeRef: MutableRefObject<number>;
  pendingDragSeekRef: MutableRefObject<number | null>;
  lastProgressTimeRef: MutableRefObject<{ time: number; wallMs: number }>;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  executeHandoff: (
    fromPlayer: HTMLVideoElement,
    toPlayer: HTMLVideoElement,
    cutId: string | null,
    reason?: string,
  ) => void;
  checkPendingSeekHandoff: (el: HTMLVideoElement, eventSource: string) => void;
}

export function usePlaybackSyncEffects({
  isVideo,
  mediaFile,
  mediaUrl,
  isPaused,
  setIsPaused,
  setIsFrameLoading,
  duration,
  activePlayer,
  setActivePlayer,
  activePlayerRef,
  playerRef,
  videoRefA,
  videoRefB,
  savedTimeRef,
  prevUrlRef,
  wasPlayingRef,
  isHandoffRef,
  preseekIdRef,
  skipCutIdRef,
  lastUserSeekTimeRef,
  lastUserSeekWallMsRef,
  lastHandoffTimeRef,
  cutWaitStartTimeRef,
  cutJumpStartTimeRef,
  delegatedSeekRef,
  pendingSeekRef,
  seekGenerationRef,
  playbackStartAnchorRef,
  seekResolvedTargetTimeRef,
  pendingDragSeekRef,
  lastProgressTimeRef,
  lastScrubTimeRef,
  executeHandoff,
  checkPendingSeekHandoff,
}: UsePlaybackSyncEffectsParams): void {
  const prevFileRef = useRef(mediaFile);
  if (prevFileRef.current !== mediaFile) {
    prevFileRef.current = mediaFile;
    prevUrlRef.current = mediaUrl;
    savedTimeRef.current = 0;
    wasPlayingRef.current = false;
    preseekIdRef.current = null;
    if (lastScrubTimeRef) {
      lastScrubTimeRef.current = undefined;
    }
    if (activePlayer !== "A") {
      setActivePlayer("A");
    }
  } else if (prevUrlRef.current !== mediaUrl) {
    if (playerRef.current instanceof HTMLVideoElement) {
      if (playerRef.current.currentTime > 0) {
        savedTimeRef.current = playerRef.current.currentTime;
      }
      wasPlayingRef.current = !playerRef.current.paused || !isPaused;
    }
    prevUrlRef.current = mediaUrl;
    preseekIdRef.current = null;
    if (activePlayer !== "A") {
      setActivePlayer("A");
    }
  }

  useEffect(() => {
    if (!isVideo) return;
    setActivePlayer("A");
    activePlayerRef.current = "A";
    if (videoRefA.current) {
      videoRefA.current.style.opacity = "1";
      videoRefA.current.style.zIndex = "10";
      videoRefA.current.style.pointerEvents = "auto";
      videoRefA.current.muted = false;
      (
        playerRef as MutableRefObject<
          HTMLVideoElement | HTMLImageElement | null
        >
      ).current = videoRefA.current;
    }
    if (videoRefB.current) {
      videoRefB.current.style.opacity = "0.001";
      videoRefB.current.style.zIndex = "0";
      videoRefB.current.style.pointerEvents = "none";
      videoRefB.current.muted = true;
      videoRefB.current.pause();
    }
  }, [
    mediaFile,
    mediaUrl,
    isVideo,
    playerRef,
    setActivePlayer,
    activePlayerRef,
    videoRefA,
    videoRefB,
  ]);

  // Pre-buffering and seamless cut transition loop
  useEffect(() => {
    if (!isVideo) return;
    let rafId: number;

    // Attach delegated seeker for 0ms instant cut seek handoff
    delegatedSeekRef.current = (time: number, isDrag?: boolean) => {
      performDelegatedSeek({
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
      });
    };

    const tick = () => {
      const active =
        activePlayerRef.current === "B" && videoRefB.current
          ? videoRefB.current
          : videoRefA.current || (playerRef.current as HTMLVideoElement | null);
      const standby =
        active === videoRefA.current ? videoRefB.current : videoRefA.current;

      if (!active || !standby) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const trackedActive = active as TrackedMediaElement;
      const trackedStandby = standby as TrackedMediaElement;

      if (trackedActive.__delegatedSeek !== delegatedSeekRef.current) {
        trackedActive.__delegatedSeek = delegatedSeekRef.current;
      }
      if (trackedStandby.__delegatedSeek !== delegatedSeekRef.current) {
        trackedStandby.__delegatedSeek = delegatedSeekRef.current;
      }

      if (playerRef.current !== active) {
        (
          playerRef as MutableRefObject<
            HTMLVideoElement | HTMLImageElement | null
          >
        ).current = active;
      }

      if (
        !isPaused &&
        !active.paused &&
        !trackedActive.__isTimelineDragging &&
        !active.seeking
      ) {
        if (lastScrubTimeRef && lastScrubTimeRef.current !== undefined) {
          lastScrubTimeRef.current = undefined;
        }
      }

      // Universal delegated seek handoff resolution (both inside and outside cuts):
      if (pendingSeekRef.current !== null) {
        const pending = pendingSeekRef.current;
        if (pending.generation === seekGenerationRef.current) {
          const diff = Math.abs(standby.currentTime - pending.target);
          if (standby.readyState >= 2 && !standby.seeking && diff <= 1.0) {
            const { cuts: pendCuts, cutsEnabled: pendCutsEnabled } =
              useEditorStore.getState();
            const dur =
              Number.isFinite(standby.duration) && standby.duration > 0
                ? standby.duration
                : duration;
            const isInEndCut =
              pendCutsEnabled &&
              pendCuts.some(
                (c) =>
                  c.endTime >= dur - 0.08 &&
                  standby.currentTime >= c.startTime - 1e-4,
              );
            if (isInEndCut) {
              pendingSeekRef.current = null;
            } else {
              checkPendingSeekHandoff(standby, "TickPendingResolved");
            }
            rafId = requestAnimationFrame(tick);
            return;
          }
        } else {
          pendingSeekRef.current = null;
        }
      }

      const {
        cuts,
        cutsEnabled,
        videoKeyframes: kfs,
        originalFps,
      } = useEditorStore.getState();
      const ct = active.currentTime;
      const avgGop = getAverageGop(kfs);
      const warmTolerance = getDynamicWarmTolerance(originalFps ?? 30);
      const effectiveDuration =
        Number.isFinite(active.duration) && active.duration > 0
          ? active.duration
          : duration;

      const coalescedCuts = cutsEnabled
        ? getCoalescedCuts(cuts, effectiveDuration)
        : [];

      // 1. SEEKING RESOLUTION:
      if (active.seeking) {
        if (lastUserSeekTimeRef.current !== ct) {
          lastUserSeekTimeRef.current = ct;
          lastUserSeekWallMsRef.current = performance.now();
          preseekIdRef.current = null;
        }

        const cutAtSeekTarget = coalescedCuts.find(
          (c) =>
            ct > c.startTime &&
            ct < c.endTime &&
            !(
              c.memberIds.includes(skipCutIdRef.current || "") &&
              ct >= c.endTime - 0.15
            ),
        );

        const isEndCut = cutAtSeekTarget ? cutAtSeekTarget.isEndCut : false;

        const targetTime =
          !isPaused && cutAtSeekTarget && !isEndCut
            ? Math.min(effectiveDuration, cutAtSeekTarget.endTime)
            : ct;
        const standbyDiff = Math.abs(standby.currentTime - targetTime);

        const isStandbyInCut = coalescedCuts.some(
          (c) =>
            standby.currentTime > c.startTime + 1e-4 &&
            standby.currentTime < c.endTime - 1e-4,
        );

        const standbyIsUsable =
          !isPaused &&
          !isEndCut &&
          !isStandbyInCut &&
          standby.readyState >= 2 &&
          !standby.seeking &&
          standbyDiff < warmTolerance;

        const isDragging = Boolean(trackedActive.__isTimelineDragging);
        const timeSinceLastHandoff =
          performance.now() - lastHandoffTimeRef.current;
        const isUserSeek =
          performance.now() - lastUserSeekWallMsRef.current < 400;
        const canHandoffNow =
          !isDragging &&
          !isHandoffRef.current &&
          (isUserSeek || timeSinceLastHandoff > 600);

        if (standbyIsUsable && canHandoffNow) {
          executeHandoff(
            active,
            standby,
            cutAtSeekTarget ? cutAtSeekTarget.id : null,
            "SeekStandbyUsableHandoff",
          );
          rafId = requestAnimationFrame(tick);
          return;
        }

        rafId = requestAnimationFrame(tick);
        return;
      }

      // 2. NORMAL PLAYBACK & PAUSE (active is NOT seeking):
      const msSinceSeek = performance.now() - lastUserSeekWallMsRef.current;
      const seekCooldownActive = msSinceSeek < 250;

      // 2a. ACTIVE PLAYBACK INSIDE CUT DETECTION & IMMEDIATE ADVANCE:
      const activeCut = coalescedCuts.find(
        (c) =>
          ct >= c.startTime - 1e-4 &&
          ct < c.endTime - 1e-4 &&
          !(
            c.memberIds.includes(skipCutIdRef.current || "") &&
            ct >= c.endTime - 0.15
          ),
      );

      const isUserDragging = Boolean(trackedActive.__isTimelineDragging);

      const shouldWatchdogResume =
        (!isPaused || Boolean(trackedActive.__wasPlayingPriorToSeek)) &&
        !isUserDragging &&
        active.paused &&
        !active.seeking &&
        active.readyState >= 2 &&
        !activeCut &&
        ct < effectiveDuration - 0.05;

      if (shouldWatchdogResume) {
        if (isPaused) {
          setIsPaused(false);
        }
        trackedActive.__wasPlayingPriorToSeek = false;
        trackedActive.__isTransitioning = false;
        trackedActive.__isPlaybackEnded = false;
        active.play().catch((err) => {
          if (err.name === "NotAllowedError" || err.name === "AbortError") {
            active.muted = true;
            active.play().catch(() => {});
          }
        });
      }

      const isPlaying = !active.paused || !isPaused;
      if (activeCut && isPlaying && !isUserDragging) {
        if (activeCut.isEndCut) {
          if (!active.paused) {
            active.pause();
          }
          setIsPaused(true);
          preseekIdRef.current = null;
          skipCutIdRef.current = null;
          pendingSeekRef.current = null;
          pendingDragSeekRef.current = null;
          if (
            !active.seeking &&
            Math.abs(active.currentTime - activeCut.startTime) > 0.05
          ) {
            active.currentTime = activeCut.startTime;
          }
          if (lastScrubTimeRef) {
            lastScrubTimeRef.current = activeCut.startTime;
          }
          trackedActive.__isPlaybackEnded = true;
          (standby as TrackedMediaElement).__isPlaybackEnded = true;
          trackedActive.__wasPlayingPriorToSeek = false;
          trackedActive.__isTransitioning = false;
          setIsFrameLoading?.(false);
          rafId = requestAnimationFrame(tick);
          return;
        } else {
          const cutExitTime = Math.min(effectiveDuration, activeCut.endTime);
          const standbyTarget =
            trackedStandby.__prewarmTarget ??
            (pendingSeekRef.current?.standbyPlayer ===
            (standby === videoRefA.current ? "A" : "B")
              ? pendingSeekRef.current.target
              : standby.currentTime);
          const standbyTargetDiff = Math.abs(standbyTarget - cutExitTime);
          const standbyDiff = Math.abs(standby.currentTime - cutExitTime);
          const isStandbyInOtherCut = coalescedCuts.some(
            (c) =>
              c.id !== activeCut.id &&
              standby.currentTime > c.startTime + 1e-4 &&
              standby.currentTime < c.endTime - 1e-4,
          );
          const timeSinceLastHandoff =
            performance.now() - lastHandoffTimeRef.current;
          const standbyIsWarm =
            !isStandbyInOtherCut &&
            !standby.error &&
            standby.readyState >= 2 &&
            !standby.seeking &&
            standbyDiff < Math.max(warmTolerance, 0.5);

          if (
            standbyIsWarm &&
            !isHandoffRef.current &&
            timeSinceLastHandoff > 400
          ) {
            cutWaitStartTimeRef.current = 0;
            cutJumpStartTimeRef.current = {
              time: performance.now(),
              from: active.currentTime,
              to: cutExitTime,
              type: "DualPlayerHandoff",
            };
            executeHandoff(
              active,
              standby,
              activeCut.id,
              "PlaybackCutAdvanceHandoff",
            );
            rafId = requestAnimationFrame(tick);
            return;
          }

          if (standby.seeking && standbyTargetDiff < 0.35) {
            trackedActive.__isTransitioning = true;
            trackedActive.__wasPlayingPriorToSeek = !isPaused;
            if (!active.paused) {
              active.pause();
            }
            rafId = requestAnimationFrame(tick);
            return;
          }

          const now = performance.now();
          if (cutWaitStartTimeRef.current === 0) {
            cutWaitStartTimeRef.current = now;
          }
          const waitElapsed = now - cutWaitStartTimeRef.current;

          if (standby.error || waitElapsed > 600) {
            cutWaitStartTimeRef.current = 0;
            skipCutIdRef.current = activeCut.id;
            trackedActive.__isTransitioning = false;
            trackedActive.__wasPlayingPriorToSeek = false;
            active.currentTime = cutExitTime;
            if (!isPaused && active.paused) {
              active.play().catch(() => {});
            }
            rafId = requestAnimationFrame(tick);
            return;
          }

          updateStandbyPrewarm({
            active,
            standby,
            activeCut,
            coalescedCuts,
            kfs,
            ct,
            effectiveDuration,
            warmTolerance,
            seekCooldownActive: false,
            avgGop,
            isPaused,
            preseekIdRef,
            playbackStartAnchorRef,
          });
          trackedActive.__isTransitioning = true;
          trackedActive.__wasPlayingPriorToSeek = !isPaused;
          if (!active.paused) {
            active.pause();
          }
          rafId = requestAnimationFrame(tick);
          return;
        }
      } else {
        cutWaitStartTimeRef.current = 0;
        if (
          skipCutIdRef.current &&
          !coalescedCuts.some(
            (c) =>
              c.memberIds.includes(skipCutIdRef.current || "") &&
              ct >= c.startTime &&
              ct <= c.endTime + 0.15,
          )
        ) {
          skipCutIdRef.current = null;
        }
      }

      // 2b. PRE-WARMING STANDBY:
      updateStandbyPrewarm({
        active,
        standby,
        activeCut,
        coalescedCuts,
        kfs,
        ct,
        effectiveDuration,
        warmTolerance,
        seekCooldownActive,
        avgGop,
        isPaused,
        preseekIdRef,
        playbackStartAnchorRef,
      });

      // End of video detection:
      const hasEndCut = coalescedCuts.some((c) => c.isEndCut);
      if (!hasEndCut && effectiveDuration > 0.1) {
        if (Math.abs(ct - lastProgressTimeRef.current.time) > 0.001) {
          lastProgressTimeRef.current = { time: ct, wallMs: performance.now() };
        }
        const msSinceProgress =
          performance.now() - lastProgressTimeRef.current.wallMs;

        const frameTolerance = Math.max(0.015, 1 / (originalFps ?? 30));
        const isStalledAtStreamEnd =
          !isPaused &&
          !active.paused &&
          ct >= effectiveDuration - 0.08 &&
          !isUserDragging &&
          (active.ended || msSinceProgress > 150);

        const isFullyEnded =
          !isUserDragging &&
          (active.ended ||
            (!isPaused &&
              !active.paused &&
              (ct >= effectiveDuration - frameTolerance ||
                isStalledAtStreamEnd)));

        if (isFullyEnded) {
          if (!active.paused) {
            active.pause();
          }
          setIsPaused(true);
          trackedActive.__isPlaybackEnded = true;
          (standby as TrackedMediaElement).__isPlaybackEnded = true;
          if (lastScrubTimeRef && !isUserDragging) {
            lastScrubTimeRef.current = effectiveDuration;
          }
          setIsFrameLoading?.(false);
        } else if (!active.ended && ct < effectiveDuration - 0.005) {
          trackedActive.__isPlaybackEnded = false;
          (standby as TrackedMediaElement).__isPlaybackEnded = false;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isVideo,
    playerRef,
    setIsPaused,
    isPaused,
    executeHandoff,
    checkPendingSeekHandoff,
    lastScrubTimeRef,
    duration,
    setIsFrameLoading,
    activePlayerRef,
    videoRefA,
    videoRefB,
    delegatedSeekRef,
    seekGenerationRef,
    skipCutIdRef,
    seekResolvedTargetTimeRef,
    lastUserSeekWallMsRef,
    lastUserSeekTimeRef,
    lastHandoffTimeRef,
    playbackStartAnchorRef,
    pendingSeekRef,
    pendingDragSeekRef,
    preseekIdRef,
    isHandoffRef,
    cutWaitStartTimeRef,
    cutJumpStartTimeRef,
    lastProgressTimeRef,
  ]);
}
