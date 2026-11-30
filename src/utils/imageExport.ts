import type { Mask, CropBox } from "@/utils/types";
import { calculateMaskRadius, calculatePixelateScale } from "@/utils/processor";

interface ProcessImageEditsOptions {
  imageFile: File | Blob;
  masks: Mask[];
  cropBox: CropBox | null;
}

/**
 * Applies color and pixelation masks, as well as cropping, directly onto an image via 2D Canvas.
 */
export async function processImageEdits({
  imageFile,
  masks,
  cropBox,
}: ProcessImageEditsOptions): Promise<string> {
  const img = new Image();
  const imgBlobUrl = URL.createObjectURL(imageFile);
  img.src = imgBlobUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (err) => reject(err);
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2d context available for image processing");

    ctx.drawImage(img, 0, 0);
    ctx.imageSmoothingEnabled = false;

    masks.forEach((m) => {
      ctx.save();
      const r = calculateMaskRadius(m.width, m.height, m.radius);
      if (m.type === "color") {
        ctx.fillStyle = m.color || "#ffffff";
        if (r > 0) {
          ctx.beginPath();
          ctx.roundRect(m.x, m.y, m.width, m.height, r);
          ctx.fill();
        } else {
          ctx.fillRect(m.x, m.y, m.width, m.height);
        }
      } else if (m.type === "blur") {
        const blurPx = Math.max(1, m.blurRadius ?? 20);
        // Pad source so blur has real pixels at edges
        const pad = Math.ceil(blurPx * 2);
        const srcX = Math.max(0, m.x - pad);
        const srcY = Math.max(0, m.y - pad);
        const srcW = Math.min(img.naturalWidth - srcX, m.width + pad * 2);
        const srcH = Math.min(img.naturalHeight - srcY, m.height + pad * 2);
        ctx.beginPath();
        if (r > 0) {
          ctx.roundRect(m.x, m.y, m.width, m.height, r);
        } else {
          ctx.rect(m.x, m.y, m.width, m.height);
        }
        ctx.clip();
        const clampedBlur = Math.min(blurPx, Math.min(m.width, m.height) / 2);
        ctx.filter = `blur(${clampedBlur}px)`;
        if (srcW > 0 && srcH > 0) {
          ctx.drawImage(img, srcX, srcY, srcW, srcH, srcX, srcY, srcW, srcH);
        }
        ctx.filter = "none";
      } else {
        const { sw: sx, sh: sy } = calculatePixelateScale(
          m.width,
          m.height,
          m.pixelSize,
        );

        const offscreen = document.createElement("canvas");
        offscreen.width = sx;
        offscreen.height = sy;
        const offCtx = offscreen.getContext("2d");
        if (!offCtx) {
          ctx.restore();
          return;
        }

        offCtx.drawImage(img, m.x, m.y, m.width, m.height, 0, 0, sx, sy);

        if (r > 0) {
          ctx.beginPath();
          ctx.roundRect(m.x, m.y, m.width, m.height, r);
          ctx.clip();
        }
        ctx.drawImage(offscreen, 0, 0, sx, sy, m.x, m.y, m.width, m.height);
      }
      ctx.restore();
    });

    let finalCanvas = canvas;
    if (cropBox) {
      finalCanvas = document.createElement("canvas");
      finalCanvas.width = Math.max(1, Math.round(cropBox.width));
      finalCanvas.height = Math.max(1, Math.round(cropBox.height));
      const cropCtx = finalCanvas.getContext("2d");
      if (cropCtx) {
        cropCtx.drawImage(
          canvas,
          -Math.round(cropBox.x),
          -Math.round(cropBox.y),
        );
      }
    }

    return finalCanvas.toDataURL("image/jpeg", 0.95);
  } finally {
    URL.revokeObjectURL(imgBlobUrl);
  }
}
