import { useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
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
      setIsPaused(false);
      clearWatchdog();
    };

    const handlePause = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      setIsPaused(true);
      clearWatchdog();
    };

    const handleWaiting = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      clearWatchdog();
      if (video.paused) return;

      const currentStore = useEditorStore.getState();
      if (currentStore.selfHealingState || currentStore.needsTranscode) return;

      hardwareErrorTimeoutRef.current = setTimeout(() => {
        const store = useEditorStore.getState();
        if (store.selfHealingState || store.needsTranscode) return;
        const active = playerRef.current;
        if (
          active instanceof HTMLVideoElement &&
          !active.paused &&
          active.readyState < 3
        ) {
          setHardwareError(true);
        }
      }, 5000);
    };

    const handlePlaying = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      setIsPaused(false);
      setHardwareError(false);
      clearWatchdog();
    };

    const handleClearWaiting = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      clearWatchdog();
      const active = playerRef.current;
      if (active instanceof HTMLVideoElement && active.readyState >= 3) {
        setHardwareError(false);
      }
    };

    const handleError = (e?: Event) => {
      if (e?.target && playerRef.current && e.target !== playerRef.current) {
        return;
      }
      if (video.error?.code === 3) return;
      console.error(
        "[VideoSync] Video error:",
        video.error?.code,
        video.error?.message,
      );
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("playing", handlePlaying);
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
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("seeked", handleClearWaiting);
      video.removeEventListener("canplay", handleClearWaiting);
      video.removeEventListener("canplaythrough", handleClearWaiting);
      video.removeEventListener("timeupdate", handleClearWaiting);
      video.removeEventListener("error", handleError);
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
    masksRef,
    masksContainerRef,
    timeDisplayRef,
    lastScrubTimeRef,
  ]);
}
