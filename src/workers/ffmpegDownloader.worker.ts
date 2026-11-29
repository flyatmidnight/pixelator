import {
  FFMPEG_CACHE_TTL_MS,
  FFMPEG_CHUNK_SIZE,
  clearFFmpegCache,
  compactFFmpegCache,
  getFFmpegCacheState,
  saveFFmpegChunk,
  saveFFmpegMeta,
} from "../utils/ffmpegCache";

interface DownloaderMessage {
  url: string;
  cacheKey: string;
}

function postDone() {
  self.postMessage({ type: "progress", progress: 100, speedKbps: null });
  self.postMessage({ type: "done" });
}

async function probeAsset(
  url: string,
): Promise<{ totalBytes: number; etag: string | null; isCompressed: boolean }> {
  const head = await fetch(url, { method: "HEAD" });
  if (!head.ok) throw new Error(`HEAD ${url} failed: ${head.status}`);
  const len = Number(head.headers.get("content-length") || 0);
  const etag = head.headers.get("etag");
  const isCompressed = Boolean(head.headers.get("content-encoding"));
  if (isCompressed) {
    return { totalBytes: len || 32_609_891, etag, isCompressed: true };
  }
  if (len > 0) return { totalBytes: len, etag, isCompressed: false };

  const probe = await fetch(url, { headers: { Range: "bytes=0-0" } });
  const probeCompressed = Boolean(probe.headers.get("content-encoding"));
  const rangeHdr = probe.headers.get("content-range") || "";
  const match = rangeHdr.match(/\/(\d+)$/);
  if (match) {
    return {
      totalBytes: Number(match[1]),
      etag: probe.headers.get("etag"),
      isCompressed: isCompressed || probeCompressed,
    };
  }
  return { totalBytes: len || 32_609_891, etag, isCompressed: true };
}

async function streamFallback(
  res: Response,
  cacheKey: string,
  estimatedBytes: number,
  etag: string | null,
): Promise<void> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error("ReadableStream not supported");

  const buffer = new Uint8Array(FFMPEG_CHUNK_SIZE);
  let offset = 0;
  let chunkIndex = 0;
  let actualTotalBytes = 0;
  let lastPct = 0;
  const startMs = performance.now();
  const denom = Math.max(estimatedBytes, 1);

  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      actualTotalBytes += value.byteLength;
      let srcOffset = 0;
      while (srcOffset < value.byteLength) {
        const space = FFMPEG_CHUNK_SIZE - offset;
        const copyLen = Math.min(space, value.byteLength - srcOffset);
        buffer.set(value.subarray(srcOffset, srcOffset + copyLen), offset);
        offset += copyLen;
        srcOffset += copyLen;

        if (offset === FFMPEG_CHUNK_SIZE) {
          await saveFFmpegChunk(
            cacheKey,
            chunkIndex,
            buffer.slice(0, offset).buffer,
          );
          chunkIndex++;
          offset = 0;
        }
      }
      const pct = Math.min(99, Math.round((actualTotalBytes / denom) * 100));
      if (pct > lastPct) {
        lastPct = pct;
        const elapsedSec = Math.max(0.2, (performance.now() - startMs) / 1000);
        const speedKbps = Math.round(actualTotalBytes / 1024 / elapsedSec);
        self.postMessage({ type: "progress", progress: pct, speedKbps });
      }
    }
    if (done) break;
  }

  if (offset > 0) {
    await saveFFmpegChunk(cacheKey, chunkIndex, buffer.slice(0, offset).buffer);
  }

  await saveFFmpegMeta({
    key: cacheKey,
    totalBytes: actualTotalBytes,
    chunkSize: FFMPEG_CHUNK_SIZE,
    etag,
    completed: false,
    expiresAt: Date.now() + FFMPEG_CACHE_TTL_MS,
  });
  const ok = await compactFFmpegCache(cacheKey, "application/wasm");
  if (!ok) throw new Error("Failed to compact WASM cache");
}

