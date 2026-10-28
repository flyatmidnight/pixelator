import { FC, RefObject } from "react";
import { AlertTriangle } from "lucide-react";
import { CropOverlay } from "@/components/crop/CropOverlay";
import { MasksOverlay } from "@/components/mask/MasksOverlay";
import { WorkspaceAreaProps } from "@/utils/types";

export const WorkspaceArea: FC<WorkspaceAreaProps> = ({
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
  setMediaLoaded,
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
}) => {
  return (
    <div
      className="relative flex min-h-[70px] w-full items-center justify-center overflow-hidden bg-black sm:min-h-[120px]"
      ref={containerRef}
      style={{ flex: "1 1 0" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {hardwareError && (
        <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-black/80 p-6 text-center text-white backdrop-blur-md">
          <AlertTriangle className="mb-1 h-10 w-10 shrink-0 text-red-500" />
          <h2 className="mb-2 text-base font-bold">
            Hardware Decoder Buffer Overflow
          </h2>
          <p className="mb-4 max-w-md text-xs text-gray-300 sm:text-sm">
            Video seeking failed because the video&apos;s bitrate exceeds your
            GPU&apos;s hardware decoder limits. Please use a lower bitrate video
            (e.g., &lt; 15 Mbps).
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
            setMediaLoaded(true);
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
};
