import { FFmpeg } from "@ffmpeg/ffmpeg";
import type { Cut, CropBox, Mask } from "@/utils/types";
import {
  computeCutOffset,
  calculateEvenBounds,
  calculatePixelateScale,
  calculateMaskRadius,
} from "@/utils/processor";

interface KeepSegmentsResult {
  keepSegments: { start: number; end: number }[];
  outputDuration: number;
}

export function buildKeepSegments(
  cuts: Cut[],
  cutsEnabled: boolean,
  videoDuration: number,
): KeepSegmentsResult {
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
    if (videoDuration > 0 && cursor < videoDuration - 0.05) {
      keepSegments.push({ start: cursor, end: videoDuration });
    }
  } else {
    keepSegments = [{ start: 0, end: videoDuration || 1e9 }];
  }

  const cutDur = keepSegments.reduce(
    (s, seg) => s + Math.max(0, seg.end - seg.start),
    0,
  );
  const outputDuration =
    cutsEnabled && cuts.length > 0 && cutDur > 0 && cutDur < 1e8
      ? cutDur
      : videoDuration;

  return { keepSegments, outputDuration };
}

interface BuildFilterGraphParams {
  ffmpeg: FFmpeg;
  masks: Mask[];
  cuts: Cut[];
  cutsEnabled: boolean;
  cropBox: CropBox | null;
  videoWidth: number;
  videoHeight: number;
  keepSegments: { start: number; end: number }[];
  hasAudio: boolean;
}

interface FilterGraphResult {
  filterComplex: string;
  extraInputs: string[];
  audioMapArg: string | null;
}

