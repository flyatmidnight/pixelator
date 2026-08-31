import { useState, useCallback, useRef, useEffect } from "react";

export function useEditorHistory<T>(initialState: T) {
  const [state, setState] = useState<T>(initialState);

  const historyRef = useRef<T[]>([initialState]);
  const pointerRef = useRef<number>(0);

  const updateState = useCallback(
    (setter: Partial<T> | ((prev: T) => Partial<T>)) => {
      setState((prev) => {
        const updates = typeof setter === "function" ? setter(prev) : setter;
        return { ...prev, ...updates };
      });
    },
    [],
  );

  const commitHistory = useCallback(() => {
    setState((currentState) => {
      const newHistory = historyRef.current.slice(0, pointerRef.current + 1);
      newHistory.push(currentState);

      if (newHistory.length > 50) {
        newHistory.shift();
      } else {
        pointerRef.current++;
      }
      historyRef.current = newHistory;
      return currentState;
    });
  }, []);

  const undo = useCallback(() => {
    if (pointerRef.current > 0) {
      pointerRef.current--;
      setState(historyRef.current[pointerRef.current]);
    }
  }, []);

  const redo = useCallback(() => {
    if (pointerRef.current < historyRef.current.length - 1) {
      pointerRef.current++;
      setState(historyRef.current[pointerRef.current]);
    }
  }, []);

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

  return { state, updateState, commitHistory, undo, redo };
}
