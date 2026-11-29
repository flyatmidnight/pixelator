"use client";

import { memo, useRef, PointerEvent } from "react";
import type { TimelineRegionProps, TouchPointWithTime } from "@/utils/types";
import { capturePointer } from "@/utils/timeline";

export const TimelineRegion = memo(function TimelineRegion({
  id,
  leftPct,
  widthPct,
  colorClass,
  hoverColorClass,
  borderColor,
  onDragBoth,
  onDragStartHandle,
  onDragEndHandle,
  onDoubleClick,
}: TimelineRegionProps) {
  const regionRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);
  const touchStartRef = useRef<TouchPointWithTime | null>(null);

  // Unified double-tap detection that works across region body and resize handles
  const checkDoubleTap = (isTouch: boolean): boolean => {
    const now = Date.now();
    // 450ms for mobile thumbs, 300ms for desktop mouse
    const DOUBLE_TAP_DELAY = isTouch ? 450 : 300;
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      lastTapRef.current = 0;
      return true;
    }
    lastTapRef.current = now;
    return false;
  };

  const dispatchIntelligentHandleDrag = (
    e: PointerEvent<HTMLDivElement>,
    preferredHandle: "start" | "end",
  ) => {
    const regionRect = regionRef.current?.getBoundingClientRect();
    if (regionRect && regionRect.width < 32) {
      // Handles overlap on narrow regions: resolve side based on cursor position relative to midpoint
      const midX = regionRect.left + regionRect.width / 2;
      if (e.clientX < midX) {
        onDragStartHandle(e, id);
      } else {
        onDragEndHandle(e, id);
      }
      return;
    }
    if (preferredHandle === "start") {
      onDragStartHandle(e, id);
    } else {
      onDragEndHandle(e, id);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    capturePointer(e);
    const isTouch = e.pointerType === "touch";

    if (checkDoubleTap(isTouch)) {
      touchStartRef.current = null;
      onDoubleClick(e, id);
      return;
    }

    if (!isTouch) {
      onDragBoth(e, id);
    } else {
      touchStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        time: Date.now(),
      };
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && touchStartRef.current) {
      const dx = Math.abs(e.clientX - touchStartRef.current.x);
      const dy = Math.abs(e.clientY - touchStartRef.current.y);

      // If user drags, clear tap state so dragging never triggers double-tap
      if (dx > 8 || dy > 8) {
        lastTapRef.current = 0;
      }

      if (dx > 10 && dx > dy * 1.5) {
        touchStartRef.current = null;
        e.stopPropagation();
        onDragBoth(e, id);
      } else if (dy > 12) {
        touchStartRef.current = null;
      }
    }
  };

  const handlePointerUp = () => {
    touchStartRef.current = null;
  };

  const handlePointerCancel = () => {
    touchStartRef.current = null;
  };

  const handleStartHandlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    capturePointer(e);
    const isTouch = e.pointerType === "touch";

    if (checkDoubleTap(isTouch)) {
      touchStartRef.current = null;
      onDoubleClick(e, id);
      return;
    }
    dispatchIntelligentHandleDrag(e, "start");
  };

  const handleEndHandlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    capturePointer(e);
    const isTouch = e.pointerType === "touch";

    if (checkDoubleTap(isTouch)) {
      touchStartRef.current = null;
      onDoubleClick(e, id);
      return;
    }
    dispatchIntelligentHandleDrag(e, "end");
  };

  return (
    <div
      ref={regionRef}
      className={`group/region pointer-events-auto absolute bottom-0 top-0 flex cursor-grab touch-pan-y items-center transition-colors active:cursor-grabbing ${colorClass} ${hoverColorClass} before:absolute before:inset-y-0 before:-left-3.5 before:-right-3.5 before:content-['']`}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick(e, id);
      }}
    >
      {leftPct > 0.05 && (
        <div
          className="pointer-events-none absolute bottom-0 left-0 top-0 w-px"
          style={{ backgroundColor: borderColor }}
        />
      )}
      {leftPct + widthPct < 99.95 && (
        <div
          className="pointer-events-none absolute bottom-0 right-0 top-0 w-px"
          style={{ backgroundColor: borderColor }}
        />
      )}

      <div
        className="absolute bottom-0 left-0 top-0 z-20 w-3.5 -translate-x-1/2 cursor-col-resize sm:w-3"
        onPointerDown={handleStartHandlePointerDown}
      />

      <div
        className="absolute bottom-0 right-0 top-0 z-20 w-3.5 translate-x-1/2 cursor-col-resize sm:w-3"
        onPointerDown={handleEndHandlePointerDown}
      />
    </div>
  );
});
