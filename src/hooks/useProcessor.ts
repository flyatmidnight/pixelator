import { useState, useRef, useEffect } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { Mask, Cut, CropBox } from "@/types";
import { retry } from "@/utils/async";

interface UseProcessorProps {
  videoFile: File | null;
  masks: Mask[];
  cuts?: Cut[];
  cutsEnabled?: boolean;
  cropBox?: CropBox | null;
  isVideo?: boolean;
}

export function useProcessor({
  videoFile,
  masks,
  cuts = [],
  cutsEnabled = false,
  cropBox = null,
  isVideo = true,
}: UseProcessorProps) {
  const [loaded, setLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const ffmpegRef = useRef(new FFmpeg());
  const videoDurationRef = useRef(0);
  const videoWidthRef = useRef(0);
  const videoHeightRef = useRef(0);

  const loadFFmpeg = async () => {
    const baseURL = `${window.location.origin}/ffmpeg`;
    const ffmpeg = ffmpegRef.current;

    ffmpeg.on("progress", ({ progress }) => {
      setProgress(progress * 100);
    });

    ffmpeg.on("log", ({ message }) => {
      // Only match frame progress lines: "frame= 123 ... time=HH:MM:SS.ms ..."
      // The broad /\d+:\d+:\d+/ regex also matched "Duration: 00:00:10.21" at startup,
      // briefly setting progress to 99% before encoding even started.
      const timeMatch = message.match(/\btime=(\d+):(\d+):(\d+\.\d+)/);
      if (timeMatch && videoDurationRef.current > 0) {
        const h = parseInt(timeMatch[1]);
        const m = parseInt(timeMatch[2]);
        const s = parseFloat(timeMatch[3]);
        const currentSec = h * 3600 + m * 60 + s;
        const pct = Math.min(99, (currentSec / videoDurationRef.current) * 100);
        setProgress(pct);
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
  };

  useEffect(() => {
    loadFFmpeg();
  }, []);

  useEffect(() => {
    if (!processing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [processing]);

  const handleProcess = async () => {
    if (!videoFile) return;
    if (masks.length === 0 && (!cutsEnabled || cuts.length === 0) && !cropBox) {
      alert("Please add at least one mask, cut, or crop.");
      return;
    }
    setProcessing(true);
    setProgress(0);
    setOutputUrl(null);

    await new Promise<void>((resolve) => {
      const tmpVideo = document.createElement("video");
      tmpVideo.src = URL.createObjectURL(videoFile);
      tmpVideo.onloadedmetadata = () => {
        videoDurationRef.current = tmpVideo.duration;
        videoWidthRef.current = tmpVideo.videoWidth;
        videoHeightRef.current = tmpVideo.videoHeight;
        URL.revokeObjectURL(tmpVideo.src);
        resolve();
      };
      tmpVideo.onerror = () => resolve();
    });

    if (!isVideo) {
      try {
        const img = new Image();
        img.src = URL.createObjectURL(videoFile);
        await new Promise((resolve) => (img.onload = resolve));

        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("No 2d context");

        ctx.drawImage(img, 0, 0);
        ctx.imageSmoothingEnabled = false;

        masks.forEach((m) => {
          ctx.save();
          if (m.type === "color") {
            ctx.fillStyle = m.color || "#ffffff";
            if (m.radius && m.radius > 0) {
              ctx.beginPath();
              const r = (m.radius / 100) * (Math.min(m.width, m.height) / 2);
              ctx.roundRect(m.x, m.y, m.width, m.height, r);
              ctx.fill();
            } else {
              ctx.fillRect(m.x, m.y, m.width, m.height);
            }
          } else {
            const pSize = m.pixelSize || 10;
            const sx = Math.max(1, Math.round(m.width / pSize));
            const sy = Math.max(1, Math.round(m.height / pSize));

            const offscreen = document.createElement("canvas");
            offscreen.width = sx;
            offscreen.height = sy;
            const offCtx = offscreen.getContext("2d");
            if (!offCtx) {
              ctx.restore();
              return;
            }

            offCtx.drawImage(img, m.x, m.y, m.width, m.height, 0, 0, sx, sy);

            if (m.radius && m.radius > 0) {
              ctx.beginPath();
              const r = (m.radius / 100) * (Math.min(m.width, m.height) / 2);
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
        setProcessing(false);
      }
      return;
    }

    try {
      const ffmpeg = ffmpegRef.current;
      const inputName = "input.mp4";
      const outputName = "output.mp4";

      await ffmpeg.writeFile(inputName, await fetchFile(videoFile));

      // Detect audio tracks and get precise duration using the browser's
      // native media APIs. We MUST NOT use `ffmpeg.exec(["-i", ...])` for
      // probing because FFmpeg-WASM treats a non-zero exit code as abort(),
      // which permanently crashes the WASM worker before the encode even starts.
      let hasAudio = false;
      const probeVideo = document.createElement("video");
      probeVideo.src = URL.createObjectURL(videoFile);
      await new Promise<void>((resolve) => {
        probeVideo.onloadedmetadata = () => {
          if (videoDurationRef.current <= 0) {
            videoDurationRef.current = probeVideo.duration;
          }
          // AudioTrack list is supported in most modern browsers
          const audioTracks = (
            probeVideo as HTMLVideoElement & {
              audioTracks?: { length: number };
            }
          ).audioTracks;
          if (audioTracks && audioTracks.length > 0) {
            hasAudio = true;
          }
          resolve();
        };
        probeVideo.onerror = () => resolve();
      });
      URL.revokeObjectURL(probeVideo.src);

      // Fallback: try decoding a tiny slice via WebAudio to check for audio
      if (!hasAudio) {
        try {
          const ac = new AudioContext();
          const arrayBuffer = await videoFile.arrayBuffer();
          await ac.decodeAudioData(
            arrayBuffer.slice(0, Math.min(arrayBuffer.byteLength, 512 * 1024)),
          );
          hasAudio = true;
          await ac.close();
        } catch {
          hasAudio = false;
        }
      }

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

      const filterParts: string[] = [];
      let chainInput = "0:v";

      // Use select+setpts instead of trim+concat for multi-segment cuts.
      // The concat filter uses pthread semaphores/mutexes internally to signal segment
      // transitions. In this FFmpeg WASM build (-sUSE_PTHREADS), those inter-thread
      // signals deadlock in the browser's SharedArrayBuffer threading model after the
      // first frame is encoded. The select filter is a single-input filter with zero
      // inter-thread synchronization: it picks frames by time expression and
      // N/FRAME_RATE/TB assigns continuous output timestamps.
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

      const computeOffset = (originalTime: number): number => {
        if (!cutsEnabled || cuts.length === 0) return 0;
        const sortedCuts = [...cuts].sort((a, b) => a.startTime - b.startTime);
        let cutSoFar = 0;
        for (const cut of sortedCuts) {
          if (cut.endTime <= originalTime) {
            cutSoFar += cut.endTime - cut.startTime;
          } else if (cut.startTime < originalTime) {
            cutSoFar += originalTime - cut.startTime;
          }
        }
        return cutSoFar;
      };

      const extraInputs: string[] = [];
      // Mask image inputs start after input 0 (single video input — select replaces concat)
      let inputIndexCounter = 1;
      const tmpCanvas = document.createElement("canvas");
      const tmpCtx = tmpCanvas.getContext("2d", { willReadFrequently: true })!;

      for (let idx = 0; idx < masks.length; idx++) {
        const m = masks[idx];
        let mx = m.x;
        let my = m.y;
        let mw = m.width;
        let mh = m.height;

        const vw = videoWidthRef.current;
        const vh = videoHeightRef.current;

        if (vw > 0 && vh > 0) {
          if (mx < 0) {
            mw += mx;
            mx = 0;
          }
          if (my < 0) {
            mh += my;
            my = 0;
          }
          if (mx + mw > vw) {
            mw = vw - mx;
          }
          if (my + mh > vh) {
            mh = vh - my;
          }
        }

        if (mw < 2 || mh < 2) continue;

        const chainOut = `ov${idx}`;
        let w = Math.max(2, Math.round(mw / 2) * 2);
        let h = Math.max(2, Math.round(mh / 2) * 2);
        let x = Math.max(0, Math.round(mx / 2) * 2);
        let y = Math.max(0, Math.round(my / 2) * 2);

        if (vw > 0 && vh > 0) {
          if (x + w > vw) {
            w = Math.max(2, Math.floor((vw - x) / 2) * 2);
            if (x + w > vw) x = Math.max(0, Math.floor((vw - w) / 2) * 2);
          }
          if (y + h > vh) {
            h = Math.max(2, Math.floor((vh - y) / 2) * 2);
            if (y + h > vh) y = Math.max(0, Math.floor((vh - h) / 2) * 2);
          }
        }

        const pSize = m.pixelSize || 10;
        const sw = Math.max(2, Math.round(w / pSize / 2) * 2);
        const sh = Math.max(2, Math.round(h / pSize / 2) * 2);

        const radius = m.radius ? (m.radius / 100) * (Math.min(w, h) / 2) : 0;
        const hasRoundness = radius > 0;
        const isColor = m.type === "color";
        const remappedStart = m.startTime - computeOffset(m.startTime);
        const remappedEnd = m.endTime - computeOffset(m.endTime);

        // ── Color mask (no roundness): use drawbox — single-input, no overlay/PNG needed.
        // This avoids the FFmpeg WASM deadlock where a looping PNG overlay combined with
        // concat (multi-segment cuts) hangs indefinitely in single-threaded mode.
        if (isColor && !hasRoundness) {
          const ffmpegColor = (m.color || "#ffffff").replace("#", "0x");
          filterParts.push(
            `[${chainInput}]drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${ffmpegColor}@1.0:t=fill:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
          );
          chainInput = chainOut;
          continue;
        }

        // ── Color mask with roundness OR pixelate mask with roundness: use PNG alpha overlay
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

      let audioMapArg: string | null = hasAudio ? "0:a?" : null;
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
          // Use aselect+asetpts instead of atrim+aconcat — same reason as video:
          // aconcat uses pthread synchronization that deadlocks in FFmpeg WASM.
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
      execArgs.push(
        "-c:v",
        "libx264",
        "-crf",
        "18",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
      );
      if (audioMapArg) {
        execArgs.push(
          ...(audioMapArg === "[outa]"
            ? ["-c:a", "aac", "-b:a", "128k"]
            : ["-c:a", "copy"]),
        );
      }
      execArgs.push(outputName);

      // Watchdog: WASM H.264 encoding runs at ~0.2x speed.
      // A 10-minute video would take ~50 minutes — set timeout generously.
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

      const ret = await ffmpeg.exec(execArgs);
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
      setOutputUrl(url);
    } catch (e) {
      console.error(e);
      alert("Error processing video.");
    } finally {
      setProcessing(false);
      try {
        const ffmpeg = ffmpegRef.current;
        await ffmpeg.deleteFile("input.mp4");
        await ffmpeg.deleteFile("output.mp4");
        for (let i = 0; i < masks.length; i++) {
          await ffmpeg.deleteFile(`mask_${i}.png`).catch(() => {});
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
  };
}
