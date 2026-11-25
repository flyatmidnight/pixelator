import { useRef, useCallback, MutableRefObject } from "react";
import type { TrackedMediaElement } from "@/utils/media";

/**
 * Throttled video seeker with 0ms delegated seek support.
 * Bypasses throttling on commit seeks (!isDrag) to ensure instant, exact mouse-up landing.
 */
export function useTimelineVideoSeek(
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>,
) {
  const lastVideoSeekRef = useRef<number>(0);
  const lastDispatchedSeekTimeRef = useRef<number>(-1);

  const seekVideo = useCallback(
    (time: number, isDrag = false) => {
      const video =
        playerRef.current instanceof HTMLVideoElement
          ? (playerRef.current as TrackedMediaElement)
          : null;
      if (!video) return;
      video.__isPlaybackEnded = false;

      if (isDrag) {
        if (Math.abs(video.currentTime - time) < 0.005) return;
        if (
          Math.abs(lastDispatchedSeekTimeRef.current - time) < 0.005 &&
          video.seeking
        ) {
          return;
        }
      }

      const now = performance.now();
      const throttleMs = isDrag ? 50 : 60;
      if (!isDrag || now - lastVideoSeekRef.current > throttleMs) {
        lastDispatchedSeekTimeRef.current = time;
        lastVideoSeekRef.current = now;

        const delegator = video.__delegatedSeek;
        if (typeof delegator === "function") {
          delegator(time, isDrag);
        } else {
          video.currentTime = time;
        }
      }
    },
    [playerRef],
  );

  return { seekVideo };
}
