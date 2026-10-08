"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Mask, Marker, CropBox } from "@/types";
import Timeline from "@/components/Timeline";
import { useProcessor } from "@/hooks/useProcessor";
import { ControlBar } from "@/components/editor/ControlBar";
import { useDragInteractions } from "@/hooks/useDragInteractions";
import {
  getMediaWidth,
  getMediaHeight,
  getMediaCurrentTime,
  getDynamicSeekTime,
} from "@/utils/media";
import { ASPECT_RATIO_PRESETS } from "@/utils/geometry";
import { TopMenuBar } from "@/components/editor/TopMenuBar";
import { WorkspaceArea } from "@/components/editor/WorkspaceArea";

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

  const [isFullscreen, setIsFullscreen] = useState(false);
  const editorRootRef = useRef<HTMLDivElement>(null);

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      if (editorRootRef.current?.requestFullscreen) {
        await editorRootRef.current
          .requestFullscreen()
          .catch(() => setIsFullscreen(true));
      } else {
        setIsFullscreen(true);
      }
      try {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        await screen.orientation.lock("landscape");
      } catch {
        /* ok */
      }
    } else {
      if (document.exitFullscreen) {
        await document.exitFullscreen().catch(() => setIsFullscreen(false));
      } else {
        setIsFullscreen(false);
      }
      try {
        screen.orientation.unlock();
      } catch {
        /* ok */
      }
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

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
      } else if (e.code === "KeyF") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        if (
          playerRef.current &&
          playerRef.current instanceof HTMLVideoElement
        ) {
          const seekAmt = getDynamicSeekTime(duration);
          playerRef.current.currentTime = Math.max(
            0,
            playerRef.current.currentTime - seekAmt,
          );
        }
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        if (
          playerRef.current &&
          playerRef.current instanceof HTMLVideoElement
        ) {
          const seekAmt = getDynamicSeekTime(duration);
          playerRef.current.currentTime = Math.min(
            duration,
            playerRef.current.currentTime + seekAmt,
          );
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, isVideo, setMarkers, toggleFullscreen, duration]);

  return (
    <div
      ref={editorRootRef}
      className={`relative flex flex-1 select-none flex-col overflow-hidden bg-[#0a0a0a] ${isFullscreen ? "fixed inset-0 z-[9999]" : ""}`}
    >
      {/* Top Menu Bar */}
      <TopMenuBar
        isFullscreen={isFullscreen}
        isVideo={isVideo}
        isPaused={isPaused}
        mediaRes={mediaRes}
        playerRef={
          playerRef as React.RefObject<
            HTMLVideoElement | HTMLImageElement | null
          >
        }
        selectedMaskId={selectedMaskId}
        setSelectedMaskId={setSelectedMaskId}
      />
      {/* Video/Image Container */}
      <WorkspaceArea
        containerRef={containerRef}
        hardwareError={hardwareError}
        setHardwareError={setHardwareError}
        playerRef={playerRef}
        isVideo={isVideo}
        videoUrl={videoUrl}
        isPaused={isPaused}
        setIsPaused={setIsPaused}
        setDuration={setDuration}
        updateVideoRect={updateVideoRect}
        initializeMediaLayout={initializeMediaLayout}
        setMediaLoaded={setMediaLoaded}
        videoRect={videoRect}
        handleMouseDown={handleMouseDown}
        cropBox={cropBox}
        isCropLocked={isCropLocked}
        handleCropMouseDown={handleCropMouseDown}
        handleCropResizeStart={handleCropResizeStart}
        canvasRef={canvasRef}
        drawBox={drawBox}
        masks={masks}
        masksContainerRef={masksContainerRef}
        selectedMaskId={selectedMaskId}
        setSelectedMaskId={setSelectedMaskId}
        setMasks={setMasks}
        handleResizeStart={handleResizeStart}
        isFullscreen={isFullscreen}
        togglePlay={togglePlay}
        duration={duration}
        toggleFullscreen={toggleFullscreen}
      />
      {!isFullscreen && (
        <ControlBar
          isVideo={isVideo}
          togglePlay={togglePlay}
          isPaused={isPaused}
          timeDisplayRef={timeDisplayRef as React.RefObject<HTMLDivElement>}
          processing={processing}
          progress={progress}
          outputUrl={outputUrl}
          handleProcess={handleProcess}
          isFullscreen={isFullscreen}
          onFullscreen={toggleFullscreen}
        />
      )}

      {/* Timeline Editor (Video Only) */}
      {isVideo && !isFullscreen && (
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
