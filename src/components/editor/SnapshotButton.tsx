"use client";

import {
  memo,
  useState,
  useCallback,
  useRef,
  useEffect,
  RefObject,
} from "react";
import { Camera, Check, Copy, Loader2 } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { captureAndDownloadSnapshot } from "@/utils/captureSnapshot";

interface SnapshotButtonProps {
  playerRef?: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  processing?: boolean;
  hardwareError?: boolean;
  isTranscoding?: boolean;
  isFrameLoading?: boolean;
}

export const SnapshotButton = memo(function SnapshotButton({
  playerRef,
  processing = false,
  hardwareError = false,
  isTranscoding = false,
  isFrameLoading = false,
}: SnapshotButtonProps) {
  const { mediaFile, masks, cropBox } = useEditorStore(
    "mediaFile",
    "masks",
    "cropBox",
  );
  const [isCapturing, setIsCapturing] = useState(false);
  const [showCopied, setShowCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const isDisabled = Boolean(
    processing ||
    hardwareError ||
    isTranscoding ||
    isFrameLoading ||
    !playerRef?.current,
  );

  const handleCapture = useCallback(async () => {
    const cur = playerRef?.current;
    if (isDisabled || isCapturing || !cur) return;
    setIsCapturing(true);
    try {
      await captureAndDownloadSnapshot({
        player: cur,
        masks,
        cropBox,
        mediaFile,
      });
    } catch {
    } finally {
      setIsCapturing(false);
    }
  }, [isDisabled, isCapturing, playerRef, masks, cropBox, mediaFile]);

  const handleCopy = useCallback(async () => {
    const cur = playerRef?.current;
    if (isDisabled || !cur) return;
    try {
      const ok = await captureAndDownloadSnapshot({
        player: cur,
        masks,
        cropBox,
        mediaFile,
        copyToClipboard: true,
      });
      if (ok) {
        setShowCopied(true);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setShowCopied(false), 1500);
      }
    } catch {}
  }, [isDisabled, playerRef, masks, cropBox, mediaFile]);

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
    <div className="mr-3 flex items-center gap-1.5 self-center sm:mr-4 sm:gap-2">
      <div className="relative flex items-center">
        {showCopied && (
          <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black px-2 py-0.5 text-[10px] font-medium text-gray-300 shadow">
            Copied
          </span>
        )}
        <button
          type="button"
          disabled={isDisabled}
          onClick={handleCopy}
          title="Copy snapshot to clipboard"
          aria-label="Copy snapshot"
          className={`relative grid size-5 shrink-0 place-items-center rounded-full bg-transparent text-gray-300 outline-none transition-colors duration-150 hover:bg-blue-500/15 hover:text-blue-300 focus:outline-none focus-visible:outline-none active:bg-blue-500/25 active:text-blue-200 disabled:cursor-not-allowed disabled:text-gray-600 disabled:opacity-40 disabled:hover:bg-transparent sm:size-6 ${processing ? "opacity-60" : ""}`}
        >
          {showCopied ? (
            <Check className="h-3 w-3 text-blue-400 sm:h-3.5 sm:w-3.5" />
          ) : (
            <Copy className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          )}
        </button>
      </div>

      <button
        type="button"
        disabled={isDisabled || isCapturing}
        onClick={handleCapture}
        title={title}
        aria-label="Capture snapshot"
        className={`relative grid size-5 shrink-0 place-items-center rounded-full bg-transparent text-gray-300 outline-none transition-colors duration-150 hover:bg-blue-500/15 hover:text-blue-300 focus:outline-none focus-visible:outline-none active:bg-blue-500/25 active:text-blue-200 disabled:text-gray-600 disabled:opacity-40 disabled:hover:bg-transparent sm:size-6 ${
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
    </div>
  );
});
