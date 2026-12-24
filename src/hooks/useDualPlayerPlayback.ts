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
import { getPlaybackTimeOutsideCuts, TrackedMediaElement } from "@/utils/media";
import { createDualPlayerVideoHandlers } from "@/hooks/createVideoHandlers";
import { usePlaybackSyncEffects } from "@/hooks/usePlaybackSyncEffects";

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

  usePlaybackSyncEffects({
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
  });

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

  const createVideoHandlers = (playerKey: "A" | "B") =>
    createDualPlayerVideoHandlers(playerKey, {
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
    });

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
