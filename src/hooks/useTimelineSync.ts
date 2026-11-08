import { useEffect, useLayoutEffect, useRef } from "react";
import { getMediaCurrentTime, getMediaPaused } from "@/utils/media";
import { UseTimelineSyncProps } from "@/utils/types";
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

    const currentTime =
      lastScrubTimeRef.current !== undefined
        ? lastScrubTimeRef.current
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
  masksRef.current = masks;

  const cutsRef = useRef(cuts);
  cutsRef.current = cuts;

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
      if (!isPaused && lastScrubTimeRef.current !== undefined) {
        lastScrubTimeRef.current = undefined;
      }

      let targetTime = getMediaCurrentTime(playerRef.current);
      if (lastScrubTimeRef.current !== undefined) {
        targetTime = lastScrubTimeRef.current;
      }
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
          Math.abs(draggingCut.endTime - draggingCut.startTime) <=
            deleteThreshold
        ) {
          if (
            draggingCutTypeRef?.current === "start" ||
            draggingCutTypeRef?.current === "end"
          ) {
            isCutDeleting = true;
          } else if (
            draggingCutTypeRef?.current === "create" &&
            hasCutDragMovedRef?.current
          ) {
            isCutDeleting = true;
          }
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

      if (
        newScrollLeft !== undefined &&
        scrollContainerRef.current &&
        scrollContainerRef.current.scrollLeft !== newScrollLeft
      ) {
        scrollContainerRef.current.scrollLeft = newScrollLeft;
      } else if (
        zoom <= 1 &&
        scrollContainerRef.current &&
        scrollContainerRef.current.scrollLeft !== 0
      ) {
        scrollContainerRef.current.scrollLeft = 0;
      }

      if (customScrollbarThumbRef.current) {
        if (customScrollbarThumbRef.current.style.display !== thumbDisplay) {
          customScrollbarThumbRef.current.style.display = thumbDisplay;
        }
        if (thumbDisplay === "block") {
          if (customScrollbarThumbRef.current.style.left !== thumbLeft) {
            customScrollbarThumbRef.current.style.left = thumbLeft;
          }
          if (customScrollbarThumbRef.current.style.width !== thumbWidth) {
            customScrollbarThumbRef.current.style.width = thumbWidth;
          }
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
