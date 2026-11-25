import { useEffect, useLayoutEffect, useRef } from "react";
import {
  getMediaCurrentTime,
  getMediaPaused,
  isPlaybackEnded,
} from "@/utils/media";
import { UseTimelineSyncProps, TrackedMediaElement } from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";

export function useTimelineSync({
  playerRef,
  containerRef,
  scrollContainerRef,
  playheadRef,
  customScrollbarTrackRef,
  customScrollbarThumbRef,
  duration,
  zoom,
  masks,
  cuts,
  lastScrubTimeRef,
  draggingCutIdRef,
  draggingCutTypeRef,
  hasCutDragMovedRef,
  draggingIdRef,
  draggingTypeRef,
}: UseTimelineSyncProps) {
  // Anchor playhead position during zoom
  const prevZoomRef = useRef(zoom);

  useLayoutEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    const player = playerRef.current;
    if (!scrollContainer || !player || duration <= 0) return;

    const prevZoom = prevZoomRef.current;
    prevZoomRef.current = zoom;

    if (prevZoom === zoom) return;

    const isVideoEnded = isPlaybackEnded(
      player instanceof HTMLVideoElement ? player : null,
      duration,
    );

    const currentTime =
      lastScrubTimeRef.current !== undefined
        ? lastScrubTimeRef.current
        : isVideoEnded
          ? duration
          : getMediaCurrentTime(player);
    const playheadPct = Math.max(0, Math.min(1, currentTime / duration));
    const cw = scrollContainer.getBoundingClientRect().width;
    if (cw <= 0) return;

    if (zoom <= 1) {
      if (playheadRef.current) {
        const dpr =
          typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const snappedPx = Math.round(playheadPct * cw * dpr) / dpr;
        const px = Math.max(0.5, Math.min(snappedPx, Math.max(0.5, cw - 0.5)));
        playheadRef.current.style.transform = `translate3d(${px}px, 0, 0) translateX(-50%)`;
      }
      scrollContainer.scrollLeft = 0;
      return;
    }

    // Sync playhead to prevent scroll clamping
    const sw = cw * zoom;
    if (playheadRef.current) {
      const dpr =
        typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      const snappedPx = Math.round(playheadPct * sw * dpr) / dpr;
      const px = Math.max(0.5, Math.min(snappedPx, Math.max(0.5, sw - 0.5)));
      playheadRef.current.style.transform = `translate3d(${px}px, 0, 0) translateX(-50%)`;
    }

    const maxScroll = Math.max(0, sw - cw);
    scrollContainer.scrollLeft = playheadPct * maxScroll;
  }, [
    zoom,
    duration,
    playerRef,
    lastScrubTimeRef,
    scrollContainerRef,
    playheadRef,
  ]);

  const masksRef = useRef(masks);
  useLayoutEffect(() => {
    masksRef.current = masks;
  }, [masks]);

  const cutsRef = useRef(cuts);
  useLayoutEffect(() => {
    cutsRef.current = cuts;
  }, [cuts]);

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let lastTime: number | undefined;
    let exactScrollLeft: number | undefined;

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (
        !playerRef.current ||
        !containerRef.current ||
        !playheadRef.current ||
        duration <= 0
      )
        return;

      const isPaused = getMediaPaused(playerRef.current);

      const isVideoEnded = isPlaybackEnded(
        playerRef.current instanceof HTMLVideoElement
          ? playerRef.current
          : null,
        duration,
      );

      const isUserDragging = Boolean(
        playerRef.current instanceof HTMLVideoElement &&
        (playerRef.current as TrackedMediaElement).__isTimelineDragging,
      );

      const isVideoPlaying =
        !isPaused &&
        playerRef.current instanceof HTMLVideoElement &&
        !playerRef.current.seeking &&
        !isUserDragging;

      if (isVideoPlaying && lastScrubTimeRef?.current !== undefined) {
        lastScrubTimeRef.current = undefined;
      }

      const targetTime =
        lastScrubTimeRef.current !== undefined && !isVideoPlaying
          ? isVideoEnded && lastScrubTimeRef.current >= duration - 0.005
            ? duration
            : lastScrubTimeRef.current
          : isVideoEnded && !isUserDragging
            ? duration
            : draggingCutIdRef?.current && draggingCutTypeRef?.current
              ? (() => {
                  const c = cutsRef.current.find(
                    (item) => item.id === draggingCutIdRef.current,
                  );
                  if (c) {
                    return draggingCutTypeRef.current === "start"
                      ? c.startTime
                      : c.endTime;
                  }
                  return getMediaCurrentTime(playerRef.current);
                })()
              : draggingIdRef?.current && draggingTypeRef?.current
                ? (() => {
                    const m = masksRef.current.find(
                      (item) => item.id === draggingIdRef.current,
                    );
                    if (m) {
                      return draggingTypeRef.current === "start"
                        ? m.startTime
                        : m.endTime;
                    }
                    return getMediaCurrentTime(playerRef.current);
                  })()
                : getMediaCurrentTime(playerRef.current);

      const width = containerRef.current.getBoundingClientRect().width;

      let sl = 0;
      let cw = 0;
      let sw = 0;
      if (scrollContainerRef.current) {
        sl = scrollContainerRef.current.scrollLeft;
        cw = scrollContainerRef.current.getBoundingClientRect().width;
        sw = cw * zoom;
      }

      const clampedTime = Math.max(0, Math.min(targetTime, duration));
      const rawPx = duration > 0 ? (clampedTime / duration) * width : 0;
      const dpr =
        typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      const snappedPx = Math.round(rawPx * dpr) / dpr;
      const px = Math.max(0.5, Math.min(snappedPx, Math.max(0.5, width - 0.5)));
      const targetTransform = `translate3d(${px}px, 0, 0) translateX(-50%)`;

      let newScrollLeft: number | undefined;

      // Lock playhead during playback
      if (!isPaused && scrollContainerRef.current && sw > cw) {
        if (lastTime !== undefined) {
          const dTime = targetTime - lastTime;
          const dpx = (dTime / duration) * width;

          if (
            exactScrollLeft !== undefined &&
            Math.abs(sl - exactScrollLeft) > 5
          ) {
            exactScrollLeft = sl;
          }

          if (dTime > 0 && dTime < 0.5) {
            if (exactScrollLeft === undefined) {
              exactScrollLeft = sl;
            }
            exactScrollLeft += dpx;
            newScrollLeft = exactScrollLeft;
          } else if (Math.abs(dTime) >= 0.5) {
            if (px < sl || px > sl + cw) {
              exactScrollLeft = Math.max(0, px - cw / 2);
              newScrollLeft = exactScrollLeft;
            }
          }
        }
      } else {
        exactScrollLeft = undefined;
      }

      lastTime = targetTime;

      const pxDuration = width > 0 && duration > 0 ? duration / width : 0;
      const deleteThreshold = Math.max(1e-4, pxDuration * 4);
      const touchTolerance = Math.min(0.1, pxDuration * 2);
      const playheadTolerance = Math.min(0.1, pxDuration * 2);

      let twoEndsMeet = false;

      for (const a of cutsRef.current) {
        for (const b of cutsRef.current) {
          if (a.id === b.id) continue;
          if (
            Math.abs(a.endTime - b.startTime) <= touchTolerance &&
            Math.abs(targetTime - a.endTime) <= playheadTolerance
          ) {
            twoEndsMeet = true;
            break;
          }
        }
        if (twoEndsMeet) break;
      }

      if (!twoEndsMeet) {
        for (const a of masksRef.current) {
          for (const b of masksRef.current) {
            if (a.id === b.id) continue;
            if (
              ((Math.abs(a.endTime - b.endTime) <= touchTolerance ||
                Math.abs(a.endTime - b.startTime) <= touchTolerance) &&
                Math.abs(targetTime - a.endTime) <= playheadTolerance) ||
              (Math.abs(a.startTime - b.startTime) <= touchTolerance &&
                Math.abs(targetTime - a.startTime) <= playheadTolerance)
            ) {
              twoEndsMeet = true;
              break;
            }
          }
          if (twoEndsMeet) break;
        }
      }

      let touchesMarker = false;
      const { markers } = useEditorStore.getState();
      if (markers.length > 0 && pxDuration > 0) {
        const markerTolerance = pxDuration * 1.5;
        touchesMarker = markers.some(
          (m) =>
            Math.abs(targetTime - m.time) <= markerTolerance &&
            (cutsRef.current.some(
              (c) =>
                Math.abs(c.startTime - m.time) <= markerTolerance ||
                Math.abs(c.endTime - m.time) <= markerTolerance,
            ) ||
              masksRef.current.some(
                (mask) =>
                  Math.abs(mask.startTime - m.time) <= markerTolerance ||
                  Math.abs(mask.endTime - m.time) <= markerTolerance,
              )),
        );
      }

      let isCutDeleting = false;
      if (draggingCutIdRef?.current) {
        const draggingCut = cutsRef.current.find(
          (c) => c.id === draggingCutIdRef.current,
        );
        if (
          draggingCut &&
          hasCutDragMovedRef?.current &&
          Math.abs(draggingCut.endTime - draggingCut.startTime) <=
            deleteThreshold
        ) {
          isCutDeleting = true;
        }
      }

      let isMaskDeleting = false;
      if (
        draggingIdRef?.current &&
        (draggingTypeRef?.current === "start" ||
          draggingTypeRef?.current === "end")
      ) {
        const draggingMask = masksRef.current.find(
          (m) => m.id === draggingIdRef.current,
        );
        if (
          draggingMask &&
          Math.abs(draggingMask.endTime - draggingMask.startTime) <=
            deleteThreshold
        ) {
          isMaskDeleting = true;
        }
      }

      const playheadColor =
        isCutDeleting || isMaskDeleting
          ? "#ef4444"
          : twoEndsMeet || touchesMarker
            ? "#4ade80"
            : "#3b82f6";

      let thumbDisplay = "none";
      let thumbLeft = "0%";
      let thumbWidth = "100%";

      if (
        customScrollbarThumbRef.current &&
        customScrollbarTrackRef.current &&
        cw > 0 &&
        sw > cw
      ) {
        thumbDisplay = "block";
        const targetSl = newScrollLeft !== undefined ? newScrollLeft : sl;
        const maxSl = Math.max(0, sw - cw);
        const clampedSl = Math.max(0, Math.min(targetSl, maxSl));

        const rawWidthPct = (cw / sw) * 100;
        const widthPct = Math.min(100, Math.max(0.1, rawWidthPct));
        const maxLeftPct = 100 - widthPct;
        const leftPct = Math.max(
          0,
          Math.min(maxLeftPct, (clampedSl / sw) * 100),
        );

        thumbLeft = `${leftPct}%`;
        thumbWidth = `${widthPct}%`;
      }

      if (playheadRef.current.style.transform !== targetTransform) {
        playheadRef.current.style.transform = targetTransform;
      }
      if (playheadRef.current.style.backgroundColor !== playheadColor) {
        playheadRef.current.style.backgroundColor = playheadColor;
      }

      const sc = scrollContainerRef.current;
      if (
        newScrollLeft !== undefined &&
        sc &&
        sc.scrollLeft !== newScrollLeft
      ) {
        sc.scrollLeft = newScrollLeft;
      } else if (zoom <= 1 && sc && sc.scrollLeft !== 0) {
        sc.scrollLeft = 0;
      }

      if (customScrollbarThumbRef.current) {
        const thumb = customScrollbarThumbRef.current;
        if (thumb.style.display !== thumbDisplay) {
          thumb.style.display = thumbDisplay;
        }
        if (thumbDisplay === "block") {
          if (thumb.style.left !== thumbLeft) thumb.style.left = thumbLeft;
          if (thumb.style.width !== thumbWidth) thumb.style.width = thumbWidth;
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    playerRef,
    containerRef,
    scrollContainerRef,
    playheadRef,
    customScrollbarTrackRef,
    customScrollbarThumbRef,
    duration,
    zoom,
    lastScrubTimeRef,
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    draggingIdRef,
    draggingTypeRef,
  ]);
}
