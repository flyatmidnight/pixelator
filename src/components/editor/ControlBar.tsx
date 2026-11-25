"use client";

import { memo, useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { Info, Play, Pause, ChevronDown, X } from "lucide-react";
import {
  saveMediaFile,
  buildExportFileName,
  requestFilePicker,
} from "@/utils/fileSaver";
import { QualityPopover } from "./QualityPopover";
import { SaveButtonLabel } from "./SaveButtonLabel";
import { SnapshotButton } from "./SnapshotButton";
import { ProcessingBlocker } from "@/components/common/ProcessingBlocker";
import { ControlBarProps } from "@/utils/types";

export const ControlBar = memo(function ControlBar({
  isVideo,
  togglePlay,
  isPaused,
  isFrameLoading,
  timeDisplayRef,
  processing,
  progress = 0,
  outputUrl,
  setOutputUrl,
  handleProcess,
  cancelProcess,
  isFullscreen,
  loaded = true,
  hasEdits = false,
  hardwareError = false,
  playerRef,
}: ControlBarProps) {
  const {
    videoFile,
    isCropLocked,
    transcodedUrl,
    needsTranscode,
    selfHealingState,
    globalLoadingState,
    originalBitrateMbps,
    originalFps,
    proxyBitrateMbps,
    proxyFps,
  } = useEditorStore(
    "videoFile",
    "isCropLocked",
    "transcodedUrl",
    "needsTranscode",
    "selfHealingState",
    "globalLoadingState",
    "originalBitrateMbps",
    "originalFps",
    "proxyBitrateMbps",
    "proxyFps",
  );

  const isTranscoding = Boolean(
    isVideo && (needsTranscode || selfHealingState || globalLoadingState),
  );

  const canSave = Boolean(hasEdits || (isVideo && transcodedUrl));
  const isSaveDisabled = Boolean(
    processing || (isVideo && !loaded) || !canSave || isTranscoding,
  );

  const [showQualityPopover, setShowQualityPopover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState<
    "standard" | "original"
  >("original");
  const popoverRef = useRef<HTMLDivElement>(null);
  const saveBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!canSave || isSaveDisabled) setShowQualityPopover(false);
  }, [canSave, isSaveDisabled]);

  useEffect(() => {
    if (!showQualityPopover) return;
    const handleClickOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        saveBtnRef.current &&
        !saveBtnRef.current.contains(target)
      ) {
        setShowQualityPopover(false);
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () =>
      document.removeEventListener("pointerdown", handleClickOutside);
  }, [showQualityPopover]);

  const executeSave = useCallback(
    async (
      targetUrl: string,
      qualityToUse: "standard" | "original",
      handle?: FileSystemFileHandle | null,
    ) => {
      if (!targetUrl || isSaving) return;
      setIsSaving(true);
      try {
        const fileName = buildExportFileName({
          originalName: videoFile?.name,
          isVideo,
          quality: qualityToUse,
        });
        const result = await saveMediaFile({
          url: targetUrl,
          fileName,
          isVideo,
          fileHandle: handle,
        });
        if (result.success) {
          setIsSaved(true);
          setTimeout(() => {
            setIsSaved(false);
            setOutputUrl?.(null);
          }, 2000);
        } else if (result.cancelled) {
          setIsSaved(false);
        }
      } catch {
        setIsSaved(false);
      } finally {
        setIsSaving(false);
      }
    },
    [isSaving, videoFile, isVideo, setOutputUrl],
  );

  useEffect(() => {
    if (!outputUrl) {
      setIsSaved(false);
      setIsSaving(false);
    }
  }, [outputUrl]);

  const processAndSave = async (quality: "standard" | "original") => {
    const fileName = buildExportFileName({
      originalName: videoFile?.name,
      isVideo,
      quality,
    });
    const picker = await requestFilePicker(fileName, isVideo);
    if (picker.cancelled) return;
    const resultUrl = await handleProcess(quality);
    if (resultUrl) await executeSave(resultUrl, quality, picker.handle);
  };

  const handleMainButtonClick = async () => {
    if (processing || isSaveDisabled || isSaving) return;
    if (outputUrl) {
      await executeSave(outputUrl, selectedQuality);
      return;
    }
    if (transcodedUrl) {
      setShowQualityPopover((prev) => !prev);
      return;
    }
    await processAndSave("original");
  };

  const handleSelectQuality = async (quality: "standard" | "original") => {
    setSelectedQuality(quality);
    setShowQualityPopover(false);
    setIsSaved(false);
    await processAndSave(quality);
  };

  const mainButtonTitle = isSaving
    ? "Saving file..."
    : isSaved
      ? "Saved! Click to save again"
      : outputUrl
        ? "Click to save file to disk"
        : isTranscoding
          ? "Optimizing video stream..."
          : !canSave
            ? "Add a cut, mask, or crop to save"
            : undefined;

  return (
    <div
      className={`relative flex shrink-0 flex-col ${isFullscreen ? "hidden" : ""}`}
    >
      <div
        className={`relative flex max-h-24 shrink-0 flex-col border-b ${processing ? "cursor-not-allowed border-black/40" : "border-gray-800"} bg-[#1a1b1e]`}
      >
        {processing && <ProcessingBlocker zIndex="z-20" />}
        <div className="relative flex h-11 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8">
          <div className="mt-1 flex min-w-0 max-w-[calc(50%-18px)] flex-1 items-center justify-start">
            {isVideo && (
              <div
                ref={timeDisplayRef}
                className={`flex items-center font-mono text-[10px] leading-tight text-gray-300 transition-opacity sm:text-xs ${
                  processing ? "opacity-60" : ""
                }`}
              >
                <span className="whitespace-nowrap">
                  <span className="current-time">00:00</span>
                  <span className="mx-0.5">/</span>
                  <span className="total-time">00:00</span>
                </span>
              </div>
            )}
            {!isVideo && (
              <div
                className={`flex items-center gap-1.5 whitespace-nowrap text-[10px] text-gray-400 sm:text-xs ${processing ? "opacity-60" : ""}`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>
                  {isCropLocked
                    ? "Draw on image to mask"
                    : "Lock crop area for masking"}
                </span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center">
            {isVideo && (
              <Button
                variant="none"
                size="none"
                type="button"
                disabled={isTranscoding || processing || hardwareError}
                onClick={(e) => {
                  if (isTranscoding || processing || hardwareError) return;
                  togglePlay();
                  e.currentTarget.blur();
                }}
                className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-md transition-colors after:absolute after:-inset-2 after:content-[''] sm:h-6 sm:w-6 ${
                  processing || hardwareError
                    ? "cursor-not-allowed bg-gray-700/80 opacity-60"
                    : isTranscoding
                      ? "cursor-not-allowed bg-blue-600/50 opacity-60"
                      : "cursor-pointer bg-blue-600 hover:bg-blue-500 active:bg-blue-700"
                }`}
                aria-label={
                  hardwareError
                    ? "Playback error"
                    : isTranscoding || processing
                      ? "Optimizing stream"
                      : isPaused
                        ? "Play video"
                        : "Pause video"
                }
              >
                {isPaused ? (
                  <Play className="pointer-events-none h-2 w-2 translate-x-[0.5px] fill-current sm:translate-x-[1px]" />
                ) : (
                  <Pause className="pointer-events-none h-2 w-2 fill-current" />
                )}
              </Button>
            )}
          </div>

          <div className="relative flex flex-1 shrink-0 items-center justify-end pl-6">
            <div className="relative flex items-center">
              {isVideo && (
                <SnapshotButton
                  playerRef={playerRef}
                  processing={processing}
                  hardwareError={hardwareError}
                  isTranscoding={isTranscoding}
                  isFrameLoading={isFrameLoading}
                  loaded={loaded}
                />
              )}

              <div
                ref={saveBtnRef}
                className="relative z-30 inline-flex items-center self-center"
              >
                {processing ? (
                  <div className="flex h-5 w-[60px] max-w-[60px] shrink-0 items-center overflow-hidden whitespace-nowrap rounded border border-blue-400/30 bg-blue-500/20 shadow-md sm:h-6 sm:w-[70px] sm:max-w-[70px]">
                    <div className="relative flex h-full flex-1 items-center justify-center overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-green-900 transition-all duration-150 ease-out"
                        style={{
                          width: `${Math.min(100, Math.max(0, progress))}%`,
                        }}
                      />
                      <span className="relative z-10 flex h-full translate-y-[1px] items-center justify-center text-center text-[8.5px] font-bold leading-none tracking-tight text-white sm:translate-y-[1.5px] sm:text-[9.5px]">
                        {Math.round(progress)}%
                      </span>
                    </div>

                    <span className="relative z-10 h-2.5 w-px shrink-0 bg-white/20 sm:h-3" />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cancelProcess?.();
                      }}
                      title="Stop saving"
                      className="relative z-10 flex h-full w-[18px] shrink-0 items-center justify-center text-white/80 transition-colors hover:text-red-300 sm:w-[20px]"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    title={isSaveDisabled ? mainButtonTitle : undefined}
                    className={`flex h-5 w-[60px] max-w-[60px] shrink-0 items-center overflow-hidden whitespace-nowrap rounded text-white shadow-md transition-colors duration-200 sm:h-6 sm:w-[70px] sm:max-w-[70px] ${
                      isSaveDisabled
                        ? "cursor-not-allowed border border-white/10 bg-white/5 text-gray-500 opacity-50"
                        : isSaving
                          ? "cursor-wait bg-emerald-700"
                          : isSaved || outputUrl
                            ? "bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800"
                            : "bg-blue-600 hover:bg-blue-500 active:bg-blue-700"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isSaveDisabled || isSaving}
                      title={!isSaveDisabled ? mainButtonTitle : undefined}
                      onClick={handleMainButtonClick}
                      className={`flex h-full flex-1 items-center justify-center gap-1 px-1 transition-colors duration-150 disabled:pointer-events-none disabled:cursor-not-allowed ${
                        isSaving ? "cursor-wait" : ""
                      }`}
                    >
                      <SaveButtonLabel
                        isSaving={isSaving}
                        isSaved={isSaved}
                        outputUrl={outputUrl}
                        isVideo={isVideo}
                        transcodedUrl={transcodedUrl}
                      />
                    </button>

                    {!outputUrl &&
                      !isSaved &&
                      !isSaving &&
                      isVideo &&
                      transcodedUrl && (
                        <>
                          <span className="h-2.5 w-px shrink-0 bg-white/25 sm:h-3" />
                          <button
                            type="button"
                            disabled={isSaveDisabled}
                            title="Select quality"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowQualityPopover((prev) => !prev);
                            }}
                            className="flex h-full items-center px-1 text-white/80 transition-colors hover:text-white"
                          >
                            <ChevronDown
                              className={`h-2.5 w-2.5 shrink-0 -translate-y-[0.4px] text-white transition-transform duration-200 sm:h-2.5 sm:w-2.5 sm:translate-y-[0.6px] ${
                                showQualityPopover ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        </>
                      )}
                  </div>
                )}
              </div>

              {showQualityPopover && !processing && (
                <QualityPopover
                  popoverRef={popoverRef}
                  proxyBitrateMbps={proxyBitrateMbps}
                  proxyFps={proxyFps}
                  originalBitrateMbps={originalBitrateMbps}
                  originalFps={originalFps}
                  hasEdits={hasEdits}
                  onSelectQuality={handleSelectQuality}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
