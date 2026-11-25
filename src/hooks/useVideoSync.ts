import { useEffect, useLayoutEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { formatDuration } from "@/utils/formatters";
import {
  isTransientVideoPause,
  TrackedMediaElement,
  getOutputTimeAfterCuts,
  isPlaybackEnded,
} from "@/utils/media";
import { UseVideoSyncProps } from "@/utils/types";

interface TimeElementsCache {
  container: HTMLElement | null;
  currentEl: HTMLElement | null;
  totalEl: HTMLElement | null;
}

export function useVideoSync({
  playerRef,
  isVideo,
  duration,
  setDuration,
  cuts,
  cutsEnabled,
  masksRef,
  masksContainerRef,
  timeDisplayRef,
  setIsPaused,
  setHardwareError,
  setIsFrameLoading,
  isFrameLoading,
  lastScrubTimeRef,
}: UseVideoSyncProps) {
  const hardwareErrorTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isFrameLoadingRef = useRef(isFrameLoading);
  useLayoutEffect(() => {
    isFrameLoadingRef.current = isFrameLoading;
  }, [isFrameLoading]);
  const timeElementsCacheRef = useRef<TimeElementsCache>({
    container: null,
    currentEl: null,
    totalEl: null,
  });

  useEffect(() => {
    if (!isVideo) {
      setIsPaused(true);
      return;
    }

    let attachedVideo: HTMLVideoElement | null = null;

    const clearWatchdog = () => {
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
        hardwareErrorTimeoutRef.current = null;
      }
    };

    const handlePlay = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      const active = playerRef.current;
      if (active instanceof HTMLVideoElement) {
        (active as TrackedMediaElement).__isPlaybackEnded = false;
      }
      const isDragging = Boolean(
        (active as TrackedMediaElement)?.__isTimelineDragging,
      );
      if (lastScrubTimeRef && !isDragging) {
        lastScrubTimeRef.current = undefined;
      }
      setIsPaused(false);
      clearWatchdog();
    };

    const handlePause = (e?: Event) => {
      clearWatchdog();
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      const active = playerRef.current;
      if (!(active instanceof HTMLVideoElement)) return;
      if (isTransientVideoPause(active)) {
        return;
      }
      setIsPaused(true);
    };

    const handleSeeking = () => {};

    const handleWaiting = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      const active = playerRef.current;
      setIsFrameLoading?.(true);
      clearWatchdog();
      if (!(active instanceof HTMLVideoElement)) return;

      if (active.paused || active.seeking) return;

      const currentStore = useEditorStore.getState();
      if (currentStore.selfHealingState || currentStore.needsTranscode) return;

      hardwareErrorTimeoutRef.current = setTimeout(() => {
        const store = useEditorStore.getState();
        if (store.selfHealingState || store.needsTranscode) return;
        const currentActive = playerRef.current;
        if (
          currentActive instanceof HTMLVideoElement &&
          !currentActive.paused &&
          !currentActive.seeking &&
          currentActive.readyState < 2
        ) {
          setHardwareError(true);
        }
      }, 8000);
    };

    const handleCanPlay = () => {
      handleClearWaiting();
    };

    const handlePlaying = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      setIsPaused(false);
      setIsFrameLoading?.(false);
      clearWatchdog();
    };

    const handleClearWaiting = () => {
      clearWatchdog();
      setIsFrameLoading?.(false);
    };

    const handleSeeked = () => {
      handleClearWaiting();
      const active = playerRef.current;
      if (active instanceof HTMLVideoElement) {
        (active as TrackedMediaElement).__isPlaybackEnded = false;
      }
      const isDragging = Boolean(
        (active as TrackedMediaElement)?.__isTimelineDragging,
      );
      if (lastScrubTimeRef && !isDragging) {
        if (
          !(active instanceof HTMLVideoElement) ||
          (!active.paused &&
            (lastScrubTimeRef.current === undefined ||
              Math.abs(active.currentTime - lastScrubTimeRef.current) < 0.05))
        ) {
          lastScrubTimeRef.current = undefined;
        }
      }
    };

    const handleError = (e?: Event) => {
      clearWatchdog();
      setIsFrameLoading?.(false);
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
    };

    const bindVideo = (target: HTMLVideoElement) => {
      if (attachedVideo === target) return;
      if (attachedVideo) {
        attachedVideo.removeEventListener("play", handlePlay);
        attachedVideo.removeEventListener("pause", handlePause);
        attachedVideo.removeEventListener("seeking", handleSeeking);
        attachedVideo.removeEventListener("waiting", handleWaiting);
        attachedVideo.removeEventListener("playing", handlePlaying);
        attachedVideo.removeEventListener("seeked", handleSeeked);
        attachedVideo.removeEventListener("canplay", handleCanPlay);
        attachedVideo.removeEventListener("canplaythrough", handleClearWaiting);
        attachedVideo.removeEventListener("timeupdate", handleClearWaiting);
        attachedVideo.removeEventListener("error", handleError);
      }
      clearWatchdog();
      attachedVideo = target;
      (target as TrackedMediaElement).__isPlaybackEnded = false;
      target.addEventListener("play", handlePlay);
      target.addEventListener("pause", handlePause);
      target.addEventListener("seeking", handleSeeking);
      target.addEventListener("waiting", handleWaiting);
      target.addEventListener("playing", handlePlaying);
      target.addEventListener("seeked", handleSeeked);
      target.addEventListener("canplay", handleCanPlay);
      target.addEventListener("canplaythrough", handleClearWaiting);
      target.addEventListener("timeupdate", handleClearWaiting);
      target.addEventListener("error", handleError);
    };

    if (playerRef.current instanceof HTMLVideoElement) {
      bindVideo(playerRef.current);
    }

    const {
      outputTime: initialOutputTime,
      outputDuration: initialOutputDuration,
    } = getOutputTimeAfterCuts(
      lastScrubTimeRef?.current ?? 0,
      cuts,
      cutsEnabled,
      duration,
    );
    const totalFormatted = formatDuration(
      initialOutputDuration,
      initialOutputDuration,
    );
    const initialCurrentFormatted = formatDuration(
      initialOutputTime,
      initialOutputDuration,
    );

    const syncStaticTimeDisplays = (container: HTMLElement) => {
      if (timeElementsCacheRef.current.container !== container) {
        timeElementsCacheRef.current = {
          container,
          currentEl: container.querySelector(".current-time"),
          totalEl: container.querySelector(".total-time"),
        };
      }
      const { currentEl, totalEl } = timeElementsCacheRef.current;
      if (totalEl && totalEl.textContent !== totalFormatted) {
        totalEl.textContent = totalFormatted;
      }
      if (currentEl && currentEl.textContent !== initialCurrentFormatted) {
        currentEl.textContent = initialCurrentFormatted;
      }
    };

    if (timeDisplayRef.current) {
      syncStaticTimeDisplays(timeDisplayRef.current);
    }

    let rafId: number;

    const updateDOM = () => {
      if (playerRef.current && isVideo) {
        const videoElement = playerRef.current;
        if (!(videoElement instanceof HTMLVideoElement)) return;

        if (videoElement !== attachedVideo) {
          bindVideo(videoElement);
        }

        if (
          !videoElement.paused &&
          videoElement.readyState >= 3 &&
          !videoElement.seeking
        ) {
          clearWatchdog();
        }

        const isVideoEnded = isPlaybackEnded(
          videoElement,
          duration,
          lastScrubTimeRef?.current,
        );

        const isUserDragging = Boolean(
          (videoElement as TrackedMediaElement).__isTimelineDragging,
        );

        const isVideoPlaying =
          !videoElement.paused && !videoElement.seeking && !isUserDragging;

        if (isVideoPlaying && lastScrubTimeRef?.current !== undefined) {
          lastScrubTimeRef.current = undefined;
        }

        const ct =
          lastScrubTimeRef?.current !== undefined && !isVideoPlaying
            ? isVideoEnded && lastScrubTimeRef.current >= duration - 0.005
              ? duration
              : lastScrubTimeRef.current
            : isVideoEnded && !isUserDragging
              ? duration
              : videoElement.currentTime;

        if (
          videoElement.duration &&
          Number.isFinite(videoElement.duration) &&
          Math.abs(videoElement.duration - duration) > 0.001
        ) {
          setDuration(videoElement.duration);
        }

        if (timeDisplayRef.current) {
          const container = timeDisplayRef.current;
          if (timeElementsCacheRef.current.container !== container) {
            syncStaticTimeDisplays(container);
          }
          const { currentEl, totalEl } = timeElementsCacheRef.current;
          const { outputTime, outputDuration: liveOutputDuration } =
            getOutputTimeAfterCuts(ct, cuts, cutsEnabled, duration);
          if (currentEl) {
            const currentFormatted = formatDuration(
              outputTime,
              liveOutputDuration,
            );
            if (currentEl.textContent !== currentFormatted) {
              currentEl.textContent = currentFormatted;
            }
          }
          if (totalEl) {
            const liveTotalFormatted = formatDuration(
              liveOutputDuration,
              liveOutputDuration,
            );
            if (totalEl.textContent !== liveTotalFormatted) {
              totalEl.textContent = liveTotalFormatted;
            }
          }
        }

        if (masksContainerRef.current) {
          const maskElements = masksContainerRef.current.children;
          const isNotReady =
            Boolean(isFrameLoadingRef.current) ||
            videoElement.seeking ||
            videoElement.readyState < 2;

          masksRef.current.forEach((m, index) => {
            const el = maskElements[index] as HTMLElement;
            if (el) {
              const inMaskTime =
                (ct >= m.startTime - 0.05 && ct <= m.endTime + 0.05) ||
                (videoElement.currentTime >= m.startTime - 0.05 &&
                  videoElement.currentTime <= m.endTime + 0.05);
              const targetDisplay =
                !isNotReady && inMaskTime ? "block" : "none";
              if (el.style.display !== targetDisplay) {
                el.style.display = targetDisplay;
              }
            }
          });
        }
      }
      rafId = requestAnimationFrame(updateDOM);
    };

    rafId = requestAnimationFrame(updateDOM);

    return () => {
      if (attachedVideo) {
        attachedVideo.removeEventListener("play", handlePlay);
        attachedVideo.removeEventListener("pause", handlePause);
        attachedVideo.removeEventListener("seeking", handleSeeking);
        attachedVideo.removeEventListener("waiting", handleWaiting);
        attachedVideo.removeEventListener("playing", handlePlaying);
        attachedVideo.removeEventListener("seeked", handleSeeked);
        attachedVideo.removeEventListener("canplay", handleCanPlay);
        attachedVideo.removeEventListener("canplaythrough", handleClearWaiting);
        attachedVideo.removeEventListener("timeupdate", handleClearWaiting);
        attachedVideo.removeEventListener("error", handleError);
      }
      clearWatchdog();
      cancelAnimationFrame(rafId);
    };
  }, [
    duration,
    cuts,
    cutsEnabled,
    isVideo,
    playerRef,
    setDuration,
    setIsPaused,
    setHardwareError,
    setIsFrameLoading,
    masksRef,
    masksContainerRef,
    timeDisplayRef,
    lastScrubTimeRef,
  ]);
}
