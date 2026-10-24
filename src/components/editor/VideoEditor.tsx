"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  RefObject,
  MutableRefObject,
} from "react";

import { useEditorStore } from "@/store/editorStore";
import { useProcessor } from "@/hooks/useProcessor";
import { useDragInteractions } from "@/hooks/useDragInteractions";
import { usePixelationCanvas } from "@/hooks/usePixelationCanvas";
import { useVideoSync } from "@/hooks/useVideoSync";
import { useEditorShortcuts } from "@/hooks/useEditorShortcuts";

import Timeline from "@/components/timeline/Timeline";
import { ControlBar } from "@/components/editor/ControlBar";
import { TopMenuBar } from "@/components/editor/TopMenuBar";
import { WorkspaceArea } from "@/components/editor/WorkspaceArea";
import { openMaskSettings } from "@/hooks/useSettingsState";

import {
  getMediaWidth,
  getMediaHeight,
  getMediaCurrentTime,
} from "@/utils/media";
import {
  calculateAspectFit,
  calculateCenteredCropBox,
  matchAspectRatio,
  toVideoSpace as toVideoSpaceUtil,
  hitTestMask,
} from "@/utils/geometry";
import { Mask, VideoEditorProps } from "@/utils/types";

export default function VideoEditor({
  videoFile,
  videoUrl,
  isVideo = true,
}: VideoEditorProps) {
  const {
    masks,
    set: setStore,
    cuts,
    cutsEnabled,
    cropBox,
    aspectRatio,
    isCropLocked,
    setIsCropLocked,
    setMasks,
    setMarkers,
    setCropBox,
    setAspectRatio,
  } = useEditorStore(
    "masks",
    "set",
    "cuts",
    "cutsEnabled",
    "cropBox",
    "aspectRatio",
    "isCropLocked",
    "setIsCropLocked",
    "setMasks",
    "setMarkers",
    "setCropBox",
    "setAspectRatio",
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<HTMLVideoElement | HTMLImageElement | null>(null);
  const timeDisplayRef = useRef<HTMLDivElement>(null);
  const masksContainerRef = useRef<HTMLDivElement>(null);
  const lastScrubTimeRef = useRef<number | undefined>(undefined);

  const [isPaused, setIsPaused] = useState(true);
  const [duration, setDuration] = useState(0);
  const [videoRect, setVideoRect] = useState<DOMRect | null>(null);
  const [mediaRes, setMediaRes] = useState<{ w: number; h: number } | null>(
    null,
  );
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [hardwareError, setHardwareError] = useState(false);
  const [isCinema, setIsCinema] = useState(false);
  const [drawBox, setDrawBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Clean up selectedMaskId if the selected mask was removed
  useEffect(() => {
    if (selectedMaskId && !masks.some((m) => m.id === selectedMaskId)) {
      setSelectedMaskId(null);
    }
  }, [masks, selectedMaskId]);

  // Clear selected mask when clicking outside masks, mask tracks, or mask settings
  useEffect(() => {
    if (!selectedMaskId) return;

    const handlePointerDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (
        !el?.closest(".pixelator-mask, [data-mask-track], [data-mask-settings]")
      ) {
        setSelectedMaskId(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [selectedMaskId]);

  const enterCinema = useCallback(() => setIsCinema(true), []);
  const exitCinema = useCallback(() => setIsCinema(false), []);

  const { processing, progress, outputUrl, setOutputUrl, handleProcess } =
    useProcessor({
      videoFile,
      masks,
      cuts,
      cutsEnabled,
      cropBox,
      isVideo,
    });

  // Invalidate outputUrl on edits
  const isFirstMountRef = useRef(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    setOutputUrl((prev) => (prev !== null ? null : prev));
  }, [masks, cuts, cropBox, aspectRatio, setOutputUrl]);

  // Keep a ref copy of masks so the RAF loops never have stale data (synchronously updated)
  const masksRef = useRef<Mask[]>(masks);
  masksRef.current = masks;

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
      const matched = matchAspectRatio(mediaWidth, mediaHeight);
      useEditorStore.getState().set({
        aspectRatio: matched,
        cropBox: calculateCenteredCropBox(mediaWidth, mediaHeight, matched),
      });
    }
  }, []);

  const updateVideoRect = useCallback(() => {
    const media = playerRef.current;
    const container = containerRef.current;
    const mediaWidth = getMediaWidth(media);
    const mediaHeight = getMediaHeight(media);

    if (media && container && mediaWidth && mediaHeight) {
      const cRect = container.getBoundingClientRect();
      const fit = calculateAspectFit(
        cRect.width,
        cRect.height,
        mediaWidth,
        mediaHeight,
      );

      setVideoRect(new DOMRect(fit.left, fit.top, fit.width, fit.height));
      setMediaRes({ w: mediaWidth, h: mediaHeight });
    }
  }, []);

  useEffect(() => {
    window.addEventListener("resize", updateVideoRect);
    const interval = setInterval(updateVideoRect, 500);
    return () => {
      window.removeEventListener("resize", updateVideoRect);
      clearInterval(interval);
    };
  }, [updateVideoRect]);

  // Canvas mosaic rendering loop
  usePixelationCanvas({
    canvasRef,
    playerRef,
    masksRef,
    isVideo,
  });

  // Video playback events, cut skipping and time display syncing
  useVideoSync({
    playerRef,
    isVideo,
    duration,
    setDuration,
    cuts,
    cutsEnabled,
    masksRef,
    masksContainerRef,
    timeDisplayRef,
    setIsPaused,
    setHardwareError,
    lastScrubTimeRef,
  });

  const toVideoSpace = useCallback(
    (px: number, py: number) => {
      const media = playerRef.current;
      return toVideoSpaceUtil(
        px,
        py,
        videoRect,
        media
          ? { width: getMediaWidth(media), height: getMediaHeight(media) }
          : { width: 1, height: 1 },
      );
    },
    [videoRect],
  );

  const hitTest = useCallback(
    (px: number, py: number): Mask | null => {
      const media = playerRef.current;
      const ct = media ? getMediaCurrentTime(media) : undefined;
      return hitTestMask(
        px,
        py,
        masksRef.current,
        videoRect,
        media
          ? { width: getMediaWidth(media), height: getMediaHeight(media) }
          : { width: 1, height: 1 },
        isVideo ? ct : undefined,
      );
    },
    [videoRect, isVideo],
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

  useEditorShortcuts({
    togglePlay,
    setMarkers,
    playerRef,
    isVideo,
    duration,
  });

  return (
    <div className="relative flex flex-1 select-none flex-col overflow-hidden bg-[#0a0a0a]">
      {/* Top Menu Bar */}
      <div
        className={`transition-all duration-300 ease-in-out ${
          isCinema
            ? "pointer-events-none max-h-0 overflow-hidden opacity-0"
            : "z-50 max-h-48 opacity-100"
        }`}
      >
        <TopMenuBar
          isFullscreen={false}
          isVideo={isVideo}
          isPaused={isPaused}
          mediaRes={mediaRes}
          playerRef={
            playerRef as RefObject<HTMLVideoElement | HTMLImageElement | null>
          }
          selectedMaskId={selectedMaskId}
        />
      </div>

      {/* Video/Image Container — grows when in cinema */}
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
        isCinema={isCinema}
      />

      {/* Control Bar — always shown, compact in cinema mode */}
      <ControlBar
        isVideo={isVideo}
        togglePlay={togglePlay}
        isPaused={isPaused}
        timeDisplayRef={timeDisplayRef as RefObject<HTMLDivElement>}
        processing={processing}
        progress={progress}
        outputUrl={outputUrl}
        handleProcess={handleProcess}
        isCinema={isCinema}
        onEnterCinema={enterCinema}
        onExitCinema={exitCinema}
      />

      {/* Timeline Editor — hidden in cinema mode */}
      {isVideo && (
        <div
          className={`overflow-hidden transition-[max-height,opacity] duration-300 ease-in-out ${
            isCinema
              ? "pointer-events-none max-h-0 opacity-0"
              : "max-h-[60vh] opacity-100"
          }`}
        >
          <Timeline
            playerRef={playerRef as MutableRefObject<HTMLVideoElement | null>}
            duration={duration}
            onEnterCinema={enterCinema}
            lastScrubTimeRef={lastScrubTimeRef}
            selectedMaskId={selectedMaskId}
            onSelectMask={(id) => {
              setSelectedMaskId(id);
              if (!isCropLocked) {
                setIsCropLocked(true);
              }
              const targetMask = masks.find((m) => m.id === id);
              if (targetMask && playerRef.current) {
                const media = playerRef.current;
                const ct = getMediaCurrentTime(media);
                if (
                  media instanceof HTMLVideoElement &&
                  (ct < targetMask.startTime || ct > targetMask.endTime)
                ) {
                  media.currentTime = targetMask.startTime;
                  if (lastScrubTimeRef) {
                    lastScrubTimeRef.current = targetMask.startTime;
                  }
                }
              }
              openMaskSettings();
            }}
          />
        </div>
      )}
    </div>
  );
}
