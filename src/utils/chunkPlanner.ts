import { getOptimalThreads, normalizeFps } from "@/utils/ffmpegBuilder";

/**
 * Utility for planning and normalizing video chunks for multi-pass batch transcoding.
 */

const CHUNK_DURATION_SEC = 30;

interface VideoChunkPlan {
  index: number;
  startTime: number;
  duration: number;
  fileName: string;
}

/**
 * Computes chunk boundaries for a given video duration.
 */
export function planVideoChunks(totalDuration: number): VideoChunkPlan[] {
  const safeDuration = Math.max(0.1, totalDuration);
  const totalChunks = Math.max(1, Math.ceil(safeDuration / CHUNK_DURATION_SEC));
  const chunks: VideoChunkPlan[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const startTime = i * CHUNK_DURATION_SEC;
    const remainingTime = safeDuration - startTime;
    const chunkDur = Math.min(CHUNK_DURATION_SEC, Math.max(0.1, remainingTime));

    chunks.push({
      index: i,
      startTime: parseFloat(startTime.toFixed(3)),
      duration: parseFloat(chunkDur.toFixed(3)),
      fileName: `chunk_${i}.mp4`,
    });
  }

  return chunks;
}

/**
 * Generates normalized FFmpeg CLI arguments for a specific chunk.
 * Enforces uniform frame rate, pixel format, keyframe interval (GOP),
 * and audio sample rate to guarantee seamless lossless `-c copy` concatenation.
 */
export function buildChunkFFmpegArgs({
  chunk,
  hasAudio,
  targetFps = 30,
  audioBitrateKbps,
  audioSampleRate,
  inputPath = "input_raw",
}: {
  chunk: VideoChunkPlan;
  hasAudio: boolean;
  targetFps?: number;
  audioBitrateKbps?: number;
  audioSampleRate?: number;
  inputPath?: string;
}): string[] {
  const fps = normalizeFps(targetFps);
  const threads = getOptimalThreads();

  return [
    "-ss",
    `${chunk.startTime}`,
    "-t",
    `${chunk.duration}`,
    "-i",
    inputPath,
    "-threads",
    `${threads}`,
    "-r",
    `${fps}`,
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-tune",
    "fastdecode",
    "-crf",
    "26",
    "-pix_fmt",
    "yuv420p",
    "-g",
    "12",
    "-vf",
    "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    ...(hasAudio
      ? [
          "-c:a",
          "aac",
          ...(audioBitrateKbps && audioBitrateKbps > 0
            ? ["-b:a", `${Math.round(audioBitrateKbps)}k`]
            : []),
          ...(audioSampleRate && audioSampleRate > 0
            ? ["-ar", `${audioSampleRate}`]
            : []),
          "-ac",
          "2",
        ]
      : ["-an"]),
    "-movflags",
    "+faststart",
    chunk.fileName,
  ];
}

/**
 * Computes chunk completion fraction (0.0 to 1.0) with jitter and spike protection.
 */
export function computeChunkProgressFraction({
  timeSec,
  p,
  chunkStartTime,
  chunkDuration,
  durationLimit,
  elapsedWallSec,
}: {
  timeSec: number;
  p: number;
  chunkStartTime: number;
  chunkDuration: number;
  durationLimit: number;
  elapsedWallSec: number;
}): number {
  // Discard FFmpeg AV_NOPTS_VALUE (int64_max = 9223372036854.8s) emitted during input seek
  if (timeSec > durationLimit + 5) {
    return 0;
  }

  // Discard premature completion spikes in first 2 seconds of long chunks
  const chunkEndSec = chunkStartTime + chunkDuration;
  if (
    chunkDuration > 10 &&
    elapsedWallSec < 2.0 &&
    (p >= 0.95 || timeSec >= chunkEndSec * 0.95)
  ) {
    return 0;
  }

  // Handle both absolute stream PTS (e.g. 30s-60s) and relative chunk time (0s-30s)
  const elapsedInChunk =
    timeSec >= chunkStartTime
      ? Math.max(0, timeSec - chunkStartTime)
      : timeSec > 0
        ? timeSec
        : 0;

  return elapsedInChunk > 0
    ? Math.min(1, elapsedInChunk / chunkDuration)
    : p > 0 && p <= 1
      ? p
      : 0;
}
