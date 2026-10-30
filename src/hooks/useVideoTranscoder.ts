import { useEffect, useRef, useState } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/libs";
import { checkHardwarePlaybackCapability } from "@/utils/media";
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

  const { needsTranscode } = useEditorStore("needsTranscode");
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const getFFmpeg = () => (ffmpegRef.current ??= new FFmpeg());

  const currentFileRef = useRef<File | null>(null);
  const hasTranscodedProxyRef = useRef<boolean>(false);
  const proxyUrlRef = useRef<string | null>(null);

  if (currentFileRef.current !== file) {
    if (proxyUrlRef.current) {
      URL.revokeObjectURL(proxyUrlRef.current);
      proxyUrlRef.current = null;
    }
    currentFileRef.current = file;
    hasTranscodedProxyRef.current = false;
  }

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let isCancelled = false;

    // Skip if active proxy exists
    if (hasTranscodedProxyRef.current && !needsTranscode) {
      return;
    }

    (async () => {
      setStatus("checking");
      setProgress(0);
      setErrorMsg("");

      const { supported, isHardwareConstrained } =
        await checkHardwarePlaybackCapability(file);
      if (isCancelled) return;

      useEditorStore.getState().set({
        isHardwareConstrained,
      });

      const currentNeedsTranscode =
        useEditorStore.getState().needsTranscode || needsTranscode;

      if (supported && !currentNeedsTranscode) {
        setStatus("done");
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

        // Preview proxy (30fps, CRF 23, 1s GOP)
        await ffmpeg.exec([
          "-threads",
          "1",
          "-i",
          "input_raw",
          "-r",
          "30",
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          "-g",
          "30",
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

        hasTranscodedProxyRef.current = true;
        proxyUrlRef.current = url;
        setStatus("done");
        useEditorStore.getState().set({
          needsTranscode: false,
          selfHealingState: null,
          selfHealingProgress: null,
        });
        onReadyRef.current(url);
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
  }, [file, needsTranscode]);

  useEffect(() => {
    const setStore = useEditorStore.getState().set;
    const currentStore = useEditorStore.getState();
    const isSelfHealing = Boolean(currentStore.videoUrl || needsTranscode);

    if (status === "checking") {
      if (!isSelfHealing) {
        setStore({
          globalLoadingState: "Analyzing hardware capabilities...",
          globalLoadingProgress: null,
          selfHealingState: null,
          selfHealingProgress: null,
        });
      }
    } else if (status === "transcoding") {
      if (isSelfHealing) {
        setStore({
          globalLoadingState: null,
          globalLoadingProgress: null,
          selfHealingState: "Self-Healing Stream",
          selfHealingProgress: progress,
        });
      } else {
        setStore({
          globalLoadingState: "Optimizing video for smooth editing...",
          globalLoadingProgress: progress,
          selfHealingState: null,
          selfHealingProgress: null,
        });
      }
    } else {
      setStore({
        globalLoadingState: null,
        globalLoadingProgress: null,
        selfHealingState: null,
        selfHealingProgress: null,
      });
    }
    return () =>
      setStore({
        globalLoadingState: null,
        globalLoadingProgress: null,
        selfHealingState: null,
        selfHealingProgress: null,
      });
  }, [status, progress, needsTranscode]);

  return { status, errorMsg, progress };
}
