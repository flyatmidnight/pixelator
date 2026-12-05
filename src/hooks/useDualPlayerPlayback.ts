import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  MutableRefObject,
} from "react";
import { useEditorStore } from "@/store/editorStore";
import { scanUniversalVideoKeyframes } from "@/utils/universalScanner";
import {
  getCoalescedCuts,
  getPlaybackTimeOutsideCuts,
  TrackedMediaElement,
  isTransientVideoPause,
} from "@/utils/media";
import { getAverageGop, getDynamicWarmTolerance } from "@/utils/keyframe";
import { updateStandbyPrewarm } from "@/utils/dualPlayerPrewarm";
import { performDelegatedSeek } from "@/utils/dualPlayerSeek";
import { getDynamicSeekDelayThreshold } from "@/utils/hardwareCapabilities";

interface UseDualPlayerPlaybackProps {
  isVideo: boolean;
  mediaUrl: string;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  isFrameLoading?: boolean;
  setIsFrameLoading?: (val: boolean) => void;
  duration: number;
  setDuration: (val: number) => void;
  updateVideoRect: () => void;
  initializeMediaLayout: () => void;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  setHardwareError?: (val: boolean) => void;
}

export function useDualPlayerPlayback({
  isVideo,
  mediaUrl,
  isPaused,
  setIsPaused,
  setIsFrameLoading,
  duration,
  setDuration,
  updateVideoRect,
  initializeMediaLayout,
  playerRef,
  lastScrubTimeRef,
  setHardwareError,
}: UseDualPlayerPlaybackProps) {
  const savedTimeRef = useRef<number>(0);
  const prevUrlRef = useRef<string>(mediaUrl);
  const wasPlayingRef = useRef<boolean>(false);

  const videoRefA = useRef<HTMLVideoElement | null>(null);
  const videoRefB = useRef<HTMLVideoElement | null>(null);
  const isHandoffRef = useRef<boolean>(false);
  const preseekIdRef = useRef<string | null>(null);
  const skipCutIdRef = useRef<string | null>(null);

  // Track the timestamp of the last user-initiated seek so we can delay
  // pre-warming until the decoder has had time to commit bandwidth to it.
  const lastUserSeekTimeRef = useRef<number>(-1);
  const lastUserSeekWallMsRef = useRef<number>(0);
  const lastHandoffTimeRef = useRef<number>(0);
  const cutWaitStartTimeRef = useRef<number>(0);
  const cutJumpStartTimeRef = useRef<{
    time: number;
    from: number;
    to: number;
    type: "DualPlayerHandoff" | "DirectSeek";
  } | null>(null);

  const [activePlayer, setActivePlayer] = useState<"A" | "B">("A");
  const activePlayerRef = useRef<"A" | "B">("A");
  useLayoutEffect(() => {
    activePlayerRef.current = activePlayer;
  }, [activePlayer]);
  const handoffTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
    };
  }, []);
  const delegatedSeekRef = useRef<
    ((time: number, isDrag?: boolean) => void) | null
  >(null);
  const pendingSeekRef = useRef<{
    target: number;
    generation: number;
    standbyPlayer: "A" | "B";
    isCutAdvance?: boolean;
  } | null>(null);
  const seekGenerationRef = useRef<number>(0);
  const playbackStartAnchorRef = useRef<number>(0);
  const seekResolvedTargetTimeRef = useRef<number>(-1);
  const pendingDragSeekRef = useRef<number | null>(null);
  const lastProgressTimeRef = useRef<{ time: number; wallMs: number }>({
    time: 0,
    wallMs: 0,
  });

  const executeHandoff = useCallback(
    (
      fromPlayer: HTMLVideoElement,
      toPlayer: HTMLVideoElement,
      cutId: string | null = null,
      reason: string = "unknown",
    ) => {
      lastHandoffTimeRef.current = performance.now();
      isHandoffRef.current = true;

      toPlayer.playbackRate = fromPlayer.playbackRate;
      toPlayer.volume = fromPlayer.volume;
      toPlayer.muted = false;

      toPlayer.style.zIndex = "10";
      toPlayer.style.opacity = "1";
      toPlayer.style.pointerEvents = "auto";

      fromPlayer.style.zIndex = "0";
      fromPlayer.style.opacity = "0.001";
      fromPlayer.style.pointerEvents = "none";

      const nextActive = toPlayer === videoRefA.current ? "A" : "B";
      setActivePlayer(nextActive);
      activePlayerRef.current = nextActive;

      (playerRef as MutableRefObject<HTMLVideoElement | null>).current =
        toPlayer;
      if (toPlayer.readyState >= 2 && !toPlayer.seeking) {
        const currentGen = seekGenerationRef.current;
        requestAnimationFrame(() => {
          if (seekGenerationRef.current === currentGen) {
            setIsFrameLoading?.(false);
          }
        });
      }
      preseekIdRef.current = null;
      if (cutId) {
        skipCutIdRef.current = cutId;
      } else {
        const { cuts: cList, cutsEnabled: cEnabled } =
          useEditorStore.getState();
        if (cEnabled && cList.length > 0) {
          const toTime = toPlayer.currentTime;
          const matchingCut = cList.find(
            (c) => Math.abs(toTime - Math.max(c.startTime, c.endTime)) < 0.2,
          );
          if (matchingCut) {
            skipCutIdRef.current = matchingCut.id;
          }
        }
      }
      if (reason !== "PlaybackCutAdvanceHandoff") {
        playbackStartAnchorRef.current = toPlayer.currentTime;
      }

      const isPlaybackAdvance = reason === "PlaybackCutAdvanceHandoff";
      const trackedTo = toPlayer as TrackedMediaElement;
      const trackedFrom = fromPlayer as TrackedMediaElement;

      const isUserDragging = Boolean(
        trackedTo.__isTimelineDragging || trackedFrom.__isTimelineDragging,
      );
      const shouldResume =
        isPlaybackAdvance ||
        (!isUserDragging &&
          (!isPaused || Boolean(trackedFrom.__wasPlayingPriorToSeek)));

      if (videoRefA.current) {
        (videoRefA.current as TrackedMediaElement).__isTimelineDragging = false;
      }
      if (videoRefB.current) {
        (videoRefB.current as TrackedMediaElement).__isTimelineDragging = false;
      }
      trackedFrom.__wasPlayingPriorToSeek = false;
      trackedFrom.__isTransitioning = true;
      trackedTo.__isTransitioning = true;
      if (lastScrubTimeRef && !isUserDragging && !isPaused) {
        lastScrubTimeRef.current = undefined;
      }

      fromPlayer.pause();
      fromPlayer.muted = true;

      if (shouldResume) {
        setIsPaused(false);
        const playPromise = toPlayer.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              if (
                cutJumpStartTimeRef.current &&
                cutJumpStartTimeRef.current.type === "DualPlayerHandoff"
              ) {
                cutJumpStartTimeRef.current = null;
              }
            })
            .catch((err) => {
              if (err.name === "NotAllowedError" || err.name === "AbortError") {
                toPlayer.muted = true;
                toPlayer.play().catch(() => {});
              }
            });
        }
      } else {
        toPlayer.pause();
      }

      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = setTimeout(() => {
        isHandoffRef.current = false;
        trackedFrom.__isTransitioning = false;
        trackedTo.__isTransitioning = false;
      }, 400);
    },
    [isPaused, playerRef, lastScrubTimeRef, setIsPaused, setIsFrameLoading],
  );

  const checkPendingSeekHandoff = useCallback(
    (el: HTMLVideoElement, eventSource: string) => {
      if (el === playerRef.current || el.seeking || el.readyState < 2) return;
      const pending = pendingSeekRef.current;
      if (!pending) return;

      const playerKey = el === videoRefA.current ? "A" : "B";
      if (pending.standbyPlayer !== playerKey) return;

      if (pending.generation !== seekGenerationRef.current) {
        pendingSeekRef.current = null;
        return;
      }

      const diff = Math.abs(el.currentTime - pending.target);
      if (diff <= 1.0) {
        pendingSeekRef.current = null;
        const curAct =
          playerRef.current instanceof HTMLVideoElement
            ? playerRef.current
            : el === videoRefA.current
              ? videoRefB.current
              : videoRefA.current;
        if (curAct) {
          seekResolvedTargetTimeRef.current = -1;

          const { cuts: cList, cutsEnabled: cEnabled } =
            useEditorStore.getState();

          // Guard: never hand off to standby if it has landed inside an end-cut.
          // The active player's isEndCut branch already paused playback and cleared
          // pendingSeekRef, so this path should rarely be hit — but be defensive.
          if (cEnabled && cList.length > 0) {
            const standbyTime = el.currentTime;
            const dur =
              Number.isFinite(curAct.duration) && curAct.duration > 0
                ? curAct.duration
                : Number.isFinite(el.duration) && el.duration > 0
                  ? el.duration
                  : duration;
            const insideEndCut = cList.some(
              (c) =>
                c.endTime >= dur - 0.08 && standbyTime >= c.startTime - 1e-4,
            );
            if (insideEndCut) {
              // Don't hand off — standby is inside the end cut region
              return;
            }
          }

          const targetCut = cEnabled
            ? cList.find(
                (c) =>
                  pending.target >= Math.min(c.startTime, c.endTime) &&
                  pending.target < Math.max(c.startTime, c.endTime),
              )
            : null;
          executeHandoff(
            curAct,
            el,
            targetCut ? targetCut.id : null,
            `Standby${eventSource}SeekResolved`,
          );
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [executeHandoff, playerRef, duration],
  );

  const mediaFile = useEditorStore((s) => s.mediaFile);
  const videoKeyframes = useEditorStore((s) => s.videoKeyframes);
  const cuts = useEditorStore((s) => s.cuts);
  const cutsEnabled = useEditorStore((s) => s.cutsEnabled);

  // Invalidate standby prewarm and skip states whenever cuts change
  useEffect(() => {
    preseekIdRef.current = null;
    skipCutIdRef.current = null;

    const curActive =
      playerRef.current instanceof HTMLVideoElement
        ? playerRef.current
        : videoRefA.current;
    const curStandby =
      curActive === videoRefA.current ? videoRefB.current : videoRefA.current;

    if (curStandby) {
      const sTime = curStandby.currentTime;
      const insideAnyCut =
        cutsEnabled &&
        cuts.some(
          (c) =>
            Math.abs(c.endTime - c.startTime) > 0.01 &&
            sTime > Math.min(c.startTime, c.endTime) + 1e-4 &&
            sTime < Math.max(c.startTime, c.endTime) - 1e-4,
        );
      if (insideAnyCut) {
        curStandby.pause();
        curStandby.muted = true;
      }
    }
  }, [cuts, cutsEnabled, playerRef]);

  // Background 10ms Universal Keyframe Scanner for instantaneous seeking across all formats
  useEffect(() => {
    if (videoKeyframes) return;

    if (mediaFile) {
      scanUniversalVideoKeyframes(mediaFile, mediaFile.name).then((res) => {
        if (res.keyframes.length > 0) {
          useEditorStore.getState().set({ videoKeyframes: res.keyframes });
        }
      });
    } else if (mediaUrl && mediaUrl.startsWith("blob:")) {
      fetch(mediaUrl)
        .then((res) => res.blob())
        .then((blob) => scanUniversalVideoKeyframes(blob))
        .then((res) => {
          if (res.keyframes.length > 0) {
            useEditorStore.getState().set({ videoKeyframes: res.keyframes });
          }
        })
        .catch(() => {});
    }
  }, [mediaFile, mediaUrl, videoKeyframes]);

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
  }, [mediaFile, mediaUrl, isVideo, playerRef]);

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
            // Guard: don't hand off if standby has settled inside an end-cut.
            // coalescedCuts is declared later in tick, so read store directly.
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
      // If active is actively seeking, check if standby is already warm at the target for an instant handoff.
      if (active.seeking) {
        // Record when the seek started (wall clock) so pre-warming waits.
        if (lastUserSeekTimeRef.current !== ct) {
          lastUserSeekTimeRef.current = ct;
          lastUserSeekWallMsRef.current = performance.now();
          // Reset pre-warm gate so it re-evaluates after seek settles.
          preseekIdRef.current = null;
        }

        // Find if any cut bundle contains ct:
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

        // CRITICAL: ONLY advance to cut.endTime if actively playing AND it is NOT an end-cut!
        // When paused, scrubbing, or if cut extends to the end of the video, targetTime is ct:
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

        // Standby can serve this seek if it's warm at the target (within dynamic warmTolerance),
        // NOT sitting inside a cut, and NOT an end-cut (where there is no cut exit):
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

        // Active is actively seeking elsewhere.
        // DO NOT touch standby while active is seeking!
        rafId = requestAnimationFrame(tick);
        return;
      }

      // 2. NORMAL PLAYBACK & PAUSE (active is NOT seeking):
      // Guard: after a seek, wait 250ms before firing pre-warm so that
      // the decoder can commit bandwidth to the user's seek without competition.
      const msSinceSeek = performance.now() - lastUserSeekWallMsRef.current;
      const seekCooldownActive = msSinceSeek < 250;

      // 2a. ACTIVE PLAYBACK INSIDE CUT DETECTION & IMMEDIATE ADVANCE:
      // A cut is active whenever ct is inside [c.startTime, c.endTime - 0.01).
      // Only ignore if we just exited this cut AND the playhead is right at the exit boundary (within 0.15s):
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

      // Playback watchdog: If the UI expects playback (!isPaused) and the user is not dragging,
      // but active is paused and ready, ensure active resumes playback immediately:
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
          // Cancel ALL pending handoffs — end-cut means there is no valid cut-exit,
          // so we must never hand off to standby (which may be seeking inside the cut).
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
          const trackedStandby = standby as TrackedMediaElement;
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

          // If standby is errored or not ready within 600ms, advance active directly past the cut as safety fallback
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
      // Only treat full stream as ended if no cut spans to the end of the video
      const hasEndCut = coalescedCuts.some((c) => c.isEndCut);
      if (!hasEndCut && effectiveDuration > 0.1) {
        if (Math.abs(ct - lastProgressTimeRef.current.time) > 0.001) {
          lastProgressTimeRef.current = { time: ct, wallMs: performance.now() };
        }
        const msSinceProgress =
          performance.now() - lastProgressTimeRef.current.wallMs;

        // Video is truly ended during playback if:
        // 1. Browser natively reports active.ended
        // 2. While actively playing (!isPaused && !active.paused), playhead reaches within frame tolerance of duration
        //    or playback stalled at stream boundary without advancing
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
  ]);

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const err = e.currentTarget.error;
    const vid = e.currentTarget;
    setIsFrameLoading?.(false);
    setIsPaused(true);
    pendingDragSeekRef.current = null;

    if (videoRefA.current && !videoRefA.current.paused) {
      videoRefA.current.pause();
    }
    if (videoRefB.current && !videoRefB.current.paused) {
      videoRefB.current.pause();
    }

    if (
      (err?.code === 2 || err?.code === 3 || err?.code === 4) &&
      !useEditorStore.getState().transcodedUrl
    ) {
      let reason: string;
      if (err.code === 2) {
        reason =
          "Corrupted or unreadable video stream.\nOptimize the video stream for browser playback.";
      } else if (err.code === 4) {
        reason =
          "Unsupported video codec or stream format.\nOptimize the video stream for browser playback.";
      } else {
        const kfs = useEditorStore.getState().videoKeyframes;
        const videoDuration = vid.duration || duration || 0;
        let gapText = "far apart";
        if (kfs && kfs.length >= 1) {
          let maxGap = 0;
          for (let i = 1; i < kfs.length; i++) {
            const g = kfs[i] - kfs[i - 1];
            if (g > maxGap) maxGap = g;
          }
          if (videoDuration > kfs[kfs.length - 1]) {
            const tailGap = videoDuration - kfs[kfs.length - 1];
            if (tailGap > maxGap) maxGap = tailGap;
          }
          if (maxGap >= 1.5) {
            gapText = `${maxGap.toFixed(1)}s apart`;
          }
        }
        reason = `Sparse keyframes detected (${gapText}), causing decode stalls.\nOptimize the video stream for smooth, instant editing.`;
      }
      useEditorStore.getState().set({ transcodeReason: reason });
      setHardwareError?.(true);
    }
  };

  const createVideoHandlers = (playerKey: "A" | "B") => {
    return {
      onPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onPlaying: (e: React.SyntheticEvent<HTMLVideoElement>) => {
        const el = e.currentTarget as TrackedMediaElement;
        if (el === playerRef.current) {
          setIsPaused(false);
          setIsFrameLoading?.(false);
        }
      },
      onSeeking: () => {},
      onWaiting: (e: React.SyntheticEvent<HTMLVideoElement>) => {
        if (e.currentTarget === playerRef.current) {
          setIsFrameLoading?.(true);
        }
      },
      onPause: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onEnded: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onCanPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
      onSeeked: (e: React.SyntheticEvent<HTMLVideoElement>) => {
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
                  Math.abs(el.currentTime - cutExitTime) <
                  Math.max(warmTol, 0.5)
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
      onError: (e: React.SyntheticEvent<HTMLVideoElement>) =>
        handleVideoError(e),
    };
  };

  const resetToStart = useCallback(() => {
    const { cuts: cList, cutsEnabled: cEnabled } = useEditorStore.getState();
    const effectiveStart =
      cEnabled && cList.length > 0
        ? getPlaybackTimeOutsideCuts(0, cList, cEnabled, duration)
        : 0;

    savedTimeRef.current = effectiveStart;
    if (lastScrubTimeRef) {
      lastScrubTimeRef.current = effectiveStart;
    }
    pendingDragSeekRef.current = null;
    pendingSeekRef.current = null;
    seekResolvedTargetTimeRef.current = -1;
    preseekIdRef.current = null;

    setActivePlayer("A");
    activePlayerRef.current = "A";
    if (playerRef) {
      (
        playerRef as MutableRefObject<
          HTMLVideoElement | HTMLImageElement | null
        >
      ).current = videoRefA.current;
    }

    if (videoRefA.current) {
      videoRefA.current.style.opacity = "1";
      videoRefA.current.style.zIndex = "10";
      videoRefA.current.style.pointerEvents = "auto";
      videoRefA.current.muted = false;
    }
    if (videoRefB.current) {
      videoRefB.current.style.opacity = "0.001";
      videoRefB.current.style.zIndex = "0";
      videoRefB.current.style.pointerEvents = "none";
      videoRefB.current.muted = true;
      videoRefB.current.pause();
    }

    const resetVideo = (v: HTMLVideoElement | null) => {
      if (!v) return;
      if (v.error) {
        v.load();
      } else {
        try {
          v.currentTime = effectiveStart > 0 ? effectiveStart : 0.001;
        } catch {
          v.load();
        }
      }
    };
    resetVideo(videoRefA.current);
    resetVideo(videoRefB.current);
    setIsPaused(true);
    setIsFrameLoading?.(false);
  }, [lastScrubTimeRef, setIsPaused, duration, playerRef, setIsFrameLoading]);

  return {
    videoRefA,
    videoRefB,
    activePlayer,
    createVideoHandlers,
    resetToStart,
  };
}
