import { memo } from "react";
import { ArrowLeft, Film } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { CropLockButton } from "@/components/crop/CropLockButton";
import { AspectRatioSelect } from "@/components/crop/AspectRatioSelect";
import { SettingsOverlay } from "@/components/mask/SettingsOverlay";
import { formatResolution } from "@/utils/formatters";
import { TopMenuBarProps } from "@/utils/types";

export const TopMenuBar = memo(function TopMenuBar({
  isFullscreen,
  isVideo,
  isPaused,
  mediaRes,
  playerRef,
  selectedMaskId,
  hardwareError = false,
}: TopMenuBarProps) {
  const {
    isCropLocked,
    setIsCropLocked,
    mediaFile,
    aspectRatio,
    cropBox,
    masks,
    isProcessing,
  } = useEditorStore(
    "isCropLocked",
    "setIsCropLocked",
    "mediaFile",
    "aspectRatio",
    "cropBox",
    "masks",
    "isProcessing",
  );
  const isBlocked = Boolean(isProcessing || hardwareError);

  return (
    <div
      className={`relative shrink-0 flex-col border-b ${isBlocked ? "border-black/40" : "border-gray-800"} bg-[#1a1b1e] ${isFullscreen ? "hidden" : ""}`}
    >
      {isBlocked && (
        <div
          className="absolute inset-0 z-50 cursor-not-allowed bg-black/35 transition-opacity"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        />
      )}
      <div
        className={`relative flex min-h-11 items-center justify-between px-2 py-1 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-4 sm:py-0 ${isBlocked ? "opacity-60" : ""}`}
      >
        {/* Left: Home & Crop Controls */}
        <div className="z-10 flex shrink-0 items-center gap-2 text-xs font-medium text-gray-200 sm:justify-start">
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Return to home screen?")) return;
              if (window.location.pathname.startsWith("/editor")) {
                window.location.replace("/");
                return;
              }
              const store = useEditorStore.getState();
              if (store.mediaUrl?.startsWith("blob:")) {
                URL.revokeObjectURL(store.mediaUrl);
              }
              store.set({
                mediaFile: null,
                mediaUrl: null,
                transcodedUrl: null,
                isTranscodeCancelled: false,
                transcodeReason: null,
              });
            }}
            title="Return to home screen"
            aria-label="Return to home screen"
            className="flex h-7 w-7 items-center justify-center text-gray-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <CropLockButton
            isCropLocked={isCropLocked}
            setIsCropLocked={setIsCropLocked}
            isVideo={isVideo}
            isPaused={isPaused}
          />
        </div>

        {/* Center: Filename & Resolution - Centered on desktop via balanced 1fr grid columns, responsive flex on mobile */}
        <div className="mx-2 flex min-w-0 flex-1 items-center justify-center overflow-hidden text-[10px] font-medium capitalize leading-none text-gray-400 sm:mx-0 sm:justify-self-center sm:text-xs">
          <Film className="mr-1 h-3 w-3 shrink-0 opacity-50 sm:mr-1.5 sm:h-3.5 sm:w-3.5" />
          <span
            className="truncate pt-0.5"
            title={mediaFile?.name || (isVideo ? "video.mp4" : "image.jpg")}
          >
            {mediaFile?.name || (isVideo ? "video.mp4" : "image.jpg")}
          </span>
          {mediaRes && (
            <span className="ml-1 shrink-0 whitespace-nowrap pt-0.5">
              (
              {cropBox
                ? formatResolution(cropBox.width, cropBox.height)
                : formatResolution(mediaRes.width, mediaRes.height)}
              {aspectRatio ? ` · ${aspectRatio}` : ""})
            </span>
          )}
          {!mediaRes && aspectRatio && (
            <span className="ml-1 shrink-0 whitespace-nowrap pt-0.5">
              ({aspectRatio})
            </span>
          )}
        </div>

        {/* Right: Actions - Flexible on mobile to accommodate presets like Letter / A4 */}
        <div className="z-10 flex min-w-[56px] max-w-[96px] shrink-0 items-center justify-end self-stretch sm:w-auto sm:max-w-none">
          {isCropLocked && selectedMaskId && masks.length > 0 ? (
            <SettingsOverlay selectedMaskId={selectedMaskId} />
          ) : (
            <AspectRatioSelect
              aspectRatio={aspectRatio}
              isCropLocked={isCropLocked}
              playerRef={playerRef}
              mediaRes={mediaRes}
            />
          )}
        </div>
      </div>
    </div>
  );
});
