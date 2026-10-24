import { Mask, CropBox } from "@/utils/types";

export const ASPECT_RATIO_PRESETS = [
  { name: "16:9", val: 16 / 9 },
  { name: "9:16", val: 9 / 16 },
  { name: "1:1", val: 1 },
  { name: "4:3", val: 4 / 3 },
  { name: "3:4", val: 3 / 4 },
] as const;

/**
 * Calculates letterbox / pillarbox aspect-fit dimensions for a media container.
 */
export function calculateAspectFit(
  containerWidth: number,
  containerHeight: number,
  mediaWidth: number,
  mediaHeight: number,
  edgeInset: number = 0,
): { width: number; height: number; left: number; top: number } {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    mediaWidth <= 0 ||
    mediaHeight <= 0
  ) {
    return { width: 0, height: 0, left: 0, top: 0 };
  }

  const vRatio = mediaWidth / mediaHeight;
  const paddedWidth = Math.max(0, containerWidth - edgeInset * 2);
  const paddedHeight = Math.max(0, containerHeight - edgeInset * 2);
  const cRatio = paddedWidth / paddedHeight;

  let width: number, height: number, top: number, left: number;
  if (vRatio > cRatio) {
    width = paddedWidth;
    height = width / vRatio;
    left = edgeInset;
    top = edgeInset + (paddedHeight - height) / 2;
  } else {
    height = paddedHeight;
    width = height * vRatio;
    top = edgeInset;
    left = edgeInset + (paddedWidth - width) / 2;
  }

  return { width, height, left, top };
}

/**
 * Maps pixel coordinates from the container space to media/video coordinate space.
 */
export function toVideoSpace(
  px: number,
  py: number,
  videoRect: { width: number; height: number } | null,
  mediaDimensions: { width: number; height: number },
): { x: number; y: number } {
  if (!videoRect || videoRect.width <= 0 || videoRect.height <= 0) {
    return { x: px, y: py };
  }
  return {
    x: (px * mediaDimensions.width) / videoRect.width,
    y: (py * mediaDimensions.height) / videoRect.height,
  };
}

/**
 * Performs a point-in-polygon / point-in-rect hit test against active masks.
 */
export function hitTestMask(
  px: number,
  py: number,
  masks: Mask[],
  videoRect: { width: number; height: number } | null,
  mediaDimensions: { width: number; height: number },
  currentTime?: number,
): Mask | null {
  if (!videoRect || videoRect.width <= 0 || videoRect.height <= 0) {
    return null;
  }

  const { x: vx, y: vy } = toVideoSpace(px, py, videoRect, mediaDimensions);

  for (let i = masks.length - 1; i >= 0; i--) {
    const m = masks[i];
    if (currentTime !== undefined) {
      if (
        currentTime < m.startTime - 0.001 ||
        currentTime > m.endTime + 0.001
      ) {
        continue;
      }
    }
    if (vx >= m.x && vx <= m.x + m.width && vy >= m.y && vy <= m.y + m.height) {
      return m;
    }
  }
  return null;
}

/**
 * Matches an aspect ratio string based on width and height.
 */
export function matchAspectRatio(
  mediaWidth: number,
  mediaHeight: number,
  tolerance: number = 0.05,
): string {
  if (!mediaWidth || !mediaHeight) return "Original";
  const ratio = mediaWidth / mediaHeight;
  let matched = "Original";
  let bestDiff = tolerance;

  for (const p of ASPECT_RATIO_PRESETS) {
    const diff = Math.abs(ratio - p.val);
    if (diff < bestDiff) {
      matched = p.name;
      bestDiff = diff;
    }
  }
  return matched;
}

/**
 * Calculates a centered crop box conforming to a specified aspect ratio.
 */
export function calculateCenteredCropBox(
  mediaWidth: number,
  mediaHeight: number,
  aspectRatio: string | number,
): CropBox {
  if (!mediaWidth || !mediaHeight) {
    return { x: 0, y: 0, width: mediaWidth || 1, height: mediaHeight || 1 };
  }

  if (aspectRatio === "Original") {
    return { x: 0, y: 0, width: mediaWidth, height: mediaHeight };
  }

  let ratioVal: number;
  if (typeof aspectRatio === "number") {
    ratioVal = aspectRatio;
  } else {
    const [num, den] = aspectRatio.split(":").map(Number);
    ratioVal = num && den ? num / den : mediaWidth / mediaHeight;
  }

  let cw = mediaWidth;
  let ch = Math.round(cw / ratioVal);

  if (ch > mediaHeight) {
    ch = mediaHeight;
    cw = Math.round(ch * ratioVal);
  }

  const cx = Math.round((mediaWidth - cw) / 2);
  const cy = Math.round((mediaHeight - ch) / 2);

  return { x: cx, y: cy, width: cw, height: ch };
}

/**
 * Clamps box coordinates so it remains strictly inside given rectangular bounds.
 */
export function clampBoxPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  bounds: { x: number; y: number; width: number; height: number },
): { x: number; y: number } {
  const clampedX = Math.max(
    bounds.x,
    Math.min(x, bounds.x + bounds.width - width),
  );
  const clampedY = Math.max(
    bounds.y,
    Math.min(y, bounds.y + bounds.height - height),
  );
  return { x: Math.round(clampedX), y: Math.round(clampedY) };
}

/**
 * Calculates rectangle from start and current cursor points when dragging/drawing.
 */
export function calculateDrawingBox(
  start: { x: number; y: number },
  current: { x: number; y: number },
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.min(current.x, start.x),
    y: Math.min(current.y, start.y),
    w: Math.abs(current.x - start.x),
    h: Math.abs(current.y - start.y),
  };
}
