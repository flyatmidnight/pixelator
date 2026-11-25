import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/libs";

interface UseFFmpegLoaderOptions {
  onLog?: (message: string) => void;
}

export function useFFmpegLoader({ onLog }: UseFFmpegLoaderOptions = {}) {
  const [loaded, setLoaded] = useState(false);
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
    const ffmpeg = getFFmpeg();
    if (ffmpeg.loaded) {
      setLoaded(true);
      return;
    }
    if (loadingPromiseRef.current) {
      return loadingPromiseRef.current;
    }

    loadingPromiseRef.current = (async () => {
      const baseURL = `${window.location.origin}/ffmpeg`;

      ffmpeg.on("log", ({ message }) => {
        onLogRef.current?.(message);
      });

      await retry(
        async () => {
          await ffmpeg.load({
            coreURL: await toBlobURL(
              `${baseURL}/ffmpeg-core.js`,
              "text/javascript",
            ),
            wasmURL: await toBlobURL(
              `${baseURL}/ffmpeg-core.wasm`,
              "application/wasm",
            ),
            workerURL: await toBlobURL(
              `${baseURL}/ffmpeg-core.worker.js`,
              "text/javascript",
            ),
          });
        },
        {
          maxRetries: 3,
          baseDelayMs: 1000,
        },
      );
      setLoaded(true);
    })().finally(() => {
      loadingPromiseRef.current = null;
    });

    return loadingPromiseRef.current;
  }, [getFFmpeg]);

  useEffect(() => {
    loadFFmpeg();
  }, [loadFFmpeg]);

  return {
    loaded,
    ffmpegRef,
    getFFmpeg,
    loadFFmpeg,
  };
}
