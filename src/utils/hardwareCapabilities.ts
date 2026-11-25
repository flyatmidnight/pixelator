/**
 * Dynamic Hardware & Browser Capability Profiler.
 * Calibrates video processing budgets based on client CPU cores, RAM,
 * GPU hardware acceleration, and video resolution/bitrate.
 */

interface DynamicCapabilityParams {
  width: number;
  height: number;
  isHardwareConstrained: boolean;
}

interface DynamicCapabilityResult {
  dynamicLimitSeconds: number;
  cpuCores: number;
  deviceRamGb: number;
  deviceMultiplier: number;
  videoWeight: number;
  isHardwareAccelerated: boolean;
}

function getDeviceSpecs(): { cores: number; ram: number } {
  const cores =
    typeof navigator !== "undefined" && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  const ram =
    typeof navigator !== "undefined" && "deviceMemory" in navigator
      ? Number(
          (navigator as unknown as { deviceMemory?: number }).deviceMemory,
        ) || 4
      : 8;
  return { cores, ram };
}

/**
 * Calculates a dynamic, device-tailored duration limit (in seconds) for upfront transcoding.
 */
export function getDynamicTranscodeDurationLimit({
  width,
  height,
  isHardwareConstrained,
}: DynamicCapabilityParams): DynamicCapabilityResult {
  // 1. Detect Hardware Resources
  const { cores, ram } = getDeviceSpecs();

  // 2. Hardware Acceleration Status
  const isHardwareAccelerated = !isHardwareConstrained;

  // 3. Compute Video Weight (relative to standard 1080p @ 30fps)
  const pixelCount = (width > 0 ? width : 1920) * (height > 0 ? height : 1080);
  const baselinePixels = 1920 * 1080; // ~2.07M pixels
  const videoWeight = Math.max(0.35, pixelCount / baselinePixels);

  // 4. Compute Device Capability Multiplier
  let coreFactor = 1.0;
  if (cores >= 16) coreFactor = 2.0;
  else if (cores >= 8) coreFactor = 1.4;
  else if (cores >= 4) coreFactor = 1.0;
  else coreFactor = 0.6;

  let ramFactor = 1.0;
  if (ram >= 8) ramFactor = 1.25;
  else if (ram >= 4) ramFactor = 1.0;
  else ramFactor = 0.55;

  const gpuFactor = isHardwareAccelerated ? 1.25 : 0.7;

  const deviceMultiplier = coreFactor * ramFactor * gpuFactor;

  // 5. Calculate Final Duration Cap (Baseline: 360s = 6 mins)
  const baseBudgetSec = 360;
  const rawLimit = (baseBudgetSec * deviceMultiplier) / videoWeight;

  // Clamp: minimum 60s (1 min), maximum 1200s (20 mins on powerful desktops)
  const dynamicLimitSeconds = Math.round(
    Math.min(1200, Math.max(60, rawLimit)),
  );

  return {
    dynamicLimitSeconds,
    cpuCores: cores,
    deviceRamGb: ram,
    deviceMultiplier: parseFloat(deviceMultiplier.toFixed(2)),
    videoWeight: parseFloat(videoWeight.toFixed(2)),
    isHardwareAccelerated,
  };
}

/**
 * Calculates a dynamic safe keyframe gap threshold (in seconds) based on
 * video resolution (pixel density), frame rate, and hardware decoding capability.
 * Anchored to standard GOP intervals: ~4s for 1080p, up to ~12s for lightweight 360p.
 */
