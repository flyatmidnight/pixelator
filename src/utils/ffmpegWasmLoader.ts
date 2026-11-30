import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";
import { retry } from "@/utils/libs";
import { assembleFFmpegBlob, getFFmpegCacheState } from "@/utils/ffmpegCache";

// Bump when updating /public/ffmpeg/ffmpeg-core.wasm so IndexedDB cache invalidates immediately.
export const FFMPEG_CORE_VERSION =
  process.env.NEXT_PUBLIC_FFMPEG_CORE_VERSION ?? "0.12.15";
export const WASM_CACHE_KEY = `ffmpeg-core.wasm@${FFMPEG_CORE_VERSION}`;

let activeWasmPromise: Promise<Blob | null> | null = null;
let activeWorker: Worker | null = null;
let activeReject: ((err: Error) => void) | null = null;
let terminationGen = 0;
const progressListeners = new Set<
  (pct: number, speedKbps: number | null) => void
>();

function emitProgress(pct: number, speedKbps: number | null = null) {
  progressListeners.forEach((cb) => cb(pct, speedKbps));
}

function downloadViaWorker(wasmUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === "undefined") {
      reject(new Error("Web Workers not supported"));
      return;
    }
    if (activeWorker) {
      activeWorker.terminate();
      activeWorker = null;
      const prevReject = activeReject;
      activeReject = null;
      prevReject?.(new DOMException("Aborted", "AbortError"));
    }
    const worker = new Worker(
      new URL("../workers/ffmpegDownloader.worker.ts", import.meta.url),
    );
    activeWorker = worker;
    activeReject = reject;

    const cleanup = () => {
      worker.terminate();
      if (activeWorker === worker) activeWorker = null;
      if (activeReject === reject) activeReject = null;
    };

    worker.onmessage = (
      e: MessageEvent<{
        type: string;
        progress?: number;
        speedKbps?: number | null;
        message?: string;
      }>,
    ) => {
      if (e.data.type === "progress" && typeof e.data.progress === "number") {
        emitProgress(e.data.progress, e.data.speedKbps ?? null);
      } else if (e.data.type === "done") {
        cleanup();
        resolve();
      } else if (e.data.type === "error") {
        cleanup();
        reject(new Error(e.data.message || "Worker download failed"));
      }
    };
    worker.onerror = (err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error("Worker error"));
    };

    worker.postMessage({ url: wasmUrl, cacheKey: WASM_CACHE_KEY });
  });
}

/**
 * Ensures ffmpeg-core.wasm is cached in IndexedDB via a single shared download,
 * returning the assembled Blob (or null if offline before completion).
 */
export async function ensureFFmpegWasmBlob(
  wasmUrl: string,
  onProgress?: (pct: number, speedKbps: number | null) => void,
): Promise<Blob | null> {
  if (onProgress) progressListeners.add(onProgress);

  try {
    if (!activeWasmPromise) {
      const gen = terminationGen;
      activeWasmPromise = (async () => {
        const state = await getFFmpegCacheState(WASM_CACHE_KEY);
        if (gen !== terminationGen) {
          throw new DOMException("Aborted", "AbortError");
        }
        emitProgress(state.progress);

        if (!state.completed) {
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            return null;
          }
          await retry(
            async () => {
              if (gen !== terminationGen) {
                throw new DOMException("Aborted", "AbortError");
              }
              await downloadViaWorker(wasmUrl);
            },
            {
              maxRetries: 3,
              baseDelayMs: 1500,
            },
          );
        }

        if (gen !== terminationGen) {
          throw new DOMException("Aborted", "AbortError");
        }
        const blob = await assembleFFmpegBlob(
          WASM_CACHE_KEY,
          "application/wasm",
        );
        if (blob) emitProgress(100);
        return blob;
      })().finally(() => {
        activeWasmPromise = null;
      });
    }

    return await activeWasmPromise;
  } finally {
    if (onProgress) progressListeners.delete(onProgress);
  }
}

export function terminateFFmpegDownloadWorker(): void {
  terminationGen++;
  const reject = activeReject;
  activeReject = null;
  activeWorker?.terminate();
  activeWorker = null;
  activeWasmPromise = null;
  reject?.(new DOMException("Aborted", "AbortError"));
}

/**
 * Loads FFmpeg core, worker, and WASM blobs into the instance and revokes all
 * temporary Blob URLs once instantiation finishes or fails.
 */
export async function loadFFmpegCore(
  ffmpeg: FFmpeg,
  wasmBlob: Blob | null,
  wasmUrl: string,
  signal?: AbortSignal,
): Promise<void> {
  const baseURL = wasmUrl.slice(0, wasmUrl.lastIndexOf("/"));
  const [coreURL, workerURL] = await Promise.all([
    retry(() => toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"), {
      maxRetries: 2,
      baseDelayMs: 1000,
    }),
    retry(
      () => toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, "text/javascript"),
      { maxRetries: 2, baseDelayMs: 1000 },
    ),
  ]);

  let wasmBlobUrl: string | null = null;
  try {
    wasmBlobUrl = wasmBlob
      ? URL.createObjectURL(wasmBlob)
      : await toBlobURL(wasmUrl, "application/wasm");
    await ffmpeg.load(
      {
        coreURL,
        wasmURL: wasmBlobUrl,
        workerURL,
      },
      signal ? { signal } : undefined,
    );
  } finally {
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(workerURL);
    if (wasmBlobUrl) URL.revokeObjectURL(wasmBlobUrl);
  }
}
