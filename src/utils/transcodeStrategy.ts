import { checkHardwarePlaybackCapability } from "@/utils/media";
import { scanUniversalVideoKeyframes } from "@/utils/universalScanner";
import { calculateMaxKeyframeGap } from "@/utils/keyframe";
import {
  getDynamicTranscodeDurationLimit,
  getDynamicKeyframeGapThreshold,
} from "@/utils/hardwareCapabilities";
import { useEditorStore } from "@/store/editorStore";

export interface TranscodeStrategyResult {
  needsTranscode: boolean;
  reason: string;
  bitrateMbps: number;
  duration: number;
  isHardwareConstrained: boolean;
  keyframes: number[];
  dynamicLimitSeconds: number;
}

/**
 * Evaluates whether a video requires self-healing transcoding based on
 * universal upfront keyframe cadence and dynamic hardware decoding capabilities.
 */
export async function evaluateTranscodeTier(
  file: File,
  videoKeyframes: number[] | null,
): Promise<TranscodeStrategyResult> {
  const {
    isHardwareConstrained,
    bitrateMbps,
    duration = 1,
    width = 1920,
    height = 1080,
  } = await checkHardwarePlaybackCapability(file);

  let keyframes = videoKeyframes;
  let maxGap = 0;
  let detectedFps: number | undefined;

  if (!keyframes || keyframes.length === 0) {
    const scan = await scanUniversalVideoKeyframes(file, file.name, duration);
    keyframes = scan.keyframes;
    maxGap = scan.maxGap;
    detectedFps = scan.fps;
  } else {
    maxGap = calculateMaxKeyframeGap(keyframes, duration);
  }

  const effectiveGap =
    maxGap > 0
      ? maxGap
      : keyframes && keyframes.length > 0
        ? duration / keyframes.length
        : duration;

  // Dynamic Keyframe Gap Guard: Calibrates safe keyframe threshold against
  // video pixel density, frame rate, and client GPU decoder headroom.
  const safeGapThreshold = getDynamicKeyframeGapThreshold({
    width,
    height,
    fps: detectedFps || useEditorStore.getState().originalFps || 30,
    isHardwareConstrained,
  });

  const hasSevereKeyframeGap = Boolean(
    keyframes && keyframes.length >= 1 && effectiveGap >= safeGapThreshold,
  );

  // Dynamic Duration Guard: Calibrates maximum allowed transcode duration based on
  // device CPU cores, RAM, GPU hardware decode support, and video pixel density.
  const { dynamicLimitSeconds } = getDynamicTranscodeDurationLimit({
    width,
    height,
    isHardwareConstrained,
  });

  const isLongVideo = duration > dynamicLimitSeconds;
  const needsTranscode = Boolean(
    !isLongVideo && (isHardwareConstrained || hasSevereKeyframeGap),
  );

  const reason = isLongVideo
    ? `Native stream optimal (Duration ${duration.toFixed(0)}s exceeds device dynamic cap of ${dynamicLimitSeconds}s; dual-player prewarming active)`
    : !needsTranscode
      ? "Native stream optimal"
      : hasSevereKeyframeGap
        ? `Sparse keyframes detected (~${effectiveGap.toFixed(1)}s apart), causing decode stalls.\nOptimize the video stream for smooth, instant editing.`
        : "Sparse keyframes detected, causing decode stalls.\nOptimize the video stream for smooth, instant editing.";

  return {
    needsTranscode,
    reason,
    bitrateMbps,
    duration,
    isHardwareConstrained: Boolean(isHardwareConstrained),
    keyframes: keyframes || [],
    dynamicLimitSeconds,
  };
}
