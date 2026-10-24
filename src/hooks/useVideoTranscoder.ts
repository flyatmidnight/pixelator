import { useEffect, useRef, useState } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/libs";
import { canBrowserPlay } from "@/utils/media";
import { useEditorStore } from "@/store/editorStore";
import {
  TranscoderStatus,
  UseVideoTranscoderResult,
  VideoTranscoderProps,
} from "@/utils/types";

export function useVideoTranscoder({
  file,
  onReady,
}: VideoTranscoderProps): UseVideoTranscoderResult {
  const [status, setStatus] = useState<TranscoderStatus>("checking");
  const [errorMsg, setErrorMsg] = useState("");
  const [progress, setProgress] = useState(0);

  const ffmpegRef = useRef<FFmpeg | null>(null);
  const getFFmpeg = () => (ffmpegRef.current ??= new FFmpeg());

  useEffect(() => {
    let isCancelled = false;

    (async () => {
      setStatus("checking");
      setProgress(0);
      setErrorMsg("");

      const supported = await canBrowserPlay(file);
      if (isCancelled) return;

      if (supported) {
        setStatus("done");
        onReady(URL.createObjectURL(file));
        return;
      }

      setStatus("transcoding");

      try {
        const baseURL = `${window.location.origin}/ffmpeg`;
        const ffmpeg = getFFmpeg();

        ffmpeg.on("progress", ({ progress: p }) => {
          if (!isCancelled) {
            setProgress(Math.round(p * 100));
          }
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
            onRetry: (err, attempt) =>
              console.warn(
                `FFmpeg transcoder load failed, retrying (${attempt}/3)...`,
                err,
              ),
          },
        );

        if (isCancelled) return;

        await ffmpeg.writeFile("input_raw", await fetchFile(file));
        if (isCancelled) return;

        // Preserve exact original dimensions. The scale filter only rounds
        // width/height to even numbers (required by H.264 yuv420p) without
        // any actual resize — for 842x1920 this is a complete no-op.
        await ffmpeg.exec([
          "-i",
          "input_raw",
          "-c:v",
          "libx264",
          "-crf",
          "23",
          "-preset",
          "ultrafast",
          "-vf",
          "scale=trunc(iw/2)*2:trunc(ih/2)*2",
          "-c:a",
          "copy",
          "-movflags",
          "+faststart",
          "output_h264.mp4",
        ]);

        if (isCancelled) return;

        const data = await ffmpeg.readFile("output_h264.mp4");
        const blob = new Blob([(data as Uint8Array).buffer as ArrayBuffer], {
          type: "video/mp4",
        });
        const url = URL.createObjectURL(blob);

        try {
          await ffmpeg.deleteFile("input_raw");
        } catch {
          /* ignore */
        }
        try {
          await ffmpeg.deleteFile("output_h264.mp4");
        } catch {
          /* ignore */
        }

        if (isCancelled) {
          URL.revokeObjectURL(url);
          return;
        }

        setStatus("done");
        onReady(url);
      } catch (err) {
        if (isCancelled) return;
        console.error("Transcoding failed:", err);
        setErrorMsg(err instanceof Error ? err.message : "Unknown error");
        setStatus("error");
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [file, onReady]);

  useEffect(() => {
    const setStore = useEditorStore.getState().set;
    if (status === "checking") {
      setStore({
        globalLoadingState: "Checking video compatibility...",
        globalLoadingProgress: null,
      });
    } else if (status === "transcoding") {
      setStore({
        globalLoadingState: "Converting video format...",
        globalLoadingProgress: progress,
      });
    } else {
      setStore({ globalLoadingState: null, globalLoadingProgress: null });
    }
    return () =>
      setStore({ globalLoadingState: null, globalLoadingProgress: null });
  }, [status, progress]);

  return { status, errorMsg, progress };
}
