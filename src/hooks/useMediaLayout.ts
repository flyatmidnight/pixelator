import { useState, useCallback, useEffect, RefObject } from "react";
import { getMediaDimensions } from "@/utils/media";
import { calculateAspectFit, matchAspectRatio } from "@/utils/geometry";
import { Dimensions } from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";

interface UseMediaLayoutOptions {
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
}

export function useMediaLayout({
  playerRef,
  containerRef,
  isFullscreen,
}: UseMediaLayoutOptions) {
  const [videoRect, setVideoRect] = useState<DOMRect | null>(null);
  const [mediaRes, setMediaRes] = useState<Dimensions | null>(null);

  const initializeMediaLayout = useCallback(() => {
    const media = playerRef.current;
    if (!media) return;
    const { width: mediaWidth, height: mediaHeight } =
      getMediaDimensions(media);
    if (!mediaWidth || !mediaHeight || mediaWidth <= 1 || mediaHeight <= 1) {
      return;
    }

    const storeState = useEditorStore.getState();
    const currentCrop = storeState.cropBox;
    const isInvalidCrop =
      currentCrop && (currentCrop.width <= 1 || currentCrop.height <= 1);
    const isUncropped =
      !currentCrop ||
      isInvalidCrop ||
      (currentCrop.x <= 1 &&
        currentCrop.y <= 1 &&
        Math.abs(currentCrop.width - mediaWidth) <= 2 &&
        Math.abs(currentCrop.height - mediaHeight) <= 2);

    if (
      (storeState.aspectRatio === "Original" || isInvalidCrop || isUncropped) &&
      isUncropped
    ) {
      const matched = matchAspectRatio(mediaWidth, mediaHeight);
      storeState.set({
        aspectRatio: matched,
        cropBox: { x: 0, y: 0, width: mediaWidth, height: mediaHeight },
      });
    }
  }, [playerRef]);

  const updateVideoRect = useCallback(() => {
    const media = playerRef.current;
    const container = containerRef.current;

    if (media && container) {
      const dimensions = getMediaDimensions(media);
      if (dimensions.width && dimensions.height) {
        const cRect = container.getBoundingClientRect();
        if (cRect.width <= 0 || cRect.height <= 0) return;

        const fit = calculateAspectFit(
          cRect.width,
          cRect.height,
          dimensions.width,
          dimensions.height,
        );

        setVideoRect((prev) => {
          if (
            prev &&
            Math.abs(prev.left - fit.left) < 0.5 &&
            Math.abs(prev.top - fit.top) < 0.5 &&
            Math.abs(prev.width - fit.width) < 0.5 &&
            Math.abs(prev.height - fit.height) < 0.5
          ) {
            return prev;
          }
          return new DOMRect(fit.left, fit.top, fit.width, fit.height);
        });

        setMediaRes((prev) => {
          if (
            prev &&
            prev.width === dimensions.width &&
            prev.height === dimensions.height
          ) {
            return prev;
          }
          return dimensions;
        });
      }
    }
  }, [playerRef, containerRef]);

  useEffect(() => {
    const handleResize = () => {
      updateVideoRect();
    };
    const orientationTimers: NodeJS.Timeout[] = [];
    const handleOrientation = () => {
      updateVideoRect();
      orientationTimers.forEach(clearTimeout);
      orientationTimers.length = 0;
      orientationTimers.push(setTimeout(updateVideoRect, 100));
      orientationTimers.push(setTimeout(updateVideoRect, 300));
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleOrientation);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        updateVideoRect();
      });
      resizeObserver.observe(containerRef.current);
    }
    return () => {
      orientationTimers.forEach(clearTimeout);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleOrientation);
      resizeObserver?.disconnect();
    };
  }, [updateVideoRect, containerRef]);

  useEffect(() => {
    updateVideoRect();
    const raf = requestAnimationFrame(updateVideoRect);
    const t1 = setTimeout(updateVideoRect, 50);
    const t2 = setTimeout(updateVideoRect, 150);
    const t3 = setTimeout(updateVideoRect, 350);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isFullscreen, updateVideoRect]);

  return {
    videoRect,
    setVideoRect,
    mediaRes,
    setMediaRes,
    initializeMediaLayout,
    updateVideoRect,
  };
}
