import type { MutableRefObject, SyntheticEvent } from "react";
import { useEditorStore } from "@/store/editorStore";
import { TrackedMediaElement, isTransientVideoPause } from "@/utils/media";
import { getDynamicWarmTolerance } from "@/utils/keyframe";
import { getDynamicSeekDelayThreshold } from "@/utils/hardwareCapabilities";

export interface CreateVideoHandlersParams {
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRefA: MutableRefObject<HTMLVideoElement | null>;
  videoRefB: MutableRefObject<HTMLVideoElement | null>;
  activePlayerRef: MutableRefObject<"A" | "B">;
  savedTimeRef: MutableRefObject<number>;
  wasPlayingRef: MutableRefObject<boolean>;
  isHandoffRef: MutableRefObject<boolean>;
  lastUserSeekWallMsRef: MutableRefObject<number>;
  lastHandoffTimeRef: MutableRefObject<number>;
  cutWaitStartTimeRef: MutableRefObject<number>;
  cutJumpStartTimeRef: MutableRefObject<{
    time: number;
    from: number;
    to: number;
    type: "DualPlayerHandoff" | "DirectSeek";
  } | null>;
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
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  duration: number;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  setIsFrameLoading?: (val: boolean) => void;
  setDuration: (val: number) => void;
  updateVideoRect: () => void;
  initializeMediaLayout: () => void;
  checkPendingSeekHandoff: (
    el: TrackedMediaElement,
    eventName: "canplay" | "seeked",
  ) => void;
  executeHandoff: (
    fromPlayer: HTMLVideoElement,
    toPlayer: HTMLVideoElement,
    cutId: string,
    reason?: string,
  ) => void;
  handleVideoError: (e: SyntheticEvent<HTMLVideoElement>) => void;
}

