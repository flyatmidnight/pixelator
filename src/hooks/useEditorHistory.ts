import { useEffect } from "react";
import { useEditorStore } from "@/store/editorStore";

export function useEditorHistory() {
  const undo = useEditorStore.temporal.getState().undo;
  const redo = useEditorStore.temporal.getState().redo;
  const pastStates = useEditorStore.temporal.getState().pastStates;
  const futureStates = useEditorStore.temporal.getState().futureStates;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return; // Don't trigger when typing in inputs
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) {
            redo();
          } else {
            undo();
          }
        } else if (e.key.toLowerCase() === "y") {
          e.preventDefault();
          redo();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);

  return { undo, redo, pastStates, futureStates };
}
