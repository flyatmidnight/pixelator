import type { CropBox, MediaElement, Rect } from "@/utils/types";
import { getMediaDimensions } from "@/utils/media";
import { matchAspectRatio } from "@/utils/geometry";

/**
 * Calculates interaction boundaries clamped within video bounds or locked crop box.
 */
export function getInteractionBounds(
  videoRect: Rect | null,
  cropBox: CropBox | null,
  isCropLocked: boolean,
  media: MediaElement,
) {
  let minX = 0;
  let maxX = videoRect ? videoRect.width : 0;
  let minY = 0;
  let maxY = videoRect ? videoRect.height : 0;

  if (isCropLocked && cropBox && videoRect && media) {
    const { width: mediaWidth, height: mediaHeight } =
      getMediaDimensions(media);
    minX = (cropBox.x / mediaWidth) * videoRect.width;
    maxX = ((cropBox.x + cropBox.width) / mediaWidth) * videoRect.width;
    minY = (cropBox.y / mediaHeight) * videoRect.height;
    maxY = ((cropBox.y + cropBox.height) / mediaHeight) * videoRect.height;
  }

  return { minX, maxX, minY, maxY };
}

/**
 * Gets bounding box limits for mask manipulation depending on whether crop is locked.
 */
export function getBoundingLimits(
  media: MediaElement,
  isCropLocked: boolean,
  cropBox: CropBox | null,
): CropBox {
  if (isCropLocked && cropBox) {
    return cropBox;
  }
  const { width, height } = getMediaDimensions(media);
  return { x: 0, y: 0, width, height };
}

/**
 * Matches an active crop box's aspect ratio against known presets or original media aspect ratio.
 */
export function matchPresetAspectRatio(
  currentBox: CropBox,
  mediaWidth?: number,
  mediaHeight?: number,
): string {
  return matchAspectRatio(
    currentBox.width,
    currentBox.height,
    mediaWidth,
    mediaHeight,
  );
}
