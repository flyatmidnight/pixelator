import { memo } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/common/Button";
import { TransformLoader } from "@/components/common/TransformLoader";

interface StreamHealingOverlayProps {
  selfHealingState: string | null;
  selfHealingProgress: number | null;
  hardwareError: boolean;
  transcodeReason?: string | null;
  onOptimize: () => void;
  onCancel: () => void;
}

export const StreamHealingOverlay = memo(function StreamHealingOverlay({
  selfHealingState,
  selfHealingProgress,
  hardwareError,
  transcodeReason,
  onOptimize,
  onCancel,
}: StreamHealingOverlayProps) {
  if (!selfHealingState && !hardwareError) return null;

  const isOptimizing = Boolean(selfHealingState);

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto bg-black/85 p-2 text-center text-white backdrop-blur-md transition-all duration-200 sm:p-6"
      role="alertdialog"
      aria-live="polite"
    >
      {/* Graphic badge with tight, uniform vertical spacing */}
      <div className="flex shrink-0 items-center justify-center">
        {isOptimizing ? (
          <div className="-my-4 flex items-center justify-center sm:-my-6">
            <TransformLoader
              progress={selfHealingProgress}
              className="size-24 select-none sm:size-32"
            />
          </div>
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 sm:h-14 sm:w-14 lg:h-16 lg:w-16">
            <AlertTriangle className="h-6 w-6 text-rose-500 sm:h-7 sm:w-7 lg:h-8 lg:w-8" />
          </div>
        )}
      </div>

      {/* Heading with tight proximity */}
      <h3
        className={`mt-1.5 text-xs font-semibold tracking-wide sm:mt-2 sm:text-sm ${
          isOptimizing ? "text-sky-300" : "text-rose-400"
        }`}
      >
        {isOptimizing
          ? "Optimizing Stream for Smooth Editing"
          : "Playback Error Detected"}
      </h3>

      {/* Description with synchronized spacing and dimensions */}
      <p className="mt-0.5 max-w-[280px] whitespace-pre-line text-[10px] leading-relaxed text-gray-300 sm:max-w-sm sm:text-xs">
        {transcodeReason ||
          (isOptimizing
            ? "Rebuilding keyframe index for browser playback.\nScrubbing and cuts will respond instantly."
            : "Sparse keyframes detected, causing decode stalls.\nOptimize the video stream for smooth, instant editing.")}
      </p>

      {/* Action buttons with aligned dimensions and typography */}
      <div className="mt-2.5 flex items-center justify-center gap-2 sm:mt-3">
        {!isOptimizing && (
          <Button
            size="sm"
            type="button"
            tabIndex={-1}
            onClick={onOptimize}
            className="h-6 bg-blue-600 px-3 text-[10px] text-white hover:bg-blue-500 sm:text-xs"
          >
            Optimize
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          type="button"
          tabIndex={-1}
          onKeyDown={(e: React.KeyboardEvent<HTMLButtonElement>) => {
            if (e.code === "Space" || e.key === " ") e.preventDefault();
          }}
          onClick={onCancel}
          className="h-6 border border-white/20 bg-white/10 px-3 text-[10px] text-white hover:bg-white/20 sm:text-xs"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
});
