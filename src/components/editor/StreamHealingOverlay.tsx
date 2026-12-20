import { memo } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/common/Button";
import { TransformLoader } from "@/components/common/TransformLoader";
import { returnToHome, useEditorStore } from "@/store/editorStore";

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
  const {
    mediaFile,
    ffmpegLoaded,
    ffmpegProgress,
    ffmpegSpeedKbps,
    ffmpegSlow,
    ffmpegError,
    ffmpegErrorMessage,
    transcodeError,
  } = useEditorStore(
    "mediaFile",
    "ffmpegLoaded",
    "ffmpegProgress",
    "ffmpegSpeedKbps",
    "ffmpegSlow",
    "ffmpegError",
    "ffmpegErrorMessage",
    "transcodeError",
  );

  const isVideo = !mediaFile || Boolean(mediaFile.type?.startsWith("video/"));
  const isOptimizing = Boolean(selfHealingState);
  const showFFmpegOverlay =
    isVideo &&
    !isOptimizing &&
    !hardwareError &&
    !ffmpegLoaded &&
    ((ffmpegSlow && ffmpegProgress < 100) || ffmpegError);

  if (
    !selfHealingState &&
    !hardwareError &&
    !showFFmpegOverlay &&
    !transcodeError
  )
    return null;

  const isFFmpegFailed =
    isVideo && !hardwareError && !ffmpegLoaded && ffmpegError;
  const isMemoryError = Boolean(
    isFFmpegFailed &&
    /WebAssembly\.memory|could not allocate memory/i.test(
      ffmpegErrorMessage ?? "",
    ),
  );
  const isUnsupportedBrowserError = Boolean(
    isFFmpegFailed &&
    !isMemoryError &&
    /does not support|SharedArrayBuffer/i.test(ffmpegErrorMessage ?? ""),
  );
  const isNetworkError = Boolean(
    isFFmpegFailed &&
    /offline|failed to fetch|network/i.test(ffmpegErrorMessage ?? ""),
  );
  const isUnsupportedCodec = Boolean(
    !isOptimizing &&
    hardwareError &&
    transcodeReason?.startsWith("Unsupported"),
  );
  const isUnplayableError = Boolean(
    isUnsupportedCodec ||
    (!isOptimizing &&
      hardwareError &&
      transcodeReason?.startsWith("Corrupted")),
  );
  const isWaitingForFFmpeg =
    (ffmpegSlow || showFFmpegOverlay) &&
    !ffmpegLoaded &&
    !isFFmpegFailed &&
    ffmpegProgress < 100;
  const speedValue =
    ffmpegSpeedKbps !== null
      ? ffmpegSpeedKbps >= 1024
        ? `${(ffmpegSpeedKbps / 1024).toFixed(1)} MB/s`
        : `${ffmpegSpeedKbps} KB/s`
      : null;

  return (
    <div
      className="absolute -inset-px z-40 flex flex-col items-center justify-center overflow-y-auto bg-[#0a0a0a] p-2 text-center text-white transition-all duration-200 [scrollbar-width:none] sm:p-6 [&::-webkit-scrollbar]:hidden"
      role="alertdialog"
      aria-live="polite"
    >
      {/* Graphic badge with tight, uniform vertical spacing */}
      <div className="flex shrink-0 items-center justify-center">
        {isWaitingForFFmpeg || (isOptimizing && !isFFmpegFailed) ? (
          <div className="-my-4 flex items-center justify-center sm:-my-6">
            <TransformLoader
              progress={
                isWaitingForFFmpeg
                  ? selfHealingProgress && selfHealingProgress > 0
                    ? selfHealingProgress
                    : ffmpegProgress
                  : selfHealingProgress
              }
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
          isWaitingForFFmpeg || (isOptimizing && !isFFmpegFailed)
            ? "text-sky-300"
            : "text-rose-400"
        }`}
      >
        {transcodeError
          ? "Optimization Failed"
          : isFFmpegFailed
            ? isMemoryError
              ? "Browser Memory Limit"
              : isUnsupportedBrowserError
                ? "Browser Not Supported"
                : isNetworkError
                  ? "Connection Interrupted"
                  : "FFmpeg Load Failed"
            : isWaitingForFFmpeg
              ? "Getting Things Ready"
              : isOptimizing
                ? "Optimizing Stream for Smooth Editing"
                : isUnsupportedCodec
                  ? isVideo
                    ? "Unsupported Video Format"
                    : "Unsupported Image Format"
                  : "Playback Error Detected"}
      </h3>

      {/* Description with synchronized spacing and dimensions */}
      <p className="mt-0.5 max-w-[280px] whitespace-pre-line text-[10px] leading-relaxed text-gray-300 sm:max-w-sm sm:text-xs">
        {transcodeError ? (
          transcodeError
        ) : isFFmpegFailed ? (
          isMemoryError ? (
            "Your browser couldn't allocate memory for video processing.\nThis often happens on older or 32-bit browsers."
          ) : (
            ffmpegErrorMessage ||
            "Failed to download FFmpeg components.\nCheck your connection and try again."
          )
        ) : isWaitingForFFmpeg ? (
          <>
            {"Integrating FFmpeg.wasm for smooth editing & processing."}
            {isOptimizing ? "\nStream optimization begins shortly after." : ""}
            <span className="mt-1 block font-mono text-[10px] tabular-nums text-gray-400">
              {speedValue ?? "\u00A0"}
            </span>
          </>
        ) : (
          transcodeReason ||
          (isOptimizing
            ? "Rebuilding keyframe index for browser playback.\nScrubbing and cuts will respond instantly."
            : "Sparse keyframes detected, causing decode stalls.\nOptimize the video stream for smooth, instant editing.")
        )}
      </p>

      {/* Action buttons with aligned dimensions and typography */}
      {!isWaitingForFFmpeg && (
        <div className="mt-2.5 flex items-center justify-center gap-2 sm:mt-3">
          {isFFmpegFailed ? (
            <>
              {!isMemoryError && !isUnsupportedBrowserError && (
                <Button
                  size="sm"
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    useEditorStore.getState().set({
                      ffmpegError: false,
                      ffmpegErrorMessage: null,
                      ffmpegSlow: true,
                    });
                    window.dispatchEvent(new Event("ffmpeg-retry"));
                  }}
                  className="h-6 bg-blue-600 px-3 text-[10px] text-white hover:bg-blue-500 sm:text-xs"
                >
                  Retry
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                type="button"
                tabIndex={-1}
                onClick={returnToHome}
                className="h-6 border border-white/20 bg-white/10 px-3 text-[10px] text-white hover:bg-white/20 sm:text-xs"
              >
                Go Home
              </Button>
            </>
          ) : (
            <>
              {!isOptimizing && !transcodeError && isVideo && (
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
                onClick={() => {
                  if (transcodeError) {
                    returnToHome();
                    return;
                  }
                  onCancel();
                }}
                className="h-6 border border-white/20 bg-white/10 px-3 text-[10px] text-white hover:bg-white/20 sm:text-xs"
              >
                {transcodeError
                  ? "Select Another"
                  : isUnplayableError
                    ? "Select Another"
                    : "Cancel"}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
