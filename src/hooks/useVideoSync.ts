import { useEffect, useRef } from "react";
import { formatDuration } from "@/utils/formatters";
import { UseVideoSyncProps } from "@/utils/types";

interface TimeElementsCache {
  container: HTMLElement | null;
  currentEl: HTMLElement | null;
  totalEl: HTMLElement | null;
  expectedEl: HTMLElement | null;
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
  lastScrubTimeRef,
}: UseVideoSyncProps) {
  const hardwareErrorTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const timeElementsCacheRef = useRef<TimeElementsCache>({
    container: null,
    currentEl: null,
    totalEl: null,
    expectedEl: null,
  });

  useEffect(() => {
    if (!isVideo) {
      setIsPaused(true);
      return;
    }

    const video = playerRef.current;
    if (!video || !(video instanceof HTMLVideoElement)) return;

    const handlePlay = () => {
      setIsPaused(false);
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
        hardwareErrorTimeoutRef.current = null;
      }
    };

    const handlePause = () => {
      setIsPaused(true);
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
        hardwareErrorTimeoutRef.current = null;
      }
    };

    const handleWaiting = () => {
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
        hardwareErrorTimeoutRef.current = null;
      }
      // Ignore waiting when paused
      if (video.paused) return;

      hardwareErrorTimeoutRef.current = setTimeout(() => {
        if (!video.paused && video.readyState < 3) {
          setHardwareError(true);
        }
      }, 5000);
    };

    const handleClearWaiting = () => {
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
        hardwareErrorTimeoutRef.current = null;
      }
    };

    const handleError = () => {
      if (video.error?.code === 3) {
        return;
      }
      console.error(
        "[VideoSync] Video element error event:",
        video.error?.code,
        video.error?.message,
      );
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("playing", handleClearWaiting);
    video.addEventListener("seeked", handleClearWaiting);
    video.addEventListener("canplay", handleClearWaiting);
    video.addEventListener("canplaythrough", handleClearWaiting);
    video.addEventListener("timeupdate", handleClearWaiting);
    video.addEventListener("error", handleError);

    const totalFormatted = formatDuration(duration, duration);
    let expectedText = "";
    if (cutsEnabled && cuts.length > 0) {
      let totalCutTime = 0;
      for (let i = 0; i < cuts.length; i++) {
        const span = Math.abs(cuts[i].endTime - cuts[i].startTime);
        if (span > 1e-4) totalCutTime += span;
      }
      if (totalCutTime > 0) {
        const expectedDuration = Math.max(0, duration - totalCutTime);
        expectedText = `(~${formatDuration(expectedDuration, duration)})`;
      }
    }

    const syncStaticTimeDisplays = (container: HTMLElement) => {
      if (timeElementsCacheRef.current.container !== container) {
        timeElementsCacheRef.current = {
          container,
          currentEl: container.querySelector(".current-time"),
          totalEl: container.querySelector(".total-time"),
          expectedEl: container.querySelector(".expected-time"),
        };
      }
      const { totalEl, expectedEl } = timeElementsCacheRef.current;
      if (totalEl && totalEl.textContent !== totalFormatted) {
        totalEl.textContent = totalFormatted;
      }
      if (expectedEl && expectedEl.textContent !== expectedText) {
        expectedEl.textContent = expectedText;
      }
    };

    if (timeDisplayRef.current) {
      syncStaticTimeDisplays(timeDisplayRef.current);
    }

    let rafId: number;
    let lastSkippedCutId: string | null = null;

    const updateDOM = () => {
      if (playerRef.current && isVideo) {
        const videoElement = playerRef.current;
        if (!(videoElement instanceof HTMLVideoElement)) return;
        if (!videoElement.paused && lastScrubTimeRef?.current !== undefined) {
          lastScrubTimeRef.current = undefined;
        }
        const ct =
          lastScrubTimeRef?.current !== undefined
            ? lastScrubTimeRef.current
            : videoElement.currentTime;

        if (
          videoElement.duration &&
          Number.isFinite(videoElement.duration) &&
          Math.abs(videoElement.duration - duration) > 0.001
        ) {
          setDuration(videoElement.duration);
        }

        if (cutsEnabled && !videoElement.paused) {
          const activeCut = cuts.find(
            (c) => ct >= c.startTime && ct < c.endTime,
          );
          if (activeCut) {
            if (lastSkippedCutId !== activeCut.id) {
              const targetTime = activeCut.endTime + 0.01;
              videoElement.currentTime = targetTime;
              lastSkippedCutId = activeCut.id;
            }
          } else {
            lastSkippedCutId = null;
          }
        }

        if (timeDisplayRef.current) {
          const container = timeDisplayRef.current;
          if (timeElementsCacheRef.current.container !== container) {
            syncStaticTimeDisplays(container);
          }
          const { currentEl } = timeElementsCacheRef.current;
          if (currentEl) {
            const currentFormatted = formatDuration(ct, duration);
            if (currentEl.textContent !== currentFormatted) {
              currentEl.textContent = currentFormatted;
            }
          }
        }

        if (masksContainerRef.current) {
          const maskElements = masksContainerRef.current.children;
          masksRef.current.forEach((m, index) => {
            const el = maskElements[index] as HTMLElement;
            if (el) {
              const targetDisplay =
                ct >= m.startTime - 0.001 && ct <= m.endTime + 0.001
                  ? "block"
                  : "none";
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
      if (video) {
        video.removeEventListener("play", handlePlay);
        video.removeEventListener("pause", handlePause);
        video.removeEventListener("waiting", handleWaiting);
        video.removeEventListener("playing", handleClearWaiting);
        video.removeEventListener("seeked", handleClearWaiting);
        video.removeEventListener("canplay", handleClearWaiting);
        video.removeEventListener("canplaythrough", handleClearWaiting);
        video.removeEventListener("timeupdate", handleClearWaiting);
        video.removeEventListener("error", handleError);
      }
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
      }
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
    masksRef,
    masksContainerRef,
    timeDisplayRef,
    lastScrubTimeRef,
  ]);
}
