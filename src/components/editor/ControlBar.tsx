"use client";

import { memo, useState, useRef, PointerEvent } from "react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { Info, Play, Pause, Download } from "lucide-react";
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
  const { videoFile, isCropLocked } = useEditorStore(
    "videoFile",
    "isCropLocked",
  );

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
    a.download = videoFile
      ? `edited_${videoFile.name}`
      : isVideo
        ? "edited_video.mp4"
        : "edited_image.jpg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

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
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors hover:bg-blue-500 active:bg-blue-700"
                aria-label={isPaused ? "Play video" : "Pause video"}
              >
                {isPaused ? (
                  <Play className="pointer-events-none h-2.5 w-2.5 translate-x-[1px] fill-current" />
                ) : (
                  <Pause className="pointer-events-none h-2.5 w-2.5 translate-x-[0.5px] fill-current" />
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
                className="flex h-5 w-[70px] items-center justify-start overflow-hidden whitespace-nowrap rounded bg-green-800 text-white shadow-md transition-colors hover:bg-green-700 sm:h-6 sm:w-[80px]"
              >
                <div className="flex h-full w-full items-center px-1 sm:px-1.5">
                  <div className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] bg-white/20 sm:h-4 sm:w-4 sm:rounded">
                    <Download
                      className="h-2.5 w-2.5 text-white sm:h-2.5 sm:w-2.5"
                      strokeWidth={2.5}
                    />
                  </div>
                  <span className="flex-1 pl-[1px] pt-0.5 text-center text-[7.5px] font-black uppercase tracking-tight text-white sm:text-[9px] sm:tracking-normal">
                    Download
                  </span>
                </div>
              </Button>
            ) : (
              <Button
                variant="none"
                size="none"
                type="button"
                disabled={processing || (isVideo && !loaded) || !hasEdits}
                title={
                  !hasEdits && !processing
                    ? "Add a cut, mask, or crop to generate"
                    : undefined
                }
                onClick={handleProcess}
                className={`flex h-5 w-[70px] items-center overflow-hidden whitespace-nowrap rounded text-white shadow-md transition-colors sm:h-6 sm:w-[80px] ${
                  processing || (isVideo && !loaded) || !hasEdits
                    ? "cursor-not-allowed justify-center bg-blue-800 text-[9px] font-bold uppercase tracking-wider opacity-60 sm:text-[10px]"
                    : "justify-center bg-blue-600 text-[9px] font-bold uppercase tracking-wider hover:bg-blue-500 sm:text-[10px]"
                }`}
              >
                <span className="translate-y-[0.5px]">
                  {processing ? `Gen... ${Math.round(progress)}%` : "Generate"}
                </span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
