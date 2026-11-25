import { useState, useRef, useEffect, useCallback, RefObject } from "react";
import {
  isFullscreenActive,
  requestElementFullscreen,
  exitDocumentFullscreen,
} from "@/utils/fullscreen";

interface UseFullscreenOptions {
  rootRef: RefObject<HTMLElement | null>;
  onLayoutChange?: () => void;
}

export function useFullscreen({
  rootRef,
  onLayoutChange,
}: UseFullscreenOptions) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wasFullscreenRef = useRef(false);

  const enterFullscreen = useCallback(async () => {
    setIsFullscreen(true);
    await requestElementFullscreen(rootRef.current || document.documentElement);
  }, [rootRef]);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    await exitDocumentFullscreen();
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        exitFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen, exitFullscreen]);

  useEffect(() => {
    const layoutTimers: NodeJS.Timeout[] = [];

    const triggerLayoutUpdates = () => {
      if (!onLayoutChange) return;
      layoutTimers.forEach(clearTimeout);
      layoutTimers.length = 0;

      onLayoutChange();
      [50, 150, 350].forEach((delay) => {
        const id = setTimeout(onLayoutChange, delay);
        layoutTimers.push(id);
      });
    };

    let lastFsEventTime = 0;
    const handleFullscreenChange = () => {
      const now = Date.now();
      // Deduplicate vendor-prefixed + standard event firing simultaneously
      if (now - lastFsEventTime < 30) return;
      lastFsEventTime = now;

      const isFs = isFullscreenActive();
      if (wasFullscreenRef.current && !isFs) {
        setIsFullscreen(false);
      }
      wasFullscreenRef.current = isFs;
      triggerLayoutUpdates();
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      layoutTimers.forEach(clearTimeout);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
    };
  }, [onLayoutChange]);

  return {
    isFullscreen,
    setIsFullscreen,
    enterFullscreen,
    exitFullscreen,
  };
}
