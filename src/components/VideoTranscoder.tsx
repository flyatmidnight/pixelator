"use client";

import { useEffect, useRef, useState } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/async";

interface VideoTranscoderProps {
  file: File;
  onReady: (url: string) => void;
}

async function canBrowserPlay(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(url);
    const timeout = setTimeout(() => {
      cleanup();
      resolve(false);
    }, 3000);
    video.onloadedmetadata = () => {
      clearTimeout(timeout);
      cleanup();
      resolve(true);
    };
    video.onerror = () => {
      clearTimeout(timeout);
      cleanup();
      resolve(false);
    };
    video.src = url;
    video.load();
  });
}

export default function VideoTranscoder({
  file,
  onReady,
}: VideoTranscoderProps) {
  const [status, setStatus] = useState<"checking" | "transcoding" | "done">(
    "checking",
  );
  const [progress, setProgress] = useState(0);
  const ffmpegRef = useRef(new FFmpeg());
  const doneRef = useRef(false);

  useEffect(() => {
    if (doneRef.current) return;
    doneRef.current = true;

    (async () => {
      const supported = await canBrowserPlay(file);
      if (supported) {
        setStatus("done");
        onReady(URL.createObjectURL(file));
        return;
      }

      setStatus("transcoding");

      try {
        const baseURL = `${window.location.origin}/ffmpeg`;
        const ffmpeg = ffmpegRef.current;

        ffmpeg.on("progress", ({ progress: p }) => {
          setProgress(Math.round(p * 100));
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

        await ffmpeg.writeFile("input_raw", await fetchFile(file));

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

        setStatus("done");
        onReady(url);
      } catch (err) {
        console.error("Transcoding failed:", err);
        setStatus("done");
        onReady(URL.createObjectURL(file));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === "checking") {
    return (
      <div className="flex items-center justify-center rounded-xl border border-gray-800 bg-[#0a0a0a] p-8 text-center">
        <div className="space-y-2">
          <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-gray-400">Checking video compatibility…</p>
        </div>
      </div>
    );
  }

  if (status === "transcoding") {
    return (
      <div className="flex items-center justify-center rounded-xl border border-gray-800 bg-[#0a0a0a] p-8 text-center">
        <div className="w-full max-w-xs space-y-3">
          <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm font-medium text-gray-200">
            Converting video format…
          </p>
          <p className="text-xs text-gray-500">
            H.265 is not supported by this browser. Re-encoding to H.264 —
            original resolution and aspect ratio are preserved.
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-800">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-gray-500">{progress}%</p>
        </div>
      </div>
    );
  }

  return null;
}
