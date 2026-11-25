import { useCallback, RefObject, MutableRefObject } from "react";
import { useEditorStore } from "@/store/editorStore";
import { getDynamicTranscodeDurationLimit } from "@/utils/hardwareCapabilities";
import {
  getCoalescedCuts,
  getPlaybackTimeOutsideCuts,
  isPlaybackEnded,
  TrackedMediaElement,
} from "@/utils/media";

interface UsePlaybackToggleOptions {
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  duration: number;
  isPaused: boolean;
  setIsPaused: (paused: boolean) => void;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
}

export function usePlaybackToggle({
  playerRef,
  isVideo,
  duration,
  isPaused,
  setIsPaused,
  lastScrubTimeRef,
}: UsePlaybackToggleOptions) {
  const togglePlay = useCallback(() => {
    const video = playerRef.current;
    if (video && isVideo && video instanceof HTMLVideoElement) {
      const { needsTranscode, selfHealingState } = useEditorStore.getState();
      if (needsTranscode || selfHealingState) return;
      const trackedVideo = video as TrackedMediaElement;
      if (isPaused) {
        const { cuts, cutsEnabled } = useEditorStore.getState();
        const effectiveDuration =
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : duration || Infinity;

        const effectiveTime =
          lastScrubTimeRef?.current !== undefined
            ? lastScrubTimeRef.current
            : video.currentTime;

        const coalescedCuts = cutsEnabled
          ? getCoalescedCuts(cuts, effectiveDuration)
          : [];
        const endCutBundle = coalescedCuts.find((c) => c.isEndCut);
        const isAtEndCut =
          endCutBundle !== undefined &&
          effectiveTime >= endCutBundle.startTime - 0.08;

        const shouldRestart =
          isPlaybackEnded(video, effectiveDuration, effectiveTime, 0.01) ||
          isAtEndCut;

        trackedVideo.__isPlaybackEnded = false;

        if (shouldRestart) {
          const startTime = getPlaybackTimeOutsideCuts(
            0,
            cuts,
            cutsEnabled,
            effectiveDuration,
          );

          trackedVideo.__wasPlayingPriorToSeek = true;
          setIsPaused(false);
          const delegator = trackedVideo.__delegatedSeek;

          if (typeof delegator === "function") {
            delegator(startTime, false);
          } else {
            video.currentTime = startTime;
          }

          if (lastScrubTimeRef) {
            lastScrubTimeRef.current = startTime;
          }
        } else {
          // Intelligently advance past any cut region so playback never starts inside a cut
          const validTime = getPlaybackTimeOutsideCuts(
            effectiveTime,
            cuts,
            cutsEnabled,
            effectiveDuration,
          );
          const needsSeek = Math.abs(validTime - video.currentTime) > 0.03;

          if (needsSeek) {
            trackedVideo.__wasPlayingPriorToSeek = true;
            setIsPaused(false);
            const delegator = trackedVideo.__delegatedSeek;
            if (typeof delegator === "function") {
              delegator(validTime, false);
            } else {
              video.currentTime = validTime;
            }
          }
          if (lastScrubTimeRef) {
            lastScrubTimeRef.current = undefined;
          }
        }

        const activeVideo =
          playerRef.current instanceof HTMLVideoElement
            ? (playerRef.current as TrackedMediaElement)
            : trackedVideo;

        const handleDecodeError = () => {
          setIsPaused(true);
          const { dynamicLimitSeconds } = getDynamicTranscodeDurationLimit({
            width: activeVideo.videoWidth || 1920,
            height: activeVideo.videoHeight || 1080,
            isHardwareConstrained: true,
          });
          if (duration <= dynamicLimitSeconds) {
            useEditorStore.getState().set({
              needsTranscode: true,
              isTranscodeCancelled: false,
              isHardwareConstrained: true,
              selfHealingState: "Self-Healing Stream",
            });
          }
        };

        if (activeVideo.error && activeVideo.error.code === 3) {
          handleDecodeError();
          return;
        }

        setIsPaused(false);
        activeVideo.play().catch((error) => {
          setIsPaused(true);
          if (activeVideo.error?.code === 3) {
            handleDecodeError();
            return;
          }
          if (error.name === "NotAllowedError") {
            activeVideo.muted = true;
            activeVideo
              .play()
              .then(() => setIsPaused(false))
              .catch(() => {});
          }
        });
      } else {
        const activeVideo =
          playerRef.current instanceof HTMLVideoElement
            ? (playerRef.current as TrackedMediaElement)
            : trackedVideo;

        activeVideo.__wasPlayingPriorToSeek = false;
        activeVideo.__isTransitioning = false;
        activeVideo.pause();
        if (video !== activeVideo) {
          trackedVideo.__wasPlayingPriorToSeek = false;
          trackedVideo.__isTransitioning = false;
          video.pause();
        }
        setIsPaused(true);
        if (lastScrubTimeRef) {
          lastScrubTimeRef.current = activeVideo.currentTime;
        }
      }
    }
  }, [playerRef, isVideo, duration, isPaused, setIsPaused, lastScrubTimeRef]);

  return { togglePlay };
}