export function getDynamicKeyframeGapThreshold({
  width = 1920,
  height = 1080,
  fps = 30,
  bitrateMbps,
  isHardwareConstrained = false,
}: {
  width?: number;
  height?: number;
  fps?: number | null;
  bitrateMbps?: number;
  isHardwareConstrained?: boolean;
}): number {
  const { cores, ram } = getDeviceSpecs();

  const pixelCount = (width > 0 ? width : 1920) * (height > 0 ? height : 1080);
  const baselinePixels = 1920 * 1080; // 1080p baseline (~2.07M pixels)
  const resolutionRatio = pixelCount / baselinePixels;

  // 1. Baseline safe GOP: 4.0s for 1080p @ 30fps
  const clampedRatio = Math.max(0.1, Math.min(5.0, resolutionRatio));
  let safeGap = 4.0 / Math.sqrt(clampedRatio);

  // 2. Client Device Headroom Factor:
  let deviceFactor = 1.0;
  if (cores >= 8 && ram >= 8 && !isHardwareConstrained) {
    deviceFactor = 1.2; // Capable hardware handles slightly larger keyframe spans
  } else if (cores < 4 || ram < 4 || isHardwareConstrained) {
    deviceFactor = 0.75; // Constrained hardware requires denser keyframes
  }
  safeGap *= deviceFactor;

  // 3. Frame rate scaling: higher fps means more frames per second to decode
  const effectiveFps = fps ?? 30;
  if (effectiveFps > 45) {
    safeGap *= 0.75;
  }

  // 4. Adaptive Bitrate Factor: low-bitrate streams decode faster across keyframe gaps
  // when hardware decoding is available; high-bitrate streams tighten the safe gap.
  if (
    typeof bitrateMbps === "number" &&
    bitrateMbps > 0 &&
    !isHardwareConstrained
  ) {
    const baselineBitrate = 4.5 * clampedRatio;
    const bitrateFactor = Math.max(
      0.7,
      Math.min(2.2, Math.sqrt(baselineBitrate / bitrateMbps)),
    );
    safeGap *= bitrateFactor;
  }

  // Clamp: minimum 1.5s (for high-fps 4K), maximum 12.0s (for lightweight streams)
  return parseFloat(Math.min(12.0, Math.max(1.5, safeGap)).toFixed(1));
}

/**
 * Calculates a dynamic seek delay threshold (in ms) tailored to client hardware,
 * browser capability, video resolution, RAM buffer status, and keyframe distance.
 * The loader will only activate if a seek exceeds this hardware-calibrated budget.
 */
export function getDynamicSeekDelayThreshold({
  video,
  targetTime,
  keyframes,
  fps = 30,
  isHardwareConstrained = false,
}: {
  video?: HTMLVideoElement | null;
  targetTime: number;
  keyframes?: number[] | null;
  fps?: number | null;
  isHardwareConstrained?: boolean;
}): number {
  const { cores, ram } = getDeviceSpecs();

  const width = video?.videoWidth || 1920;
  const height = video?.videoHeight || 1080;
  const pixelRatio = (width * height) / (1920 * 1080);
  const effectiveFps = fps ?? 30;

  // 1. Base hardware latency budget:
  let baseMs = 180;
  if (cores >= 8 && ram >= 8 && !isHardwareConstrained) {
    baseMs = 120;
  } else if (cores < 4 || ram < 4 || isHardwareConstrained) {
    baseMs = 260;
  }

  // 2. Resolution & FPS scaling:
  if (pixelRatio > 1.5) {
    baseMs *= 1.3;
  } else if (pixelRatio < 0.6) {
    baseMs *= 0.8;
  }
  if (effectiveFps > 45) {
    baseMs *= 1.15;
  }

  // 3. Browser RAM Buffer status:
  let isBuffered = false;
  if (video && video.buffered && video.buffered.length > 0) {
    for (let i = 0; i < video.buffered.length; i++) {
      if (
        targetTime >= video.buffered.start(i) - 0.05 &&
        targetTime <= video.buffered.end(i) + 0.05
      ) {
        isBuffered = true;
        break;
      }
    }
  }

  // 4. Keyframe distance factor:
  let keyframeDistance = 0;
  if (keyframes && keyframes.length > 0) {
    let nearestPreceding = 0;
    for (const kf of keyframes) {
      if (kf <= targetTime) {
        nearestPreceding = kf;
      } else {
        break;
      }
    }
    keyframeDistance = Math.max(0, targetTime - nearestPreceding);
  }

  if (isBuffered && keyframeDistance < 0.5) {
    return Math.round(Math.max(80, baseMs * 0.7));
  }

  if (keyframeDistance > 2.0) {
    return Math.round(Math.min(450, baseMs * 1.5));
  }

  return Math.round(Math.min(350, Math.max(100, baseMs)));
}
