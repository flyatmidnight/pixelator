import { memo } from "react";
import { Lock, X } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { ResizeHandles } from "@/components/crop/ResizeHandles";
import { getMediaDimensions, getMediaCurrentTime } from "@/utils/media";
import { calculateMaskRadius } from "@/utils/processor";
import { MasksOverlayProps } from "@/utils/types";

export const MasksOverlay = memo(function MasksOverlay({
  masks,
  masksContainerRef,
  playerRef,
  videoRect,
  isPaused,
  isCropLocked,
  selectedMaskId,
  setSelectedMaskId,
  setMasks,
  handleMouseDown,
  handleResizeStart,
  lastScrubTimeRef,
  isFrameLoading,
}: MasksOverlayProps) {
  const { isProcessing, globalLoadingState, selfHealingState, needsTranscode } =
    useEditorStore(
      "isProcessing",
      "globalLoadingState",
      "selfHealingState",
      "needsTranscode",
    );
  const isInteractionDisabled = Boolean(
    isProcessing || globalLoadingState || selfHealingState || needsTranscode,
  );
  if (!videoRect) return null;

  const media = playerRef.current;
  if (!media) return null;

  const { width: mediaWidth, height: mediaHeight } = getMediaDimensions(media);
  if (!mediaWidth || !mediaHeight) return null;

  const sx = videoRect.width / mediaWidth;
  const sy = videoRect.height / mediaHeight;

  return (
    <div ref={masksContainerRef}>
      {masks.map((mask, index) => {
        let isNotReady = false;
        let inMaskTime = true;
        if (media instanceof HTMLVideoElement) {
          const vidTime = getMediaCurrentTime(media);
          isNotReady =
            media.readyState < 2 || media.seeking || Boolean(isFrameLoading);

          const ct =
            lastScrubTimeRef?.current !== undefined
              ? lastScrubTimeRef.current
              : vidTime;
          const inVidTime =
            vidTime >= mask.startTime - 0.05 && vidTime <= mask.endTime + 0.05;
          const inCtTime =
            ct >= mask.startTime - 0.05 && ct <= mask.endTime + 0.05;
          inMaskTime = inVidTime || inCtTime;
        }

        const isVisible = !isNotReady && inMaskTime;
        const isSelected =
          isCropLocked && selectedMaskId === mask.id && !isInteractionDisabled;
        const dl = mask.x * sx;
        const dt = mask.y * sy;
        const dw = mask.width * sx;
        const dh = mask.height * sy;
        const isSmall = dw < 48 && dh < 48;

        return (
          <div
            key={mask.id}
            className={`pixelator-mask group absolute touch-none border transition-colors ${
              isPaused
                ? isCropLocked
                  ? isSelected
                    ? "z-10 cursor-move border-blue-500"
                    : "cursor-move border-gray-500/60"
                  : "cursor-not-allowed border-gray-500/60"
                : "border-transparent"
            } ${isInteractionDisabled ? "pointer-events-none cursor-not-allowed" : ""}`}
            style={{
              left: dl,
              top: dt,
              width: dw,
              height: dh,
              display: isVisible ? "block" : "none",
              borderRadius: `${calculateMaskRadius(dw, dh, mask.radius)}px`,
              pointerEvents:
                isPaused && !isInteractionDisabled ? "auto" : "none",
            }}
            onPointerDown={(e) => {
              if (isInteractionDisabled || !isCropLocked) {
                e.stopPropagation();
                e.preventDefault();
                return;
              }
              e.stopPropagation();
              handleMouseDown(e, mask);
            }}
          >
            {isPaused && !isCropLocked && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100"
                style={{ borderRadius: "inherit" }}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-900/90 text-white shadow-lg">
                  <Lock className="h-4 w-4" />
                </div>
              </div>
            )}
            {isPaused && (
              <>
                <div className="pointer-events-none absolute left-1 top-1 rounded bg-blue-600 px-1 py-0.5 text-[9px] font-bold leading-none text-white opacity-90 shadow-sm">
                  {index + 1}
                </div>
                {isSelected && !isInteractionDisabled && (
                  <Button
                    variant="none"
                    size="none"
                    className={`pointer-events-auto absolute z-[70] flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white opacity-100 shadow-sm transition-all hover:bg-red-400 ${
                      isSmall
                        ? dt < 32
                          ? "-bottom-7 left-1/2 -translate-x-1/2"
                          : "-top-7 left-1/2 -translate-x-1/2"
                        : "-right-2 -top-2"
                    }`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setMasks((prev) => prev.filter((m) => m.id !== mask.id));
                      if (selectedMaskId === mask.id) setSelectedMaskId(null);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    title="Remove mask"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                )}
                {isSelected && !isInteractionDisabled && (
                  <ResizeHandles
                    color="blue"
                    width={dw}
                    height={dh}
                    isSmall={isSmall}
                    onResizeStart={(e, type) =>
                      handleResizeStart(e, mask.id, type)
                    }
                  />
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
});
