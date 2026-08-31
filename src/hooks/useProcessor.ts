import { useState, useRef, useEffect } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { Mask, Cut, CropBox } from "@/app/page";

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

  const loadFFmpeg = async () => {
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
      } catch {}
      ffmpeg.off("log", probeLog);

      if (probedDuration > 0) {
        videoDurationRef.current = probedDuration;
      }

      let keepSegments: { start: number; end: number }[] = [];
      if (cutsEnabled && cuts.length > 0) {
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
        keepSegments = [{ start: 0, end: videoDurationRef.current || 1e9 }];
      }

      const filterParts: string[] = [];
      let chainInput = "0:v";

      if (keepSegments.length > 1) {
        const segmentLabels: string[] = [];
        keepSegments.forEach((seg, i) => {
          const label = `seg${i}`;
          filterParts.push(
            `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[${label}]`,
          );
          segmentLabels.push(`[${label}]`);
        });
        filterParts.push(
          `${segmentLabels.join("")}concat=n=${keepSegments.length}:v=1:a=0[concatv]`,
        );
        chainInput = "concatv";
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

      masks.forEach((m, idx) => {
        const chainOut = `ov${idx}`;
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

        const remappedStart = m.startTime - computeOffset(m.startTime);
        const remappedEnd = m.endTime - computeOffset(m.endTime);
        const xExpr = `if(between(t,${remappedStart},${remappedEnd}),${x},-9999)`;
        const yExpr = `if(between(t,${remappedStart},${remappedEnd}),${y},-9999)`;

        filterParts.push(
          `[${sB}][${up}]overlay=x='${xExpr}':y='${yExpr}'[${chainOut}]`,
        );

        chainInput = chainOut;
      });

      if (cropBox) {
        const cx = Math.round(cropBox.x);
        const cy = Math.round(cropBox.y);
        const cw = Math.max(2, Math.round(cropBox.width));
        const ch = Math.max(2, Math.round(cropBox.height));
        filterParts.push(
          `[${chainInput}]crop=${cw}:${ch}:${cx}:${cy}[cropout]`,
        );
        chainInput = "cropout";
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
