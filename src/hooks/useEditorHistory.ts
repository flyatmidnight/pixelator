import { useEffect } from "react";
import { useStore } from "zustand";
import { useEditorStore } from "@/store/editorStore";

export function useEditorHistory() {
  const undo = useStore(useEditorStore.temporal, (state) => state.undo);
  const redo = useStore(useEditorStore.temporal, (state) => state.redo);
  const pastStates = useStore(
    useEditorStore.temporal,
    (state) => state.pastStates,
  );
  const futureStates = useStore(
    useEditorStore.temporal,
    (state) => state.futureStates,
  );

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
