import { Cut } from "@/utils/types";

/**
 * Calculates cumulative cut duration up to a given original timestamp.
 */
export function computeCutOffset(originalTime: number, cuts: Cut[]): number {
  const sortedCuts = [...cuts].sort((a, b) => a.startTime - b.startTime);
  let cutSoFar = 0;
  for (const cut of sortedCuts) {
    if (cut.endTime <= originalTime) {
      cutSoFar += cut.endTime - cut.startTime;
    } else if (cut.startTime < originalTime) {
      cutSoFar += originalTime - cut.startTime;
    }
  }
  return cutSoFar;
}

/**
 * Calculates 2-pixel aligned bounds (required by H.264 video encoders) clamped to max bounds.
 */
export function calculateEvenBounds(
  x: number,
  y: number,
  w: number,
  h: number,
  maxW: number = 0,
  maxH: number = 0,
): { x: number; y: number; w: number; h: number } {
  let cx = x;
  let cy = y;
  let cw = w;
  let ch = h;

  if (maxW > 0 && maxH > 0) {
    if (cx < 0) {
      cw += cx;
      cx = 0;
    }
    if (cy < 0) {
      ch += cy;
      cy = 0;
    }
    if (cx + cw > maxW) {
      cw = maxW - cx;
    }
    if (cy + ch > maxH) {
      ch = maxH - cy;
    }
  }

  if (cw < 2 || ch < 2) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }

  let evenW = Math.max(2, Math.round(cw / 2) * 2);
  let evenH = Math.max(2, Math.round(ch / 2) * 2);
  let evenX = Math.max(0, Math.round(cx / 2) * 2);
  let evenY = Math.max(0, Math.round(cy / 2) * 2);

  if (maxW > 0 && maxH > 0) {
    if (evenX + evenW > maxW) {
      evenW = Math.max(2, Math.floor((maxW - evenX) / 2) * 2);
      if (evenX + evenW > maxW)
        evenX = Math.max(0, Math.floor((maxW - evenW) / 2) * 2);
    }
    if (evenY + evenH > maxH) {
      evenH = Math.max(2, Math.floor((maxH - evenY) / 2) * 2);
      if (evenY + evenH > maxH)
        evenY = Math.max(0, Math.floor((maxH - evenH) / 2) * 2);
    }
  }

  return { x: evenX, y: evenY, w: evenW, h: evenH };
}

/**
 * Calculates downscaled dimensions for pixelation filters.
 */
export function calculatePixelateScale(
  width: number,
  height: number,
  pixelSize: number = 10,
): { sw: number; sh: number } {
  const sw = Math.max(2, Math.round(width / pixelSize / 2) * 2);
  const sh = Math.max(2, Math.round(height / pixelSize / 2) * 2);
  return { sw, sh };
}

/**
 * Calculates corner radius in pixels from a 0-100 percentage of half the minimum dimension.
 */
export function calculateMaskRadius(
  width: number,
  height: number,
  radiusPercent: number = 0,
): number {
  if (!radiusPercent || radiusPercent <= 0) return 0;
  return (radiusPercent / 100) * (Math.min(width, height) / 2);
}
