import { Mask, CropBox } from "@/utils/types";
import { calculateMaskRadius, calculatePixelateScale } from "@/utils/processor";
import { isFullFrameCrop } from "@/utils/geometry";

interface CaptureSnapshotOptions {
  player: HTMLVideoElement | HTMLImageElement;
  masks: Mask[];
  cropBox: CropBox | null;
  mediaFile: File | null;
}

/**
 * Captures an exact snapshot of the current video or image frame at the playhead,
 * baking in all active pixelation/color masks and crop boundaries at native resolution,
 * and directly triggers browser download.
 */
export async function captureAndDownloadSnapshot({
  player,
  masks,
  cropBox,
  mediaFile,
  copyToClipboard = false,
}: CaptureSnapshotOptions & { copyToClipboard?: boolean }): Promise<boolean> {
  const isVideo = player instanceof HTMLVideoElement;
  const width = isVideo ? player.videoWidth : player.naturalWidth;
  const height = isVideo ? player.videoHeight : player.naturalHeight;

  if (!width || !height) {
    return false;
  }

  // Ensure video element has finished seeking and painted the target frame
  if (isVideo) {
    if (player.seeking || player.readyState < 2) {
      await new Promise<void>((resolve) => {
        let settled = false;
        let timeoutId: NodeJS.Timeout | null = null;
        const cleanup = () => {
          if (timeoutId) clearTimeout(timeoutId);
          player.removeEventListener("seeked", check);
          player.removeEventListener("canplay", check);
          player.removeEventListener("timeupdate", check);
        };
        const check = () => {
          if (settled) return;
          if (!player.seeking && player.readyState >= 2) {
            settled = true;
            cleanup();
            resolve();
          }
        };
        player.addEventListener("seeked", check);
        player.addEventListener("canplay", check);
        player.addEventListener("timeupdate", check);
        timeoutId = setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            resolve();
          }
        }, 3500);
      });

      // If decoder is still seeking or data is unavailable after timeout, abort to prevent capturing stale texture
      if (player.seeking || player.readyState < 2) {
        return false;
      }
    }

    if ("requestVideoFrameCallback" in player) {
      await new Promise<void>((resolve) => {
        let done = false;
        (player as HTMLVideoElement).requestVideoFrameCallback(() => {
          if (done) return;
          done = true;
          resolve();
        });
        setTimeout(() => {
          if (done) return;
          done = true;
          resolve();
        }, 200);
      });
    } else {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;

  ctx.drawImage(player, 0, 0, width, height);

  const currentTime = isVideo ? player.currentTime : 0;
  const activeMasks = masks.filter((m) => {
    if (!isVideo) return true;
    return currentTime >= m.startTime - 0.05 && currentTime <= m.endTime + 0.05;
  });

  activeMasks.forEach((m) => {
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
    } else {
      const { sw, sh } = calculatePixelateScale(m.width, m.height, m.pixelSize);
      const offscreen = document.createElement("canvas");
      offscreen.width = Math.max(1, sw);
      offscreen.height = Math.max(1, sh);
      const offCtx = offscreen.getContext("2d");

      if (offCtx) {
        offCtx.drawImage(
          canvas,
          m.x,
          m.y,
          m.width,
          m.height,
          0,
          0,
          offscreen.width,
          offscreen.height,
        );
        if (r > 0) {
          ctx.beginPath();
          ctx.roundRect(m.x, m.y, m.width, m.height, r);
          ctx.clip();
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          offscreen,
          0,
          0,
          offscreen.width,
          offscreen.height,
          m.x,
          m.y,
          m.width,
          m.height,
        );
      }
    }
    ctx.restore();
  });

  let finalCanvas = canvas;
  if (
    cropBox &&
    cropBox.width > 0 &&
    cropBox.height > 0 &&
    !isFullFrameCrop(cropBox, width, height)
  ) {
    finalCanvas = document.createElement("canvas");
    finalCanvas.width = Math.max(1, Math.round(cropBox.width));
    finalCanvas.height = Math.max(1, Math.round(cropBox.height));
    const cropCtx = finalCanvas.getContext("2d");
    if (cropCtx) {
      cropCtx.drawImage(canvas, -Math.round(cropBox.x), -Math.round(cropBox.y));
    }
  }

  const rawBase = mediaFile?.name || (isVideo ? "video" : "image");
  const baseName = rawBase.replace(/\.[^/.]+$/, "");
  let timeStamp = "";
  if (isVideo) {
    const mins = Math.floor(currentTime / 60);
    const secs = Math.floor(currentTime % 60);
    const ms = Math.floor((currentTime % 1) * 100);
    timeStamp = `_${String(mins).padStart(2, "0")}-${String(secs).padStart(2, "0")}.${String(ms).padStart(2, "0")}`;
  }
  const appSlug = (process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator")
    .toLowerCase()
    .replace(/\s+/g, "-");
  const fileName = `${baseName}_${appSlug}_snapshot${timeStamp}.png`;

  return new Promise<boolean>((resolve) => {
    finalCanvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      if (copyToClipboard) {
        try {
          if (
            typeof ClipboardItem !== "undefined" &&
            navigator.clipboard?.write
          ) {
            await navigator.clipboard.write([
              new ClipboardItem({ "image/png": blob }),
            ]);
            resolve(true);
            return;
          }
        } catch {}
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      resolve(true);
    }, "image/png");
  });
}
