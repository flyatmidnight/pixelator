"use client";

import { useState, useRef, useEffect } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { Mask } from "@/app/page";
import { Trash2, Download, Play, Settings, Plus } from "lucide-react";

interface ProcessorProps {
  videoFile: File;
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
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
  isVideo = true,
}: ProcessorProps) {
  const [loaded, setLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const ffmpegRef = useRef(new FFmpeg());

  const loadFFmpeg = async () => {
    const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
    const ffmpeg = ffmpegRef.current;

    ffmpeg.on("progress", ({ progress }) => {
      setProgress(progress * 100);
    });

    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(
        `${baseURL}/ffmpeg-core.wasm`,
        "application/wasm",
      ),
    });
    setLoaded(true);
  };

  useEffect(() => {
    loadFFmpeg();
  }, []);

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
    if (masks.length === 0) {
      alert("Please add at least one mask.");
      return;
    }
    setProcessing(true);
    setProgress(0);
    setOutputUrl(null);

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

      // Cleanup previous files if they exist to prevent memory leaks and FS locked errors
      try {
        await ffmpeg.deleteFile(inputName);
      } catch {
        /* ignore */
      }
      try {
        await ffmpeg.deleteFile(outputName);
      } catch {
        /* ignore */
      }

      await ffmpeg.writeFile(inputName, await fetchFile(videoFile));

      // Construct FFmpeg complex filter string
      let filterStr = "";

      if (masks.length > 0) {
        let currentInput = "0:v";
        masks.forEach((m, idx) => {
          const nextOutput = idx === masks.length - 1 ? "outv" : `tmp${idx}`;

          // Ensure dimensions are integers
          const w = Math.round(m.width);
          const h = Math.round(m.height);
          const x = Math.round(m.x);
          const y = Math.round(m.y);

          // Scale down to create the blocks (1 block = 10px)
          const sw = Math.max(1, Math.round(w / 10));
          const sh = Math.max(1, Math.round(h / 10));

          filterStr +=
            `[${currentInput}]crop=${w}:${h}:${x}:${y}[crop${idx}];` +
            `[crop${idx}]scale=${sw}:${sh}[s_down${idx}];` +
            `[s_down${idx}]scale=${w}:${h}:flags=neighbor[pix${idx}];` +
            `[${currentInput}][pix${idx}]overlay=${x}:${y}:enable='between(t,${m.startTime},${m.endTime})'[${nextOutput}];`;

          currentInput = nextOutput;
        });
      }

      await ffmpeg.exec([
        "-y", // Automatically overwrite output files
        "-i",
        inputName,
        "-filter_complex",
        filterStr,
        "-map",
        "[outv]",
        "-map",
        "0:a?", // keep audio if exists
        "-c:v",
        "libx264",
        "-c:a",
        "copy",
        outputName,
      ]);

      const data = await ffmpeg.readFile(outputName);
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
            <button
              onClick={handleProcess}
              disabled={processing || masks.length === 0}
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
