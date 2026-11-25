"use client";

import { memo, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { FrameLoadingIndicator } from "@/components/common/LoadingOverlay";
import { useEditorStore } from "@/store/editorStore";
import { formatDuration } from "@/utils/formatters";
import { getOutputTimeAfterCuts, isPlaybackEnded } from "@/utils/media";
import type { TrackedMediaElement } from "@/utils/types";
import { FullscreenScrubber } from "./FullscreenScrubber";
import { FullscreenControlsRow } from "./FullscreenControlsRow";

interface FullscreenPlayerOverlayProps {
  isFullscreen: boolean;
  isVideo: boolean;
  onExitFullscreen: () => void;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isPaused: boolean;
  isFrameLoading?: boolean;
  togglePlay: () => void;
  duration: number;
  lastScrubTimeRef?: React.MutableRefObject<number | undefined>;
}

export const FullscreenPlayerOverlay = memo(function FullscreenPlayerOverlay({
  isFullscreen,
  isVideo,
  onExitFullscreen,
  playerRef,
  isPaused,
  isFrameLoading,
  togglePlay,
  duration,
  lastScrubTimeRef,
}: FullscreenPlayerOverlayProps) {
  const { cuts, cutsEnabled, selfHealingState, needsTranscode } =
    useEditorStore("cuts", "cutsEnabled", "selfHealingState", "needsTranscode");
  const isPlayLoading = Boolean(
    isFrameLoading && !needsTranscode && !selfHealingState,
  );

  const { outputDuration: totalOutputDuration } = useMemo(
    () => getOutputTimeAfterCuts(duration, cuts, cutsEnabled, duration),
    [duration, cuts, cutsEnabled],
  );

  const [isMuted, setIsMuted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isControlsVisible, setIsControlsVisible] = useState(true);

  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isDraggingRef = useRef(isDragging);
  isDraggingRef.current = isDragging;
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const progressBarRef = useRef<HTMLDivElement>(null);
  const progressBarFillRef = useRef<HTMLDivElement>(null);
  const scrubThumbRef = useRef<HTMLDivElement>(null);
  const currentTimeSpanRef = useRef<HTMLSpanElement>(null);
  const totalTimeSpanRef = useRef<HTMLSpanElement>(null);

  // Auto-hide logic for fullscreen controls
  const resetHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setIsControlsVisible(true);

    const video = playerRef.current;
    const isPlaying =
      video instanceof HTMLVideoElement ? !video.paused : !isPausedRef.current;

    if (isPlaying && !isDraggingRef.current) {
      hideTimerRef.current = setTimeout(() => {
        setIsControlsVisible(false);
      }, 2500);
    }
  }, [playerRef]);

  // Sync 60fps smooth playhead position, sub-second time readout, and volume
  useEffect(() => {
    if (!isFullscreen || !isVideo) return;
    const video = playerRef.current;
    if (!(video instanceof HTMLVideoElement)) return;

    let rafId: number;

    const updateDOM = () => {
      const activeVideo =
        playerRef.current instanceof HTMLVideoElement
          ? playerRef.current
          : video;
      if (!isDragging && activeVideo) {
        const isEnded = isPlaybackEnded(
          activeVideo,
          duration,
          lastScrubTimeRef?.current,
        );

        const ct = isEnded
          ? duration
          : lastScrubTimeRef?.current !== undefined
            ? lastScrubTimeRef.current
            : activeVideo.currentTime;

        const { outputTime, outputDuration } = getOutputTimeAfterCuts(
          ct,
          cuts,
          cutsEnabled,
          duration,
        );
        const currentFormatted = formatDuration(outputTime, outputDuration);
        const totalFormatted = formatDuration(outputDuration, outputDuration);
        if (
          currentTimeSpanRef.current &&
          currentTimeSpanRef.current.textContent !== currentFormatted
        ) {
          currentTimeSpanRef.current.textContent = currentFormatted;
        }
        if (
          totalTimeSpanRef.current &&
          totalTimeSpanRef.current.textContent !== totalFormatted
        ) {
          totalTimeSpanRef.current.textContent = totalFormatted;
        }
        if (duration > 0) {
          const pct = Math.max(0, Math.min(100, (ct / duration) * 100));
          if (progressBarFillRef.current)
            progressBarFillRef.current.style.width = `${pct}%`;
          if (scrubThumbRef.current)
            scrubThumbRef.current.style.left = `${pct}%`;
        }
      }
      rafId = requestAnimationFrame(updateDOM);
    };

    const handleVolumeChange = () => {
      setIsMuted(video.muted || video.volume === 0);
    };
    const handleVideoPause = () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setIsControlsVisible(true);
    };
    const handleVideoPlay = () => {
      resetHideTimer();
    };

    video.addEventListener("volumechange", handleVolumeChange);
    video.addEventListener("pause", handleVideoPause);
    video.addEventListener("play", handleVideoPlay);

    setIsMuted(video.muted || video.volume === 0);
    rafId = requestAnimationFrame(updateDOM);

    return () => {
      video.removeEventListener("volumechange", handleVolumeChange);
      video.removeEventListener("pause", handleVideoPause);
      video.removeEventListener("play", handleVideoPlay);
      cancelAnimationFrame(rafId);
    };
  }, [
    isFullscreen,
    isVideo,
    duration,
    playerRef,
    isDragging,
    cuts,
    cutsEnabled,
    lastScrubTimeRef,
    resetHideTimer,
  ]);

  // Window interaction listeners for auto-hide and focus recovery
  useEffect(() => {
    if (!isFullscreen) {
      setIsControlsVisible(true);
      return;
    }

    resetHideTimer();

    const handleActivity = (e?: PointerEvent | MouseEvent | KeyboardEvent) => {
      if (e && "movementX" in e && e.movementX === 0 && e.movementY === 0)
        return;
      resetHideTimer();
    };

    const listeners: [string, EventListener][] = [
      ["pointermove", handleActivity as EventListener],
      ["pointerdown", handleActivity as EventListener],
      ["keydown", handleActivity as EventListener],
    ];
    listeners.forEach(([evt, h]) => window.addEventListener(evt, h));

    const handleWindowBlur = () => {
      if (isDragging) {
        setIsDragging(false);
        const activeVideo = playerRef.current;
        if (activeVideo instanceof HTMLVideoElement) {
          (activeVideo as TrackedMediaElement).__isTimelineDragging = false;
        }
      }
    };
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      listeners.forEach(([evt, h]) => window.removeEventListener(evt, h));
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [isFullscreen, isDragging, resetHideTimer, playerRef]);

  // Scrubber seeking logic with delegated dual-player seek
  const seekToPosition = useCallback(
    (clientX: number, isDrag = false) => {
      if (!progressBarRef.current || duration <= 0) return;
      const rect = progressBarRef.current.getBoundingClientRect();
      const clickX = Math.max(0, Math.min(clientX - rect.left, rect.width));
      const pct = clickX / rect.width;
      const newTime = pct * duration;

      const video = playerRef.current;
      if (video instanceof HTMLVideoElement) {
        const tracked = video as TrackedMediaElement;
        tracked.__isPlaybackEnded = false;
        tracked.__isTimelineDragging = isDrag;
        if (lastScrubTimeRef) {
          lastScrubTimeRef.current = newTime;
        }
        const delegator = tracked.__delegatedSeek;
        if (typeof delegator === "function") {
          delegator(newTime, isDrag);
        } else {
          video.currentTime = newTime;
        }
      }
      const { outputTime, outputDuration } = getOutputTimeAfterCuts(
        newTime,
        cuts,
        cutsEnabled,
        duration,
      );
      if (currentTimeSpanRef.current) {
        currentTimeSpanRef.current.textContent = formatDuration(
          outputTime,
          outputDuration,
        );
      }
      if (totalTimeSpanRef.current) {
        totalTimeSpanRef.current.textContent = formatDuration(
          outputDuration,
          outputDuration,
        );
      }
      const pct100 = Math.max(0, Math.min(100, pct * 100));
      if (progressBarFillRef.current)
        progressBarFillRef.current.style.width = `${pct100}%`;
      if (scrubThumbRef.current)
        scrubThumbRef.current.style.left = `${pct100}%`;
    },
    [duration, playerRef, cuts, cutsEnabled, lastScrubTimeRef],
  );

  const handleDragEnd = useCallback(() => {
    const video = playerRef.current;
    if (video instanceof HTMLVideoElement) {
      const tracked = video as TrackedMediaElement;
      tracked.__isTimelineDragging = false;
      const targetTime =
        lastScrubTimeRef?.current !== undefined
          ? lastScrubTimeRef.current
          : video.currentTime;
      const delegator = tracked.__delegatedSeek;
      if (typeof delegator === "function") {
        delegator(targetTime, false);
      }
    }
    resetHideTimer();
  }, [playerRef, lastScrubTimeRef, resetHideTimer]);

  const toggleMute = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const video = playerRef.current;
      if (video instanceof HTMLVideoElement) {
        video.muted = !video.muted;
        setIsMuted(video.muted || video.volume === 0);
      }
    },
    [playerRef],
  );

  const handleBackdropClick = () => {
    if (!isControlsVisible) {
      setIsControlsVisible(true);
      resetHideTimer();
    } else if (isVideo) {
      togglePlay();
    }
  };

  if (!isFullscreen) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-50 select-none overflow-hidden">
      <div
        className="pointer-events-auto absolute inset-0 z-10"
        onClick={handleBackdropClick}
      />

      {isVideo && (
        <div
          className={`pointer-events-auto absolute bottom-0 left-0 right-0 z-20 flex flex-col gap-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-3 transition-opacity duration-300 sm:p-5 ${
            isControlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          onMouseEnter={() => {
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          }}
          onMouseLeave={resetHideTimer}
        >
          <FullscreenScrubber
            duration={duration}
            cuts={cuts}
            cutsEnabled={cutsEnabled}
            progressBarRef={progressBarRef}
            progressBarFillRef={progressBarFillRef}
            scrubThumbRef={scrubThumbRef}
            isDragging={isDragging}
            setIsDragging={setIsDragging}
            onSeek={seekToPosition}
            onDragEnd={handleDragEnd}
          />

          <FullscreenControlsRow
            isPlayLoading={isPlayLoading}
            isPaused={isPaused}
            togglePlay={togglePlay}
            totalOutputDuration={totalOutputDuration}
            currentTimeSpanRef={currentTimeSpanRef}
            totalTimeSpanRef={totalTimeSpanRef}
            isMuted={isMuted}
            toggleMute={toggleMute}
            onExitFullscreen={onExitFullscreen}
          />
        </div>
      )}

      {/* Centered Video Frame Loading Indicator */}
      {isPlayLoading && <FrameLoadingIndicator />}
    </div>
  );
});
