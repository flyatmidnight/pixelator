import { RefObject, useEffect, useMemo, useState } from "react";
import { returnToHome, useEditorStore } from "@/store/editorStore";
import { CropOverlay } from "@/components/crop/CropOverlay";
import { MasksOverlay } from "@/components/mask/MasksOverlay";
import { StreamHealingOverlay } from "@/components/editor/StreamHealingOverlay";
import { FrameLoadingIndicator } from "@/components/common/LoadingOverlay";
import { WorkspaceAreaProps } from "@/utils/types";
import { calculateFullscreenCropTransform } from "@/utils/geometry";
import { useDualPlayerPlayback } from "@/hooks/useDualPlayerPlayback";
import { VideoPlayerElement } from "@/components/editor/VideoPlayerElement";

export function WorkspaceArea({
  containerRef,
  hardwareError,
  setHardwareError,
  playerRef,
  isVideo,
  mediaUrl,
  isPaused,
  setIsPaused,
  isFrameLoading,
  setIsFrameLoading,
  duration = 0,
  setDuration,
  updateVideoRect,
  initializeMediaLayout,
  videoRect,
  mediaRes,
  handleMouseDown,
  cropBox,
  isCropLocked,
  handleCropMouseDown,
  handleCropResizeStart,
  canvasRef,
  drawBox,
  masks,
  masksContainerRef,
  selectedMaskId,
  setSelectedMaskId,
  setMasks,
  handleResizeStart,
  isFullscreen,
  lastScrubTimeRef,
}: WorkspaceAreaProps) {
  const {
    selfHealingState,
    transcodeError,
    selfHealingProgress,
    transcodeReason,
    isProcessing,
    globalLoadingState,
    needsTranscode,
  } = useEditorStore(
    "selfHealingState",
    "transcodeError",
    "selfHealingProgress",
    "transcodeReason",
    "isProcessing",
    "globalLoadingState",
    "needsTranscode",
  );

  const isInteractionDisabled = Boolean(
    isProcessing ||
    isFrameLoading ||
    globalLoadingState ||
    selfHealingState ||
    needsTranscode,
  );

  const {
    videoRefA,
    videoRefB,
    activePlayer,
    createVideoHandlers,
    resetToStart,
  } = useDualPlayerPlayback({
    isVideo,
    mediaUrl,
    isPaused,
    setIsPaused,
    isFrameLoading,
    setIsFrameLoading,
    duration,
    setDuration,
    updateVideoRect,
    initializeMediaLayout,
    playerRef,
    lastScrubTimeRef,
    setHardwareError,
  });

  const [hasPaintedFrame, setHasPaintedFrame] = useState(false);

  useEffect(() => {
    setHasPaintedFrame(false);
    if (!isVideo) return;

    const cleanups: Array<() => void> = [];
    for (const ref of [videoRefA, videoRefB]) {
      const video = ref.current;
      if (!video) continue;
      if (typeof video.requestVideoFrameCallback === "function") {
        const handle = video.requestVideoFrameCallback(() => {
          setHasPaintedFrame(true);
        });
        cleanups.push(() => video.cancelVideoFrameCallback(handle));
      } else {
        const onLoadedData = () => setHasPaintedFrame(true);
        video.addEventListener("loadeddata", onLoadedData, { once: true });
        cleanups.push(() =>
          video.removeEventListener("loadeddata", onLoadedData),
        );
      }
    }
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [mediaUrl, isVideo, videoRefA, videoRefB]);

  const fullscreenCropStyle = useMemo(
    () =>
      isFullscreen
        ? calculateFullscreenCropTransform(videoRect, cropBox, mediaRes)
        : undefined,
    [isFullscreen, videoRect, cropBox, mediaRes],
  );

  return (
    <div
      className="relative flex min-h-[70px] w-full flex-1 items-center justify-center overflow-hidden bg-black sm:min-h-[120px]"
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
    >
      <StreamHealingOverlay
        selfHealingState={selfHealingState}
        selfHealingProgress={selfHealingProgress}
        hardwareError={hardwareError}
        transcodeReason={transcodeReason}
        onOptimize={() => {
          setHardwareError(false);
          useEditorStore.getState().set({
            needsTranscode: true,
            isHardwareConstrained: true,
            isTranscodeCancelled: false,
          });
        }}
        onCancel={() => {
          const store = useEditorStore.getState();
          if (
            hardwareError &&
            (store.transcodeReason?.startsWith("Unsupported") ||
              store.transcodeReason?.startsWith("Corrupted"))
          ) {
            returnToHome();
            return;
          }
          setHardwareError(false);
          resetToStart();
          store.set({
            isTranscodeCancelled: true,
            needsTranscode: false,
            selfHealingState: null,
            selfHealingProgress: null,
          });
        }}
      />

      <div
        className={`absolute inset-0 ${
          hardwareError ||
          selfHealingState ||
          transcodeError ||
          (isVideo && duration <= 0)
            ? "invisible"
            : ""
        }`}
        style={fullscreenCropStyle}
      >
        {isVideo ? (
          <>
            <VideoPlayerElement
              id="video-player-a"
              videoRef={videoRefA}
              src={mediaUrl}
              isActive={activePlayer === "A"}
              {...createVideoHandlers("A")}
            />
            <VideoPlayerElement
              id="video-player-b"
              videoRef={videoRefB}
              src={mediaUrl}
              isActive={activePlayer === "B"}
              {...createVideoHandlers("B")}
            />
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={playerRef as RefObject<HTMLImageElement>}
            src={mediaUrl}
            className="absolute inset-0 h-full w-full object-contain"
            onLoad={() => {
              updateVideoRect();
              initializeMediaLayout();
            }}
            onError={() => {
              useEditorStore.getState().set({
                transcodeReason:
                  "Unsupported or corrupted image format.\nPlease select a supported image (PNG, JPG, WebP, etc.).",
              });
              setHardwareError(true);
            }}
            alt="Media preview"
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
              cursor:
                isPaused && !isFullscreen && !isInteractionDisabled
                  ? "crosshair"
                  : "default",
              pointerEvents:
                isPaused && !isFullscreen && !isInteractionDisabled
                  ? "auto"
                  : "none",
              touchAction: "none",
            }}
            onPointerDown={handleMouseDown}
          >
            {/* Crop Box Overlay */}
            {(!isVideo || hasPaintedFrame) && (
              <CropOverlay
                cropBox={cropBox}
                playerRef={playerRef}
                isCropLocked={isCropLocked}
                isPaused={isPaused}
                isFullscreen={isFullscreen}
                handleCropMouseDown={handleCropMouseDown}
                handleCropResizeStart={handleCropResizeStart}
              />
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
            {!isFullscreen && (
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
                lastScrubTimeRef={lastScrubTimeRef}
                isFrameLoading={isFrameLoading}
                handleMouseDown={handleMouseDown}
                handleResizeStart={handleResizeStart}
              />
            )}
          </div>
        )}
      </div>

      {/* Centered Video Frame Loading Indicator */}
      {isFrameLoading &&
        !isProcessing &&
        !hardwareError &&
        !selfHealingState && <FrameLoadingIndicator />}
    </div>
  );
}
