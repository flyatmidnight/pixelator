"use client";

import { useState, useRef, PointerEvent } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Info, Play, Pause } from "lucide-react";
import { ControlBarProps } from "@/utils/types";

export function ControlBar({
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
}: ControlBarProps) {
  const { videoFile, isCropLocked } = useEditorStore(
    "videoFile",
    "isCropLocked",
  );

  // ── Drag handle logic ──────────────────────────────────────
  // Swipe the bottom pill DOWN → enter cinema (threshold 48px down)
  // In cinema mode, swipe the pill UP → exit cinema (threshold 48px up)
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

  return (
    <div className="relative flex shrink-0 flex-col">
      {/* Drag pill to exit cinema (only visible in cinema mode) */}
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
        <div className="flex items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-8">
          {/* LEFT: Time / hint */}
          <div className="flex flex-1 items-center justify-start">
            {isVideo && (
              <div
                ref={timeDisplayRef}
                className="translate-y-[1.5px] whitespace-nowrap font-mono text-[10px] tracking-tight text-gray-300 sm:text-xs sm:tracking-normal"
              >
                00:00 / 00:00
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

          {/* CENTER: Play */}
          <div className="flex shrink-0 items-center justify-center">
            {isVideo && (
              <button
                type="button"
                onClick={(e) => {
                  togglePlay();
                  e.currentTarget.blur();
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors hover:bg-blue-500"
              >
                {isPaused ? (
                  <Play className="h-2 w-2 translate-x-[1px] fill-current" />
                ) : (
                  <Pause className="h-2 w-2 translate-x-[0.5px] fill-current" />
                )}
              </button>
            )}
          </div>

          {/* RIGHT: Generate */}
          <div className="flex flex-1 shrink-0 items-center justify-end">
            {outputUrl ? (
              <a
                href={outputUrl}
                download={
                  videoFile
                    ? `edited_${videoFile.name}`
                    : isVideo
                      ? "edited_video.mp4"
                      : "edited_image.jpg"
                }
                className="flex h-5 w-[80px] items-center justify-center whitespace-nowrap rounded bg-green-600 text-[10px] font-bold uppercase tracking-wider text-white shadow-md transition-colors hover:bg-green-500 sm:h-6 sm:w-[96px] sm:text-[11px]"
              >
                <span className="translate-y-[1px]">Download</span>
              </a>
            ) : (
              <button
                disabled={processing}
                onClick={handleProcess}
                className={`flex h-5 w-[80px] items-center justify-center whitespace-nowrap rounded text-[10px] font-bold uppercase tracking-wider text-white shadow-md transition-colors sm:h-6 sm:w-[96px] sm:text-[11px] ${processing ? "cursor-not-allowed bg-blue-800" : "bg-blue-600 hover:bg-blue-500"}`}
              >
                <span className="translate-y-[1px]">
                  {processing ? `Gen... ${Math.round(progress)}%` : "Generate"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
