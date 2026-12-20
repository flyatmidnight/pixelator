import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { clearFFmpegCache } from "@/utils/ffmpegCache";
import { useEditorStore } from "@/store/editorStore";
import {
  WASM_CACHE_KEY,
  ensureFFmpegWasmBlob,
  loadFFmpegCore,
  terminateFFmpegDownloadWorker,
} from "@/utils/ffmpegWasmLoader";

interface UseFFmpegLoaderOptions {
  onLog?: (message: string) => void;
}

export function useFFmpegLoader({ onLog }: UseFFmpegLoaderOptions = {}) {
  const [loaded, setLoaded] = useState(false);
  const updateProgress = useCallback(
    (pct: number, speedKbps: number | null = null) => {
      useEditorStore.getState().set({
        ffmpegProgress: pct,
        ...(pct < 100 ? { ffmpegSlow: true } : {}),
        ffmpegError: false,
        ...(speedKbps !== null ? { ffmpegSpeedKbps: speedKbps } : {}),
      });
    },
    [],
  );
  const markLoaded = useCallback((val: boolean) => {
    setLoaded(val);
    useEditorStore.getState().set({
      ffmpegLoaded: val,
      ...(val
        ? { ffmpegSlow: false, ffmpegError: false, ffmpegSpeedKbps: null }
        : {}),
    });
    if (val) {
      window.dispatchEvent(new Event("ffmpeg-ready"));
    }
  }, []);
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const loadingPromiseRef = useRef<Promise<void> | null>(null);

  const getFFmpeg = useCallback(() => {
    if (!ffmpegRef.current) {
      ffmpegRef.current = new FFmpeg();
    }
    return ffmpegRef.current;
  }, []);

  const onLogRef = useRef(onLog);
  useLayoutEffect(() => {
    onLogRef.current = onLog;
  }, [onLog]);

  const loadFFmpeg = useCallback(async () => {
    if (
      typeof SharedArrayBuffer === "undefined" ||
      typeof WebAssembly === "undefined" ||
      typeof Worker === "undefined"
    ) {
      const missing =
        typeof SharedArrayBuffer === "undefined"
          ? "SharedArrayBuffer"
          : typeof WebAssembly === "undefined"
            ? "WebAssembly"
            : "Web Workers";
      useEditorStore.getState().set({
        ffmpegError: true,
        ffmpegErrorMessage: `This browser or WebView does not support ${missing} required for video processing.`,
        ffmpegSpeedKbps: null,
        ffmpegSlow: false,
      });
      return;
    }

    const ffmpeg = getFFmpeg();
    if (ffmpeg.loaded) {
      updateProgress(100);
      markLoaded(true);
      return;
    }
    if (loadingPromiseRef.current) {
      return loadingPromiseRef.current;
    }

    loadingPromiseRef.current = (async () => {
      const baseURL = `${window.location.origin}/ffmpeg`;
      const wasmUrl = `${baseURL}/ffmpeg-core.wasm`;

      ffmpeg.on("log", ({ message }) => {
        onLogRef.current?.(message);
      });

      const loadWithSelfHeal = async (allowRetry = true) => {
        const cachedBlob = await ensureFFmpegWasmBlob(wasmUrl, updateProgress);
        if (
          !cachedBlob &&
          typeof navigator !== "undefined" &&
          !navigator.onLine
        ) {
          useEditorStore.getState().set({
            ffmpegError: true,
            ffmpegSpeedKbps: null,
          });
          return;
        }

        try {
          await loadFFmpegCore(ffmpeg, cachedBlob, wasmUrl);
          updateProgress(100);
          markLoaded(true);
        } catch (err) {
          if (allowRetry) {
            await clearFFmpegCache(WASM_CACHE_KEY);
            updateProgress(0);
            await loadWithSelfHeal(false);
            return;
          }
          throw err;
        }
      };

      try {
        useEditorStore
          .getState()
          .set({ ffmpegError: false, ffmpegErrorMessage: null });
        await loadWithSelfHeal(true);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          const errorMessage = err instanceof Error ? err.message : String(err);
          useEditorStore.getState().set({
            ffmpegError: true,
            ffmpegErrorMessage: errorMessage,
            ffmpegSpeedKbps: null,
          });
        }
        throw err;
      }
    })().finally(() => {
      loadingPromiseRef.current = null;
    });

    return loadingPromiseRef.current;
  }, [getFFmpeg, updateProgress, markLoaded]);

  useEffect(() => {
    loadFFmpeg().catch(() => {});

    const handleResume = () => {
      if (getFFmpeg().loaded) return;
      if (navigator.onLine) {
        loadFFmpeg().catch(() => {});
      } else {
        useEditorStore.getState().set({
          ffmpegError: true,
          ffmpegSpeedKbps: null,
        });
      }
    };
    const handleOffline = () => {
      if (!getFFmpeg().loaded) {
        terminateFFmpegDownloadWorker();
        useEditorStore.getState().set({
          ffmpegError: true,
          ffmpegSpeedKbps: null,
        });
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") handleResume();
    };

    window.addEventListener("online", handleResume);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("ffmpeg-retry", handleResume);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", handleResume);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("ffmpeg-retry", handleResume);
      document.removeEventListener("visibilitychange", handleVisibility);
      loadingPromiseRef.current = null;
      terminateFFmpegDownloadWorker();
    };
  }, [loadFFmpeg, getFFmpeg]);

  return {
    loaded,
    ffmpegRef,
    getFFmpeg,
    loadFFmpeg,
  };
}
