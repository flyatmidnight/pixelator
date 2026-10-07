"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Mask, Marker, CropBox } from "@/types";
import Timeline from "@/components/Timeline";
import { useProcessor } from "@/hooks/useProcessor";
import { ControlBar } from "@/components/editor/ControlBar";
import { SettingsOverlay } from "@/components/editor/SettingsOverlay";
import { CropOverlay } from "@/components/editor/CropOverlay";
import { MasksOverlay } from "@/components/editor/MasksOverlay";
import { useDragInteractions } from "@/hooks/useDragInteractions";
import {
  getMediaWidth,
  getMediaHeight,
  getMediaCurrentTime,
} from "@/utils/media";
import { ASPECT_RATIO_PRESETS } from "@/utils/geometry";

/** How many video pixels form one mosaic block */

export default function VideoEditor({
  videoFile,
  videoUrl,
  isVideo = true,
}: {
  videoFile: File | null;
  videoUrl: string;
  isVideo?: boolean;
}) {
  const {
    masks,
    set: setStore,
    cuts,
    cutsEnabled,
    markers,
    cropBox,
    aspectRatio,
    isCropLocked,
  } = useEditorStore();

  const setMasks = useCallback(
    (arg: React.SetStateAction<Mask[]>) => {
      if (typeof arg === "function") setStore({ masks: arg(masks) });
      else setStore({ masks: arg });
    },
    [masks, setStore],
  );

  const setMarkers = useCallback(
    (arg: React.SetStateAction<Marker[]>) => {
      if (typeof arg === "function") setStore({ markers: arg(markers) });
      else setStore({ markers: arg });
    },
    [markers, setStore],
  );

  const setCropBox = useCallback(
    (arg: React.SetStateAction<CropBox | null>) => {
      if (typeof arg === "function") setStore({ cropBox: arg(cropBox) });
      else setStore({ cropBox: arg });
    },
    [cropBox, setStore],
  );

  const setAspectRatio = useCallback(
    (arg: React.SetStateAction<string>) => {
      if (typeof arg === "function")
        setStore({ aspectRatio: arg(aspectRatio) });
      else setStore({ aspectRatio: arg });
    },
    [aspectRatio, setStore],
  );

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
  const [mediaRes, setMediaRes] = useState<{ w: number; h: number } | null>(
    null,
  );

  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [hardwareError, setHardwareError] = useState(false);
  const hardwareErrorTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!mediaLoaded) {
      setStore({ globalLoadingState: "Loading media..." });
    } else {
      setStore({ globalLoadingState: null });
    }
    return () => setStore({ globalLoadingState: null });
  }, [mediaLoaded, setStore]);

  const initializeMediaLayout = useCallback(() => {
    const media = playerRef.current;
    if (!media) return;
    const mediaWidth = getMediaWidth(media);
    const mediaHeight = getMediaHeight(media);
    if (!mediaWidth || !mediaHeight) return;

    if (
      useEditorStore.getState().aspectRatio === "Original" &&
      useEditorStore.getState().cropBox === null
    ) {
      const ratio = mediaWidth / mediaHeight;
      let matched = "Original";
      let bestDiff = 0.05;
      for (const p of ASPECT_RATIO_PRESETS) {
        const diff = Math.abs(ratio - p.val);
        if (diff < bestDiff) {
          matched = p.name;
          bestDiff = diff;
        }
      }
      useEditorStore.getState().set({ aspectRatio: matched });

      if (matched === "Original") {
        useEditorStore.getState().set({
          cropBox: { x: 0, y: 0, width: mediaWidth, height: mediaHeight },
        });
      } else {
        const pVal = ASPECT_RATIO_PRESETS.find((p) => p.name === matched)!.val;
        let cw = mediaWidth,
          ch = mediaHeight;
        if (ratio > pVal) {
          cw = mediaHeight * pVal;
        } else {
          ch = mediaWidth / pVal;
        }
        useEditorStore.getState().set({
          cropBox: {
            x: (mediaWidth - cw) / 2,
            y: (mediaHeight - ch) / 2,
            width: cw,
            height: ch,
          },
        });
      }
    }
  }, []);

  const [drawBox, setDrawBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Update video rect periodically or on resize to align overlay perfectly with letterboxed media
  const updateVideoRect = useCallback(() => {
    const media = playerRef.current;
    const container = containerRef.current;
    const mediaWidth = getMediaWidth(media);
    const mediaHeight = getMediaHeight(media);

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
      setMediaRes({ w: mediaWidth, h: mediaHeight });
    }
  }, []);

  useEffect(() => {
    window.addEventListener("resize", updateVideoRect);
    const interval = setInterval(updateVideoRect, 500); // Poll for layout shifts (e.g. fullscreen)
    return () => {
      window.removeEventListener("resize", updateVideoRect);
      clearInterval(interval);
    };
  }, [updateVideoRect]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");
    return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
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

      const mediaWidth = getMediaWidth(media);
      const mediaHeight = getMediaHeight(media);

      if (!canvas || !mediaWidth) return;
      if (isVideo && media instanceof HTMLVideoElement && media.readyState < 2)
        return;

      // OPTIMIZATION: If there are no masks, do not waste CPU cycles on canvas clearing and drawing.
      // This prevents starving the browser's video decoder on systems without hardware acceleration.
      if (masksRef.current.length === 0) {
        if (canvas.width !== 0) {
          canvas.width = 0;
          canvas.height = 0;
        }
        return;
      }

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

      const now = isVideo ? getMediaCurrentTime(media) : 0;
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

        const pixelSize = mask.pixelSize || 10;
        const bw = Math.max(1, Math.floor(mask.width / pixelSize));
        const bh = Math.max(1, Math.floor(mask.height / pixelSize));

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

    const video = playerRef.current;
    if (!video || !(video instanceof HTMLVideoElement)) return;

    const handlePlay = () => {
      setIsPaused(false);
      if (hardwareErrorTimeoutRef.current)
        clearTimeout(hardwareErrorTimeoutRef.current);
    };

    const handlePause = () => {
      setIsPaused(true);
    };

    const handleWaiting = () => {
      // If the video is waiting for more than 2.5 seconds, it's highly likely a hardware decoder deadlock
      if (hardwareErrorTimeoutRef.current)
        clearTimeout(hardwareErrorTimeoutRef.current);
      hardwareErrorTimeoutRef.current = setTimeout(() => {
        setHardwareError(true);
      }, 2500);
    };

    const handlePlaying = () => {
      if (hardwareErrorTimeoutRef.current)
        clearTimeout(hardwareErrorTimeoutRef.current);
    };

    const handleSeeked = () => {
      if (hardwareErrorTimeoutRef.current)
        clearTimeout(hardwareErrorTimeoutRef.current);
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("seeked", handleSeeked);

    let rafId: number;
    let lastSkippedCutId: string | null = null;

    const updateDOM = () => {
      if (playerRef.current && isVideo) {
        const videoElement = playerRef.current;
        if (!(videoElement instanceof HTMLVideoElement)) return;
        const ct = videoElement.currentTime;

        // Active skip logic for cuts
        if (
          videoElement.duration &&
          Number.isFinite(videoElement.duration) &&
          Math.abs(videoElement.duration - duration) > 0.001
        ) {
          setDuration(videoElement.duration);
        }

        if (cutsEnabled && !videoElement.paused) {
          const activeCut = cuts.find(
            (c) => ct >= c.startTime && ct < c.endTime,
          );
          if (activeCut) {
            if (lastSkippedCutId !== activeCut.id) {
              const targetTime = activeCut.endTime + 0.01;
              videoElement.currentTime = targetTime;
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
            expectedText = ` (~${formatTime(expectedDuration)})`;
          }
          const formatted = `${formatTime(ct)} / ${formatTime(duration)}${expectedText}`;
          if (timeDisplayRef.current.innerText !== formatted) {
            timeDisplayRef.current.innerText = formatted;
          }
        }

        // Sync mask visibility based on current time
        if (masksContainerRef.current) {
          const maskElements = masksContainerRef.current.children;
          masksRef.current.forEach((m, index) => {
            const el = maskElements[index] as HTMLElement;
            if (el) {
              const targetDisplay =
                ct >= m.startTime - 0.001 && ct <= m.endTime + 0.001
                  ? "block"
                  : "none";
              if (el.style.display !== targetDisplay) {
                el.style.display = targetDisplay;
              }
            }
          });
        }
      }
      rafId = requestAnimationFrame(updateDOM);
    };

    rafId = requestAnimationFrame(updateDOM);

    return () => {
      if (video) {
        video.removeEventListener("play", handlePlay);
        video.removeEventListener("pause", handlePause);
        video.removeEventListener("waiting", handleWaiting);
        video.removeEventListener("playing", handlePlaying);
        video.removeEventListener("seeked", handleSeeked);
      }
      if (hardwareErrorTimeoutRef.current) {
        clearTimeout(hardwareErrorTimeoutRef.current);
      }
      cancelAnimationFrame(rafId);
    };
  }, [duration, masks, cuts, cutsEnabled, isVideo]);

  // ─── Helpers ───────────────────────────────────────────────────────────────

  const toVideoSpace = useCallback(
    (px: number, py: number) => {
      const media = playerRef.current;
      if (!media || !videoRect) return { x: px, y: py };
      const mediaWidth = getMediaWidth(media);
      const mediaHeight = getMediaHeight(media);
      return {
        x: (px * mediaWidth) / videoRect.width,
        y: (py * mediaHeight) / videoRect.height,
      };
    },
    [videoRect],
  );

  const hitTest = useCallback(
    (px: number, py: number): Mask | null => {
      const media = playerRef.current;
      if (!media || !videoRect) return null;
      const mediaWidth = getMediaWidth(media);
      const mediaHeight = getMediaHeight(media);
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
    [videoRect],
  );

  const {
    handleMouseDown,
    handleResizeStart,
    handleCropResizeStart,
    handleCropMouseDown,
  } = useDragInteractions({
    containerRef,
    playerRef,
    videoRect,
    isVideo: isVideo === true,
    cropBox,
    setCropBox,
    aspectRatio,
    setAspectRatio,
    setMasks,
    setSelectedMaskId,
    setDrawBox,
    isCropLocked,
    toVideoSpace,
    hitTest,
  });

  const togglePlay = useCallback(() => {
    if (
      playerRef.current &&
      isVideo &&
      playerRef.current instanceof HTMLVideoElement
    ) {
      if (playerRef.current.paused) {
        playerRef.current.play().catch((error) => {
          if (
            error.name === "NotAllowedError" &&
            playerRef.current instanceof HTMLVideoElement
          ) {
            // Browser autoplay policy blocked unmuted playback from a keyboard event
            // Fallback to muted playback
            playerRef.current.muted = true;
            playerRef.current.play().catch((err) => {
              if (err.name !== "AbortError")
                console.error("Playback failed:", err);
            });
          } else if (error.name !== "AbortError") {
            console.error("Playback failed:", error);
          }
        });
      } else {
        playerRef.current.pause();
      }
    }
  }, [isVideo]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in a text-like input
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const isInput =
        target.tagName === "INPUT" &&
        target instanceof HTMLInputElement &&
        !["checkbox", "radio", "range", "button", "submit"].includes(
          target.type,
        );
      // Also ignore when a button/link has focus — the browser already fires its click
      if (
        isInput ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        (e.code === "Space" &&
          (target.tagName === "BUTTON" || target.tagName === "A"))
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
          const time = getMediaCurrentTime(playerRef.current);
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
    <div className="relative flex flex-1 select-none flex-col overflow-hidden bg-[#0a0a0a]">
      {/* Top Menu Bar */}
      <div className="relative shrink-0 flex-col border-b border-gray-800 bg-[#1a1b1e]">
        {/* Button row */}
        <div className="flex min-h-11 items-center justify-between px-2 py-1 sm:px-4 sm:py-0">
          {/* Left: Crop Controls */}
          <div className="flex flex-1 items-center gap-2 text-xs font-medium text-gray-200">
            <div className="flex items-center gap-2 border-r border-gray-700 pr-2">
              <button
                onClick={() => setStore({ isCropLocked: !isCropLocked })}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  isCropLocked
                    ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30"
                    : "text-gray-400 hover:bg-[#25262b] hover:text-white"
                }`}
                title={
                  isCropLocked
                    ? "Unlock and choose screen size"
                    : "Lock to Add/Edit Masks"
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

              {isCropLocked && (
                <span className="hidden pl-1 pr-1 text-gray-400 sm:inline">
                  {!isVideo
                    ? "🖼️ Draw to mask"
                    : isPaused
                      ? "⏸ Draw to mask"
                      : "▶ Preview active"}
                </span>
              )}
            </div>
          </div>

          {/* Center: Filename */}
          <div className="pointer-events-none mx-2 flex flex-1 items-center justify-center overflow-hidden text-[10px] font-medium text-gray-400 sm:text-xs">
            <svg
              className="mr-1 h-3 w-3 shrink-0 opacity-50 sm:mr-2 sm:h-4 sm:w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z"
              />
            </svg>
            <span className="min-w-0 truncate">
              {videoFile?.name || (isVideo ? "video.mp4" : "image.jpg")}
            </span>
            {mediaRes && (
              <span className="ml-1 shrink-0 whitespace-nowrap">
                ({mediaRes.w}x{mediaRes.h})
              </span>
            )}
          </div>

          {/* Right: Actions */}
          <div className="flex flex-1 items-center justify-end gap-2">
            {!isCropLocked ? (
              <select
                value={aspectRatio}
                onChange={(e) => {
                  const ratio = e.target.value;
                  setStore({ aspectRatio: ratio });
                  if (ratio === "Original" && playerRef.current) {
                    const w = getMediaWidth(playerRef.current);
                    const h = getMediaHeight(playerRef.current);
                    setStore({
                      cropBox: { x: 0, y: 0, width: w, height: h },
                    });
                  } else if (
                    ratio !== "Original" &&
                    ratio !== "Custom" &&
                    playerRef.current
                  ) {
                    const w = getMediaWidth(playerRef.current);
                    const h = getMediaHeight(playerRef.current);
                    const [num, den] = ratio.split(":").map(Number);
                    const r = num / den;

                    let cw = w;
                    let ch = Math.round(cw / r);

                    if (ch > h) {
                      ch = h;
                      cw = Math.round(ch * r);
                    }

                    const cx = Math.round((w - cw) / 2);
                    const cy = Math.round((h - ch) / 2);

                    setStore({
                      cropBox: { x: cx, y: cy, width: cw, height: ch },
                    });
                  }
                }}
                className="cursor-pointer appearance-none rounded-md border border-gray-700 bg-transparent px-2 py-1 text-xs font-medium text-gray-200 outline-none transition-colors hover:bg-[#25262b] focus:border-blue-500"
              >
                {[
                  "Original",
                  "1:1",
                  "16:9",
                  "9:16",
                  "4:3",
                  "3:4",
                  "Custom",
                ].map((ratio) => (
                  <option key={ratio} className="bg-[#1a1b1e]" value={ratio}>
                    {ratio}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <div className="hidden sm:block">
                  <SettingsOverlay
                    selectedMaskId={selectedMaskId}
                    setSelectedMaskId={setSelectedMaskId}
                  />
                </div>
                <div className="sm:hidden">
                  <SettingsOverlay
                    selectedMaskId={selectedMaskId}
                    setSelectedMaskId={setSelectedMaskId}
                    inline
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {/* Video/Image Container */}
      <div
        className="relative flex w-full items-center justify-center overflow-hidden bg-black"
        ref={containerRef}
        style={{ flex: "1 1 0", minHeight: "150px" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {hardwareError && (
          <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-black/80 p-6 text-center text-white backdrop-blur-md">
            <svg
              className="mb-1 h-10 w-10 shrink-0 text-red-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <h2 className="mb-2 text-base font-bold">
              Hardware Decoder Buffer Overflow
            </h2>
            <p className="mb-4 max-w-md text-xs text-gray-300 sm:text-sm">
              Video seeking failed because the video&apos;s bitrate exceeds your
              GPU&apos;s hardware decoder limits. Please use a lower bitrate
              video (e.g., &lt; 15 Mbps).
            </p>
            <button
              onClick={() => {
                setHardwareError(false);
                if (playerRef.current instanceof HTMLVideoElement) {
                  playerRef.current.load();
                }
              }}
              className="rounded-md bg-blue-600 px-2 py-1 text-xs font-medium transition-colors hover:bg-blue-700"
            >
              Reload Video
            </button>
          </div>
        )}

        {isVideo ? (
          <video
            ref={playerRef as React.RefObject<HTMLVideoElement>}
            src={videoUrl}
            className="absolute inset-0 h-full w-full object-contain"
            preload="auto"
            onPlay={() => setIsPaused(false)}
            onPause={() => setIsPaused(true)}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration);
              updateVideoRect();
              initializeMediaLayout();
              setMediaLoaded(true);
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
              initializeMediaLayout();
              setMediaLoaded(true);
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
              touchAction: "none",
            }}
            onPointerDown={handleMouseDown}
          >
            {/* Crop Box Overlay */}
            <CropOverlay
              cropBox={cropBox}
              playerRef={playerRef}
              isCropLocked={isCropLocked}
              isPaused={isPaused}
              handleCropMouseDown={handleCropMouseDown}
              handleCropResizeStart={handleCropResizeStart}
            />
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
            <MasksOverlay
              masks={masks}
              masksContainerRef={masksContainerRef}
              playerRef={playerRef}
              videoRect={videoRect}
              isPaused={isPaused}
              isCropLocked={isCropLocked}
              selectedMaskId={selectedMaskId}
              setSelectedMaskId={setSelectedMaskId}
              setMasks={setMasks}
              handleMouseDown={handleMouseDown}
              handleResizeStart={handleResizeStart}
            />
          </div>
        )}

        {/* Overlay Controls removed, moved to Top Menu Bar */}
      </div>

      <ControlBar
        isVideo={isVideo}
        togglePlay={togglePlay}
        isPaused={isPaused}
        timeDisplayRef={timeDisplayRef as React.RefObject<HTMLDivElement>}
        processing={processing}
        progress={progress}
        outputUrl={outputUrl}
        handleProcess={handleProcess}
      />

      {/* Timeline Editor (Video Only) */}
      {isVideo && (
        <Timeline
          playerRef={
            playerRef as React.MutableRefObject<HTMLVideoElement | null>
          }
          duration={duration}
        />
      )}
    </div>
  );
}
