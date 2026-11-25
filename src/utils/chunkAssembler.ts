import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/libs";

export interface AssembleLosslessProxyParams {
  ffmpeg: FFmpeg;
  chunks: { index: number; blob: Blob }[];
  signal?: AbortSignal;
}

export interface StreamMetadata {
  detectedFps: number;
  hasAudio: boolean;
  audioBitrateKbps?: number;
  audioSampleRate?: number;
}

/**
 * Loads the FFmpeg WebAssembly core with retry resilience.
 */
export async function loadFFmpegWasm(
  ffmpeg: FFmpeg,
  signal?: AbortSignal,
): Promise<void> {
  if (ffmpeg.loaded) {
    return;
  }
  const baseURL = `${window.location.origin}/ffmpeg`;

  await retry(
    async () => {
      if (signal?.aborted || ffmpeg.loaded) return;
      await ffmpeg.load(
        {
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
        },
        { signal },
      );
    },
    {
      maxRetries: 3,
      baseDelayMs: 1000,
    },
  );
}

/**
 * Probes the input video container in FFmpeg virtual FS to extract fps and audio presence.
 */
export async function probeMediaStream(
  ffmpeg: FFmpeg,
  inputFileName: string,
  signal?: AbortSignal,
): Promise<StreamMetadata> {
  let detectedFps = 30;
  let hasAudio = false;
  let audioBitrateKbps: number | undefined;
  let audioSampleRate: number | undefined;

  const probeLog = ({ message }: { message: string }) => {
    if (message.includes("Stream #0:") && message.includes("Video:")) {
      const fpsMatch = message.match(/,\s*(\d+(?:\.\d+)?)\s*fps/);
      if (fpsMatch) {
        const fps = Math.round(parseFloat(fpsMatch[1]));
        if (fps > 0 && fps <= 120) {
          detectedFps = fps;
        }
      }
    }
    if (/Stream.*Audio:/i.test(message) || /Audio:\s/i.test(message)) {
      hasAudio = true;
      const bMatch = message.match(/Audio:.*?,.*?,\s*(\d+)\s*kb\/s/);
      if (bMatch) {
        audioBitrateKbps = parseInt(bMatch[1], 10);
      }
      const rMatch =
        message.match(/Audio:.*?,\s*(\d+)\s*Hz/i) ||
        message.match(/,\s*(\d+)\s*Hz/i);
      if (rMatch) {
        audioSampleRate = parseInt(rMatch[1], 10);
      }
    }
  };

  ffmpeg.on("log", probeLog);
  try {
    // 5-second timeout on metadata probe to protect against WASM stalls
    await ffmpeg.exec(["-i", inputFileName], 5000, { signal });
  } catch {
    /* probe log capture */
  }
  ffmpeg.off("log", probeLog);

  return { detectedFps, hasAudio, audioBitrateKbps, audioSampleRate };
}

/**
 * Assembles video chunk blobs into a single unified MP4 using FFmpeg's
 * lossless concat demuxer (`-c copy`) without re-encoding (<1 second).
 */
export async function assembleLosslessProxy({
  ffmpeg,
  chunks,
  signal,
}: AssembleLosslessProxyParams): Promise<Blob> {
  if (chunks.length === 0) {
    return new Blob([], { type: "video/mp4" });
  }

  // Single chunk doesn't require FFmpeg concat demuxer
  if (chunks.length === 1) {
    return chunks[0].blob;
  }

  let manifest = "";
  for (const c of chunks) {
    const fname = `concat_chunk_${c.index}.mp4`;
    await ffmpeg.writeFile(fname, await fetchFile(c.blob), { signal });
    manifest += `file '${fname}'\n`;
  }

  await ffmpeg.writeFile("concat.txt", manifest, { signal });

  try {
    await ffmpeg.deleteFile("output_h264.mp4");
  } catch {
    /* ignore */
  }

  await ffmpeg.exec(
    [
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      "concat.txt",
      "-c",
      "copy",
      "-movflags",
      "+faststart",
      "output_h264.mp4",
    ],
    undefined,
    { signal },
  );

  const finalData = await ffmpeg.readFile("output_h264.mp4");
  const finalBlob = new Blob(
    [(finalData as Uint8Array).buffer as ArrayBuffer],
    { type: "video/mp4" },
  );

  // Clean virtual FS
  try {
    await ffmpeg.deleteFile("output_h264.mp4");
  } catch {
    /* ignore */
  }
  try {
    await ffmpeg.deleteFile("concat.txt");
  } catch {
    /* ignore */
  }
  for (const c of chunks) {
    try {
      await ffmpeg.deleteFile(`concat_chunk_${c.index}.mp4`);
    } catch {
      /* ignore */
    }
  }

  return finalBlob;
}
