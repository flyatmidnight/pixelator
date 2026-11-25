import { useEffect } from "react";
import { getMediaCurrentTime, getDynamicSeekTime } from "@/utils/media";
import { UseEditorShortcutsProps } from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";

const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "range",
  "button",
  "submit",
  "reset",
  "file",
  "image",
]);

function isTextInputElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT" && target instanceof HTMLInputElement) {
    return !NON_TEXT_INPUT_TYPES.has(target.type);
  }
  return false;
}

export function useEditorShortcuts({
  togglePlay,
  setMarkers,
  playerRef,
  isVideo,
  duration,
  processing,
}: UseEditorShortcutsProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Early exit if processing generation or typing in a text input or textarea
      if (processing || isTextInputElement(e.target)) return;

      const target = e.target;
      // Prevent focused button from double-toggling on Space
      if (
        e.code === "Space" &&
        target instanceof HTMLElement &&
        (target.tagName === "BUTTON" || target.tagName === "A")
      ) {
        target.blur();
      }

      // Handle Undo / Redo (Ctrl+Z, Cmd+Z, Ctrl+Y, Cmd+Shift+Z)
      if (e.ctrlKey || e.metaKey) {
        if (e.code === "KeyZ") {
          e.preventDefault();
          e.stopPropagation();
          const temporal = useEditorStore.temporal.getState();
          if (e.shiftKey) {
            temporal.redo();
          } else {
            temporal.undo();
          }
          return;
        } else if (e.code === "KeyY") {
          e.preventDefault();
          e.stopPropagation();
          useEditorStore.temporal.getState().redo();
          return;
        }
      }

      // Prevent key repeats on Space
      if (e.code === "Space" && e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        return;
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
        if (isTextInputElement(e.target)) return;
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
  }, [togglePlay, isVideo, setMarkers, duration, playerRef, processing]);
}
