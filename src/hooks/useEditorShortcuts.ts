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
      // Ignore if typing in a text-like input
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const isInput =
        target.tagName === "INPUT" &&
        target instanceof HTMLInputElement &&
        !["checkbox", "radio", "range", "button", "submit"].includes(
          target.type,
        );
      // Also ignore when a button/link has focus — the browser already fires its click
      if (
        isInput ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        (e.code === "Space" &&
          (target.tagName === "BUTTON" || target.tagName === "A"))
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault(); // Prevent page scrolling
        togglePlay();
      } else if (e.code === "KeyM") {
        e.preventDefault();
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

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, isVideo, setMarkers, duration, playerRef]);
}
