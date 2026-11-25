"use client";

import {
  memo,
  RefObject,
  PointerEvent as ReactPointerEvent,
  useEffect,
} from "react";
import type { Cut } from "@/utils/types";

export interface FullscreenScrubberProps {
  duration: number;
  cuts: Cut[];
  cutsEnabled: boolean;
  progressBarRef: RefObject<HTMLDivElement>;
  progressBarFillRef: RefObject<HTMLDivElement>;
  scrubThumbRef: RefObject<HTMLDivElement>;
  isDragging: boolean;
  setIsDragging: (dragging: boolean) => void;
  onSeek: (clientX: number, isDrag?: boolean) => void;
  onDragEnd: () => void;
}

export const FullscreenScrubber = memo(function FullscreenScrubber({
  duration,
  cuts,
  cutsEnabled,
  progressBarRef,
  progressBarFillRef,
  scrubThumbRef,
  isDragging,
  setIsDragging,
  onSeek,
  onDragEnd,
}: FullscreenScrubberProps) {
  // Global blur and pointer release listener to cancel drag if screenshot or lost focus occurs
  useEffect(() => {
    if (!isDragging) return;

    const handleWindowPointerUp = () => {
      setIsDragging(false);
      onDragEnd();
    };

    const handleWindowBlur = () => {
      setIsDragging(false);
      onDragEnd();
    };

    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [isDragging, setIsDragging, onDragEnd]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setIsDragging(true);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    onSeek(e.clientX, false);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const hasCap = (e.currentTarget as HTMLElement).hasPointerCapture?.(
      e.pointerId,
    );
    if (!isDragging && !hasCap) return;

    // Safety guard: if mouse button was released outside or swallowed by screenshot tool
    if (e.buttons === 0) {
      setIsDragging(false);
      try {
        if (hasCap) {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        }
      } catch {}
      onDragEnd();
      return;
    }

    if (!isDragging) return;
    e.stopPropagation();
    onSeek(e.clientX, true);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.stopPropagation();
    setIsDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    onDragEnd();
  };

  const handleLostCapture = () => {
    if (isDragging) {
      setIsDragging(false);
      onDragEnd();
    }
  };

  return (
    <div
      ref={progressBarRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handleLostCapture}
      className="group relative flex h-5 w-full cursor-pointer touch-none items-center"
    >
      <div className="relative h-1 w-full rounded-full bg-white/25 transition-all duration-150 group-hover:h-1.5">
        {cutsEnabled &&
          duration > 0 &&
          cuts.map((cut) => {
            const left = Math.max(0, (cut.startTime / duration) * 100);
            const width = Math.min(
              100 - left,
              ((cut.endTime - cut.startTime) / duration) * 100,
            );
            return (
              <div
                key={cut.id}
                className="pointer-events-none absolute inset-y-0 bg-amber-500/60"
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            );
          })}

        <div
          ref={progressBarFillRef}
          className="absolute inset-y-0 left-0 rounded-full bg-blue-500"
          style={{ width: "0%" }}
        />
        <div
          ref={scrubThumbRef}
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg transition-transform ${
            isDragging
              ? "h-3.5 w-3.5 scale-100"
              : "h-3 w-3 scale-0 group-hover:scale-100"
          }`}
          style={{ left: "0%" }}
        />
      </div>
    </div>
  );
});
