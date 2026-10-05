import { Mask } from "@/types";

export const ASPECT_RATIO_PRESETS = [
  { name: "16:9", val: 16 / 9 },
  { name: "9:16", val: 9 / 16 },
  { name: "1:1", val: 1 },
  { name: "4:3", val: 4 / 3 },
  { name: "3:4", val: 3 / 4 },
] as const;

export const clampToVideo = (
  clientX: number,
  clientY: number,
  videoRect: DOMRect | null,
) => {
  if (!videoRect) return { x: 0, y: 0 };
  return {
    x: Math.max(0, Math.min(clientX - videoRect.left, videoRect.width)),
    y: Math.max(0, Math.min(clientY - videoRect.top, videoRect.height)),
  };
};

export const toVideoSpace = (
  px: number,
  py: number,
  videoRect: DOMRect | null,
  mediaWidth: number,
  mediaHeight: number,
) => {
  if (!videoRect || !mediaWidth || !mediaHeight) return { x: px, y: py };
  return {
    x: (px * mediaWidth) / videoRect.width,
    y: (py * mediaHeight) / videoRect.height,
  };
};

export const hitTest = (
  px: number,
  py: number,
  masks: Mask[],
  videoRect: DOMRect | null,
  mediaWidth: number,
  mediaHeight: number,
): Mask | null => {
  if (!videoRect || !mediaWidth || !mediaHeight) return null;
  const vx = (px * mediaWidth) / videoRect.width;
  const vy = (py * mediaHeight) / videoRect.height;

  for (let i = masks.length - 1; i >= 0; i--) {
    const m = masks[i];
    if (vx >= m.x && vx <= m.x + m.width && vy >= m.y && vy <= m.y + m.height) {
      return m;
    }
  }
  return null;
};
