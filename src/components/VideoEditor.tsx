"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Mask, Cut, Marker } from "@/app/page";
import Timeline from "./Timeline";

/** How many video pixels form one mosaic block */
const PIXEL_SIZE = 10;

export default function VideoEditor({
  videoUrl,
  masks,
  setMasks,
  cuts,
  setCuts,
  cutsEnabled,
  setCutsEnabled,
  markers,
  setMarkers,
  isVideo = true,
}: {
  videoUrl: string;
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  cuts: Cut[];
  setCuts: React.Dispatch<React.SetStateAction<Cut[]>>;
  cutsEnabled: boolean;
  setCutsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  markers: Marker[];
  setMarkers: React.Dispatch<React.SetStateAction<Marker[]>>;
  isVideo?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<HTMLVideoElement | HTMLImageElement | null>(null);
  const timeDisplayRef = useRef<HTMLDivElement>(null);
  const masksContainerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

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
          timeDisplayRef.current.innerText = `${formatTime(ct)} / ${formatTime(duration)}`;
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
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const { x: cx, y: cy } = clampToVideo(
        e.clientX - rect.left,
        e.clientY - rect.top,
      );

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
        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== resizeIdRef.current) return m;
            let { x, y, width, height } = m;
            const type = resizeTypeRef.current!;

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
            const mediaWidth = isVideo
              ? (media as HTMLVideoElement).videoWidth
              : (media as HTMLImageElement).naturalWidth;
            const mediaHeight = isVideo
              ? (media as HTMLVideoElement).videoHeight
              : (media as HTMLImageElement).naturalHeight;
            const sx = mediaWidth / videoRect.width;
            const sy = mediaHeight / videoRect.height;
            setMasks((prev) => [
              ...prev,
              {
                id: Math.random().toString(36).substring(7),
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
                      (media as HTMLVideoElement).currentTime + 3,
                    )
                  : 9999,
              },
            ]);
          }
        }
        setDrawBox(null);
      }

      isDraggingRef.current = false;
      dragIdRef.current = null;
      isResizingRef.current = false;
      resizeIdRef.current = null;
      resizeTypeRef.current = null;
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [setMasks, videoRect, clampToVideo, toVideoSpace, isVideo]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (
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
        const vidPos = toVideoSpace(cx, cy);
        dragOffsetRef.current = {
          x: vidPos.x - hit.x,
          y: vidPos.y - hit.y,
        };
        isDraggingRef.current = true;
        dragIdRef.current = hit.id;
        return;
      }

      startPosRef.current = { x: cx, y: cy };
      isDrawingRef.current = true;
      setDrawBox({ x: cx, y: cy, w: 0, h: 0 });
    },
    [videoRect, hitTest, toVideoSpace, isVideo],
  );

  const handleResizeStart = (
    e: React.MouseEvent,
    maskId: string,
    type: string,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    isResizingRef.current = true;
    resizeIdRef.current = maskId;
    resizeTypeRef.current = type;
  };

  const renderHandles = (maskId: string) => {
    const handles = [
      { type: "tl", cursor: "nwse-resize", top: -4, left: -4 },
      {
        type: "t",
        cursor: "ns-resize",
        top: -4,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "tr", cursor: "nesw-resize", top: -4, right: -4 },
      {
        type: "l",
        cursor: "ew-resize",
        top: "50%",
        left: -4,
        transform: "translateY(-50%)",
      },
      {
        type: "r",
        cursor: "ew-resize",
        top: "50%",
        right: -4,
        transform: "translateY(-50%)",
      },
      { type: "bl", cursor: "nesw-resize", bottom: -4, left: -4 },
      {
        type: "b",
        cursor: "ns-resize",
        bottom: -4,
        left: "50%",
        transform: "translateX(-50%)",
      },
      { type: "br", cursor: "nwse-resize", bottom: -4, right: -4 },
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
        } else if (playerRef.current && isVideo) {
          const time = (playerRef.current as HTMLVideoElement).currentTime;
          setMarkers((prev) => [
            ...prev,
            { id: Math.random().toString(36).substring(7), time },
          ]);
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, isVideo, setMarkers]);

  return (
    <div className="relative flex select-none flex-col overflow-hidden rounded-xl border border-gray-800 bg-[#0a0a0a] shadow-2xl">
      {/* Video/Image Container */}
      <div className="relative aspect-video w-full bg-black" ref={containerRef}>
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
            onClick={togglePlay}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={playerRef as React.RefObject<HTMLImageElement>}
            src={videoUrl}
            className="absolute inset-0 h-full w-full object-contain"
            onLoad={() => updateVideoRect()}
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
                    className={`absolute cursor-move border transition-colors ${isPaused ? "border-green-500 hover:border-green-400" : "border-transparent"}`}
                    style={{
                      left: dl,
                      top: dt,
                      width: dw,
                      height: dh,
                      pointerEvents: isPaused ? "auto" : "none",
                    }}
                  >
                    {isPaused && (
                      <div className="pointer-events-none absolute left-1 top-1 rounded bg-blue-600 px-1 py-0.5 text-[9px] font-bold leading-none text-white opacity-90 shadow-sm">
                        {index + 1}
                      </div>
                    )}
                    {isPaused && renderHandles(mask.id)}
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
      </div>

      {/* Custom Control Bar (Video Only) */}
      {isVideo && (
        <div className="flex items-center justify-between border-b border-gray-800 bg-[#1a1b1e] px-4 py-3">
          <button
            onClick={togglePlay}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-500"
          >
            {isPaused ? (
              <svg
                className="ml-1 h-5 w-5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            )}
          </button>
          <div ref={timeDisplayRef} className="font-mono text-sm text-gray-300">
            00:00.000 / 00:00.000
          </div>
        </div>
      )}

      {/* Timeline Editor (Video Only) */}
      {isVideo && (
        <div className="bg-[#141517] p-4">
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
          />
        </div>
      )}
    </div>
  );
}
