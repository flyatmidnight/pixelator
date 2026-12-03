"use client";

import {
  useEffect,
  useLayoutEffect,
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
import { useFullscreen } from "@/hooks/useFullscreen";
import { useMediaLayout } from "@/hooks/useMediaLayout";
import { useMaskHitTest } from "@/hooks/useMaskHitTest";
import { usePlaybackToggle } from "@/hooks/usePlaybackToggle";
import { useFrameLoading } from "@/hooks/useFrameLoading";

import Timeline from "@/components/timeline/Timeline";
import { ControlBar } from "@/components/editor/ControlBar";
import { BottomDrawer } from "@/components/editor/BottomDrawer";
import { TopMenuBar } from "@/components/editor/TopMenuBar";
import { WorkspaceArea } from "@/components/editor/WorkspaceArea";
import { FullscreenPlayerOverlay } from "@/components/editor/FullscreenPlayerOverlay";
import { ProcessingBlocker } from "@/components/common/ProcessingBlocker";
import { openMaskSettings } from "@/hooks/useSettingsState";

import { getMediaCurrentTime } from "@/utils/media";
import {
  BoundingBox,
  Mask,
  TrackedMediaElement,
  VideoEditorProps,
} from "@/utils/types";

export default function VideoEditor({
  mediaFile,
  mediaUrl,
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
    ffmpegLoaded,
    ffmpegSlow,
    ffmpegProgress,
    ffmpegError,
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
    "ffmpegLoaded",
    "ffmpegSlow",
    "ffmpegProgress",
    "ffmpegError",
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<HTMLVideoElement | HTMLImageElement | null>(null);
  const timeDisplayRef = useRef<HTMLDivElement>(null);
  const masksContainerRef = useRef<HTMLDivElement>(null);
  const lastScrubTimeRef = useRef<number | undefined>(undefined);
  const editorRootRef = useRef<HTMLDivElement>(null);

  const [isPaused, setIsPaused] = useState(true);
  const { isFrameLoading, setFrameLoading } = useFrameLoading();

  const [duration, setDuration] = useState(0);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [hardwareError, setHardwareError] = useState(false);
  const [drawBox, setDrawBox] = useState<BoundingBox | null>(null);

  const masksRef = useRef<Mask[]>(masks);
  useLayoutEffect(() => {
    masksRef.current = masks;
  }, [masks]);

  const updateVideoRectRef = useRef<() => void>(() => {});
  const { isFullscreen, enterFullscreen, exitFullscreen } = useFullscreen({
    rootRef: editorRootRef,
    onLayoutChange: useCallback(() => updateVideoRectRef.current(), []),
  });

  const { videoRect, mediaRes, initializeMediaLayout, updateVideoRect } =
    useMediaLayout({ playerRef, containerRef, isFullscreen });
  useLayoutEffect(() => {
    updateVideoRectRef.current = updateVideoRect;
  }, [updateVideoRect]);

  const { toVideoSpace, hitTest } = useMaskHitTest({
    playerRef,
    masksRef,
    videoRect,
    isVideo,
  });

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

  const {
    loaded,
    processing,
    progress,
    outputUrl,
    setOutputUrl,
    handleProcess,
    cancelProcess,
  } = useProcessor({
    mediaFile,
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
  }, [transcodedUrl, mediaUrl, setOutputUrl]);

  const isFirstMountRef = useRef(true);
  const prevFileRef = useRef(mediaFile);

  useEffect(() => {
    if (prevFileRef.current !== mediaFile) {
      prevFileRef.current = mediaFile;
      lastScrubTimeRef.current = undefined;
      setIsPaused(true);
    }
  }, [mediaFile]);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    setOutputUrl((prev) => (prev !== null ? null : prev));
  }, [masks, cuts, cutsEnabled, cropBox, aspectRatio, setOutputUrl]);

  usePixelationCanvas({
    canvasRef,
    playerRef,
    masksRef,
    isVideo,
    lastScrubTimeRef,
    selectedMaskId,
    isPaused,
    isFrameLoading,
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
    setIsFrameLoading: setFrameLoading,
    isFrameLoading,
    lastScrubTimeRef,
  });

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

  const { togglePlay } = usePlaybackToggle({
    playerRef,
    isVideo,
    duration,
    isPaused,
    setIsPaused,
    lastScrubTimeRef,
  });

  useEditorShortcuts({
    togglePlay,
    setMarkers,
    playerRef,
    isVideo,
    duration,
    processing,
  });

  const hasCropChange = Boolean(
    cropBox &&
    mediaRes &&
    (cropBox.x > 4 ||
      cropBox.y > 4 ||
      Math.abs(cropBox.width - mediaRes.width) > 4 ||
      Math.abs(cropBox.height - mediaRes.height) > 4),
  );

  const hasEdits =
    masks.length > 0 || (cutsEnabled && cuts.length > 0) || hasCropChange;

  const handleSelectMask = useCallback(
    (id: string) => {
      setSelectedMaskId(id);
      if (!isCropLocked) setIsCropLocked(true);
      const targetMask = masks.find((m) => m.id === id);
      if (targetMask && playerRef.current instanceof HTMLVideoElement) {
        const ct = getMediaCurrentTime(playerRef.current);
        if (ct < targetMask.startTime || ct > targetMask.endTime) {
          const delegator = (playerRef.current as TrackedMediaElement)
            .__delegatedSeek;
          if (typeof delegator === "function")
            delegator(targetMask.startTime, true);
          else playerRef.current.currentTime = targetMask.startTime;
          if (lastScrubTimeRef) lastScrubTimeRef.current = targetMask.startTime;
        }
      }
      openMaskSettings();
    },
    [isCropLocked, setIsCropLocked, masks, lastScrubTimeRef],
  );
  const isFatalHardwareError = Boolean(hardwareError && duration <= 0);
  const isGettingReady = Boolean(
    isVideo &&
    !ffmpegLoaded &&
    ((ffmpegSlow && ffmpegProgress < 100) || ffmpegError),
  );
  const isControlsBlocked = isFatalHardwareError || isGettingReady;

  return (
    <div
      ref={editorRootRef}
      className="relative flex flex-1 select-none flex-col overflow-hidden bg-[#0a0a0a] outline-none focus:outline-none focus-visible:outline-none [&:fullscreen]:outline-none"
    >
      <div className={`z-50 shrink-0 ${isFullscreen ? "hidden" : ""}`}>
        <TopMenuBar
          isFullscreen={false}
          isVideo={isVideo}
          isPaused={isPaused}
          mediaRes={mediaRes}
          playerRef={
            playerRef as RefObject<HTMLVideoElement | HTMLImageElement | null>
          }
          selectedMaskId={selectedMaskId}
          hardwareError={isControlsBlocked}
        />
      </div>

      <div
        className={`relative flex flex-1 flex-col overflow-hidden ${processing ? "cursor-not-allowed" : ""}`}
      >
        <WorkspaceArea
          containerRef={containerRef}
          hardwareError={hardwareError}
          setHardwareError={setHardwareError}
          playerRef={playerRef}
          isVideo={isVideo}
          mediaUrl={mediaUrl}
          isPaused={isPaused}
          setIsPaused={setIsPaused}
          isFrameLoading={isFrameLoading}
          setIsFrameLoading={setFrameLoading}
          duration={duration}
          setDuration={setDuration}
          updateVideoRect={updateVideoRect}
          initializeMediaLayout={initializeMediaLayout}
          videoRect={videoRect}
          mediaRes={mediaRes}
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
          lastScrubTimeRef={lastScrubTimeRef}
        />
        {processing && <ProcessingBlocker />}
      </div>

      {isFullscreen && (
        <FullscreenPlayerOverlay
          isFullscreen={isFullscreen}
          isVideo={isVideo}
          onExitFullscreen={exitFullscreen}
          playerRef={playerRef}
          isPaused={isPaused}
          isFrameLoading={isFrameLoading}
          togglePlay={togglePlay}
          duration={duration}
          lastScrubTimeRef={lastScrubTimeRef}
        />
      )}

      <BottomDrawer isFullscreen={isFullscreen}>
        <ControlBar
          isVideo={isVideo}
          togglePlay={togglePlay}
          isPaused={isPaused}
          isFrameLoading={isFrameLoading}
          timeDisplayRef={timeDisplayRef as RefObject<HTMLDivElement>}
          processing={processing}
          progress={progress}
          outputUrl={outputUrl}
          setOutputUrl={setOutputUrl}
          handleProcess={handleProcess}
          cancelProcess={cancelProcess}
          isFullscreen={false}
          loaded={loaded}
          hasEdits={hasEdits}
          hardwareError={isControlsBlocked}
          playerRef={
            playerRef as RefObject<HTMLVideoElement | HTMLImageElement | null>
          }
        />

        {isVideo && (
          <div
            className={`relative shrink-0 overflow-hidden ${
              isFatalHardwareError
                ? "hidden"
                : duration <= 0
                  ? "pointer-events-none min-h-[160px] opacity-0"
                  : ""
            }`}
          >
            <Timeline
              playerRef={playerRef as MutableRefObject<HTMLVideoElement | null>}
              duration={duration}
              onEnterFullscreen={enterFullscreen}
              lastScrubTimeRef={lastScrubTimeRef}
              selectedMaskId={selectedMaskId}
              onSelectMask={handleSelectMask}
            />
            {(processing || isControlsBlocked) && (
              <ProcessingBlocker preventWheel />
            )}
          </div>
        )}
      </BottomDrawer>
    </div>
  );
}
