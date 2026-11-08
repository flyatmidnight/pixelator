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

    // Skip if not a video file
    if (!file?.type?.startsWith("video/")) {
      setStatus("done");
      return;
    }

    // Skip if active proxy exists
    if (hasTranscodedProxyRef.current && !needsTranscode) {
      return;
    }

    (async () => {
      setStatus("checking");
      setProgress(0);
      setErrorMsg("");

      const {
        supported,
        isHardwareConstrained,
        bitrateMbps,
        duration = 1,
      } = await checkHardwarePlaybackCapability(file);
      if (isCancelled) return;

      useEditorStore.getState().set({
        isHardwareConstrained,
        originalBitrateMbps:
          bitrateMbps > 0 ? parseFloat(bitrateMbps.toFixed(1)) : null,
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

        let detectedFps = 30;
        const probeStreamLog = ({ message }: { message: string }) => {
          if (message.includes("Stream #0:") && message.includes("Video:")) {
            const fpsMatch = message.match(/,\s*(\d+(?:\.\d+)?)\s*fps/);
            if (fpsMatch) {
              const fps = Math.round(parseFloat(fpsMatch[1]));
              if (fps > 0 && fps <= 120) {
                detectedFps = fps;
                useEditorStore.getState().set({ originalFps: fps });
              }
            }
          }
        };
        ffmpeg.on("log", probeStreamLog);
        try {
          await ffmpeg.exec(["-i", "input_raw"]);
        } catch {
          /* probe container streams only */
        }
        ffmpeg.off("log", probeStreamLog);

        if (isCancelled) return;

        // Cap framerate at 30 fps without upsampling (e.g. 24 fps stays 24 fps, no duplicated frames)
        const targetFps = Math.min(detectedFps, 30);

        // Preview proxy (capped at targetFps, crisp CRF 23 YouTube standard, dense 6-frame GOP for instant cut seeking)
        await ffmpeg.exec([
          "-threads",
          "1",
          "-i",
          "input_raw",
          "-r",
          `${targetFps}`,
          "-c:v",
          "libx264",
          "-preset",
          "superfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          "-g",
          "6",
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

        const actualDur = duration > 0 ? duration : 1;
        const proxyBitrate = parseFloat(
          ((blob.size * 8) / actualDur / 1_000_000).toFixed(1),
        );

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
          proxyBitrateMbps: proxyBitrate > 0 ? proxyBitrate : 3.5,
          proxyFps: targetFps,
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