export async function buildFilterGraph({
  ffmpeg,
  masks,
  cuts,
  cutsEnabled,
  cropBox,
  videoWidth,
  videoHeight,
  keepSegments,
  hasAudio,
}: BuildFilterGraphParams): Promise<FilterGraphResult> {
  const filterParts: string[] = [];
  let chainInput = "0:v";

  // Select keep segments for cuts
  if (keepSegments.length > 1) {
    const vLabels: string[] = [];
    keepSegments.forEach((seg, i) => {
      const lbl = `vcut${i}`;
      filterParts.push(
        `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[${lbl}]`,
      );
      vLabels.push(`[${lbl}]`);
    });
    filterParts.push(
      `${vLabels.join("")}concat=n=${keepSegments.length}:v=1:a=0[cutv]`,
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
    const { x, y, w, h } = calculateEvenBounds(
      m.x,
      m.y,
      m.width,
      m.height,
      videoWidth,
      videoHeight,
    );
    if (w < 2 || h < 2) continue;

    const chainOut = `ov${idx}`;
    const { sw, sh } = calculatePixelateScale(w, h, m.pixelSize);
    const radius = calculateMaskRadius(w, h, m.radius);
    const hasRoundness = radius > 0;
    const isColor = m.type === "color";
    const isBlur = m.type === "blur";
    const activeCuts = cutsEnabled ? cuts : [];
    const remappedStart =
      m.startTime - computeCutOffset(m.startTime, activeCuts);
    const remappedEnd = m.endTime - computeCutOffset(m.endTime, activeCuts);

    if (isBlur && !hasRoundness) {
      const blurR = Math.max(
        2,
        Math.min(
          Math.round(m.blurRadius ?? 20),
          Math.floor(Math.min(w, h) / 2),
        ),
      );
      const sA = `sa${idx}`;
      const sB = `sb${idx}`;
      const crop = `cr${idx}`;
      const blurred = `bl${idx}`;
      filterParts.push(`[${chainInput}]split[${sA}][${sB}]`);
      filterParts.push(`[${sA}]crop=${w}:${h}:${x}:${y}[${crop}]`);
      filterParts.push(
        `[${crop}]boxblur=luma_radius=${blurR}:luma_power=2:chroma_radius=${blurR}:chroma_power=2[${blurred}]`,
      );
      filterParts.push(
        `[${sB}][${blurred}]overlay=x=${x}:y=${y}:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
      );
      chainInput = chainOut;
      continue;
    }

    if (isBlur && hasRoundness) {
      const blurR = Math.max(
        2,
        Math.min(
          Math.round(m.blurRadius ?? 20),
          Math.floor(Math.min(w, h) / 2),
        ),
      );
      tmpCanvas.width = w;
      tmpCanvas.height = h;
      tmpCtx.clearRect(0, 0, w, h);
      tmpCtx.fillStyle = "black";
      tmpCtx.fillRect(0, 0, w, h);
      tmpCtx.fillStyle = "white";
      tmpCtx.beginPath();
      tmpCtx.roundRect(0, 0, w, h, radius);
      tmpCtx.fill();
      const blurMaskBlob = await new Promise<Blob>((resolve) =>
        tmpCanvas.toBlob((b) => resolve(b!), "image/png"),
      );
      const blurMaskBuf = await blurMaskBlob.arrayBuffer();
      const blurMaskFile = `mask_${idx}.png`;
      await ffmpeg.writeFile(blurMaskFile, new Uint8Array(blurMaskBuf));
      extraInputs.push("-loop", "1", "-i", blurMaskFile);
      const inputId = inputIndexCounter++;
      const sA = `sa${idx}`;
      const sB = `sb${idx}`;
      const crop = `cr${idx}`;
      const blurred = `bl${idx}`;
      filterParts.push(`[${chainInput}]split[${sA}][${sB}]`);
      filterParts.push(`[${sA}]crop=${w}:${h}:${x}:${y}[${crop}]`);
      filterParts.push(
        `[${crop}]boxblur=luma_radius=${blurR}:luma_power=2:chroma_radius=${blurR}:chroma_power=2[${blurred}]`,
      );
      filterParts.push(`[${blurred}]format=rgba[blurred_rgba${idx}]`);
      filterParts.push(
        `[blurred_rgba${idx}][${inputId}:v]alphamerge[masked_patch${idx}]`,
      );
      filterParts.push(
        `[${sB}][masked_patch${idx}]overlay=x=${x}:y=${y}:shortest=1:enable='between(t,${remappedStart},${remappedEnd})'[${chainOut}]`,
      );
      chainInput = chainOut;
      continue;
    }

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
    const {
      x: cx,
      y: cy,
      w: cw,
      h: ch,
    } = calculateEvenBounds(
      cropBox.x,
      cropBox.y,
      cropBox.width,
      cropBox.height,
      videoWidth,
      videoHeight,
    );

    if (cw >= 2 && ch >= 2) {
      const isActualCrop =
        cx > 2 ||
        cy > 2 ||
        (videoWidth > 0 && Math.abs(cw - videoWidth) > 2) ||
        (videoHeight > 0 && Math.abs(ch - videoHeight) > 2);

      if (isActualCrop) {
        filterParts.push(
          `[${chainInput}]crop=${cw}:${ch}:${cx}:${cy}[cropout]`,
        );
        chainInput = "cropout";
      }
    }
  }

  filterParts.push(`[${chainInput}]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]`);

  let audioMapArg: string | null =
    hasAudio || !cutsEnabled || cuts.length === 0 ? "0:a?" : null;
  if (hasAudio && cutsEnabled && cuts.length > 0 && keepSegments.length > 0) {
    if (keepSegments.length === 1) {
      const seg = keepSegments[0];
      filterParts.push(
        `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[outa]`,
      );
    } else {
      const aLabels: string[] = [];
      keepSegments.forEach((seg, i) => {
        const lbl = `acut${i}`;
        filterParts.push(
          `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[${lbl}]`,
        );
        aLabels.push(`[${lbl}]`);
      });
      filterParts.push(
        `${aLabels.join("")}concat=n=${keepSegments.length}:v=0:a=1[outa]`,
      );
    }
    audioMapArg = "[outa]";
  }

  const hasCutProcessing = filterParts.length > 0;
  const filterComplex = hasCutProcessing
    ? filterParts.join(";")
    : "[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2[outv]";

  return { filterComplex, extraInputs, audioMapArg };
}

interface BuildEncodingArgsParams {
  inputName: string;
  outputName: string;
  extraInputs: string[];
  filterComplex: string;
  audioMapArg: string | null;
  isStandard: boolean;
  targetFps?: number;
  standardFps?: number;
  audioBitrateKbps?: number;
}

/**
 * Dynamically computes optimal thread allocation for WebAssembly encoding
 * based on client CPU cores to maximize throughput while avoiding thermal runaway.
 * - <= 2 cores: 1 thread
 * - <= 6 cores: 2 threads
 * - > 6 cores (e.g. 12-thread CPUs): 3 threads (leaves 9 cores free)
 */
export function getOptimalThreads(): number {
  const cores =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  return cores <= 2 ? 1 : cores <= 6 ? 2 : 3;
}

/**
 * Normalizes video frame rate:
 * - Preserves native frame rates between 1 and 60 fps (e.g. 24, 25, 30, 48, 50, 60).
 * - Caps high-fps video (> 60 and <= 120) smoothly at 60 fps.
 * - Defaults to 30 fps if null, undefined, <= 0, or corrupted container timescale (> 120).
 */
export function normalizeFps(rawFps?: number | null): number {
  if (
    typeof rawFps !== "number" ||
    isNaN(rawFps) ||
    rawFps <= 0 ||
    rawFps > 120
  )
    return 30;
  if (rawFps > 60) return 60;
  return Math.round(rawFps);
}

export function buildEncodingArgs({
  inputName,
  outputName,
  extraInputs,
  filterComplex,
  audioMapArg,
  isStandard,
  targetFps,
  standardFps,
  audioBitrateKbps,
}: BuildEncodingArgsParams): string[] {
  const threads = getOptimalThreads();
  const fps = normalizeFps(targetFps || standardFps);

  const execArgs: string[] = [
    "-threads",
    `${threads}`,
    "-filter_threads",
    "1",
    "-filter_complex_threads",
    "1",
    "-i",
    inputName,
    ...extraInputs,
    "-filter_complex",
    filterComplex,
    "-map",
    "[outv]",
  ];

  if (audioMapArg) {
    execArgs.push("-map", audioMapArg);
  }

  // CRF mode: 20 for original (lossless fidelity), 26 for standard web.
  const crf = isStandard ? "26" : "20";
  execArgs.push(
    "-c:v",
    "libx264",
    "-crf",
    crf,
    "-r",
    `${fps}`,
    "-preset",
    "ultrafast",
    "-tune",
    "fastdecode",
    "-pix_fmt",
    "yuv420p",
  );

  if (audioMapArg) {
    const aBitrate =
      audioBitrateKbps && audioBitrateKbps > 0
        ? `${Math.round(audioBitrateKbps)}k`
        : "192k";
    execArgs.push(
      ...(audioMapArg === "[outa]"
        ? ["-c:a", "aac", "-b:a", aBitrate]
        : ["-c:a", "copy"]),
    );
  }

  execArgs.push("-movflags", "+faststart", outputName);
  return execArgs;
}
