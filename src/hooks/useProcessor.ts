import { useState, useRef, useEffect, useCallback } from "react";
import { fetchFile } from "@ffmpeg/util";
import type { UseProcessorProps, UseProcessorResult } from "@/utils/types";
import { useEditorStore } from "@/store/editorStore";
import { processImageEdits } from "@/utils/imageExport";
import { useFFmpegLoader } from "@/hooks/useFFmpegLoader";
import {
  buildKeepSegments,
  buildFilterGraph,
  buildEncodingArgs,
  normalizeFps,
} from "@/utils/ffmpegBuilder";

export function useProcessor({
  videoFile,
  transcodedUrl,
  masks,
  cuts = [],
  cutsEnabled = false,
  cropBox = null,
  isVideo = true,
}: UseProcessorProps): UseProcessorResult {
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<
    "standard" | "original"
  >("original");

  const outputsByQualityRef = useRef<{
    standard?: string | null;
    original?: string | null;
  }>({});
  const videoDurationRef = useRef(0);
  const videoWidthRef = useRef(0);
  const videoHeightRef = useRef(0);
  const outputDurationRef = useRef(0);
  const isExecutingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const execStartTimeRef = useRef(0);
  const lastLoggedPctRef = useRef(-1);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      Object.values(outputsByQualityRef.current).forEach((u) => {
        if (u?.startsWith("blob:")) URL.revokeObjectURL(u);
      });
    };
  }, []);

  // Invalidate export cache whenever edits or source file change
  useEffect(() => {
    Object.values(outputsByQualityRef.current).forEach((u) => {
      if (u?.startsWith("blob:")) URL.revokeObjectURL(u);
    });
    outputsByQualityRef.current = {};
    setOutputUrl(null);
  }, [masks, cuts, cutsEnabled, cropBox, videoFile]);

  const handleFFmpegLog = useCallback((message: string) => {
    if (!isExecutingRef.current) return;
    const match = message.match(/\btime=(\d+):(\d+):(\d+(?:\.\d+)?)/);
    const totalDur = outputDurationRef.current || videoDurationRef.current;
    if (match && totalDur > 0) {
      const sec = +match[1] * 3600 + +match[2] * 60 + +match[3];
      const pct = Math.min(99, Math.round((sec / totalDur) * 100));
      setProgress((prev) => Math.max(prev, pct));
    }
  }, []);

  const { loaded, ffmpegRef, getFFmpeg, loadFFmpeg } = useFFmpegLoader({
    onLog: handleFFmpegLog,
  });

  useEffect(() => {
    if (!processing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [processing]);

  const handleProcess = async (
    quality: "standard" | "original" = "original",
  ): Promise<string | null> => {
    if (!videoFile) return null;
    const isStandard = quality === "standard";
    const hasCropChange = Boolean(
      cropBox &&
      (cropBox.x > 4 ||
        cropBox.y > 4 ||
        (videoWidthRef.current > 0 &&
          Math.abs(cropBox.width - videoWidthRef.current) > 4) ||
        (videoHeightRef.current > 0 &&
          Math.abs(cropBox.height - videoHeightRef.current) > 4)),
    );
    const hasEdits =
      masks.length > 0 || (cutsEnabled && cuts.length > 0) || hasCropChange;

    const existing = outputsByQualityRef.current[quality];
    if (existing) {
      setSelectedQuality(quality);
      setOutputUrl(existing);
      return existing;
    }

    if (!hasEdits) {
      if (isStandard && transcodedUrl) {
        setSelectedQuality("standard");
        setOutputUrl(transcodedUrl);
        setProgress(100);
        return transcodedUrl;
      }
      if (!isStandard) {
        alert(
          "Original video has no edits. Select Standard to download the converted stream, or add edits first.",
        );
        return null;
      }
      alert("Please add at least one mask, cut, or crop.");
      return null;
    }
    setSelectedQuality(quality);
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;
    setProcessing(true);
    useEditorStore.getState().set({ isProcessing: true });
    setProgress(0);
    setOutputUrl((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });

    await new Promise<void>((resolve) => {
      const tmpVideo = document.createElement("video");
      const videoBlobUrl = URL.createObjectURL(videoFile);
      tmpVideo.src = videoBlobUrl;
      const cleanup = () => {
        URL.revokeObjectURL(videoBlobUrl);
        resolve();
      };
      tmpVideo.onloadedmetadata = () => {
        videoDurationRef.current = tmpVideo.duration;
        videoWidthRef.current = tmpVideo.videoWidth;
        videoHeightRef.current = tmpVideo.videoHeight;
        cleanup();
      };
      tmpVideo.onerror = cleanup;
    });

    if (!isVideo) {
      try {
        const dataUrl = await processImageEdits({
          imageFile: videoFile,
          masks,
          cropBox,
        });
        outputsByQualityRef.current[quality] = dataUrl;
        setOutputUrl(dataUrl);
        setProgress(100);
        return dataUrl;
      } catch {
        alert("Error processing image.");
        return null;
      } finally {
        abortControllerRef.current = null;
        isExecutingRef.current = false;
        setProcessing(false);
        useEditorStore.getState().set({ isProcessing: false });
        setProgress(0);
      }
    }

    try {
      const ffmpeg = getFFmpeg();
      if (!ffmpeg.loaded) {
        await loadFFmpeg();
      }
      const inputName = "input.mp4";
      const outputName = "output.mp4";

      const isStandard = quality === "standard";
      let inputSource: Blob | File = videoFile;
      if (isStandard && transcodedUrl) {
        try {
          const res = await fetch(transcodedUrl);
          if (res.ok) {
            inputSource = await res.blob();
          }
        } catch {
          inputSource = videoFile;
        }
      }

      await ffmpeg.writeFile(inputName, await fetchFile(inputSource));

      // Probe duration and dimensions
      const probeVideo = document.createElement("video");
      probeVideo.src = URL.createObjectURL(inputSource);
      await new Promise<void>((resolve) => {
        probeVideo.onloadedmetadata = () => {
          if (videoDurationRef.current <= 0)
            videoDurationRef.current = probeVideo.duration;
          if (videoWidthRef.current <= 0)
            videoWidthRef.current = probeVideo.videoWidth;
          if (videoHeightRef.current <= 0)
            videoHeightRef.current = probeVideo.videoHeight;
          resolve();
        };
        probeVideo.onerror = () => resolve();
      });
      URL.revokeObjectURL(probeVideo.src);

      // Probe audio stream
      let hasAudio = false;
      let detectedAudioBitrate = 0;
      const detectAudioLog = ({ message }: { message: string }) => {
        if (/Stream.*Audio:/i.test(message) || /Audio:\s/i.test(message)) {
          hasAudio = true;
          const match = message.match(/Audio:.*?,.*?,\s*(\d+)\s*kb\/s/);
          if (match) detectedAudioBitrate = parseInt(match[1], 10);
        }
      };
      ffmpeg.on("log", detectAudioLog);
      try {
        await ffmpeg.exec(["-i", inputName]);
      } catch {
        /* probe only */
      }
      ffmpeg.off("log", detectAudioLog);

      const { keepSegments, outputDuration } = buildKeepSegments(
        cuts,
        cutsEnabled,
        videoDurationRef.current,
      );
      outputDurationRef.current = outputDuration;

      const { originalFps, proxyFps, originalBitrateMbps } =
        useEditorStore.getState();
      const targetFps = normalizeFps(
        isStandard ? proxyFps || originalFps : originalFps,
      );

      const { filterComplex, extraInputs, audioMapArg } =
        await buildFilterGraph({
          ffmpeg,
          masks,
          cuts,
          cutsEnabled,
          cropBox,
          videoWidth: videoWidthRef.current,
          videoHeight: videoHeightRef.current,
          keepSegments,
          hasAudio,
        });

      let videoBitrateMbps =
        originalBitrateMbps && originalBitrateMbps > 0
          ? originalBitrateMbps
          : inputSource.size > 0 && videoDurationRef.current > 0
            ? (inputSource.size * 8) / (videoDurationRef.current * 1_000_000)
            : null;
      if (
        videoBitrateMbps &&
        cropBox &&
        videoWidthRef.current > 0 &&
        videoHeightRef.current > 0
      ) {
        const aR =
          (cropBox.width * cropBox.height) /
          (videoWidthRef.current * videoHeightRef.current);
        if (aR > 0 && aR < 0.98)
          videoBitrateMbps = parseFloat(
            (videoBitrateMbps * Math.pow(aR, 0.75)).toFixed(1),
          );
      }

      const execArgs = buildEncodingArgs({
        inputName,
        outputName,
        extraInputs,
        filterComplex,
        audioMapArg,
        isStandard,
        targetFps,
        videoBitrateMbps,
        audioBitrateKbps: detectedAudioBitrate,
      });

      setProgress(0);
      execStartTimeRef.current = performance.now();
      lastLoggedPctRef.current = -1;
      isExecutingRef.current = true;
      const ret = await ffmpeg.exec(execArgs, undefined, { signal });
      isExecutingRef.current = false;

      if (signal.aborted) return null;

      setProgress(100);

      let data: Uint8Array | string;
      try {
        data = await ffmpeg.readFile(outputName);
      } catch (readErr) {
        console.error("[useProcessor ReadFile Error]", readErr);
        if (signal.aborted) return null;
        throw new Error(`FFmpeg exec failed with code ${ret}`);
      }

      const url = URL.createObjectURL(
        new Blob([data as unknown as BlobPart], { type: "video/mp4" }),
      );
      outputsByQualityRef.current[quality] = url;
      setOutputUrl(url);
      return url;
    } catch (processErr) {
      if (
        signal?.aborted ||
        (processErr instanceof Error && processErr.name === "AbortError")
      ) {
        return null;
      }
      console.error("[useProcessor Fatal Error]", processErr);
      alert("Error processing video.");
      return null;
    } finally {
      abortControllerRef.current = null;
      isExecutingRef.current = false;
      setProcessing(false);
      useEditorStore.getState().set({ isProcessing: false });
      setProgress(0);
      outputDurationRef.current = 0;
      try {
        if (ffmpegRef.current && ffmpegRef.current.loaded) {
          const ffmpeg = ffmpegRef.current;
          await ffmpeg.deleteFile("input.mp4").catch(() => {});
          await ffmpeg.deleteFile("output.mp4").catch(() => {});
          for (let i = 0; i < masks.length; i++) {
            await ffmpeg.deleteFile(`mask_${i}.png`).catch(() => {});
          }
        }
      } catch {}
    }
    return null;
  };

  const cancelProcess = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (ffmpegRef.current) {
      try {
        ffmpegRef.current.terminate();
      } catch {
        /* ignore */
      }
      ffmpegRef.current = null;
    }
    isExecutingRef.current = false;
    setProcessing(false);
    useEditorStore.getState().set({ isProcessing: false });
    setProgress(0);
    outputDurationRef.current = 0;
  }, [ffmpegRef]);

  return {
    loaded,
    processing,
    progress,
    outputUrl,
    setOutputUrl,
    handleProcess,
    cancelProcess,
    selectedQuality,
  };
}