self.onmessage = async (e: MessageEvent<DownloaderMessage>) => {
  const { url, cacheKey } = e.data;
  try {
    const { totalBytes, etag, isCompressed } = await probeAsset(url);
    let state = await getFFmpegCacheState(cacheKey);

    if (
      state.meta &&
      (state.meta.totalBytes !== totalBytes ||
        (etag && state.meta.etag && state.meta.etag !== etag))
    ) {
      await clearFFmpegCache(cacheKey);
      state = await getFFmpegCacheState(cacheKey);
    }

    if (state.completed) {
      postDone();
      return;
    }

    if (isCompressed) {
      await clearFFmpegCache(cacheKey);
      const fullRes = await fetch(url);
      if (!fullRes.ok)
        throw new Error(`Fetch ${url} failed: ${fullRes.status}`);
      await streamFallback(fullRes, cacheKey, totalBytes, etag);
      postDone();
      return;
    }

    if (!state.meta) {
      await saveFFmpegMeta({
        key: cacheKey,
        totalBytes,
        chunkSize: FFMPEG_CHUNK_SIZE,
        etag,
        completed: false,
        expiresAt: Date.now() + FFMPEG_CACHE_TTL_MS,
      });
    }

    const totalChunks = Math.ceil(totalBytes / FFMPEG_CHUNK_SIZE);
    let lastPostedPct = Math.min(
      99,
      Math.round((state.existingIndices.size / totalChunks) * 100),
    );
    self.postMessage({
      type: "progress",
      progress: lastPostedPct,
      speedKbps: null,
    });

    let sessionBytes = 0;
    const sessionStart = performance.now();
    const pendingChunks: number[] = [];
    for (let i = 0; i < totalChunks; i++) {
      if (!state.existingIndices.has(i)) pendingChunks.push(i);
    }

    const inFlightBytes = new Map<number, number>();
    const controller = new AbortController();
    let fallbackRes: Response | null = null;
    let nextCursor = 0;

    const emitChunkProgress = () => {
      const elapsedSec = Math.max(
        0.2,
        (performance.now() - sessionStart) / 1000,
      );
      const speedKbps = Math.round(sessionBytes / 1024 / elapsedSec);
      let activeBytes = 0;
      inFlightBytes.forEach((v) => {
        activeBytes += v;
      });
      const completedBytes = state.existingIndices.size * FFMPEG_CHUNK_SIZE;
      const pct = Math.min(
        99,
        Math.round(((completedBytes + activeBytes) / totalBytes) * 100),
      );
      if (pct > lastPostedPct) {
        lastPostedPct = pct;
        self.postMessage({ type: "progress", progress: pct, speedKbps });
      }
    };

    const fetchAndSaveChunk = async (i: number) => {
      if (controller.signal.aborted) return;
      const start = i * FFMPEG_CHUNK_SIZE;
      const end = Math.min(totalBytes - 1, start + FFMPEG_CHUNK_SIZE - 1);
      const expectedLen = end - start + 1;

      const res = await fetch(url, {
        headers: { Range: `bytes=${start}-${end}` },
        signal: controller.signal,
      });

      if (res.status === 200) {
        if (!fallbackRes) {
          fallbackRes = res;
          controller.abort();
        }
        return;
      }

      if (res.status !== 206) {
        throw new Error(`Chunk ${i} HTTP ${res.status}`);
      }

      let buf: ArrayBuffer;
      const reader = res.body?.getReader();
      if (reader) {
        const chunkBuf = new Uint8Array(expectedLen);
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (value) {
            if (received + value.byteLength > expectedLen) {
              throw new Error(
                `Chunk ${i} overflow: ${received + value.byteLength} > ${expectedLen}`,
              );
            }
            chunkBuf.set(value, received);
            received += value.byteLength;
            sessionBytes += value.byteLength;
            inFlightBytes.set(i, received);
            emitChunkProgress();
          }
          if (done) break;
        }
        if (received !== expectedLen) {
          throw new Error(
            `Chunk ${i} size mismatch: ${received} !== ${expectedLen}`,
          );
        }
        buf = chunkBuf.buffer;
      } else {
        buf = await res.arrayBuffer();
        if (buf.byteLength !== expectedLen) {
          throw new Error(
            `Chunk ${i} size mismatch: ${buf.byteLength} !== ${expectedLen}`,
          );
        }
        sessionBytes += buf.byteLength;
      }

      await saveFFmpegChunk(cacheKey, i, buf);
      inFlightBytes.delete(i);
      state.existingIndices.add(i);
      emitChunkProgress();
    };

    const workerLoop = async () => {
      while (nextCursor < pendingChunks.length) {
        if (controller.signal.aborted) return;
        await fetchAndSaveChunk(pendingChunks[nextCursor++]);
      }
    };

    try {
      if (pendingChunks.length > 0) {
        await fetchAndSaveChunk(pendingChunks[nextCursor++]);
      }
      if (nextCursor < pendingChunks.length && !fallbackRes) {
        const elapsedSec = Math.max(
          0.2,
          (performance.now() - sessionStart) / 1000,
        );
        const speedKbps = Math.round(sessionBytes / 1024 / elapsedSec);
        const concurrency =
          speedKbps > 512 ? Math.min(3, pendingChunks.length - nextCursor) : 1;
        await Promise.all(
          Array.from({ length: concurrency }, () => workerLoop()),
        );
      }
    } catch (err) {
      if (!fallbackRes) {
        controller.abort();
        throw err;
      }
    }

    if (fallbackRes) {
      await streamFallback(fallbackRes, cacheKey, totalBytes, etag);
      postDone();
      return;
    }

    const ok = await compactFFmpegCache(cacheKey, "application/wasm");
    if (!ok) throw new Error("Failed to compact WASM cache");

    postDone();
  } catch (err) {
    self.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
