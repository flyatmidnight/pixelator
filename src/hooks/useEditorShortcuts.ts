import { useEffect } from "react";
import { getMediaCurrentTime, getDynamicSeekTime } from "@/utils/media";
import { UseEditorShortcutsProps } from "@/utils/types";

export function useEditorShortcuts({
  togglePlay,
  setMarkers,
  playerRef,
  isVideo,
  duration,
}: UseEditorShortcutsProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent key repeats on Space
      if (e.code === "Space" && e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      const target = e.target;
      if (target instanceof HTMLElement) {
        const isTextInput =
          (target.tagName === "INPUT" &&
            target instanceof HTMLInputElement &&
            !["checkbox", "radio", "range", "button", "submit"].includes(
              target.type,
            )) ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable;

        if (isTextInput) return;

        // Prevent focused button from double-toggling on Space
        if (
          e.code === "Space" &&
          (target.tagName === "BUTTON" || target.tagName === "A")
        ) {
          target.blur();
        }
      }

      if (e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        togglePlay();
      } else if (e.code === "KeyM") {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          setMarkers([]);
        } else if (playerRef.current && isVideo) {
          const time = getMediaCurrentTime(playerRef.current);
          setMarkers((prev) => [
            ...prev,
            { id: Math.random().toString(36).substring(7), time },
          ]);
        }
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        if (
          playerRef.current &&
          playerRef.current instanceof HTMLVideoElement
        ) {
          const seekAmt = getDynamicSeekTime(duration);
          playerRef.current.currentTime = Math.max(
            0,
            playerRef.current.currentTime - seekAmt,
          );
        }
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        if (
          playerRef.current &&
          playerRef.current instanceof HTMLVideoElement
        ) {
          const seekAmt = getDynamicSeekTime(duration);
          playerRef.current.currentTime = Math.min(
            duration,
            playerRef.current.currentTime + seekAmt,
          );
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      // Suppress Space keyup on native controls
      if (e.code === "Space") {
        const target = e.target;
        if (target instanceof HTMLElement) {
          const isTextInput =
            (target.tagName === "INPUT" &&
              target instanceof HTMLInputElement &&
              !["checkbox", "radio", "range", "button", "submit"].includes(
                target.type,
              )) ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable;

          if (isTextInput) return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
    };
  }, [togglePlay, isVideo, setMarkers, duration, playerRef]);
}
