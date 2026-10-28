import { memo, useRef, PointerEvent } from "react";
import type { TimelineRegionProps, TouchPointWithTime } from "@/utils/types";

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
  const lastTapRef = useRef<number>(0);
  const touchStartRef = useRef<TouchPointWithTime | null>(null);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") {
      e.stopPropagation();
      const now = Date.now();
      const DOUBLE_TAP_DELAY = 300;
      if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
        lastTapRef.current = 0;
        onDoubleClick(e, id);
      } else {
        lastTapRef.current = now;
        onDragBoth(e, id);
      }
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

      if (dx > 10 && dx > dy * 1.5) {
        touchStartRef.current = null;
        e.stopPropagation();
        onDragBoth(e, id);
      } else if (dy > 8) {
        touchStartRef.current = null;
      }
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && touchStartRef.current) {
      const dx = Math.abs(e.clientX - touchStartRef.current.x);
      const dy = Math.abs(e.clientY - touchStartRef.current.y);
      const elapsed = Date.now() - touchStartRef.current.time;

      if (dx < 8 && dy < 8 && elapsed < 400) {
        const now = Date.now();
        const DOUBLE_TAP_DELAY = 300;
        if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
          lastTapRef.current = 0;
          onDoubleClick(e, id);
        } else {
          lastTapRef.current = now;
          onDragBoth(e, id);
        }
      }
      touchStartRef.current = null;
    }
  };

  const handlePointerCancel = () => {
    touchStartRef.current = null;
  };

  return (
    <div
      className={`group/region pointer-events-auto absolute bottom-0 top-0 flex cursor-grab touch-pan-y items-center transition-colors active:cursor-grabbing ${colorClass} ${hoverColorClass}`}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        // Inset shadow prevents physical pixel gaps between touching regions
        boxShadow: `inset 1px 0 0 0 ${borderColor}, inset -1px 0 0 0 ${borderColor}`,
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
      <div
        className="absolute bottom-0 right-full top-0 z-10 w-3 cursor-col-resize"
        onPointerDown={(e) => {
          e.stopPropagation();
          onDragStartHandle(e, id);
        }}
      />
      <div
        className="absolute bottom-0 left-full top-0 z-10 w-3 cursor-col-resize"
        onPointerDown={(e) => {
          e.stopPropagation();
          onDragEndHandle(e, id);
        }}
      />
    </div>
  );
});
