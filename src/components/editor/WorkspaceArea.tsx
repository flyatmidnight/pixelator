import React from "react";
import { CropBox, Mask } from "@/types";
import { CropOverlay } from "./CropOverlay";
import { MasksOverlay } from "./MasksOverlay";
import { FullscreenOverlay } from "./FullscreenOverlay";

interface WorkspaceAreaProps {
  containerRef: React.RefObject<HTMLDivElement>;
  hardwareError: boolean;
  setHardwareError: (val: boolean) => void;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  videoUrl: string;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  setDuration: (val: number) => void;
  updateVideoRect: () => void;
  initializeMediaLayout: () => void;
  setMediaLoaded: (val: boolean) => void;
  videoRect: DOMRect | null;
  handleMouseDown: (e: React.PointerEvent) => void;
  cropBox: CropBox | null;
  isCropLocked: boolean;
  handleCropMouseDown: (e: React.PointerEvent) => void;
  handleCropResizeStart: (e: React.PointerEvent, type: string) => void;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  drawBox: { x: number; y: number; w: number; h: number } | null;
  masks: Mask[];
  masksContainerRef: React.RefObject<HTMLDivElement>;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: (arg: React.SetStateAction<Mask[]>) => void;
  handleResizeStart: (e: React.PointerEvent, id: string, type: string) => void;
  isFullscreen: boolean;
  togglePlay: () => void;
  duration: number;
  toggleFullscreen: () => void;
}

export const WorkspaceArea: React.FC<WorkspaceAreaProps> = ({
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
  isFullscreen,
  togglePlay,
  duration,
  toggleFullscreen,
}) => {
  return (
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
          <FullscreenOverlay
            isFullscreen={isFullscreen}
            isPaused={isPaused}
            togglePlay={togglePlay}
            playerRef={playerRef}
            duration={duration}
            onExitFullscreen={toggleFullscreen}
          />
        </div>
      )}
    </div>
  );
};
