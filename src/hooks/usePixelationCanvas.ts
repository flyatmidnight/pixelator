import { useEffect, useRef } from "react";
import { getMediaDimensions, getMediaCurrentTime } from "@/utils/media";
import { UsePixelationCanvasProps } from "@/utils/types";

export function usePixelationCanvas({
  canvasRef,
  playerRef,
  masksRef,
  isVideo,
  lastScrubTimeRef,
  selectedMaskId,
  isPaused,
  isFrameLoading,
}: UsePixelationCanvasProps) {
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const offscreen = document.createElement("canvas");
    const offCtx = offscreen.getContext("2d");

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      const media = playerRef.current;

      if (!media || !offCtx) return;

      const { width: mediaWidth, height: mediaHeight } =
        getMediaDimensions(media);

      if (!canvas || !mediaWidth) return;
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (!cw || !ch) return;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, cw, ch);

      const vidTime = getMediaCurrentTime(media);
      if (
        isVideo &&
        media instanceof HTMLVideoElement &&
        (media.readyState < 2 || media.seeking || Boolean(isFrameLoading))
      )
        return;

      // Skip rendering if no masks exist
      if (masksRef.current.length === 0) {
        if (canvas.width !== 0) {
          canvas.width = 0;
          canvas.height = 0;
        }
        return;
      }

      const now = isVideo
        ? lastScrubTimeRef && lastScrubTimeRef.current !== undefined
          ? lastScrubTimeRef.current
          : vidTime
        : 0;
      const scaleX = cw / mediaWidth;
      const scaleY = ch / mediaHeight;

      masksRef.current.forEach((mask) => {
        const inVidTime =
          vidTime >= mask.startTime - 0.05 && vidTime <= mask.endTime + 0.05;
        const inNowTime =
          now >= mask.startTime - 0.05 && now <= mask.endTime + 0.05;
        if (
          isVideo &&
          media instanceof HTMLVideoElement &&
          !inVidTime &&
          !inNowTime
        ) {
          return;
        }

        const dx = mask.x * scaleX;
        const dy = mask.y * scaleY;
        const dw = mask.width * scaleX;
        const dh = mask.height * scaleY;
        if (dw < 2 || dh < 2) return;

        const scaledRadius = mask.radius
          ? (mask.radius / 100) * (Math.min(dw, dh) / 2)
          : 0;

        if (mask.type === "color") {
          ctx.save();
          ctx.fillStyle = mask.color || "#ffffff";
          if (scaledRadius > 0) {
            ctx.beginPath();
            ctx.roundRect(dx, dy, dw, dh, scaledRadius);
            ctx.fill();
          } else {
            ctx.fillRect(dx, dy, dw, dh);
          }
          ctx.restore();
          return;
        }

        if (mask.type === "blur") {
          const blurPx = Math.max(1, mask.blurRadius ?? 20);
          // Pad source so blur has real pixels at edges
          const srcPad = Math.ceil(blurPx * 2);
          const srcX = Math.max(0, mask.x - srcPad);
          const srcY = Math.max(0, mask.y - srcPad);
          const srcW = Math.min(mediaWidth - srcX, mask.width + srcPad * 2);
          const srcH = Math.min(mediaHeight - srcY, mask.height + srcPad * 2);
          if (srcW < 1 || srcH < 1) return;
          const dstX = srcX * scaleX;
          const dstY = srcY * scaleY;
          const dstW = srcW * scaleX;
          const dstH = srcH * scaleY;
          const canvasBlur = Math.min(blurPx * scaleX, Math.min(dw, dh) / 2);
          ctx.save();
          ctx.beginPath();
          if (scaledRadius > 0) {
            ctx.roundRect(dx, dy, dw, dh, scaledRadius);
          } else {
            ctx.rect(dx, dy, dw, dh);
          }
          ctx.clip();
          ctx.filter = `blur(${canvasBlur.toFixed(1)}px)`;
          try {
            ctx.drawImage(
              media,
              srcX,
              srcY,
              srcW,
              srcH,
              dstX,
              dstY,
              dstW,
              dstH,
            );
          } catch {}
          ctx.filter = "none";
          ctx.restore();
          return;
        }

        const pixelSize = mask.pixelSize || 10;
        const bw = Math.max(1, Math.floor(mask.width / pixelSize));
        const bh = Math.max(1, Math.floor(mask.height / pixelSize));

        if (offscreen.width !== bw) offscreen.width = bw;
        if (offscreen.height !== bh) offscreen.height = bh;

        try {
          offCtx.drawImage(
            media,
            mask.x,
            mask.y,
            mask.width,
            mask.height,
            0,
            0,
            bw,
            bh,
          );
          ctx.save();
          if (scaledRadius > 0) {
            ctx.beginPath();
            ctx.roundRect(dx, dy, dw, dh, scaledRadius);
            ctx.clip();
          }
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(offscreen, 0, 0, bw, bh, dx, dy, dw, dh);
          ctx.restore();
        } catch {}
      });
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    isVideo,
    canvasRef,
    playerRef,
    masksRef,
    lastScrubTimeRef,
    selectedMaskId,
    isPaused,
    isFrameLoading,
  ]);
}
