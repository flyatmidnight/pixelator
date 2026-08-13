"use client";

import { useState, useRef, useEffect } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { Mask, Cut } from "@/app/page";
import { Trash2, Download, Play, Settings, Plus } from "lucide-react";

interface ProcessorProps {
  videoFile: File;
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  cuts?: Cut[];
  cutsEnabled?: boolean;
  isVideo?: boolean;
}

function MaskTimeInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const [localVal, setLocalVal] = useState(value.toString());

  useEffect(() => {
    setLocalVal(value.toString());
  }, [value]);

  const handleBlur = () => {
    const num = parseFloat(localVal);
    if (!isNaN(num)) onChange(num);
    else setLocalVal(value.toString());
  };

  return (
    <label className="flex flex-col text-gray-500">
      {label}
      <input
        type="text"
        value={localVal}
        onChange={(e) => setLocalVal(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleBlur();
        }}
        className="mt-1 rounded border border-gray-700 bg-[#1a1b1e] px-2 py-1.5 text-[13px] text-white transition-colors focus:border-blue-500 focus:outline-none"
      />
    </label>
  );
}

export default function Processor({
  videoFile,
  masks,
  setMasks,
  cuts = [],
  cutsEnabled = false,
  isVideo = true,
}: ProcessorProps) {
  const [loaded, setLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const ffmpegRef = useRef(new FFmpeg());
  // Holds total video duration (seconds) so the log handler can compute real progress %
  const videoDurationRef = useRef(0);

  const loadFFmpeg = async () => {
    // 1. Use the MT (Multi-Threaded) build locally hosted in public/ffmpeg.
    // This provides 2GB of dynamic memory, completely eliminating the 64MB Aborted() crashes.
    const baseURL = `${window.location.origin}/ffmpeg`;
    const ffmpeg = ffmpegRef.current;

    ffmpeg.on("progress", ({ progress }) => {
      setProgress(progress * 100);
    });

    ffmpeg.on("log", ({ message }) => {
      if (
        message.toLowerCase().includes("error") ||
        message.includes("Aborted")
      ) {
        console.error("FFmpeg error:", message);
      }
      // Parse time= from encoding stats for manual progress fallback
      const timeMatch = message.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (timeMatch && videoDurationRef.current > 0) {
        const h = parseInt(timeMatch[1]);
        const m = parseInt(timeMatch[2]);
        const s = parseFloat(timeMatch[3]);
        const currentSec = h * 3600 + m * 60 + s;
        const pct = Math.min(99, (currentSec / videoDurationRef.current) * 100);
        setProgress(pct);
      }
    });

    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(
        `${baseURL}/ffmpeg-core.wasm`,
        "application/wasm",
      ),
      workerURL: await toBlobURL(
        `${baseURL}/ffmpeg-core.worker.js`,
        "text/javascript",
      ),
    });
    setLoaded(true);
  };

  useEffect(() => {
    loadFFmpeg();
  }, []);

  // Warn user before closing/refreshing tab while processing
  useEffect(() => {
    if (!processing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [processing]);

  const handleAddMask = () => {
    const newMask: Mask = {
      id: Math.random().toString(36).substring(7),
      x: 50,
      y: 50,
      width: 150,
      height: 150,
      startTime: 0,
      endTime: 5,
    };
    setMasks([...masks, newMask]);
  };

  const handleProcess = async () => {
    if (masks.length === 0 && (!cutsEnabled || cuts.length === 0)) {
      alert("Please add at least one mask or cut.");
      return;
    }
    setProcessing(true);
    setProgress(0);
    setOutputUrl(null);

    // Probe video duration so the log-based progress parser can compute real %
    await new Promise<void>((resolve) => {
      const tmpVideo = document.createElement("video");
      tmpVideo.src = URL.createObjectURL(videoFile);
      tmpVideo.onloadedmetadata = () => {
        videoDurationRef.current = tmpVideo.duration;
        URL.revokeObjectURL(tmpVideo.src);
        resolve();
      };
      tmpVideo.onerror = () => resolve(); // continue even if probe fails
    });

    if (!isVideo) {
      try {
        // Instant Canvas processing for images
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
          const sx = Math.max(1, Math.round(m.width / 10));
          const sy = Math.max(1, Math.round(m.height / 10));

          const offscreen = document.createElement("canvas");
          offscreen.width = sx;
          offscreen.height = sy;
          const offCtx = offscreen.getContext("2d");
          if (!offCtx) return;

          offCtx.drawImage(img, m.x, m.y, m.width, m.height, 0, 0, sx, sy);
          ctx.drawImage(offscreen, 0, 0, sx, sy, m.x, m.y, m.width, m.height);
        });

        const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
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

      // Write file once
      await ffmpeg.writeFile(inputName, await fetchFile(videoFile));

      // 2. Build the filter_complex.
      // If cuts are enabled, we first compute the "keep" segments (the inverse of cuts),
      // then use FFmpeg's trim+setpts+concat to stitch only the kept segments together,
      // and THEN apply the pixelation overlay on top of that.

      // --- Fast Probe for Duration and Audio Stream ---
      // This ensures we have the true duration and audio status even if the browser
      // couldn't natively load the video (e.g. H.265/HEVC).
      let hasAudio = false;
      let probedDuration = videoDurationRef.current;

      const probeLog = ({ message }: { message: string }) => {
        if (message.includes("Duration: ")) {
          const match = message.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
          if (match) {
            const hrs = parseInt(match[1], 10);
            const mins = parseInt(match[2], 10);
            const secs = parseFloat(match[3]);
            probedDuration = hrs * 3600 + mins * 60 + secs;
          }
        }
        if (message.includes("Stream #") && message.includes("Audio:")) {
          hasAudio = true;
        }
      };

      ffmpeg.on("log", probeLog);
      try {
        await ffmpeg.exec(["-i", inputName]);
      } catch {
        // exec without an output file always throws an error, which is expected
      }
      ffmpeg.off("log", probeLog);

      if (probedDuration > 0) {
        videoDurationRef.current = probedDuration;
      }

      // --- Compute keep segments ---
      let keepSegments: { start: number; end: number }[] = [];
      if (cutsEnabled && cuts.length > 0) {
        // Sort cuts by startTime
        const sortedCuts = [...cuts].sort((a, b) => a.startTime - b.startTime);
        let cursor = 0;
        for (const cut of sortedCuts) {
          if (cut.startTime > cursor + 0.001) {
            keepSegments.push({ start: cursor, end: cut.startTime });
          }
          cursor = Math.max(cursor, cut.endTime);
        }
        const videoDur = videoDurationRef.current;
        if (videoDur > 0 && cursor < videoDur - 0.001) {
          keepSegments.push({ start: cursor, end: videoDur });
        }
      } else {
        // No cuts: keep the whole video
        keepSegments = [{ start: 0, end: videoDurationRef.current || 1e9 }];
      }

      const filterParts: string[] = [];
      let chainInput = "0:v";

      if (keepSegments.length > 1) {
        // --- Trim + concat approach ---
        // For each keep segment, produce a trimmed+reset-pts video stream,
        // then concat them all, then apply pixelation masks on top.
        const segmentLabels: string[] = [];
        keepSegments.forEach((seg, i) => {
          const label = `seg${i}`;
          filterParts.push(
            `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[${label}]`,
          );
          segmentLabels.push(`[${label}]`);
        });
        // Concat all segments
        filterParts.push(
          `${segmentLabels.join("")}concat=n=${keepSegments.length}:v=1:a=0[concatv]`,
        );
        chainInput = "concatv";
      } else if (keepSegments.length === 1 && cutsEnabled && cuts.length > 0) {
        // Cuts are enabled: always trim to the single keep segment.
        // We do NOT rely on videoDurationRef.current here — if the duration probe
        // failed (returned 0), the old condition `end < videoDur - 0.001` would
        // incorrectly skip the trim and output the full uncut video.
        const seg = keepSegments[0];
        filterParts.push(
          `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[trimv]`,
        );
        chainInput = "trimv";
      }
      // else: no cuts at all, chainInput stays as "0:v"

      // --- Pixelation overlay on top of (possibly trimmed) video ---
      // When cuts exist, the mask times need to be re-mapped to trimmed-video time.
      // We compute an offset: the mask startTime relative to the original video
      // is mapped to the same time minus how much was cut before it.
      const computeOffset = (originalTime: number): number => {
        if (!cutsEnabled || cuts.length === 0) return 0;
        const sortedCuts = [...cuts].sort((a, b) => a.startTime - b.startTime);
        let cutSoFar = 0;
        for (const cut of sortedCuts) {
          if (cut.endTime <= originalTime) {
            cutSoFar += cut.endTime - cut.startTime;
          } else if (cut.startTime < originalTime) {
            // Partially overlapping — mask is inside a cut, treat as edge
            cutSoFar += originalTime - cut.startTime;
          }
        }
        return cutSoFar;
      };

      masks.forEach((m, idx) => {
        const isLast = idx === masks.length - 1;
        const chainOut = isLast ? "outv_pre" : `ov${idx}`;

        const w = Math.max(1, Math.round(m.width));
        const h = Math.max(1, Math.round(m.height));
        const x = Math.round(m.x);
        const y = Math.round(m.y);
        const sw = Math.max(1, Math.round(w / 10));
        const sh = Math.max(1, Math.round(h / 10));

        const sA = `sa${idx}`;
        const sB = `sb${idx}`;
        const crop = `cr${idx}`;
        const down = `dn${idx}`;
        const up = `up${idx}`;

        filterParts.push(`[${chainInput}]split[${sA}][${sB}]`);
        filterParts.push(`[${sA}]crop=${w}:${h}:${x}:${y}[${crop}]`);
        filterParts.push(`[${crop}]scale=${sw}:${sh}[${down}]`);
        filterParts.push(`[${down}]scale=${w}:${h}:flags=neighbor[${up}]`);

        // Dynamically move off-screen when not active.
        // Re-map mask times relative to trimmed video timeline.
        const remappedStart = m.startTime - computeOffset(m.startTime);
        const remappedEnd = m.endTime - computeOffset(m.endTime);
        const xExpr = `if(between(t,${remappedStart},${remappedEnd}),${x},-9999)`;
        const yExpr = `if(between(t,${remappedStart},${remappedEnd}),${y},-9999)`;

        filterParts.push(
          `[${sB}][${up}]overlay=x='${xExpr}':y='${yExpr}'[${chainOut}]`,
        );

        chainInput = chainOut;
      });

      // Ensure final output dimensions are even numbers (required by libx264 yuv420p)
      if (masks.length > 0) {
        filterParts.push(`[outv_pre]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]`);
      } else {
        // No masks but may have a trimmed/concat chain — still need [outv]
        filterParts.push(
          `[${chainInput}]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]`,
        );
      }

      // --- Audio trimming (mirrors video trim so output duration matches) ---
      // Without this, `0:a?` would map the full-length original audio, making
      // the output appear to be the original duration even after video cuts.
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
          // Multiple segments: atrim each then aconcat
          const audioLabels: string[] = [];
          keepSegments.forEach((seg, i) => {
            const label = `aud${i}`;
            filterParts.push(
              `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[${label}]`,
            );
            audioLabels.push(`[${label}]`);
          });
          filterParts.push(
            `${audioLabels.join("")}concat=n=${keepSegments.length}:v=0:a=1[outa]`,
          );
        }
        audioMapArg = "[outa]";
      }

      // No-mask path: if there were no masks AND no cuts, use simple passthrough
      const hasCutProcessing = filterParts.length > 0;
      const filterStr = hasCutProcessing
        ? filterParts.join(";")
        : "[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]";

      console.log("FFmpeg filter_complex:", filterStr);

      const execArgs = [
        "-filter_threads",
        "1",
        "-filter_complex_threads",
        "1",
        "-i",
        inputName,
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

      const ret = await ffmpeg.exec(execArgs);

      // Ensure progress shows 100% when FFmpeg finishes
      setProgress(100);

      // Aborted() fires during WASM cleanup after the output is already written.
      // Attempt to read the output file regardless of exit code — only fail if it's missing.
      let data: Uint8Array | string;
      try {
        data = await ffmpeg.readFile(outputName);
      } catch {
        // File doesn't exist → real failure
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
      // Clean up files after processing to free memory
      try {
        const ffmpeg = ffmpegRef.current;
        await ffmpeg.deleteFile("input.mp4");
        await ffmpeg.deleteFile("output.mp4");
      } catch {
        /* ignore */
      }
    }
  };

  const removeMask = (id: string) => {
    setMasks(masks.filter((m) => m.id !== id));
  };

  const updateMaskTime = (
    id: string,
    field: "startTime" | "endTime",
    value: number,
  ) => {
    setMasks(masks.map((m) => (m.id === id ? { ...m, [field]: value } : m)));
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {!loaded && isVideo ? (
        <div className="animate-pulse p-4 text-center text-sm text-gray-400">
          Loading FFmpeg core...
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto">
            <div className="mb-2 flex justify-end">
              <button
                onClick={handleAddMask}
                className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-[#25262b] px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Mask Manually
              </button>
            </div>
            {masks.length === 0 ? (
              <p className="p-4 text-center text-sm text-gray-500">
                No masks added yet. Pause the video and draw on it to create
                masks.
              </p>
            ) : (
              masks.map((mask, index) => (
                <div
                  key={mask.id}
                  className="rounded-lg border border-gray-800 bg-[#25262b] p-3 shadow-sm"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-300">
                      Mask {index + 1}
                    </span>
                    <button
                      onClick={() => removeMask(mask.id)}
                      className="text-gray-500 transition-colors hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {isVideo && (
                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-400">
                      <MaskTimeInput
                        label="Start Time (s)"
                        value={mask.startTime}
                        onChange={(v) =>
                          updateMaskTime(mask.id, "startTime", v)
                        }
                      />
                      <MaskTimeInput
                        label="End Time (s)"
                        value={mask.endTime}
                        onChange={(v) => updateMaskTime(mask.id, "endTime", v)}
                      />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="mt-auto space-y-3 border-t border-gray-700 pt-4">
            {processing && (
              <div className="flex items-start gap-2 rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-300">
                <span className="mt-0.5 shrink-0">⚠️</span>
                <span>Do not refresh or close this tab while processing.</span>
              </div>
            )}
            <button
              onClick={handleProcess}
              disabled={
                processing ||
                (masks.length === 0 && (!cutsEnabled || cuts.length === 0))
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing ? (
                <>
                  <Settings className="h-5 w-5 animate-spin" />
                  Processing... {Math.round(progress)}%
                </>
              ) : (
                <>
                  <Play className="h-5 w-5" />
                  {isVideo ? "Process Video" : "Process Image"}
                </>
              )}
            </button>

            {outputUrl && (
              <a
                href={outputUrl}
                download={
                  isVideo ? "pixelated_video.mp4" : "pixelated_image.jpg"
                }
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 py-2.5 font-medium text-white transition-colors hover:bg-green-500"
              >
                <Download className="h-5 w-5" />
                Download Result
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
