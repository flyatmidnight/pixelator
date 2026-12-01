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

async function getPartSize(url: string, fallback: number): Promise<number> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    const len = Number(head.headers.get("content-length") || 0);
    if (head.ok && len > 0) return len;
  } catch {}
  return fallback;
}

async function streamParts(
  partUrls: [string, string],
  cacheKey: string,
  savedChunkCount: number,
): Promise<void> {
  const [part1Bytes, part2Bytes] = await Promise.all([
    getPartSize(partUrls[0], 16 * 1024 * 1024),
    getPartSize(partUrls[1], 16_609_891),
  ]);
  const totalBytes = part1Bytes + part2Bytes;
  const resumedBytes = savedChunkCount * FFMPEG_CHUNK_SIZE;
  const buffer = new Uint8Array(FFMPEG_CHUNK_SIZE);
  let offset = 0;
  let chunkIndex = savedChunkCount;
  let actualTotalBytes = resumedBytes;
  let lastPct = Math.min(99, Math.round((resumedBytes / totalBytes) * 100));
  if (lastPct > 0) {
    self.postMessage({ type: "progress", progress: lastPct, speedKbps: null });
  }
  const startMs = performance.now();

  const parts = [
    { url: partUrls[0], start: 0, end: part1Bytes },
    { url: partUrls[1], start: part1Bytes, end: totalBytes },
  ];

  if (savedChunkCount === 0) {
    await saveFFmpegMeta({
      key: cacheKey,
      totalBytes,
      chunkSize: FFMPEG_CHUNK_SIZE,
      etag: null,
      completed: false,
      expiresAt: Date.now() + FFMPEG_CACHE_TTL_MS,
    });
  } else {
    const currentState = await getFFmpegCacheState(cacheKey);
    if (currentState.meta && currentState.meta.totalBytes !== totalBytes) {
      await clearFFmpegCache(cacheKey);
      return streamParts(partUrls, cacheKey, 0);
    }
  }

  for (const part of parts) {
    if (resumedBytes >= part.end) continue;

    const partOffset = Math.max(0, resumedBytes - part.start);
    const headers: HeadersInit =
      partOffset > 0 ? { Range: `bytes=${partOffset}-` } : {};
    const res = await fetch(part.url, { headers });
    if (!res.ok) throw new Error(`Fetch ${part.url} failed: ${res.status}`);

    const reader = res.body?.getReader();
    if (!reader) throw new Error("ReadableStream not supported");

    // If server returned 200 instead of 206, skip already-saved bytes in the stream
    let skipBytes = partOffset > 0 && res.status === 200 ? partOffset : 0;

    while (true) {
      const { done, value } = await reader.read();
      if (value) {
        let chunk = value;
        if (skipBytes > 0) {
          if (chunk.byteLength <= skipBytes) {
            skipBytes -= chunk.byteLength;
            continue;
          }
          chunk = chunk.subarray(skipBytes);
          skipBytes = 0;
        }
        actualTotalBytes += chunk.byteLength;
        let srcOffset = 0;
        while (srcOffset < chunk.byteLength) {
          const space = FFMPEG_CHUNK_SIZE - offset;
          const copyLen = Math.min(space, chunk.byteLength - srcOffset);
          buffer.set(chunk.subarray(srcOffset, srcOffset + copyLen), offset);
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
        const pct = Math.min(
          99,
          Math.round((actualTotalBytes / totalBytes) * 100),
        );
        if (pct > lastPct) {
          lastPct = pct;
          const elapsedSec = Math.max(
            0.2,
            (performance.now() - startMs) / 1000,
          );
          const speedKbps = Math.round(actualTotalBytes / 1024 / elapsedSec);
          self.postMessage({ type: "progress", progress: pct, speedKbps });
        }
      }
      if (done) break;
    }
  }

  if (offset > 0) {
    await saveFFmpegChunk(cacheKey, chunkIndex, buffer.slice(0, offset).buffer);
  }

  await saveFFmpegMeta({
    key: cacheKey,
    totalBytes: actualTotalBytes,
    chunkSize: FFMPEG_CHUNK_SIZE,
    etag: null,
    completed: false,
    expiresAt: Date.now() + FFMPEG_CACHE_TTL_MS,
  });
  const ok = await compactFFmpegCache(cacheKey, "application/wasm");
  if (!ok) throw new Error("Failed to compact WASM cache");
}

self.onmessage = async (e: MessageEvent<DownloaderMessage>) => {
  const { url, cacheKey } = e.data;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const state = await getFFmpegCacheState(cacheKey);
      if (state.completed) {
        postDone();
        return;
      }

      await streamParts(
        [`${url}.part1`, `${url}.part2`],
        cacheKey,
        state.existingIndices.size,
      );
      postDone();
      return;
    } catch (err) {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 1000));
        continue;
      }
      self.postMessage({
        type: "error",
        message: err instanceof Error ? err.message : "Download failed",
      });
    }
  }
};
