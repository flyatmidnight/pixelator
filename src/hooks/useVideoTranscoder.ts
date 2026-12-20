import { useEffect, useLayoutEffect, useRef } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import type { FFFSType } from "@ffmpeg/ffmpeg";
import { useEditorStore } from "@/store/editorStore";
import { evaluateTranscodeTier } from "@/utils/transcodeStrategy";
import {
  saveChunk,
  saveCompletedProxy,
  getCompletedProxy,
  getCompletedChunkIndices,
  getAllCompletedChunks,
  clearSliceChunks,
  computeFileHash,
} from "@/utils/chunkStorage";
import {
  planVideoChunks,
  buildChunkFFmpegArgs,
  computeChunkProgressFraction,
} from "@/utils/chunkPlanner";
import { normalizeFps } from "@/utils/ffmpegBuilder";
import { checkHardwarePlaybackCapability } from "@/utils/media";
import {
  assembleLosslessProxy,
  probeMediaStream,
} from "@/utils/chunkAssembler";
import { ensureFFmpegWasmBlob, loadFFmpegCore } from "@/utils/ffmpegWasmLoader";
import { VideoTranscoderProps } from "@/utils/types";

export function useVideoTranscoder({
  file,
  onReady,
}: VideoTranscoderProps): void {
  const { needsTranscode, isTranscodeCancelled } = useEditorStore(
    "needsTranscode",
    "isTranscodeCancelled",
  );

  const ffmpegRef = useRef<FFmpeg | null>(null);
  const getFFmpeg = () => (ffmpegRef.current ??= new FFmpeg());

  const currentFileRef = useRef<File | null>(null);
  const hasTranscodedProxyRef = useRef<boolean>(false);
  const proxyUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const highestPctRef = useRef<number>(0);

  const onReadyRef = useRef(onReady);
  useLayoutEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useLayoutEffect(() => {
    if (currentFileRef.current !== file) {
      if (proxyUrlRef.current) {
        URL.revokeObjectURL(proxyUrlRef.current);
        proxyUrlRef.current = null;
      }
      currentFileRef.current = file;
      hasTranscodedProxyRef.current = false;
    }
  }, [file]);

  useEffect(() => {
    let isCancelled = false;

    if (!file?.type?.startsWith("video/")) {
      return;
    }

    if (hasTranscodedProxyRef.current && !needsTranscode) {
      return;
    }

    if (isTranscodeCancelled && !needsTranscode) {
      return;
    }

    (async () => {
      const fileKey = await computeFileHash(file);
      if (isCancelled) return;

      // 1. Instant 24-Hour Cache Check: Return immediately if completed proxy exists
      const cachedProxy = await getCompletedProxy(fileKey);
      if (cachedProxy && !isCancelled) {
        const url = URL.createObjectURL(cachedProxy);
        hasTranscodedProxyRef.current = true;
        proxyUrlRef.current = url;

        // Measure proxy duration to accurately compute proxyBitrateMbps
        let proxyDur = 0;
        try {
          const tempVid = document.createElement("video");
          tempVid.preload = "metadata";
          tempVid.src = url;
          await new Promise<void>((res) => {
            tempVid.onloadedmetadata = () => {
              if (Number.isFinite(tempVid.duration) && tempVid.duration > 0) {
                proxyDur = tempVid.duration;
              }
              res();
            };
            tempVid.onerror = () => res();
            setTimeout(res, 2000);
          });
        } catch {}

        let fallbackDur = proxyDur > 0 ? proxyDur : null;
        if (!fallbackDur) {
          try {
            const hwInfo = await checkHardwarePlaybackCapability(file);
            if (
              hwInfo.duration &&
              Number.isFinite(hwInfo.duration) &&
              hwInfo.duration > 0
            ) {
              fallbackDur = hwInfo.duration;
            }
          } catch {}
        }

        let proxyBitrate: number | null = null;
        if (fallbackDur && fallbackDur > 0) {
          proxyBitrate = parseFloat(
            ((cachedProxy.size * 8) / fallbackDur / 1_000_000).toFixed(1),
          );
        }
        const curFps = useEditorStore.getState().originalFps;

        useEditorStore.getState().set({
          transcodedUrl: url,
          needsTranscode: false,
          isHardwareConstrained: false,
          selfHealingState: null,
          selfHealingProgress: null,
          proxyBitrateMbps:
            proxyBitrate !== null && proxyBitrate > 0 ? proxyBitrate : null,
          proxyFps: curFps ? normalizeFps(curFps) : null,
        });
        onReadyRef.current(url);
        return;
      }

      const existingKeyframes = useEditorStore.getState().videoKeyframes;
      const strategy = await evaluateTranscodeTier(file, existingKeyframes);
      if (isCancelled) return;

      if (strategy.keyframes.length > 0 && !existingKeyframes) {
        useEditorStore.getState().set({ videoKeyframes: strategy.keyframes });
      }

      const currentNeedsTranscode =
        useEditorStore.getState().needsTranscode || needsTranscode;
      const existingReason = useEditorStore.getState().transcodeReason;
      const activeReason =
        existingReason ||
        (strategy.needsTranscode
          ? strategy.reason
          : currentNeedsTranscode
            ? "Keyframes in this video are spaced far apart"
            : strategy.reason);

      useEditorStore.getState().set({
        isHardwareConstrained: strategy.isHardwareConstrained,
        originalBitrateMbps:
          strategy.bitrateMbps > 0
            ? parseFloat(strategy.bitrateMbps.toFixed(1))
            : null,
        transcodeReason: activeReason,
      });

      // Direct native playback if no transcode is needed or previously cancelled
      if (!strategy.needsTranscode && !currentNeedsTranscode) {
        useEditorStore
          .getState()
          .set({ selfHealingState: null, selfHealingProgress: null });
        return;
      }
      if (
        useEditorStore.getState().isTranscodeCancelled &&
        !currentNeedsTranscode
      ) {
        return;
      }

      const chunkPlans = planVideoChunks(strategy.duration);
      const totalChunks = chunkPlans.length;

      const completedIndices = await getCompletedChunkIndices(fileKey);
      if (isCancelled) return;

      const completedSet = new Set(completedIndices);
      const initialPct = Math.min(
        100,
        Math.round((completedSet.size / totalChunks) * 100),
      );

      highestPctRef.current = initialPct;
      useEditorStore.getState().set({
        selfHealingState: "Self-Healing Stream",
        selfHealingProgress: initialPct,
      });

      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      try {
        const ffmpeg = getFFmpeg();
        if (!useEditorStore.getState().ffmpegLoaded) {
          await new Promise<void>((resolve) => {
            if (useEditorStore.getState().ffmpegLoaded) {
              resolve();
              return;
            }
            const done = () => {
              window.removeEventListener("ffmpeg-ready", done);
              signal.removeEventListener("abort", done);
              resolve();
            };
            window.addEventListener("ffmpeg-ready", done, { once: true });
            signal.addEventListener("abort", done, { once: true });
          });
        }
        if (isCancelled || signal.aborted) {
          return;
        }

        if (!ffmpeg.loaded) {
          const wasmUrl = `${window.location.origin}/ffmpeg/ffmpeg-core.wasm`;
          const cachedBlob = await ensureFFmpegWasmBlob(wasmUrl);
          if (isCancelled || signal.aborted) {
            return;
          }
          await loadFFmpegCore(ffmpeg, cachedBlob, wasmUrl, signal);
        }
        if (isCancelled || signal.aborted) {
          return;
        }

        const mountDir = "/input";
        try {
          await ffmpeg.unmount(mountDir);
        } catch {}
        try {
          await ffmpeg.createDir(mountDir);
        } catch {}
        await ffmpeg.mount("WORKERFS" as FFFSType, { files: [file] }, mountDir);
        const inputPath = `${mountDir}/${file.name}`;
        if (isCancelled || signal.aborted) {
          return;
        }

        const { detectedFps, hasAudio, audioBitrateKbps, audioSampleRate } =
          await probeMediaStream(ffmpeg, inputPath, signal);
        if (detectedFps > 0 && detectedFps <= 120) {
          useEditorStore.getState().set({ originalFps: detectedFps });
        }
        if (isCancelled || signal.aborted) {
          return;
        }

        const targetFps = normalizeFps(detectedFps);

        for (let i = 0; i < totalChunks; i++) {
          if (
            isCancelled ||
            signal.aborted ||
            useEditorStore.getState().isTranscodeCancelled
          ) {
            return;
          }
          if (completedSet.has(i)) {
            continue;
          }

          const chunk = chunkPlans[i];
          const chunkArgs = buildChunkFFmpegArgs({
            chunk,
            hasAudio,
            targetFps,
            audioBitrateKbps,
            audioSampleRate,
            inputPath,
          });

          const t0 = performance.now();
          try {
            await ffmpeg.deleteFile(chunk.fileName);
          } catch {}

          const basePct = Math.round((i / totalChunks) * 100);
          const maxIntraPct = Math.min(
            99,
            Math.round(((i + 1) / totalChunks) * 100) - 1,
          );
          const intraSpan = Math.max(1, maxIntraPct - basePct);

          const updateIntraProgress = (fraction: number) => {
            const rawPct = Math.min(
              maxIntraPct,
              Math.max(basePct, Math.round(basePct + fraction * intraSpan)),
            );
            if (rawPct > highestPctRef.current) {
              highestPctRef.current = rawPct;
              useEditorStore.getState().set({ selfHealingProgress: rawPct });
            }
          };

          const onProgressFrac = (timeSec: number, p: number) => {
            if (
              isCancelled ||
              signal.aborted ||
              useEditorStore.getState().isTranscodeCancelled
            )
              return;
            const frac = computeChunkProgressFraction({
              timeSec,
              p,
              chunkStartTime: chunk.startTime,
              chunkDuration: chunk.duration,
              durationLimit: strategy.duration,
              elapsedWallSec: (performance.now() - t0) / 1000,
            });
            updateIntraProgress(frac);
          };

          const onChunkProgress = ({
            progress: p,
            time,
          }: {
            progress: number;
            time?: number;
          }) => onProgressFrac(time && time > 0 ? time / 1_000_000 : 0, p);

          let lastErrorLine = "";
          const onChunkLog = ({ message }: { message: string }) => {
            if (
              !/^Conversion failed!/i.test(message.trim()) &&
              /\b(error|invalid|unsupported|unknown decoder|corrupt|unable|failed)\b/i.test(
                message,
              )
            ) {
              lastErrorLine = message.trim();
            }
            const m = message.match(/\btime=(\d+):(\d+):(\d+(?:\.\d+)?)/);
            if (m) onProgressFrac(+m[1] * 3600 + +m[2] * 60 + +m[3], 0);
          };

          ffmpeg.on("progress", onChunkProgress);
          ffmpeg.on("log", onChunkLog);

          let exitCode = 0;
          try {
            exitCode = await ffmpeg.exec(chunkArgs, undefined, { signal });
          } finally {
            ffmpeg.off("progress", onChunkProgress);
            ffmpeg.off("log", onChunkLog);
            await new Promise((r) => setTimeout(r, 60));
          }
          if (exitCode !== 0) {
            if (/memory|out of bounds/i.test(lastErrorLine)) {
              throw new Error(
                "File exceeds browser memory limits.\nPlease try a smaller video.",
              );
            }
            if (/decoder|codec|unsupported/i.test(lastErrorLine)) {
              throw new Error(
                "Unsupported video codec or format.\nPlease convert to H.264 MP4.",
              );
            }
            throw new Error(
              "Corrupted or unreadable video stream.\nPlease select another file.",
            );
          }

          if (
            isCancelled ||
            signal.aborted ||
            useEditorStore.getState().isTranscodeCancelled
          ) {
            return;
          }

          const chunkData = await ffmpeg.readFile(chunk.fileName);
          const chunkBlob = new Blob(
            [(chunkData as Uint8Array).buffer as ArrayBuffer],
            {
              type: "video/mp4",
            },
          );

          await saveChunk(fileKey, i, chunkBlob);
          completedSet.add(i);

          try {
            await ffmpeg.deleteFile(chunk.fileName);
          } catch {}

          const chunkFinishedPct = Math.min(
            100,
            Math.round(((i + 1) / totalChunks) * 100),
          );
          highestPctRef.current = Math.max(
            highestPctRef.current,
            chunkFinishedPct,
          );
          useEditorStore
            .getState()
            .set({ selfHealingProgress: highestPctRef.current });
        }

        if (
          isCancelled ||
          signal.aborted ||
          useEditorStore.getState().isTranscodeCancelled
        ) {
          return;
        }

        // Final Assembly: Lossless Concat (-c copy)
        const allChunks = await getAllCompletedChunks(fileKey);
        const finalBlob = await assembleLosslessProxy({
          ffmpeg,
          chunks: allChunks,
          signal,
        });

        try {
          await ffmpeg.deleteFile("input_raw");
        } catch {}

        if (
          isCancelled ||
          signal.aborted ||
          useEditorStore.getState().isTranscodeCancelled
        ) {
          return;
        }

        const url = URL.createObjectURL(finalBlob);
        let validDur = strategy.duration > 0 ? strategy.duration : null;

        if (!validDur) {
          try {
            const hwInfo = await checkHardwarePlaybackCapability(file);
            if (
              hwInfo.duration &&
              Number.isFinite(hwInfo.duration) &&
              hwInfo.duration > 0
            ) {
              validDur = hwInfo.duration;
            }
          } catch {}
        }

        let proxyBitrate: number | null = null;
        if (validDur && validDur > 0) {
          proxyBitrate = parseFloat(
            ((finalBlob.size * 8) / validDur / 1_000_000).toFixed(1),
          );
        }

        // Save proxy with 24-hr TTL and wipe temporary slice chunks
        await saveCompletedProxy(fileKey, finalBlob);
        await clearSliceChunks(fileKey);

        hasTranscodedProxyRef.current = true;
        proxyUrlRef.current = url;
        useEditorStore.getState().set({
          needsTranscode: false,
          isHardwareConstrained: false,
          selfHealingState: null,
          selfHealingProgress: null,
          proxyBitrateMbps:
            proxyBitrate !== null && proxyBitrate > 0 ? proxyBitrate : null,
          proxyFps: normalizeFps(useEditorStore.getState().originalFps),
        });
        onReadyRef.current(url);
      } catch (err) {
        if (
          isCancelled ||
          signal.aborted ||
          useEditorStore.getState().isTranscodeCancelled
        ) {
          return;
        }
        const rawMessage = err instanceof Error ? err.message : "Unknown error";
        const errName =
          err && typeof err === "object" && "name" in err
            ? String((err as { name?: unknown }).name)
            : "";
        const message =
          errName === "QuotaExceededError" || /quota/i.test(rawMessage)
            ? "Not enough browser storage/memory.\nTry a smaller video or exit Incognito."
            : /memory access out of bounds/i.test(rawMessage)
              ? "File exceeds browser memory limits.\nPlease try a smaller video."
              : rawMessage;
        useEditorStore.getState().set({
          selfHealingState: null,
          selfHealingProgress: null,
          transcodeError: message,
        });
      }
    })();

    return () => {
      isCancelled = true;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (useEditorStore.getState().isTranscodeCancelled && ffmpegRef.current) {
        try {
          ffmpegRef.current.terminate();
        } catch {}
        ffmpegRef.current = null;
      }
    };
  }, [file, needsTranscode, isTranscodeCancelled]);
}
