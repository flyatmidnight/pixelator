"use client";

import { memo, useState, useRef, useEffect, PointerEvent } from "react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import {
  Info,
  Play,
  Pause,
  ChevronDown,
  ChevronRight,
  Video,
  Film,
} from "lucide-react";
import { ControlBarProps } from "@/utils/types";

export const ControlBar = memo(function ControlBar({
  isVideo,
  togglePlay,
  isPaused,
  timeDisplayRef,
  processing,
  progress = 0,
  outputUrl,
  handleProcess,
  isCinema,
  onEnterCinema,
  onExitCinema,
  loaded = true,
  hasEdits = false,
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
  const isGenerateDisabled = Boolean(
    processing || (isVideo && !loaded) || !hasEdits || isTranscoding,
  );

  const [showQualityPopover, setShowQualityPopover] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState<
    "standard" | "original"
  >("original");
  const popoverRef = useRef<HTMLDivElement>(null);
  const generateBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showQualityPopover) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        generateBtnRef.current &&
        !generateBtnRef.current.contains(target)
      ) {
        setShowQualityPopover(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("touchstart", handleClickOutside, {
      passive: true,
    });
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("touchstart", handleClickOutside);
    };
  }, [showQualityPopover]);

  // Cinema swipe drag logic
  const dragStartY = useRef<number | null>(null);
  const [isExitDragging, setIsExitDragging] = useState(false);
  const [exitReady, setExitReady] = useState(false);
  const [exitElasticOffset, setExitElasticOffset] = useState(0);
  const THRESHOLD = 28;

  const handleDragPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartY.current = e.clientY;
    setIsExitDragging(true);
    setExitReady(false);
    setExitElasticOffset(0);
  };

  const handleDragPointerMove = (e: PointerEvent) => {
    if (dragStartY.current === null) return;
    const dy = e.clientY - dragStartY.current;
    if (isCinema && dy < 0) {
      const pullDist = Math.max(0, -dy);
      const rubberBand = Math.round(Math.min(16, pullDist * 0.4));
      setExitElasticOffset(-rubberBand);
      setExitReady(pullDist >= THRESHOLD);
    } else {
      setExitElasticOffset(0);
      setExitReady(false);
    }
  };

  const handleDragPointerUp = (e: PointerEvent) => {
    if (dragStartY.current === null) return;
    const dy = e.clientY - dragStartY.current; // positive = swipe down
    dragStartY.current = null;
    setIsExitDragging(false);
    setExitReady(false);
    setExitElasticOffset(0);

    if (!isCinema && dy > THRESHOLD) {
      onEnterCinema();
    } else if (isCinema && dy < -THRESHOLD) {
      onExitCinema();
    }
  };

  const handleDragPointerCancel = () => {
    dragStartY.current = null;
    setIsExitDragging(false);
    setExitReady(false);
    setExitElasticOffset(0);
  };

  const handleDownload = () => {
    if (!outputUrl) return;
    const a = document.createElement("a");
    a.href = outputUrl;
    if (videoFile) {
      const lastDot = videoFile.name.lastIndexOf(".");
      const base =
        lastDot > 0 ? videoFile.name.slice(0, lastDot) : videoFile.name;
      const ext = isVideo ? ".mp4" : ".jpg";
      const qualitySuffix =
        isVideo && selectedQuality === "standard" ? "_standard" : "";
      a.download = `${base}_edited${qualitySuffix}${ext}`;
    } else {
      a.download = isVideo
        ? `video_edited_${selectedQuality}.mp4`
        : "image_edited.jpg";
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleGenerateClick = () => {
    if (processing || isGenerateDisabled) return;
    if (transcodedUrl) {
      setShowQualityPopover((prev) => !prev);
    } else {
      handleProcess("original");
    }
  };

  const handleSelectQuality = (quality: "standard" | "original") => {
    setSelectedQuality(quality);
    setShowQualityPopover(false);
    handleProcess(quality);
  };

  const qualityOptions = [
    {
      key: "standard" as const,
      label: "Standard",
      bitrate: proxyBitrateMbps ? `~${proxyBitrateMbps} Mbps` : "~3.5 Mbps",
      fps: proxyFps || 30,
      icon: Video,
      iconBg: "bg-blue-500/15",
      iconColor: "text-blue-400",
      iconClass: "translate-x-[0.5px]",
    },
    {
      key: "original" as const,
      label: "Original",
      bitrate: originalBitrateMbps ? `~${originalBitrateMbps} Mbps` : "Native",
      fps: originalFps || 30,
      icon: Film,
      iconBg: "bg-purple-500/15",
      iconColor: "text-purple-400",
      iconClass: "",
    },
  ];

  return (
    <div className="relative flex shrink-0 flex-col">
      {/* Cinema exit handle */}
      <div
        className={`flex w-full cursor-ns-resize touch-none items-center justify-center bg-gray-800/20 transition-all duration-300 ease-in-out hover:bg-gray-700/40 active:bg-gray-700/60 ${
          isCinema
            ? "h-5 opacity-100"
            : "pointer-events-none h-0 overflow-hidden opacity-0"
        }`}
        onPointerDown={handleDragPointerDown}
        onPointerMove={handleDragPointerMove}
        onPointerUp={handleDragPointerUp}
        onPointerCancel={handleDragPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        title="Swipe up to exit full screen"
        aria-label="Exit full screen view"
      >
        <div
          className={`relative flex items-center justify-center ${
            isExitDragging ? "" : "transition-transform duration-200 ease-out"
          }`}
          style={{ transform: `translateY(${exitElasticOffset}px)` }}
        >
          <div
            className={`h-1 w-10 rounded-full bg-gray-500 transition-opacity duration-150 ${
              isExitDragging ? "opacity-0" : "opacity-100"
            }`}
          />
          {isExitDragging && (
            <div
              className={`pointer-events-none absolute whitespace-nowrap text-[10px] font-medium tracking-tight ${
                exitReady ? "font-semibold text-blue-400" : "text-gray-300"
              }`}
            >
              {exitReady ? "↑ Release to exit" : "↑ Pull to exit"}
            </div>
          )}
        </div>
      </div>

      {/* Normal mode bar */}
      <div
        className={`relative flex shrink-0 flex-col border-b border-gray-800 bg-[#1a1b1e] transition-all duration-300 ease-in-out ${
          isCinema
            ? "pointer-events-none max-h-0 overflow-hidden opacity-0"
            : "max-h-24 opacity-100"
        }`}
      >
        <div className="relative flex h-11 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8">
          {/* Time / hint */}
          <div className="mt-1 flex min-w-0 max-w-[calc(50%-18px)] flex-1 items-center justify-start">
            {isVideo && (
              <div
                ref={timeDisplayRef}
                className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] leading-tight text-gray-300 sm:text-xs"
              >
                <span className="whitespace-nowrap">
                  <span className="current-time">00:00</span>
                  <span className="mx-0.5">/</span>
                  <span className="total-time">00:00</span>
                </span>
                <span className="expected-time whitespace-nowrap text-[9px] text-gray-400 empty:hidden sm:text-[11px]" />
              </div>
            )}
            {!isVideo && (
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-gray-400 sm:text-xs">
                <Info className="h-3.5 w-3.5" />
                <span>
                  {isCropLocked
                    ? "Draw on image to mask"
                    : "Lock crop area for masking"}
                </span>
              </div>
            )}
          </div>

          {/* Play button */}
          <div className="pointer-events-auto absolute left-1/2 top-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center">
            {isVideo && (
              <Button
                variant="none"
                size="none"
                type="button"
                onClick={(e) => {
                  togglePlay();
                  e.currentTarget.blur();
                }}
                className="relative flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors after:absolute after:-inset-2 after:content-[''] hover:bg-blue-500 active:bg-blue-700 sm:h-6 sm:w-6"
                aria-label={isPaused ? "Play video" : "Pause video"}
              >
                {isPaused ? (
                  <Play className="pointer-events-none h-2 w-2 translate-x-[0.5px] fill-current sm:translate-x-[1px]" />
                ) : (
                  <Pause className="pointer-events-none h-2 w-2 fill-current" />
                )}
              </Button>
            )}
          </div>

          {/* Generate / Download */}
          <div className="relative flex flex-1 shrink-0 items-center justify-end pl-6">
            {outputUrl ? (
              <Button
                variant="none"
                size="none"
                type="button"
                onClick={handleDownload}
                className="flex h-5 w-[70px] max-w-[70px] shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded bg-green-900 pt-[1.5px] text-center text-[7.5px] font-semibold uppercase text-white shadow-md transition-colors hover:bg-green-800 sm:h-6 sm:w-[80px] sm:max-w-[80px] sm:pt-[1px] sm:text-[9px]"
              >
                Download
              </Button>
            ) : (
              <div className="relative flex items-center">
                <div ref={generateBtnRef} className="inline-flex">
                  <Button
                    variant="none"
                    size="none"
                    type="button"
                    disabled={!processing && isGenerateDisabled}
                    title={
                      isTranscoding
                        ? "Optimizing video stream..."
                        : !hasEdits && !processing
                          ? "Add a cut, mask, or crop to generate"
                          : undefined
                    }
                    onClick={handleGenerateClick}
                    className={`flex h-5 w-[70px] max-w-[70px] shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded text-white shadow-md transition-colors sm:h-6 sm:w-[80px] sm:max-w-[80px] ${
                      processing
                        ? "cursor-wait border border-blue-400/30 bg-blue-500/20"
                        : isGenerateDisabled
                          ? "cursor-not-allowed bg-blue-800 opacity-60"
                          : "bg-blue-600 hover:bg-blue-500 active:bg-blue-700"
                    }`}
                  >
                    {processing ? (
                      <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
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
                    ) : (
                      <div className="flex h-full w-full items-center justify-center gap-1 px-1">
                        <span
                          className={`text-[8px] font-bold uppercase leading-none tracking-tight ${
                            isVideo && transcodedUrl
                              ? "sm:translate-y-[1.5px] sm:text-[9.5px]"
                              : "sm:translate-y-[0.5px] sm:text-[11px]"
                          }`}
                        >
                          Generate
                        </span>
                        {isVideo && transcodedUrl && (
                          <>
                            <span className="h-2.5 w-px shrink-0 bg-white/25 sm:h-3" />
                            <ChevronDown
                              className={`h-2.5 w-2.5 shrink-0 text-white transition-transform duration-200 sm:h-2.5 sm:w-2.5 ${
                                showQualityPopover ? "rotate-180" : ""
                              }`}
                            />
                          </>
                        )}
                      </div>
                    )}
                  </Button>
                </div>

                {showQualityPopover && !processing && (
                  <div
                    ref={popoverRef}
                    className="absolute bottom-full right-0 z-[110] mb-2.5 w-max rounded-lg border border-gray-800 bg-[#1a1b1e] p-1 shadow-2xl backdrop-blur-xl sm:mb-1.5 sm:p-1.5"
                  >
                    <div className="px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-gray-400 sm:px-2.5 sm:text-[8.5px]">
                      Quality{" "}
                      <span className="font-normal text-gray-500">
                        (Bitrate, Framerate)
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-col gap-0.5 sm:mt-1 sm:gap-1">
                      {qualityOptions.map(
                        ({
                          key,
                          label,
                          bitrate,
                          fps,
                          icon: Icon,
                          iconBg,
                          iconColor,
                          iconClass,
                        }) => (
                          <Button
                            key={key}
                            variant="none"
                            size="none"
                            type="button"
                            onClick={() => handleSelectQuality(key)}
                            className="group flex min-h-[28px] w-full items-center gap-1.5 rounded px-2 py-1 text-left transition-colors hover:bg-white/10 active:bg-white/15 sm:min-h-[32px] sm:gap-2 sm:px-2.5 sm:py-1.5"
                          >
                            <div
                              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full sm:h-4 sm:w-4 ${iconBg}`}
                            >
                              <Icon
                                className={`block h-2 w-2 shrink-0 sm:h-2.5 sm:w-2.5 ${iconColor} ${iconClass}`}
                              />
                            </div>
                            <span className="flex-1 whitespace-nowrap text-[11px] font-medium text-white sm:text-xs">
                              {label}{" "}
                              <span className="text-[9px] font-normal text-gray-400 sm:text-[10px]">
                                ({bitrate}, {fps} fps)
                              </span>
                            </span>
                            <ChevronRight className="ml-1 h-2.5 w-2.5 shrink-0 text-gray-500 transition-colors group-hover:text-gray-300 sm:ml-1.5 sm:h-3 sm:w-3" />
                          </Button>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
