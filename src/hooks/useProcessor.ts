import { useState, useRef, useEffect, useCallback } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import type { UseProcessorProps, UseProcessorResult } from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";
import { retry } from "@/utils/libs";
import {
  computeCutOffset,
  calculateEvenBounds,
  calculatePixelateScale,
  calculateMaskRadius,
} from "@/utils/processor";

export function useProcessor({
  videoFile,
  transcodedUrl,
  masks,
  cuts = [],
  cutsEnabled = false,
  cropBox = null,
  isVideo = true,
}: UseProcessorProps): UseProcessorResult {
  const [loaded, setLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<
    "standard" | "original"
  >("original");
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const getFFmpeg = () => (ffmpegRef.current ??= new FFmpeg());
  const videoDurationRef = useRef(0);
  const videoWidthRef = useRef(0);
  const videoHeightRef = useRef(0);
  const outputDurationRef = useRef(0);
  const outputUrlRef = useRef<string | null>(null);
  outputUrlRef.current = outputUrl;
  const isExecutingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (outputUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(outputUrlRef.current);
      }
    };
  }, []);

  const loadingPromiseRef = useRef<Promise<void> | null>(null);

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
        if (!isExecutingRef.current) return;
        const match = message.match(/\btime=(\d+):(\d+):(\d+(?:\.\d+)?)/);
        const totalDur = outputDurationRef.current || videoDurationRef.current;
        if (match && totalDur > 0) {
          const sec = +match[1] * 3600 + +match[2] * 60 + +match[3];
          const pct = Math.min(99, Math.round((sec / totalDur) * 100));
          setProgress((prev) => Math.max(prev, pct));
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
            console.warn(`FFmpeg load failed, retrying (${attempt}/3)...`, err),
        },
      );
      setLoaded(true);
    })().finally(() => {
      loadingPromiseRef.current = null;
    });

    return loadingPromiseRef.current;
  }, []);

  useEffect(() => {
    loadFFmpeg();
  }, [loadFFmpeg]);

  useEffect(() => {
    if (!processing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [processing]);

  const handleProcess = async (
    quality: "standard" | "original" = "original",
  ) => {
    if (!videoFile) return;
    if (masks.length === 0 && (!cutsEnabled || cuts.length === 0) && !cropBox) {
      alert("Please add at least one mask, cut, or crop.");
      return;
    }
    setSelectedQuality(quality);
    setProcessing(true);
    setProgress(0);
    setOutputUrl((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });

    await new Promise<void>((resolve) => {
      const tmpVideo = document.createElement("video");
      const videoBlobUrl = URL.createObjectURL(videoFile);
      tmpVideo.src = videoBlobUrl;
      const cleanup = () => {
        URL.revokeObjectURL(videoBlobUrl);
        resolve();
      };
      tmpVideo.onloadedmetadata = () => {
        videoDurationRef.current = tmpVideo.duration;
        videoWidthRef.current = tmpVideo.videoWidth;
        videoHeightRef.current = tmpVideo.videoHeight;
        cleanup();
      };
      tmpVideo.onerror = cleanup;
    });

    if (!isVideo) {
      try {
        const img = new Image();
        const imgBlobUrl = URL.createObjectURL(videoFile);
        img.src = imgBlobUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => {
            URL.revokeObjectURL(imgBlobUrl);
            resolve();
          };
          img.onerror = (err) => {
            URL.revokeObjectURL(imgBlobUrl);
            reject(err);
          };
        });

        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("No 2d context");

        ctx.drawImage(img, 0, 0);
        ctx.imageSmoothingEnabled = false;

        masks.forEach((m) => {
          ctx.save();
          const r = calculateMaskRadius(m.width, m.height, m.radius);
          if (m.type === "color") {
            ctx.fillStyle = m.color || "#ffffff";
            if (r > 0) {
              ctx.beginPath();
              ctx.roundRect(m.x, m.y, m.width, m.height, r);
              ctx.fill();
            } else {
              ctx.fillRect(m.x, m.y, m.width, m.height);
            }
          } else {
            const { sw: sx, sh: sy } = calculatePixelateScale(
              m.width,
              m.height,
              m.pixelSize,
            );

            const offscreen = document.createElement("canvas");
            offscreen.width = sx;
            offscreen.height = sy;
            const offCtx = offscreen.getContext("2d");
            if (!offCtx) {
              ctx.restore();
              return;
            }

            offCtx.drawImage(img, m.x, m.y, m.width, m.height, 0, 0, sx, sy);

            if (r > 0) {
              ctx.beginPath();
              ctx.roundRect(m.x, m.y, m.width, m.height, r);
              ctx.clip();
            }
            ctx.drawImage(offscreen, 0, 0, sx, sy, m.x, m.y, m.width, m.height);
          }
          ctx.restore();
        });

        let finalCanvas = canvas;
        if (cropBox) {
          finalCanvas = document.createElement("canvas");
          finalCanvas.width = Math.max(1, Math.round(cropBox.width));
          finalCanvas.height = Math.max(1, Math.round(cropBox.height));
          finalCanvas
            .getContext("2d")!
            .drawImage(canvas, -Math.round(cropBox.x), -Math.round(cropBox.y));
        }

        const dataUrl = finalCanvas.toDataURL("image/jpeg", 0.95);
        setOutputUrl(dataUrl);
        setProgress(100);
      } catch (e) {
        console.error(e);
        alert("Error processing image.");
      } finally {
        isExecutingRef.current = false;
        setProcessing(false);
        setProgress(0);
      }
      return;
    }

    try {
      const ffmpeg = getFFmpeg();
      if (!ffmpeg.loaded) {
        await loadFFmpeg();
      }
      const inputName = "input.mp4";
      const outputName = "output.mp4";

      const isStandard = quality === "standard";
      let inputSource: Blob | File = videoFile;
      if (isStandard && transcodedUrl) {
        try {
          const res = await fetch(transcodedUrl);
          if (res.ok) {
            inputSource = await res.blob();
          }
        } catch {
          inputSource = videoFile;
        }
      }

      await ffmpeg.writeFile(inputName, await fetchFile(inputSource));

      // Probe duration and dimensions
      const probeVideo = document.createElement("video");
      probeVideo.src = URL.createObjectURL(inputSource);
      await new Promise<void>((resolve) => {
        probeVideo.onloadedmetadata = () => {
          if (videoDurationRef.current <= 0) {
            videoDurationRef.current = probeVideo.duration;
          }
          if (videoWidthRef.current <= 0) {
            videoWidthRef.current = probeVideo.videoWidth;
          }
          if (videoHeightRef.current <= 0) {
            videoHeightRef.current = probeVideo.videoHeight;
          }
          resolve();
        };
        probeVideo.onerror = () => resolve();
      });
      URL.revokeObjectURL(probeVideo.src);

      // Probe audio stream
      let hasAudio = false;
      const detectAudioLog = ({ message }: { message: string }) => {
        if (/Stream.*Audio:/i.test(message) || /Audio:\s/i.test(message)) {
          hasAudio = true;
        }
      };
      ffmpeg.on("log", detectAudioLog);
      try {
        await ffmpeg.exec(["-i", inputName]);
      } catch {
        /* probe only */
      }
      ffmpeg.off("log", detectAudioLog);

      let keepSegments: { start: number; end: number }[] = [];
      if (cutsEnabled && cuts.length > 0) {
        const sortedCuts = [...cuts].sort((a, b) => a.startTime - b.startTime);
        let cursor = 0;
        for (const cut of sortedCuts) {
          if (cut.startTime > cursor + 0.05) {
            keepSegments.push({ start: cursor, end: cut.startTime });
          }
          cursor = Math.max(cursor, cut.endTime);
        }
        const videoDur = videoDurationRef.current;
        if (videoDur > 0 && cursor < videoDur - 0.05) {
          keepSegments.push({ start: cursor, end: videoDur });
        }
      } else {
        keepSegments = [{ start: 0, end: videoDurationRef.current || 1e9 }];
      }
      const cutDur = keepSegments.reduce(
        (s, seg) => s + Math.max(0, seg.end - seg.start),
        0,
      );
      outputDurationRef.current =
        cutsEnabled && cuts.length > 0 && cutDur > 0 && cutDur < 1e8
          ? cutDur
          : videoDurationRef.current;

      const filterParts: string[] = [];
      let chainInput = "0:v";

      // Select keep segments for cuts
      if (keepSegments.length > 1) {
        const selectExpr = keepSegments
          .map((seg) => `between(t,${seg.start},${seg.end})`)
          .join("+");
        filterParts.push(
          `[0:v]select='${selectExpr}',setpts=N/FRAME_RATE/TB[cutv]`,
        );
        chainInput = "cutv";
      } else if (keepSegments.length === 1 && cutsEnabled && cuts.length > 0) {
        const seg = keepSegments[0];
        filterParts.push(
          `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[trimv]`,
        );
        chainInput = "trimv";
      }

      const extraInputs: string[] = [];
      let inputIndexCounter = 1;
      const tmpCanvas = document.createElement("canvas");
      const tmpCtx = tmpCanvas.getContext("2d", { willReadFrequently: true })!;

      for (let idx = 0; idx < masks.length; idx++) {
        const m = masks[idx];
        const vw = videoWidthRef.current;
        const vh = videoHeightRef.current;

        const { x, y, w, h } = calculateEvenBounds(
          m.x,
          m.y,
          m.width,
          m.height,
          vw,
          vh,
        );
        if (w < 2 || h < 2) continue;

        const chainOut = `ov${idx}`;
        const { sw, sh } = calculatePixelateScale(w, h, m.pixelSize);
        const radius = calculateMaskRadius(w, h, m.radius);
        const hasRoundness = radius > 0;
        const isColor = m.type === "color";
        const activeCuts = cutsEnabled ? cuts : [];
        const remappedStart =
          m.startTime - computeCutOffset(m.startTime, activeCuts);
        const remappedEnd = m.endTime - computeCutOffset(m.endTime, activeCuts);

        // Color mask (no roundness): use drawbox
        if (isColor && !hasRoundness) {
          const ffmpegColor = (m.color || "#ffffff").replace("#", "0x");
          filterParts.push(
            `[${chainInput}]drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${ffmpegColor}@1.0:t=fill:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
          );
          chainInput = chainOut;
          continue;
        }

        // Color or pixelate mask with rounded corners: use PNG alpha overlay
        if (isColor || hasRoundness) {
          tmpCanvas.width = w;
          tmpCanvas.height = h;
          tmpCtx.clearRect(0, 0, w, h);
          if (isColor) {
            tmpCtx.fillStyle = m.color || "#ffffff";
            tmpCtx.beginPath();
            tmpCtx.roundRect(0, 0, w, h, radius);
            tmpCtx.fill();
          } else {
            tmpCtx.fillStyle = "black";
            tmpCtx.fillRect(0, 0, w, h);
            tmpCtx.fillStyle = "white";
            tmpCtx.beginPath();
            tmpCtx.roundRect(0, 0, w, h, radius);
            tmpCtx.fill();
          }

          const blob = await new Promise<Blob>((resolve) =>
            tmpCanvas.toBlob((b) => resolve(b!), "image/png"),
          );
          const arrayBuffer = await blob.arrayBuffer();
          const fileName = `mask_${idx}.png`;
          await ffmpeg.writeFile(fileName, new Uint8Array(arrayBuffer));
          extraInputs.push("-loop", "1", "-i", fileName);
          const inputId = inputIndexCounter++;

          if (isColor) {
            // Rounded color mask: overlay the color PNG with alpha mask
            filterParts.push(
              `[${chainInput}][${inputId}:v]overlay=x=${x}:y=${y}:shortest=1:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
            );
            chainInput = chainOut;
            continue;
          } else {
            // Pixelate mask with roundness: use alpha-merge to clip to rounded rect
            const sA = `sa${idx}`;
            const sB = `sb${idx}`;
            const crop = `cr${idx}`;
            const down = `dn${idx}`;
            const up = `up${idx}`;
            filterParts.push(`[${chainInput}]split[${sA}][${sB}]`);
            filterParts.push(`[${sA}]crop=${w}:${h}:${x}:${y}[${crop}]`);
            filterParts.push(`[${crop}]scale=${sw}:${sh}[${down}]`);
            filterParts.push(`[${down}]scale=${w}:${h}:flags=neighbor[${up}]`);
            filterParts.push(`[${up}]format=rgba[up_rgba${idx}]`);
            filterParts.push(
              `[up_rgba${idx}][${inputId}:v]alphamerge[masked_patch${idx}]`,
            );
            filterParts.push(
              `[${sB}][masked_patch${idx}]overlay=x=${x}:y=${y}:shortest=1:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
            );
            chainInput = chainOut;
            continue;
          }
        }

        const sA = `sa${idx}`;
        const sB = `sb${idx}`;
        const crop = `cr${idx}`;
        const down = `dn${idx}`;
        const up = `up${idx}`;

        filterParts.push(`[${chainInput}]split[${sA}][${sB}]`);
        filterParts.push(`[${sA}]crop=${w}:${h}:${x}:${y}[${crop}]`);
        filterParts.push(`[${crop}]scale=${sw}:${sh}[${down}]`);
        filterParts.push(`[${down}]scale=${w}:${h}:flags=neighbor[${up}]`);

        filterParts.push(
          `[${sB}][${up}]overlay=x=${x}:y=${y}:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
        );

        chainInput = chainOut;
      }

      if (cropBox) {
        let cx = cropBox.x;
        let cy = cropBox.y;
        let cw = cropBox.width;
        let ch = cropBox.height;

        const vw = videoWidthRef.current;
        const vh = videoHeightRef.current;

        if (vw > 0 && vh > 0) {
          if (cx < 0) {
            cw += cx;
            cx = 0;
          }
          if (cy < 0) {
            ch += cy;
            cy = 0;
          }
          if (cx + cw > vw) {
            cw = vw - cx;
          }
          if (cy + ch > vh) {
            ch = vh - cy;
          }
        }

        if (cw >= 2 && ch >= 2) {
          cx = Math.max(0, Math.round(cx / 2) * 2);
          cy = Math.max(0, Math.round(cy / 2) * 2);
          cw = Math.max(2, Math.round(cw / 2) * 2);
          ch = Math.max(2, Math.round(ch / 2) * 2);

          if (vw > 0 && vh > 0) {
            if (cx + cw > vw) {
              cw = Math.max(2, Math.floor((vw - cx) / 2) * 2);
              if (cx + cw > vw) cx = Math.max(0, Math.floor((vw - cw) / 2) * 2);
            }
            if (cy + ch > vh) {
              ch = Math.max(2, Math.floor((vh - cy) / 2) * 2);
              if (cy + ch > vh) cy = Math.max(0, Math.floor((vh - ch) / 2) * 2);
            }
          }

          filterParts.push(
            `[${chainInput}]crop=${cw}:${ch}:${cx}:${cy}[cropout]`,
          );
          chainInput = "cropout";
        }
      }

      filterParts.push(
        `[${chainInput}]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]`,
      );

      let audioMapArg: string | null =
        hasAudio || !cutsEnabled || cuts.length === 0 ? "0:a?" : null;
      if (
        hasAudio &&
        cutsEnabled &&
        cuts.length > 0 &&
        keepSegments.length > 0
      ) {
        if (keepSegments.length === 1) {
          const seg = keepSegments[0];
          filterParts.push(
            `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[outa]`,
          );
        } else {
          // Use aselect+asetpts instead of atrim+aconcat
          const audioSelectExpr = keepSegments
            .map((seg) => `between(t,${seg.start},${seg.end})`)
            .join("+");
          filterParts.push(
            `[0:a]aselect='${audioSelectExpr}',asetpts=N/SR/TB[outa]`,
          );
        }
        audioMapArg = "[outa]";
      }

      const hasCutProcessing = filterParts.length > 0;
      const filterStr = hasCutProcessing
        ? filterParts.join(";")
        : "[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]";

      const execArgs = [
        "-filter_threads",
        "1",
        "-filter_complex_threads",
        "1",
        "-i",
        inputName,
        ...extraInputs,
        "-filter_complex",
        filterStr,
        "-map",
        "[outv]",
      ];
      if (audioMapArg) {
        execArgs.push("-map", audioMapArg);
      }
      const standardFps =
        useEditorStore.getState().proxyFps ||
        Math.min(useEditorStore.getState().originalFps || 30, 30);

      execArgs.push(
        "-c:v",
        "libx264",
        "-crf",
        isStandard ? "23" : "18",
        ...(isStandard ? ["-r", `${standardFps}`] : []),
        "-preset",
        isStandard ? "superfast" : "ultrafast",
        "-pix_fmt",
        "yuv420p",
      );
      if (audioMapArg) {
        execArgs.push(
          ...(audioMapArg === "[outa]"
            ? ["-c:a", "aac", "-b:a", "192k"]
            : ["-c:a", "copy"]),
        );
      }
      execArgs.push(outputName);

      // Watchdog timeout
      let execDone = false;
      const watchdogTimer = setTimeout(
        () => {
          if (!execDone)
            console.warn(
              "[FFmpeg] Warning: exec has been running for >10 minutes",
            );
        },
        10 * 60 * 1000,
      );

      setProgress(0);
      isExecutingRef.current = true;
      const ret = await ffmpeg.exec(execArgs);
      isExecutingRef.current = false;
      execDone = true;
      clearTimeout(watchdogTimer);

      setProgress(100);

      let data: Uint8Array | string;
      try {
        data = await ffmpeg.readFile(outputName);
      } catch {
        throw new Error(`FFmpeg exec failed with code ${ret}`);
      }

      const url = URL.createObjectURL(
        new Blob([data as unknown as BlobPart], { type: "video/mp4" }),
      );
      setOutputUrl((prev) => {
        if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (e) {
      console.error(e);
      alert("Error processing video.");
    } finally {
      isExecutingRef.current = false;
      setProcessing(false);
      setProgress(0);
      outputDurationRef.current = 0;
      try {
        if (ffmpegRef.current) {
          const ffmpeg = ffmpegRef.current;
          await ffmpeg.deleteFile("input.mp4");
          await ffmpeg.deleteFile("output.mp4");
          for (let i = 0; i < masks.length; i++) {
            await ffmpeg.deleteFile(`mask_${i}.png`).catch(() => {});
          }
        }
      } catch {}
    }
  };

  return {
    loaded,
    processing,
    progress,
    outputUrl,
    setOutputUrl,
    handleProcess,
    selectedQuality,
  };
}
