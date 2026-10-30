import { RefObject, useRef } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { CropOverlay } from "@/components/crop/CropOverlay";
import { MasksOverlay } from "@/components/mask/MasksOverlay";
import { WorkspaceAreaProps } from "@/utils/types";

export function WorkspaceArea({
  containerRef,
  hardwareError,
  setHardwareError,
  playerRef,
  isVideo,
  videoUrl,
  isPaused,
  setIsPaused,
  setDuration,
  updateVideoRect,
  initializeMediaLayout,
  videoRect,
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
  isCinema,
}: WorkspaceAreaProps) {
  const savedTimeRef = useRef<number>(0);
  const { selfHealingState, selfHealingProgress } = useEditorStore(
    "selfHealingState",
    "selfHealingProgress",
  );

  return (
    <div
      className="relative flex min-h-[70px] w-full items-center justify-center overflow-hidden bg-black sm:min-h-[120px]"
      ref={containerRef}
      style={{ flex: "1 1 0" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {selfHealingState && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/85 p-6 text-center text-white backdrop-blur-md">
          <div className="relative mb-3 flex items-center justify-center">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-sky-500/20 border-t-sky-400" />
            <Sparkles className="absolute h-5 w-5 animate-pulse text-sky-400" />
          </div>
          <h3 className="text-sm font-semibold tracking-wide text-sky-300">
            Self-Healing Stream
          </h3>
          <p className="mt-1 max-w-xs text-xs text-gray-300">
            Normalizing video packets for silky-smooth editing & scrubbing...
          </p>
          {selfHealingProgress !== null && (
            <div className="mt-4 flex flex-col items-center">
              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-gray-800 sm:w-60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500 transition-all duration-300"
                  style={{ width: `${selfHealingProgress}%` }}
                />
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-gray-400">
                {Math.round(selfHealingProgress)}%
              </p>
            </div>
          )}
        </div>
      )}
      {hardwareError && (
        <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-black/80 p-6 text-center text-white backdrop-blur-md">
          <AlertTriangle className="mb-1 h-10 w-10 shrink-0 text-red-500" />
          <h2 className="mb-2 text-base font-bold">
            Hardware Decoder Buffer Overflow
          </h2>
          <p className="mb-4 max-w-md text-xs text-gray-300 sm:text-sm">
            Video seeking stalled on this device&apos;s GPU decoder. You can
            optimize the preview stream for silky-smooth editing or reload.
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setHardwareError(false);
                useEditorStore.getState().set({
                  needsTranscode: true,
                  isHardwareConstrained: true,
                });
              }}
            >
              Optimize Preview
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setHardwareError(false);
                if (playerRef.current instanceof HTMLVideoElement) {
                  playerRef.current.load();
                }
              }}
            >
              Reload
            </Button>
          </div>
        </div>
      )}

      {isVideo ? (
        <video
          ref={playerRef as RefObject<HTMLVideoElement>}
          src={videoUrl}
          className="absolute inset-0 h-full w-full object-contain"
          preload="auto"
          onPlay={() => setIsPaused(false)}
          onPause={() => setIsPaused(true)}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration);
            updateVideoRect();
            initializeMediaLayout();
            if (savedTimeRef.current > 0) {
              e.currentTarget.currentTime = savedTimeRef.current;
              savedTimeRef.current = 0;
            }
          }}
          onError={(e) => {
            const err = e.currentTarget.error;
            if (err?.code === 3) {
              const currentStore = useEditorStore.getState();
              if (currentStore.transcodedUrl) {
                return;
              }
              if (e.currentTarget.currentTime > 0) {
                savedTimeRef.current = e.currentTarget.currentTime;
              }
              currentStore.set({
                needsTranscode: true,
                isHardwareConstrained: true,
              });
            } else {
              console.warn(
                "[WorkspaceArea] Video element event:",
                err?.code,
                err?.message,
              );
            }
          }}
          controls={isCinema}
          controlsList="nodownload nofullscreen"
          disablePictureInPicture
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={playerRef as RefObject<HTMLImageElement>}
          src={videoUrl}
          className="absolute inset-0 h-full w-full object-contain"
          onLoad={() => {
            updateVideoRect();
            initializeMediaLayout();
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
            cursor: isPaused && !isCinema ? "crosshair" : "default",
            pointerEvents: isPaused && !isCinema ? "auto" : "none",
            touchAction: "none",
          }}
          onPointerDown={handleMouseDown}
        >
          {/* Crop Box Overlay */}
          {!isCinema && (
            <CropOverlay
              cropBox={cropBox}
              playerRef={playerRef}
              isCropLocked={isCropLocked}
              isPaused={isPaused}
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
          {!isCinema && (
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
          )}
        </div>
      )}
    </div>
  );
}
