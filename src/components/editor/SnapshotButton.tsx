"use client";

import { memo, useState, useCallback, RefObject } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { captureAndDownloadSnapshot } from "@/utils/captureSnapshot";

interface SnapshotButtonProps {
  playerRef?: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  processing?: boolean;
  hardwareError?: boolean;
  isTranscoding?: boolean;
  isFrameLoading?: boolean;
  loaded?: boolean;
}

export const SnapshotButton = memo(function SnapshotButton({
  playerRef,
  processing = false,
  hardwareError = false,
  isTranscoding = false,
  isFrameLoading = false,
  loaded = true,
}: SnapshotButtonProps) {
  const { videoFile, masks, cropBox } = useEditorStore(
    "videoFile",
    "masks",
    "cropBox",
  );
  const [isCapturing, setIsCapturing] = useState(false);

  const isDisabled = Boolean(
    isCapturing ||
    processing ||
    hardwareError ||
    isTranscoding ||
    isFrameLoading ||
    !loaded ||
    !playerRef?.current,
  );

  const handleCapture = useCallback(async () => {
    const cur = playerRef?.current;
    if (isDisabled || !cur) return;
    setIsCapturing(true);
    try {
      await captureAndDownloadSnapshot({
        player: cur,
        masks,
        cropBox,
        videoFile,
      });
    } catch {
    } finally {
      setIsCapturing(false);
    }
  }, [isDisabled, playerRef, masks, cropBox, videoFile]);

  const title = isCapturing
    ? "Capturing snapshot..."
    : hardwareError
      ? "Snapshot disabled: Video decoder stalled"
      : isTranscoding
        ? "Snapshot disabled: Video is optimizing"
        : processing
          ? "Snapshot disabled: Video is saving"
          : isFrameLoading
            ? "Snapshot disabled: Loading frame..."
            : "Capture snapshot at current playhead";

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={handleCapture}
      title={title}
      aria-label="Capture snapshot"
      className={`relative mr-3 grid size-5 shrink-0 place-items-center self-center rounded-full bg-transparent text-gray-300 outline-none transition-colors duration-150 hover:bg-blue-500/15 hover:text-blue-300 focus:outline-none focus-visible:outline-none active:bg-blue-500/25 active:text-blue-200 disabled:text-gray-600 disabled:opacity-40 disabled:hover:bg-transparent sm:mr-4 sm:size-6 ${
        isCapturing ? "cursor-wait" : "disabled:cursor-not-allowed"
      } ${processing ? "opacity-60" : ""}`}
    >
      <Camera
        className={`h-3.5 w-3.5 translate-x-[0.5px] transition-opacity sm:h-3.5 sm:w-3.5 ${
          isCapturing ? "opacity-25" : ""
        }`}
      />
      {isCapturing && (
        <Loader2 className="absolute h-2.5 w-2.5 translate-x-[0.3px] animate-spin text-blue-400 sm:h-3 sm:w-3" />
      )}
    </button>
  );
});
