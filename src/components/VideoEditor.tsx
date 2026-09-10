"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Mask, Cut, Marker, CropBox } from "@/app/page";
import Timeline from "./Timeline";
import { useProcessor } from "@/hooks/useProcessor";
import { Settings } from "lucide-react";

/** How many video pixels form one mosaic block */
const PIXEL_SIZE = 10;

export default function VideoEditor({
  videoFile,
  videoUrl,
  masks,
  setMasks,
  cuts,
  setCuts,
  cutsEnabled,
  setCutsEnabled,
  markers,
  setMarkers,
  cropBox,
  setCropBox,
  aspectRatio,
  setAspectRatio,
  commitHistory,
  isVideo = true,
}: {
  videoFile: File | null;
  videoUrl: string;
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  cuts: Cut[];
  setCuts: React.Dispatch<React.SetStateAction<Cut[]>>;
  cutsEnabled: boolean;
  setCutsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  markers: Marker[];
  setMarkers: React.Dispatch<React.SetStateAction<Marker[]>>;
  cropBox: CropBox | null;
  setCropBox: React.Dispatch<React.SetStateAction<CropBox | null>>;
  aspectRatio: string;
  setAspectRatio: React.Dispatch<React.SetStateAction<string>>;
  commitHistory: () => void;
  isVideo?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<HTMLVideoElement | HTMLImageElement | null>(null);
  const timeDisplayRef = useRef<HTMLDivElement>(null);
  const masksContainerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const { processing, progress, outputUrl, setOutputUrl, handleProcess } =
    useProcessor({
      videoFile,
      masks,
      cuts,
      cutsEnabled,
      cropBox,
      isVideo,
    });

  // Reset outputUrl (which changes Download back to Generate) on any edit
  const prevDepsRef = useRef("");
  useEffect(() => {
    const currentDeps = JSON.stringify({ masks, cuts, cropBox, aspectRatio });
    if (prevDepsRef.current && prevDepsRef.current !== currentDeps) {
      if (outputUrl !== null) {
        setOutputUrl(null);
      }
    }
    prevDepsRef.current = currentDeps;
  }, [masks, cuts, cropBox, aspectRatio, outputUrl, setOutputUrl]);

  // Keep a ref copy of masks so the RAF loop never has stale data
  const masksRef = useRef<Mask[]>(masks);
  useEffect(() => {
    masksRef.current = masks;
  }, [masks]);

  const [isPaused, setIsPaused] = useState(true);
  const pausedRef = useRef(isPaused);
  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  const [duration, setDuration] = useState(0);
  const [videoRect, setVideoRect] = useState<DOMRect | null>(null);
  const [isCropLocked, setIsCropLocked] = useState(false);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);

  // Drawing a new mask
  const isDrawingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });
  const [drawBox, setDrawBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Dragging an existing mask
  const isDraggingRef = useRef(false);
  const dragIdRef = useRef<string | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 }); // offset in video-pixel coords

  // Resizing a mask
  const isResizingRef = useRef(false);
  const resizeIdRef = useRef<string | null>(null);
  const resizeTypeRef = useRef<string | null>(null);

  // Crop box drag/resize
  const isCropDraggingRef = useRef(false);
  const cropDragOffsetRef = useRef({ x: 0, y: 0 });
  const isCropResizingRef = useRef(false);
  const cropResizeTypeRef = useRef<string | null>(null);

  // Update video rect periodically or on resize to align overlay perfectly with letterboxed media
  const updateVideoRect = useCallback(() => {
    const media = playerRef.current;
    const container = containerRef.current;
    const mediaWidth = isVideo
      ? (media as HTMLVideoElement)?.videoWidth
      : (media as HTMLImageElement)?.naturalWidth;
    const mediaHeight = isVideo
      ? (media as HTMLVideoElement)?.videoHeight
      : (media as HTMLImageElement)?.naturalHeight;

    if (media && container && mediaWidth && mediaHeight) {
      const vRatio = mediaWidth / mediaHeight;
      const cRect = container.getBoundingClientRect();
      const cRatio = cRect.width / cRect.height;

      let width, height, top, left;
      if (vRatio > cRatio) {
        width = cRect.width;
        height = width / vRatio;
        left = 0;
        top = (cRect.height - height) / 2;
      } else {
        height = cRect.height;
        width = height * vRatio;
        top = 0;
        left = (cRect.width - width) / 2;
      }

      setVideoRect(new DOMRect(left, top, width, height));
    }
  }, [isVideo]);

  useEffect(() => {
    window.addEventListener("resize", updateVideoRect);
    const interval = setInterval(updateVideoRect, 500); // Poll for layout shifts (e.g. fullscreen)
    return () => {
      window.removeEventListener("resize", updateVideoRect);
      clearInterval(interval);
    };
  }, [updateVideoRect]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");
    const ms = Math.floor((seconds % 1) * 1000)
      .toString()
      .padStart(3, "0");
    return `${m}:${s}.${ms}`;
  };

  // ─── Pixelation render loop and time sync ────────────────────────────────
  useEffect(() => {
    const offscreen = document.createElement("canvas");
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true })!;

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      const media = playerRef.current;

      if (!media) return;

      const mediaWidth = isVideo
        ? (media as HTMLVideoElement).videoWidth
        : (media as HTMLImageElement).naturalWidth;
      const mediaHeight = isVideo
        ? (media as HTMLVideoElement).videoHeight
        : (media as HTMLImageElement).naturalHeight;

      if (!canvas || !mediaWidth) return;
      if (isVideo && (media as HTMLVideoElement).readyState < 2) return;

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

      const now = isVideo ? (media as HTMLVideoElement).currentTime : 0;
      const scaleX = cw / mediaWidth;
      const scaleY = ch / mediaHeight;

      masksRef.current.forEach((mask) => {
        // Show mask pixelation only if active at the current time
        // We use a strict 1ms tolerance to fix floating point math equality without causing visual bleed
        if (now < mask.startTime - 0.001 || now > mask.endTime + 0.001) return;

        const dx = mask.x * scaleX;
        const dy = mask.y * scaleY;
        const dw = mask.width * scaleX;
        const dh = mask.height * scaleY;
        if (dw < 2 || dh < 2) return;

        const scaledRadius = (mask.radius || 0) * ((scaleX + scaleY) / 2);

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

        const bw = Math.max(1, Math.floor(mask.width / PIXEL_SIZE));
        const bh = Math.max(1, Math.floor(mask.height / PIXEL_SIZE));

        offscreen.width = bw;
        offscreen.height = bh;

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
        } catch {
          // Ignore canvas tainted errors if they occur
        }
      });
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isVideo]);

  // Playback state syncing and high-performance DOM updates
  useEffect(() => {
    if (!isVideo) {
      setIsPaused(true);
      return;
    }

    const video = playerRef.current as HTMLVideoElement;
    if (!video) return;

    const handlePlay = () => setIsPaused(false);
    const handlePause = () => setIsPaused(true);

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);

    let rafId: number;
    let lastSkippedCutId: string | null = null;

    const updateDOM = () => {
      if (playerRef.current && isVideo) {
        const videoElement = playerRef.current as HTMLVideoElement;
        const ct = videoElement.currentTime;

        // Active skip logic for cuts
        if (cutsEnabled && !videoElement.paused) {
          const activeCut = cuts.find(
            (c) => ct >= c.startTime && ct < c.endTime,
          );
          if (activeCut) {
            if (lastSkippedCutId !== activeCut.id) {
              // Add 0.01 to ensure we clear the cut boundary in case of exact floating point matches
              videoElement.currentTime = activeCut.endTime + 0.01;
              lastSkippedCutId = activeCut.id;
            }
          } else {
            lastSkippedCutId = null;
          }
        }

        // Sync time display instantly
        if (timeDisplayRef.current) {
          let expectedText = "";
          if (cutsEnabled && cuts.length > 0) {
            let totalCutTime = 0;
            cuts.forEach((c) => {
              totalCutTime += Math.abs(c.endTime - c.startTime);
            });
            const expectedDuration = Math.max(0, duration - totalCutTime);
            expectedText = ` (Exp: ${formatTime(expectedDuration)})`;
          }
          timeDisplayRef.current.innerText = `${formatTime(ct)} / ${formatTime(duration)}${expectedText}`;
        }

        // Sync mask visibility based on current time
        if (masksContainerRef.current) {
          const maskElements = masksContainerRef.current.children;
          masksRef.current.forEach((m, index) => {
            const el = maskElements[index] as HTMLElement;
            if (el) {
              if (ct >= m.startTime - 0.001 && ct <= m.endTime + 0.001) {
                el.style.display = "block";
              } else {
                el.style.display = "none";
              }
            }
          });
        }
      }
      rafId = requestAnimationFrame(updateDOM);
    };
    rafId = requestAnimationFrame(updateDOM);

    return () => {
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      cancelAnimationFrame(rafId);
    };
  }, [duration, masks, cuts, cutsEnabled, isVideo]);

  // ─── Helpers ───────────────────────────────────────────────────────────────
  const clampToVideo = useCallback(
    (clientX: number, clientY: number) => {
      const media = playerRef.current;
      if (!media || !videoRect) return { x: 0, y: 0 };
      return {
        x: Math.max(0, Math.min(clientX - videoRect.left, videoRect.width)),
        y: Math.max(0, Math.min(clientY - videoRect.top, videoRect.height)),
      };
    },
    [videoRect],
  );

  const toVideoSpace = useCallback(
    (px: number, py: number) => {
      const media = playerRef.current;
      if (!media || !videoRect) return { x: px, y: py };
      const mediaWidth = isVideo
        ? (media as HTMLVideoElement).videoWidth
        : (media as HTMLImageElement).naturalWidth;
      const mediaHeight = isVideo
        ? (media as HTMLVideoElement).videoHeight
        : (media as HTMLImageElement).naturalHeight;
      return {
        x: (px * mediaWidth) / videoRect.width,
        y: (py * mediaHeight) / videoRect.height,
      };
    },
    [videoRect, isVideo],
  );

  const hitTest = useCallback(
    (px: number, py: number): Mask | null => {
      const media = playerRef.current;
      if (!media || !videoRect) return null;
      const mediaWidth = isVideo
        ? (media as HTMLVideoElement).videoWidth
        : (media as HTMLImageElement).naturalWidth;
      const mediaHeight = isVideo
        ? (media as HTMLVideoElement).videoHeight
        : (media as HTMLImageElement).naturalHeight;
      const vx = (px * mediaWidth) / videoRect.width;
      const vy = (py * mediaHeight) / videoRect.height;

      for (let i = masksRef.current.length - 1; i >= 0; i--) {
        const m = masksRef.current[i];
        if (
          vx >= m.x &&
          vx <= m.x + m.width &&
          vy >= m.y &&
          vy <= m.y + m.height
        ) {
          return m;
        }
      }
      return null;
    },
    [videoRect, isVideo],
  );

  // ─── Document-level drag tracking ─────────────────────────────────────────
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      // If no mouse button is currently held (e.g. after a right-click release
      // which doesn't trigger mouseup), cancel all active drag/resize operations.
      if (e.buttons === 0) {
        isDraggingRef.current = false;
        dragIdRef.current = null;
        isResizingRef.current = false;
        resizeIdRef.current = null;
        resizeTypeRef.current = null;
        isDrawingRef.current = false;
        setDrawBox(null);
        isCropDraggingRef.current = false;
        isCropResizingRef.current = false;
        cropResizeTypeRef.current = null;
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const { x: cx, y: cy } = clampToVideo(
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
      if (isCropResizingRef.current && cropResizeTypeRef.current && cropBox) {
        const vid = toVideoSpace(cx, cy);
        const type = cropResizeTypeRef.current;
        setCropBox((prev) => {
          if (!prev) return prev;
          let { x, y, width, height } = prev;

          if (type.includes("l")) {
            const oldX = x;
            x = Math.min(vid.x, x + width - 20);
            width += oldX - x;
          }
          if (type.includes("r")) {
            width = Math.max(20, vid.x - x);
          }
          if (type.includes("t")) {
            const oldY = y;
            y = Math.min(vid.y, y + height - 20);
            height += oldY - y;
          }
          if (type.includes("b")) {
            height = Math.max(20, vid.y - y);
          }

          // Enforce aspect ratio if not Original/Custom
          if (aspectRatio !== "Original" && aspectRatio !== "Custom") {
            const [num, den] = aspectRatio.split(":").map(Number);
            const ratio = num / den;
            if (type.includes("l") || type.includes("r")) {
              height = width / ratio;
            } else {
              width = height * ratio;
            }
          }

          // Final clamp to ensure no part of the crop box is outside the video bounds
          const media = playerRef.current;
          const limitW =
            (isVideo
              ? (media as HTMLVideoElement)?.videoWidth
              : (media as HTMLImageElement)?.naturalWidth) || 1;
          const limitH =
            (isVideo
              ? (media as HTMLVideoElement)?.videoHeight
              : (media as HTMLImageElement)?.naturalHeight) || 1;

          if (x < 0) {
            width += x;
            x = 0;
          }
          if (y < 0) {
            height += y;
            y = 0;
          }
          if (x + width > limitW) {
            width = limitW - x;
          }
          if (y + height > limitH) {
            height = limitH - y;
          }

          return {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
          };
        });
        return;
      }

      if (isCropDraggingRef.current && cropBox) {
        const vid = toVideoSpace(cx, cy);
        setCropBox((prev) => {
          if (!prev) return prev;
          const media = playerRef.current;
          const limitW =
            (isVideo
              ? (media as HTMLVideoElement)?.videoWidth
              : (media as HTMLImageElement)?.naturalWidth) || 1;
          const limitH =
            (isVideo
              ? (media as HTMLVideoElement)?.videoHeight
              : (media as HTMLImageElement)?.naturalHeight) || 1;

          let newX = vid.x - cropDragOffsetRef.current.x;
          let newY = vid.y - cropDragOffsetRef.current.y;

          newX = Math.max(0, Math.min(newX, limitW - prev.width));
          newY = Math.max(0, Math.min(newY, limitH - prev.height));

          return {
            ...prev,
            x: Math.round(newX),
            y: Math.round(newY),
          };
        });
        return;
      }

      if (isDrawingRef.current) {
        setDrawBox({
          x: Math.min(cx, startPosRef.current.x),
          y: Math.min(cy, startPosRef.current.y),
          w: Math.abs(cx - startPosRef.current.x),
          h: Math.abs(cy - startPosRef.current.y),
        });
        return;
      }

      if (
        isResizingRef.current &&
        resizeIdRef.current &&
        resizeTypeRef.current
      ) {
        const vid = toVideoSpace(cx, cy);
        const type = resizeTypeRef.current;
        const resizeId = resizeIdRef.current;
        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== resizeId) return m;
            let { x, y, width, height } = m;

            if (type.includes("l")) {
              const oldX = x;
              x = Math.min(vid.x, x + width - 10);
              width += oldX - x;
            }
            if (type.includes("r")) {
              width = Math.max(10, vid.x - x);
            }
            if (type.includes("t")) {
              const oldY = y;
              y = Math.min(vid.y, y + height - 10);
              height += oldY - y;
            }
            if (type.includes("b")) {
              height = Math.max(10, vid.y - y);
            }

            return {
              ...m,
              x: Math.round(x),
              y: Math.round(y),
              width: Math.round(width),
              height: Math.round(height),
            };
          }),
        );
        return;
      }

      if (isDraggingRef.current && dragIdRef.current) {
        const vid = toVideoSpace(cx, cy);
        setMasks((prev) =>
          prev.map((m) =>
            m.id === dragIdRef.current
              ? {
                  ...m,
                  x: Math.round(vid.x - dragOffsetRef.current.x),
                  y: Math.round(vid.y - dragOffsetRef.current.y),
                }
              : m,
          ),
        );
      }
    };

    const onUp = (e: MouseEvent) => {
      let didChange = false;
      if (
        isDraggingRef.current ||
        isResizingRef.current ||
        isCropDraggingRef.current ||
        isCropResizingRef.current
      ) {
        didChange = true;
      }

      const container = containerRef.current;
      if (isDrawingRef.current && container) {
        isDrawingRef.current = false;
        const media = playerRef.current;
        if (media && videoRect) {
          const rect = container.getBoundingClientRect();
          const { x: cx, y: cy } = clampToVideo(
            e.clientX - rect.left,
            e.clientY - rect.top,
          );

          const bx = Math.min(cx, startPosRef.current.x);
          const by = Math.min(cy, startPosRef.current.y);
          const bw = Math.abs(cx - startPosRef.current.x);
          const bh = Math.abs(cy - startPosRef.current.y);

          if (bw > 10 && bh > 10) {
            didChange = true;
            const mediaWidth = isVideo
              ? (media as HTMLVideoElement).videoWidth
              : (media as HTMLImageElement).naturalWidth;
            const mediaHeight = isVideo
              ? (media as HTMLVideoElement).videoHeight
              : (media as HTMLImageElement).naturalHeight;
            const sx = mediaWidth / videoRect.width;
            const sy = mediaHeight / videoRect.height;
            const newMaskId = Math.random().toString(36).substring(7);
            setMasks((prev) => [
              ...prev,
              {
                id: newMaskId,
                x: Math.round(bx * sx),
                y: Math.round(by * sy),
                width: Math.round(bw * sx),
                height: Math.round(bh * sy),
                startTime: isVideo
                  ? (media as HTMLVideoElement).currentTime
                  : 0,
                endTime: isVideo
                  ? Math.min(
                      (media as HTMLVideoElement).duration,
                      (media as HTMLVideoElement).currentTime + 5,
                    )
                  : 9999,
              },
            ]);
            setSelectedMaskId(newMaskId);
          }
        }
        setDrawBox(null);
      }

      isDraggingRef.current = false;
      dragIdRef.current = null;
      isResizingRef.current = false;
      resizeIdRef.current = null;
      resizeTypeRef.current = null;
      isCropDraggingRef.current = false;
      isCropResizingRef.current = false;
      cropResizeTypeRef.current = null;

      if (didChange) {
        commitHistory();
      }
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [
    setMasks,
    videoRect,
    clampToVideo,
    toVideoSpace,
    isVideo,
    commitHistory,
    cropBox,
    aspectRatio,
    setCropBox,
  ]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      if (
        !isCropLocked ||
        !playerRef.current ||
        (isVideo && !(playerRef.current as HTMLVideoElement).paused) ||
        !videoRect
      )
        return;

      e.stopPropagation();
      e.preventDefault();

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left - videoRect.left;
      const cy = e.clientY - rect.top - videoRect.top;

      const hit = hitTest(cx, cy);
      if (hit) {
        setSelectedMaskId(hit.id);
        const vidPos = toVideoSpace(cx, cy);
        dragOffsetRef.current = {
          x: vidPos.x - hit.x,
          y: vidPos.y - hit.y,
        };
        isDraggingRef.current = true;
        dragIdRef.current = hit.id;
        return;
      } else {
        setSelectedMaskId(null);
      }

      startPosRef.current = { x: cx, y: cy };
      isDrawingRef.current = true;
      setDrawBox({ x: cx, y: cy, w: 0, h: 0 });
    },
    [videoRect, hitTest, toVideoSpace, isVideo, isCropLocked],
  );

  const handleResizeStart = (
    e: React.MouseEvent,
    maskId: string,
    type: string,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedMaskId(maskId);
    isResizingRef.current = true;
    resizeIdRef.current = maskId;
    resizeTypeRef.current = type;
  };

  const handleCropResizeStart = (e: React.MouseEvent, type: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    isCropResizingRef.current = true;
    cropResizeTypeRef.current = type;
    if (aspectRatio === "Original") {
      setAspectRatio("Custom");
    }
  };

  const renderCropHandles = () => {
    const handleSize = 16;
    const offset = -8;
    const handles = [
      {
        type: "t",
        cursor: "ns-resize",
        top: offset,
        left: 0,
        right: 0,
        height: handleSize,
      },
      {
        type: "b",
        cursor: "ns-resize",
        bottom: offset,
        left: 0,
        right: 0,
        height: handleSize,
      },
      {
        type: "l",
        cursor: "ew-resize",
        left: offset,
        top: 0,
        bottom: 0,
        width: handleSize,
      },
      {
        type: "r",
        cursor: "ew-resize",
        right: offset,
        top: 0,
        bottom: 0,
        width: handleSize,
      },
      {
        type: "tl",
        cursor: "nwse-resize",
        top: offset,
        left: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "tr",
        cursor: "nesw-resize",
        top: offset,
        right: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "bl",
        cursor: "nesw-resize",
        bottom: offset,
        left: offset,
        width: handleSize,
        height: handleSize,
      },
      {
        type: "br",
        cursor: "nwse-resize",
        bottom: offset,
        right: offset,
        width: handleSize,
        height: handleSize,
      },
    ];
    return handles.map((h, i) => (
      <div
        key={i}
        className="absolute z-10"
        style={{
          top: h.top,
          left: h.left,
          right: h.right,
          bottom: h.bottom,
          width: h.width,
          height: h.height,
          cursor: h.cursor,
          pointerEvents: "auto",
        }}
        onMouseDown={(e) => handleCropResizeStart(e, h.type)}
      />
    ));
  };
  const renderHandles = (maskId: string) => {
    const handles = [
      { type: "tl", cursor: "nwse-resize", top: -1, left: -1 },
      {
        type: "t",
        cursor: "ns-resize",
        top: -1,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "tr", cursor: "nesw-resize", top: -1, right: -1 },
      {
        type: "l",
        cursor: "ew-resize",
        top: "50%",
        left: -1,
        transform: "translateY(-50%)",
      },
      {
        type: "r",
        cursor: "ew-resize",
        top: "50%",
        right: -1,
        transform: "translateY(-50%)",
      },
      { type: "bl", cursor: "nesw-resize", bottom: -1, left: -1 },
      {
        type: "b",
        cursor: "ns-resize",
        bottom: -1,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "br", cursor: "nwse-resize", bottom: -1, right: -1 },
    ];
    return handles.map((h, i) => (
      <div
        key={i}
        className="absolute border border-green-500 bg-white"
        style={{
          width: 8,
          height: 8,
          top: h.top,
          left: h.left,
          right: h.right,
          bottom: h.bottom,
          transform: h.transform,
          cursor: h.cursor,
          pointerEvents: "auto",
        }}
        onMouseDown={(e) => handleResizeStart(e, maskId, h.type)}
      />
    ));
  };

  const togglePlay = useCallback(() => {
    if (playerRef.current && isVideo) {
      if ((playerRef.current as HTMLVideoElement).paused) {
        (playerRef.current as HTMLVideoElement).play();
      } else {
        (playerRef.current as HTMLVideoElement).pause();
      }
    }
  }, [isVideo]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in a text-like input
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === "INPUT" &&
        !["checkbox", "radio", "range", "button", "submit"].includes(
          (target as HTMLInputElement).type,
        );
      if (
        isInput ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT"
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault(); // Prevent page scrolling
        togglePlay();
      } else if (e.code === "KeyM") {
        e.preventDefault();
        if (e.shiftKey) {
          setMarkers([]);
          commitHistory();
        } else if (playerRef.current && isVideo) {
          const time = (playerRef.current as HTMLVideoElement).currentTime;
          setMarkers((prev) => [
            ...prev,
            { id: Math.random().toString(36).substring(7), time },
          ]);
          commitHistory();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, isVideo, setMarkers, commitHistory]);

  return (
    <div
      className="relative flex select-none flex-col overflow-hidden rounded-xl border border-gray-800 bg-[#0a0a0a] shadow-2xl"
      style={{ minHeight: "500px", flex: "1 1 0" }}
    >
      {/* Video/Image Container */}
      <div
        className="relative w-full bg-black"
        ref={containerRef}
        style={{ flex: "1 1 0", minHeight: "300px" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {isVideo ? (
          <video
            ref={playerRef as React.RefObject<HTMLVideoElement>}
            src={videoUrl}
            className="absolute inset-0 h-full w-full object-contain"
            onPlay={() => setIsPaused(false)}
            onPause={() => setIsPaused(true)}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration);
              updateVideoRect();
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={playerRef as React.RefObject<HTMLImageElement>}
            src={videoUrl}
            className="absolute inset-0 h-full w-full object-contain"
            onLoad={() => {
              updateVideoRect();
            }}
            alt="Upload preview"
          />
        )}

        {/* Overlay & Canvas strictly bounded to the actual letterboxed video */}
        {videoRect && (
          <div
            className="absolute z-20"
            style={{
              left: videoRect.left,
              top: videoRect.top,
              width: videoRect.width,
              height: videoRect.height,
              cursor: isPaused ? "crosshair" : "default",
              pointerEvents: isPaused ? "auto" : "none",
            }}
            onMouseDown={handleMouseDown}
          >
            {/* Crop Box Overlay */}
            {cropBox && (
              <div
                className={`absolute border border-blue-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.3)] ${!isCropLocked && isPaused ? "cursor-move" : ""}`}
                style={{
                  left: `${(cropBox.x / (isVideo ? (playerRef.current as HTMLVideoElement)?.videoWidth || 1 : (playerRef.current as HTMLImageElement)?.naturalWidth || 1)) * 100}%`,
                  top: `${(cropBox.y / (isVideo ? (playerRef.current as HTMLVideoElement)?.videoHeight || 1 : (playerRef.current as HTMLImageElement)?.naturalHeight || 1)) * 100}%`,
                  width: `${(cropBox.width / (isVideo ? (playerRef.current as HTMLVideoElement)?.videoWidth || 1 : (playerRef.current as HTMLImageElement)?.naturalWidth || 1)) * 100}%`,
                  height: `${(cropBox.height / (isVideo ? (playerRef.current as HTMLVideoElement)?.videoHeight || 1 : (playerRef.current as HTMLImageElement)?.naturalHeight || 1)) * 100}%`,
                  pointerEvents: !isCropLocked && isPaused ? "auto" : "none",
                }}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  if (isCropLocked) return;
                  e.stopPropagation();
                  e.preventDefault();
                  const container = containerRef.current;
                  if (!container) return;
                  const rect = container.getBoundingClientRect();
                  const cx = e.clientX - rect.left - videoRect.left;
                  const cy = e.clientY - rect.top - videoRect.top;
                  const vidPos = toVideoSpace(cx, cy);
                  cropDragOffsetRef.current = {
                    x: vidPos.x - cropBox.x,
                    y: vidPos.y - cropBox.y,
                  };
                  isCropDraggingRef.current = true;
                }}
              >
                {!isCropLocked && isPaused && renderCropHandles()}
              </div>
            )}
            {/* Pixelation canvas */}
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0"
              style={{ width: "100%", height: "100%" }}
            />

            {/* Drawing rectangle */}
            {drawBox && drawBox.w > 0 && (
              <div
                className="pointer-events-none absolute border border-gray-400 bg-blue-500/10"
                style={{
                  left: drawBox.x,
                  top: drawBox.y,
                  width: drawBox.w,
                  height: drawBox.h,
                }}
              />
            )}

            {/* Mask Overlays */}
            <div ref={masksContainerRef}>
              {masks.map((mask, index) => {
                const media = playerRef.current;
                if (!media) return null;

                const mediaWidth = isVideo
                  ? (media as HTMLVideoElement).videoWidth
                  : (media as HTMLImageElement).naturalWidth;
                const mediaHeight = isVideo
                  ? (media as HTMLVideoElement).videoHeight
                  : (media as HTMLImageElement).naturalHeight;

                const sx = videoRect.width / mediaWidth;
                const sy = videoRect.height / mediaHeight;
                const dl = mask.x * sx;
                const dt = mask.y * sy;
                const dw = mask.width * sx;
                const dh = mask.height * sy;

                return (
                  <div
                    key={mask.id}
                    className={`group absolute cursor-move border transition-colors ${isPaused ? "border-green-500 hover:border-green-400" : "border-transparent"}`}
                    style={{
                      left: dl,
                      top: dt,
                      width: dw,
                      height: dh,
                      pointerEvents: isPaused && isCropLocked ? "auto" : "none",
                    }}
                    onDoubleClick={(e) => {
                      if (!isCropLocked) return;
                      e.stopPropagation();
                      setMasks((prev) => prev.filter((m) => m.id !== mask.id));
                      if (selectedMaskId === mask.id) setSelectedMaskId(null);
                    }}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      if (!isCropLocked) return;
                      e.stopPropagation();
                      e.preventDefault();
                      setSelectedMaskId(mask.id);
                      const container = containerRef.current;
                      if (!container) return;
                      const rect = container.getBoundingClientRect();
                      const cx = e.clientX - rect.left - videoRect.left;
                      const cy = e.clientY - rect.top - videoRect.top;
                      const vidPos = toVideoSpace(cx, cy);
                      dragOffsetRef.current = {
                        x: vidPos.x - mask.x,
                        y: vidPos.y - mask.y,
                      };
                      isDraggingRef.current = true;
                      dragIdRef.current = mask.id;
                    }}
                  >
                    {isPaused && (
                      <>
                        <div className="pointer-events-none absolute left-1 top-1 rounded bg-blue-600 px-1 py-0.5 text-[9px] font-bold leading-none text-white opacity-90 shadow-sm">
                          {index + 1}
                        </div>
                        <button
                          className="absolute -right-2 -top-2 z-50 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white opacity-0 shadow-sm transition-opacity hover:bg-red-400 group-hover:opacity-100"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMasks((prev) =>
                              prev.filter((m) => m.id !== mask.id),
                            );
                            if (selectedMaskId === mask.id)
                              setSelectedMaskId(null);
                          }}
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                          </svg>
                        </button>
                        {renderHandles(mask.id)}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Status pill */}
        <div className="pointer-events-none absolute left-3 top-3 z-30 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
          {!isVideo
            ? "🖼️ Image Mode — drag to add • drag mask to move"
            : isPaused
              ? "⏸ Paused — drag to add • drag mask to move"
              : "▶ Playing — pixelation preview active"}
        </div>

        {/* Selected Mask Controls */}
        {selectedMaskId && masks.some((m) => m.id === selectedMaskId) && (
          <div className="absolute right-4 top-4 z-40 flex flex-col gap-3 rounded-lg border border-gray-700 bg-gray-900/90 p-4 shadow-xl backdrop-blur-md">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300">
              Mask Settings
            </h3>

            {(() => {
              const selectedMask = masks.find((m) => m.id === selectedMaskId);
              if (!selectedMask) return null;

              const updateMask = (updates: Partial<Mask>) => {
                setMasks((prev) =>
                  prev.map((m) =>
                    m.id === selectedMaskId ? { ...m, ...updates } : m,
                  ),
                );
              };

              return (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs text-gray-400">Type</label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          updateMask({ type: "pixelate", color: undefined });
                          commitHistory();
                        }}
                        className={`flex-1 rounded border px-2 py-1 text-xs transition-colors ${selectedMask.type !== "color" ? "border-blue-500 bg-blue-500/20 text-blue-300" : "border-gray-700 bg-gray-800 text-gray-400 hover:bg-gray-700"}`}
                      >
                        Pixelate
                      </button>
                      <button
                        onClick={() => {
                          updateMask({
                            type: "color",
                            color: selectedMask.color || "#ffffff",
                          });
                          commitHistory();
                        }}
                        className={`flex-1 rounded border px-2 py-1 text-xs transition-colors ${selectedMask.type === "color" ? "border-blue-500 bg-blue-500/20 text-blue-300" : "border-gray-700 bg-gray-800 text-gray-400 hover:bg-gray-700"}`}
                      >
                        Color
                      </button>
                    </div>
                  </div>

                  {selectedMask.type === "color" && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-gray-400">Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedMask.color || "#ffffff"}
                          onChange={(e) =>
                            updateMask({ color: e.target.value })
                          }
                          onMouseUp={commitHistory}
                          onTouchEnd={commitHistory}
                          onBlur={commitHistory}
                          className="h-8 w-14 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
                        />
                        <span className="font-mono text-xs uppercase text-gray-400">
                          {selectedMask.color || "#FFFFFF"}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between">
                      <label className="text-xs text-gray-400">Roundness</label>
                      <span className="text-xs text-gray-500">
                        {selectedMask.radius || 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={selectedMask.radius || 0}
                      onChange={(e) =>
                        updateMask({ radius: parseInt(e.target.value) })
                      }
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-gray-700 accent-blue-500"
                    />
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Unified Control Bar & Aspect Ratio Toolbar */}
      <div className="relative flex items-center justify-between border-b border-gray-800 bg-[#1a1b1e] px-4 py-2">
        {/* LEFT: Controls & Info */}
        <div className="flex flex-1 items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCropLocked(!isCropLocked)}
              className="flex h-6 w-6 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-[#25262b] hover:text-white"
              title={
                isCropLocked
                  ? "Crop Locked (Mask Mode)"
                  : "Crop Unlocked (Crop Mode)"
              }
            >
              {isCropLocked ? (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect
                    x="3"
                    y="11"
                    width="18"
                    height="11"
                    rx="2"
                    ry="2"
                  ></rect>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                </svg>
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect
                    x="3"
                    y="11"
                    width="18"
                    height="11"
                    rx="2"
                    ry="2"
                  ></rect>
                  <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
                </svg>
              )}
            </button>
            <select
              value={aspectRatio}
              disabled={isCropLocked}
              onChange={(e) => {
                const ratio = e.target.value;
                setAspectRatio(ratio);
                if (ratio === "Original" && playerRef.current) {
                  const w = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoWidth
                    : (playerRef.current as HTMLImageElement).naturalWidth;
                  const h = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoHeight
                    : (playerRef.current as HTMLImageElement).naturalHeight;
                  setCropBox({ x: 0, y: 0, width: w, height: h });
                } else if (
                  ratio !== "Original" &&
                  ratio !== "Custom" &&
                  playerRef.current
                ) {
                  const w = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoWidth
                    : (playerRef.current as HTMLImageElement).naturalWidth;
                  const h = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoHeight
                    : (playerRef.current as HTMLImageElement).naturalHeight;
                  const [num, den] = ratio.split(":").map(Number);
                  const r = num / den;
                  // Always compute the maximum crop that fits the video at the target ratio, then center it
                  let cw = w;
                  let ch = Math.round(cw / r);
                  if (ch > h) {
                    ch = h;
                    cw = Math.round(ch * r);
                  }
                  const cx = Math.round((w - cw) / 2);
                  const cy = Math.round((h - ch) / 2);
                  setCropBox({ x: cx, y: cy, width: cw, height: ch });
                }
                commitHistory();
              }}
              className={`appearance-none rounded-md border border-gray-700 px-2 py-1 text-xs font-medium text-gray-200 outline-none transition-colors focus:border-blue-500 ${isCropLocked ? "cursor-not-allowed bg-[#1a1b1e] opacity-50" : "cursor-pointer bg-[#1a1b1e] hover:bg-[#2c2d32]"}`}
            >
              {["Original", "1:1", "16:9", "9:16", "4:3", "3:4", "Custom"].map(
                (ratio) => (
                  <option key={ratio} className="bg-[#1a1b1e]" value={ratio}>
                    {ratio}
                  </option>
                ),
              )}
            </select>
            <button
              disabled={isCropLocked}
              onClick={() => {
                setAspectRatio("Original");
                if (playerRef.current) {
                  const w = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoWidth
                    : (playerRef.current as HTMLImageElement).naturalWidth;
                  const h = isVideo
                    ? (playerRef.current as HTMLVideoElement).videoHeight
                    : (playerRef.current as HTMLImageElement).naturalHeight;
                  setCropBox({ x: 0, y: 0, width: w, height: h });
                }
                commitHistory();
              }}
              className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${isCropLocked ? "cursor-not-allowed text-gray-400 opacity-50" : "text-gray-400 hover:bg-[#25262b] hover:text-white"}`}
              title="Reset Crop Area"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
          {cropBox && (
            <div className="flex items-center gap-1.5 text-xs text-gray-400">
              <span className="rounded bg-[#25262b] px-1.5 py-1">
                {Math.round(cropBox.width)} px
              </span>
              <span>×</span>
              <span className="rounded bg-[#25262b] px-1.5 py-1">
                {Math.round(cropBox.height)} px
              </span>
            </div>
          )}
        </div>

        {/* CENTER: Play Button */}
        {isVideo && (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <button
              onClick={togglePlay}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors hover:bg-blue-500"
            >
              {isPaused ? (
                <svg
                  className="ml-0.5 h-3.5 w-3.5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              ) : (
                <svg
                  className="h-3.5 w-3.5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              )}
            </button>
          </div>
        )}

        {/* RIGHT: Time & Generate Button */}
        <div className="flex flex-1 shrink-0 items-center justify-end gap-4">
          {isVideo && (
            <div
              ref={timeDisplayRef}
              className="font-mono text-xs text-gray-300"
            >
              00:00.000 / 00:00.000
            </div>
          )}

          <div className="flex items-center gap-2">
            {processing && (
              <div className="flex items-center gap-2 rounded text-xs text-yellow-300">
                <span className="shrink-0">⚠️</span>
                <span>Processing...</span>
              </div>
            )}
            {outputUrl ? (
              <a
                href={outputUrl}
                download={
                  isVideo ? "pixelated_video.mp4" : "pixelated_image.jpg"
                }
                className="flex items-center justify-center rounded bg-green-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-green-500"
              >
                Download
              </a>
            ) : (
              <button
                onClick={handleProcess}
                disabled={
                  processing ||
                  (masks.length === 0 &&
                    (!cutsEnabled || cuts.length === 0) &&
                    !cropBox)
                }
                className="flex items-center justify-center rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processing ? (
                  <>
                    <Settings className="mr-1 h-3 w-3 animate-spin" />
                    {Math.round(progress)}%
                  </>
                ) : (
                  "Generate"
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Timeline Editor (Video Only) */}
      {isVideo && (
        <Timeline
          masks={masks}
          setMasks={setMasks}
          cuts={cuts}
          setCuts={setCuts}
          cutsEnabled={cutsEnabled}
          setCutsEnabled={setCutsEnabled}
          markers={markers}
          setMarkers={setMarkers}
          playerRef={
            playerRef as React.MutableRefObject<HTMLVideoElement | null>
          }
          duration={duration}
          commitHistory={commitHistory}
        />
      )}
    </div>
  );
}
