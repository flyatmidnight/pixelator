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

import { getMediaCurrentTime, getMediaDimensions } from "@/utils/media";
import {
  calculateAspectFit,
  calculateCenteredCropBox,
  matchAspectRatio,
  toVideoSpace as toVideoSpaceUtil,
  hitTestMask,
} from "@/utils/geometry";
import { BoundingBox, Dimensions, Mask, VideoEditorProps } from "@/utils/types";

export default function VideoEditor({
  videoFile,
  videoUrl,
  isVideo = true,
}: VideoEditorProps) {
  const {
    masks,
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
    transcodedUrl,
  } = useEditorStore(
    "masks",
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
    "transcodedUrl",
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
  const [mediaRes, setMediaRes] = useState<Dimensions | null>(null);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [hardwareError, setHardwareError] = useState(false);
  const [isCinema, setIsCinema] = useState(false);
  const [drawBox, setDrawBox] = useState<BoundingBox | null>(null);

  useEffect(() => {
    if (selectedMaskId && !masks.some((m) => m.id === selectedMaskId)) {
      setSelectedMaskId(null);
    }
  }, [masks, selectedMaskId]);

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

  useEffect(() => {
    if (!isCinema) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCinema(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCinema]);

  const {
    loaded,
    processing,
    progress,
    outputUrl,
    setOutputUrl,
    handleProcess,
  } = useProcessor({
    videoFile,
    transcodedUrl,
    masks,
    cuts,
    cutsEnabled,
    cropBox,
    isVideo,
  });

  useEffect(() => {
    if (transcodedUrl) {
      setHardwareError(false);
      setOutputUrl((prev) => (prev !== null ? null : prev));
    }
  }, [transcodedUrl, videoUrl, setOutputUrl]);

  const isFirstMountRef = useRef(true);
  const hasActiveCuts = cutsEnabled && cuts.length > 0;

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    setOutputUrl((prev) => (prev !== null ? null : prev));
  }, [masks, cuts, hasActiveCuts, cropBox, aspectRatio, setOutputUrl]);

  const masksRef = useRef<Mask[]>(masks);
  masksRef.current = masks;

  const initializeMediaLayout = useCallback(() => {
    const media = playerRef.current;
    if (!media) return;
    const { width: mediaWidth, height: mediaHeight } =
      getMediaDimensions(media);
    if (!mediaWidth || !mediaHeight) return;

    const storeState = useEditorStore.getState();
    const currentCrop = storeState.cropBox;
    const isUncropped =
      !currentCrop ||
      (currentCrop.x <= 1 &&
        currentCrop.y <= 1 &&
        Math.abs(currentCrop.width - mediaWidth) <= 2 &&
        Math.abs(currentCrop.height - mediaHeight) <= 2);

    if (storeState.aspectRatio === "Original" && isUncropped) {
      const matched = matchAspectRatio(mediaWidth, mediaHeight);
      if (matched !== "Original") {
        storeState.set({
          aspectRatio: matched,
          cropBox: calculateCenteredCropBox(mediaWidth, mediaHeight, matched),
        });
      }
    }
  }, []);

  const updateVideoRect = useCallback(() => {
    const media = playerRef.current;
    const container = containerRef.current;

    if (media && container) {
      const dimensions = getMediaDimensions(media);
      if (dimensions.width && dimensions.height) {
        const cRect = container.getBoundingClientRect();
        const fit = calculateAspectFit(
          cRect.width,
          cRect.height,
          dimensions.width,
          dimensions.height,
        );

        setVideoRect((prev) => {
          if (
            prev &&
            prev.left === fit.left &&
            prev.top === fit.top &&
            prev.width === fit.width &&
            prev.height === fit.height
          ) {
            return prev;
          }
          return new DOMRect(fit.left, fit.top, fit.width, fit.height);
        });

        setMediaRes((prev) => {
          if (
            prev &&
            prev.width === dimensions.width &&
            prev.height === dimensions.height
          ) {
            return prev;
          }
          return dimensions;
        });
      }
    }
  }, []);

  useEffect(() => {
    window.addEventListener("resize", updateVideoRect);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        updateVideoRect();
      });
      resizeObserver.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener("resize", updateVideoRect);
      resizeObserver?.disconnect();
    };
  }, [updateVideoRect]);

  usePixelationCanvas({
    canvasRef,
    playerRef,
    masksRef,
    isVideo,
  });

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
      return toVideoSpaceUtil(
        px,
        py,
        videoRect,
        getMediaDimensions(playerRef.current),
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
        getMediaDimensions(media),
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
    const video = playerRef.current;
    if (video && isVideo && video instanceof HTMLVideoElement) {
      if (video.paused) {
        video.play().catch((error) => {
          if (error.name === "NotAllowedError") {
            console.warn(
              "[VideoEditor] Play blocked by autoplay policy, muting and retrying...",
            );
            video.muted = true;
            video.play().catch((err) => {
              if (err.name !== "AbortError")
                console.error("[VideoEditor] Muted playback also failed:", err);
            });
          } else if (error.name !== "AbortError") {
            console.error("[VideoEditor] Playback failed:", error);
          }
        });
      } else {
        video.pause();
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

  const hasCropOrAspectChange = Boolean(
    mediaRes &&
    ((cropBox &&
      (cropBox.x > 1 ||
        cropBox.y > 1 ||
        Math.abs(cropBox.width - mediaRes.width) > 1 ||
        Math.abs(cropBox.height - mediaRes.height) > 1)) ||
      (aspectRatio &&
        aspectRatio !== "Original" &&
        aspectRatio !== matchAspectRatio(mediaRes.width, mediaRes.height))),
  );

  const hasEdits =
    masks.length > 0 ||
    (cutsEnabled && cuts.length > 0) ||
    hasCropOrAspectChange;

  return (
    <div className="relative flex flex-1 select-none flex-col overflow-hidden bg-[#0a0a0a]">
      <div className="z-50 shrink-0">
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
        loaded={loaded}
        hasEdits={hasEdits}
      />

      {isVideo && (
        <div
          className={`overflow-hidden transition-[max-height,opacity] duration-300 ease-in-out ${
            isCinema
              ? "pointer-events-none max-h-0 opacity-0"
              : "max-h-full opacity-100"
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
