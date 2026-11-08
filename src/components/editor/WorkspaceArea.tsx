import { RefObject, useRef, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { CropOverlay } from "@/components/crop/CropOverlay";
import { MasksOverlay } from "@/components/mask/MasksOverlay";
import { TransformLoader } from "@/components/common/TransformLoader";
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
  const prevUrlRef = useRef<string>(videoUrl);
  const wasPlayingRef = useRef<boolean>(false);

  const videoRefA = useRef<HTMLVideoElement | null>(null);
  const videoRefB = useRef<HTMLVideoElement | null>(null);
  const isHandoffRef = useRef<boolean>(false);
  const preseekIdRef = useRef<string | null>(null);

  const { selfHealingState, selfHealingProgress } = useEditorStore(
    "selfHealingState",
    "selfHealingProgress",
  );

  if (prevUrlRef.current !== videoUrl) {
    if (playerRef.current instanceof HTMLVideoElement) {
      if (playerRef.current.currentTime > 0) {
        savedTimeRef.current = playerRef.current.currentTime;
      }
      wasPlayingRef.current = !playerRef.current.paused || !isPaused;
    }
    prevUrlRef.current = videoUrl;
    preseekIdRef.current = null;
  }

  // Pre-buffering and seamless cut transition loop
  useEffect(() => {
    if (!isVideo) return;
    let rafId: number;

    const tick = () => {
      const active =
        playerRef.current instanceof HTMLVideoElement
          ? playerRef.current
          : videoRefA.current;
      const standby =
        active === videoRefA.current ? videoRefB.current : videoRefA.current;

      if (!active || !standby) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (playerRef.current !== active) {
        (
          playerRef as React.MutableRefObject<
            HTMLVideoElement | HTMLImageElement | null
          >
        ).current = active;
      }

      const { cuts, cutsEnabled } = useEditorStore.getState();
      if (!cutsEnabled || cuts.length === 0) {
        preseekIdRef.current = null;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const ct = active.currentTime;
      const sorted = cuts.slice().sort((a, b) => a.startTime - b.startTime);
      const nextCut =
        sorted.find((c) => ct >= c.startTime && ct < c.endTime) ||
        sorted.find((c) => c.startTime > ct);

      if (nextCut) {
        if (preseekIdRef.current !== nextCut.id) {
          preseekIdRef.current = nextCut.id;
          standby.muted = true;
          standby.pause();
          standby.currentTime = nextCut.endTime;
        }

        if (!active.paused && ct >= nextCut.startTime) {
          if (standby.readyState >= 2 && !standby.seeking) {
            isHandoffRef.current = true;
            standby.playbackRate = active.playbackRate;
            standby.volume = active.volume;
            standby.muted = active.muted;
            standby.play().catch(() => {});

            active.pause();
            active.muted = true;

            // Direct compositor swap: 0ms delay, 0 React re-renders
            standby.style.zIndex = "10";
            standby.style.opacity = "1";
            standby.style.pointerEvents = "auto";

            active.style.zIndex = "0";
            active.style.opacity = "0";
            active.style.pointerEvents = "none";

            (
              playerRef as React.MutableRefObject<HTMLVideoElement | null>
            ).current = standby;
            preseekIdRef.current = null;
            requestAnimationFrame(() => {
              isHandoffRef.current = false;
            });
          }
        }
      } else {
        preseekIdRef.current = null;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isVideo, playerRef]);

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const err = e.currentTarget.error;
    if (err?.code === 3 && !useEditorStore.getState().transcodedUrl) {
      if (e.currentTarget.currentTime > 0) {
        savedTimeRef.current = e.currentTarget.currentTime;
      }
      useEditorStore.getState().set({
        needsTranscode: true,
        isHardwareConstrained: true,
      });
    }
  };

  return (
    <div
      className="relative flex min-h-[70px] w-full items-center justify-center overflow-hidden bg-black sm:min-h-[120px]"
      ref={containerRef}
      style={{ flex: "1 1 0" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {selfHealingState && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/85 p-6 text-center text-white backdrop-blur-md">
          <div className="relative flex items-center justify-center">
            <TransformLoader
              progress={selfHealingProgress}
              className="size-24 select-none"
            />
          </div>
          <h3 className="text-sm font-semibold tracking-wide text-sky-300">
            Self-Healing Stream
          </h3>
          <p className="mt-1 max-w-xs text-xs text-gray-300">
            Normalizing video packets for silky-smooth editing & scrubbing...
          </p>
        </div>
      )}
      {hardwareError && !selfHealingState && (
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
                videoRefA.current?.load();
                videoRefB.current?.load();
              }}
            >
              Reload
            </Button>
          </div>
        </div>
      )}

      {isVideo ? (
        <>
          <video
            ref={videoRefA}
            src={videoUrl}
            className="absolute inset-0 z-10 h-full w-full object-contain opacity-100"
            preload="auto"
            onPlay={(e) => {
              if (e.currentTarget === playerRef.current) setIsPaused(false);
            }}
            onPause={(e) => {
              if (
                e.currentTarget === playerRef.current &&
                !isHandoffRef.current
              ) {
                setIsPaused(true);
              }
            }}
            onTimeUpdate={(e) => {
              if (
                e.currentTarget === playerRef.current &&
                e.currentTarget.currentTime > 0
              ) {
                savedTimeRef.current = e.currentTarget.currentTime;
              }
            }}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration);
              updateVideoRect();
              initializeMediaLayout();
              if (savedTimeRef.current > 0) {
                e.currentTarget.currentTime = savedTimeRef.current;
                savedTimeRef.current = 0;
              }
              if (wasPlayingRef.current && e.currentTarget.readyState >= 3) {
                wasPlayingRef.current = false;
                e.currentTarget.play().catch(() => {});
              }
            }}
            onCanPlay={(e) => {
              if (e.currentTarget === playerRef.current) {
                if (wasPlayingRef.current) {
                  wasPlayingRef.current = false;
                  e.currentTarget.play().catch(() => {});
                } else if (e.currentTarget.paused && !isPaused) {
                  setIsPaused(true);
                }
              }
            }}
            onSeeked={(e) => {
              if (
                e.currentTarget === playerRef.current &&
                wasPlayingRef.current
              ) {
                wasPlayingRef.current = false;
                e.currentTarget.play().catch(() => {});
              }
            }}
            onError={handleVideoError}
            controls={isCinema}
            controlsList="nodownload nofullscreen"
            disablePictureInPicture
          />
          <video
            ref={videoRefB}
            src={videoUrl}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-contain opacity-0"
            preload="auto"
            muted
            onPlay={(e) => {
              if (e.currentTarget === playerRef.current) setIsPaused(false);
            }}
            onPause={(e) => {
              if (
                e.currentTarget === playerRef.current &&
                !isHandoffRef.current
              ) {
                setIsPaused(true);
              }
            }}
            onCanPlay={(e) => {
              if (
                e.currentTarget === playerRef.current &&
                wasPlayingRef.current
              ) {
                wasPlayingRef.current = false;
                e.currentTarget.play().catch(() => {});
              }
            }}
            onError={handleVideoError}
            controls={isCinema}
            controlsList="nodownload nofullscreen"
            disablePictureInPicture
          />
        </>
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