export function createDualPlayerVideoHandlers(
  playerKey: "A" | "B",
  params: CreateVideoHandlersParams,
) {
  const {
    playerRef,
    videoRefA,
    videoRefB,
    activePlayerRef,
    savedTimeRef,
    wasPlayingRef,
    isHandoffRef,
    lastUserSeekWallMsRef,
    lastHandoffTimeRef,
    cutWaitStartTimeRef,
    cutJumpStartTimeRef,
    pendingSeekRef,
    seekGenerationRef,
    playbackStartAnchorRef,
    seekResolvedTargetTimeRef,
    pendingDragSeekRef,
    lastScrubTimeRef,
    duration,
    isPaused,
    setIsPaused,
    setIsFrameLoading,
    setDuration,
    updateVideoRect,
    initializeMediaLayout,
    checkPendingSeekHandoff,
    executeHandoff,
    handleVideoError,
  } = params;

  return {
    onPlay: (e: SyntheticEvent<HTMLVideoElement>) => {
      if (e.currentTarget === playerRef.current) {
        setIsPaused(false);
        playbackStartAnchorRef.current = e.currentTarget.currentTime;
        const isDragging = Boolean(
          (e.currentTarget as TrackedMediaElement).__isTimelineDragging,
        );
        if (lastScrubTimeRef && !isDragging) {
          lastScrubTimeRef.current = undefined;
        }
      }
    },
    onPlaying: (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget as TrackedMediaElement;
      if (el === playerRef.current) {
        setIsPaused(false);
        setIsFrameLoading?.(false);
      }
    },
    onSeeking: () => {},
    onWaiting: (e: SyntheticEvent<HTMLVideoElement>) => {
      if (e.currentTarget === playerRef.current) {
        setIsFrameLoading?.(true);
      }
    },
    onPause: (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget;
      if (performance.now() - lastHandoffTimeRef.current < 500) {
        return;
      }
      if (
        isTransientVideoPause(el, {
          isHandoffActive: isHandoffRef.current,
          lastUserSeekWallMs: lastUserSeekWallMsRef.current,
        })
      ) {
        return;
      }
      if (el === playerRef.current) {
        setIsPaused(true);
        const isDragging = Boolean(
          (el as TrackedMediaElement).__isTimelineDragging,
        );
        const isAtEnd =
          el.ended ||
          Boolean((el as TrackedMediaElement).__isPlaybackEnded) ||
          (duration > 0 && el.currentTime >= duration - 0.005);
        if (lastScrubTimeRef && !isDragging) {
          if (
            lastScrubTimeRef.current === undefined ||
            (isAtEnd && lastScrubTimeRef.current >= duration - 0.005)
          ) {
            lastScrubTimeRef.current = isAtEnd ? duration : el.currentTime;
          }
        }
      }
    },
    onEnded: (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget;
      if (el === playerRef.current) {
        if (
          el.seeking ||
          (lastScrubTimeRef?.current !== undefined &&
            lastScrubTimeRef.current < duration - 0.005)
        ) {
          return;
        }
        setIsPaused(true);
        setIsFrameLoading?.(false);
        const tracked = el as TrackedMediaElement;
        tracked.__isPlaybackEnded = true;
        if (lastScrubTimeRef) {
          lastScrubTimeRef.current = duration;
        }
      }
    },
    onTimeUpdate: (e: SyntheticEvent<HTMLVideoElement>) => {
      if (
        e.currentTarget === playerRef.current &&
        e.currentTarget.currentTime > 0
      ) {
        if (pendingSeekRef.current) {
          return;
        }
        const ct = e.currentTarget.currentTime;
        savedTimeRef.current = ct;
      }
    },
    onLoadedMetadata: (e: SyntheticEvent<HTMLVideoElement>) => {
      const video = e.currentTarget;
      (video as TrackedMediaElement).__isPlaybackEnded = false;
      const isCurrentActive =
        activePlayerRef.current === playerKey ||
        (!activePlayerRef.current && playerKey === "A");
      if (isCurrentActive) {
        (
          playerRef as MutableRefObject<
            HTMLVideoElement | HTMLImageElement | null
          >
        ).current = video;
        video.muted = false;
        setDuration(video.duration);
        updateVideoRect();
        initializeMediaLayout();

        const curStore = useEditorStore.getState();
        if (
          !curStore.originalBitrateMbps &&
          curStore.mediaFile &&
          video.duration > 0
        ) {
          const bitrate = parseFloat(
            (
              (curStore.mediaFile.size * 8) /
              (video.duration * 1_000_000)
            ).toFixed(1),
          );
          if (bitrate > 0) {
            useEditorStore.getState().set({ originalBitrateMbps: bitrate });
          }
        }
      } else {
        video.muted = true;
        video.pause();
        return;
      }
      const { cuts, cutsEnabled } = useEditorStore.getState();
      const initialCut =
        cutsEnabled &&
        cuts.find((c) => Math.min(c.startTime, c.endTime) <= 0.05);
      if (savedTimeRef.current > 0) {
        e.currentTarget.currentTime = savedTimeRef.current;
        savedTimeRef.current = 0;
      } else if (initialCut) {
        e.currentTarget.currentTime = Math.max(
          initialCut.startTime,
          initialCut.endTime,
        );
      } else if (e.currentTarget.currentTime === 0) {
        // Chromium decoder nudge: forces hardware decoder to decode & present frame 0
        try {
          e.currentTarget.currentTime = 0.001;
        } catch {
          /* ignore micro-seek error */
        }
      }
      if (wasPlayingRef.current && e.currentTarget.readyState >= 3) {
        wasPlayingRef.current = false;
        e.currentTarget.play().catch(() => {});
      }
    },
    onCanPlay: (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget as TrackedMediaElement;
      if (el === playerRef.current) {
        if (el.currentTime === 0 && !el.seeking) {
          try {
            el.currentTime = 0.001;
          } catch {
            /* ignore micro-seek error */
          }
        }
        if (pendingSeekRef.current) {
          return;
        }
        const isDragging = Boolean(el.__isTimelineDragging);
        if (lastScrubTimeRef && !isDragging && !isPaused && !el.paused) {
          lastScrubTimeRef.current = undefined;
        }
        if (seekResolvedTargetTimeRef.current >= 0) {
          seekResolvedTargetTimeRef.current = -1;
        }
      } else {
        checkPendingSeekHandoff(el, "canplay");
      }
    },
    onSeeked: (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget as TrackedMediaElement;
      if (el === playerRef.current) {
        const isUserDragging = Boolean(el.__isTimelineDragging);
        if (pendingSeekRef.current) {
          if (
            lastScrubTimeRef &&
            !isUserDragging &&
            (!isPaused || !el.paused)
          ) {
            lastScrubTimeRef.current = undefined;
          }
          return;
        }
        if (pendingDragSeekRef.current !== null) {
          const nextTarget = pendingDragSeekRef.current;
          pendingDragSeekRef.current = null;
          if (Math.abs(el.currentTime - nextTarget) > 0.005) {
            seekResolvedTargetTimeRef.current = nextTarget;
            seekGenerationRef.current += 1;
            const nextGen = seekGenerationRef.current;
            el.currentTime = nextTarget;
            if (!isUserDragging) {
              const { videoKeyframes, originalFps, isHardwareConstrained } =
                useEditorStore.getState();
              const delayThresholdMs = getDynamicSeekDelayThreshold({
                video: el,
                targetTime: nextTarget,
                keyframes: videoKeyframes,
                fps: originalFps,
                isHardwareConstrained,
              });
              const dispatchTime = performance.now();
              const checkDelay = () => {
                if (seekGenerationRef.current !== nextGen) return;
                if (!el.seeking) return;
                if (performance.now() - dispatchTime >= delayThresholdMs) {
                  setIsFrameLoading?.(true);
                } else {
                  requestAnimationFrame(checkDelay);
                }
              };
              requestAnimationFrame(checkDelay);
            }
            return;
          }
        }
        const { originalFps } = useEditorStore.getState();
        const scrubTolerance = Math.max(0.06, 2 / (originalFps ?? 30));
        if (
          !isUserDragging &&
          lastScrubTimeRef?.current !== undefined &&
          Math.abs(el.currentTime - lastScrubTimeRef.current) > scrubTolerance
        ) {
          const nextTarget = lastScrubTimeRef.current;
          lastScrubTimeRef.current = undefined;
          seekResolvedTargetTimeRef.current = nextTarget;
          seekGenerationRef.current += 1;
          const nextGen = seekGenerationRef.current;
          el.currentTime = nextTarget;
          const { videoKeyframes, isHardwareConstrained } =
            useEditorStore.getState();
          const delayThresholdMs = getDynamicSeekDelayThreshold({
            video: el,
            targetTime: nextTarget,
            keyframes: videoKeyframes,
            fps: originalFps,
            isHardwareConstrained,
          });
          const dispatchTime = performance.now();
          const checkDelay = () => {
            if (seekGenerationRef.current !== nextGen) return;
            if (!el.seeking) return;
            if (performance.now() - dispatchTime >= delayThresholdMs) {
              setIsFrameLoading?.(true);
            } else {
              requestAnimationFrame(checkDelay);
            }
          };
          requestAnimationFrame(checkDelay);
          return;
        }
        const currentGen = seekGenerationRef.current;
        let framePainted = false;
        const markLoaded = () => {
          if (framePainted) return;
          framePainted = true;
          if (seekGenerationRef.current === currentGen) {
            setIsFrameLoading?.(false);
            if (lastScrubTimeRef && !isUserDragging) {
              lastScrubTimeRef.current = el.currentTime;
            }
          }
        };

        if ("requestVideoFrameCallback" in el) {
          el.requestVideoFrameCallback(() => {
            markLoaded();
          });
        }

        // If frame was loaded from RAM / already composited, rVFC will not submit a new video frame.
        // 2 animation frames (~32ms) with !el.seeking guarantees compositor presentation.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!el.seeking) {
              markLoaded();
            }
          });
        });
        const isRecentHandoff =
          lastHandoffTimeRef.current > 0 &&
          performance.now() - lastHandoffTimeRef.current < 400;
        const shouldResume =
          !isUserDragging &&
          (!isPaused ||
            wasPlayingRef.current ||
            Boolean(el.__wasPlayingPriorToSeek) ||
            isRecentHandoff);

        if (shouldResume) {
          setIsPaused(false);
          wasPlayingRef.current = false;
          el.__wasPlayingPriorToSeek = false;
          if (!isRecentHandoff) {
            el.__isTransitioning = false;
          }
          el.muted = false;
          if (lastScrubTimeRef && !isUserDragging) {
            lastScrubTimeRef.current = undefined;
          }
          el.play().catch((err) => {
            if (err.name === "NotAllowedError" || err.name === "AbortError") {
              el.muted = true;
              el.play().catch(() => {});
            }
          });
        } else {
          if (!isUserDragging) {
            el.__wasPlayingPriorToSeek = false;
            el.__isTransitioning = false;
            // Clear scrub ref so the next onSeeked doesn't re-seek again
            // (would cause infinite loop when isPaused and not dragging):
            if (lastScrubTimeRef) {
              lastScrubTimeRef.current = undefined;
            }
          }
        }
        if (el.__directSeekStartTime) {
          el.__directSeekStartTime = undefined;
        }
        if (cutJumpStartTimeRef.current) {
          cutJumpStartTimeRef.current = null;
        }
      } else if (el !== playerRef.current) {
        if (el.__prewarmStartTime) {
          el.__prewarmStartTime = undefined;
          el.__prewarmTarget = undefined;
        }
        checkPendingSeekHandoff(el, "seeked");

        const curAct =
          activePlayerRef.current === "B"
            ? videoRefB.current
            : videoRefA.current;
        if (
          curAct &&
          Boolean((curAct as TrackedMediaElement).__isTransitioning)
        ) {
          const {
            cuts: cList,
            cutsEnabled: cEnabled,
            originalFps: oFps,
          } = useEditorStore.getState();
          if (cEnabled && cList.length > 0) {
            const curCt = curAct.currentTime;
            const matchingCut = cList.find(
              (c) => curCt >= c.startTime - 1e-4 && curCt < c.endTime - 1e-4,
            );
            const effectiveDur =
              Number.isFinite(curAct.duration) && curAct.duration > 0
                ? curAct.duration
                : duration;
            const isEndCut = matchingCut
              ? matchingCut.endTime >= effectiveDur - 0.08
              : false;
            if (matchingCut && !isEndCut) {
              const cutExitTime = Math.min(effectiveDur, matchingCut.endTime);
              const warmTol = getDynamicWarmTolerance(oFps ?? 30);
              if (
                Math.abs(el.currentTime - cutExitTime) < Math.max(warmTol, 0.5)
              ) {
                cutWaitStartTimeRef.current = 0;
                executeHandoff(
                  curAct,
                  el,
                  matchingCut.id,
                  "StandbySeekedCutHandoff",
                );
              }
            }
          }
        }
      }
    },
    onError: (e: SyntheticEvent<HTMLVideoElement>) => handleVideoError(e),
  };
}
