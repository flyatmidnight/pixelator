import { useState, useRef, useCallback, useEffect } from "react";

export function useFrameLoading() {
  const [isFrameLoading, setIsFrameLoading] = useState(false);
  const loadingDelayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const loadingWatchdogRef = useRef<NodeJS.Timeout | null>(null);

  const setFrameLoading = useCallback((loading: boolean) => {
    if (loadingDelayTimerRef.current) {
      clearTimeout(loadingDelayTimerRef.current);
      loadingDelayTimerRef.current = null;
    }
    if (loadingWatchdogRef.current) {
      clearTimeout(loadingWatchdogRef.current);
      loadingWatchdogRef.current = null;
    }
    if (loading) {
      // Only show loader if rendering encounters an actual delay (>120ms)
      loadingDelayTimerRef.current = setTimeout(() => {
        setIsFrameLoading(true);
        loadingWatchdogRef.current = setTimeout(
          () => setIsFrameLoading(false),
          5000,
        );
      }, 120);
    } else {
      setIsFrameLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (loadingDelayTimerRef.current) {
        clearTimeout(loadingDelayTimerRef.current);
      }
      if (loadingWatchdogRef.current) {
        clearTimeout(loadingWatchdogRef.current);
      }
    };
  }, []);

  return { isFrameLoading, setFrameLoading };
}
