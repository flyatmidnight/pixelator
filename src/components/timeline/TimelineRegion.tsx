import { memo, useRef, PointerEvent } from "react";
import { TimelineRegionProps } from "@/utils/types";

export const TimelineRegion = memo(function TimelineRegion({
  id,
  leftPct,
  widthPct,
  colorClass,
  hoverColorClass,
  borderColor,
  showGuides = false,
  guideLeftColorClass = "",
  guideRightColorClass = "",
  isHoveredOrDragging = false,
  onDragBoth,
  onDragStartHandle,
  onDragEndHandle,
  onDoubleClick,
}: TimelineRegionProps) {
  const guideVisibility = isHoveredOrDragging
    ? "opacity-100"
    : "opacity-0 group-hover/region:opacity-100";

  const lastTapRef = useRef<number>(0);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double tap!
      lastTapRef.current = 0;
      onDoubleClick(e, id);
    } else {
      lastTapRef.current = now;
      onDragBoth(e, id);
    }
  };

  return (
    <div
      className={`group/region pointer-events-auto absolute bottom-0 top-0 flex cursor-grab touch-pan-y items-center transition-colors active:cursor-grabbing ${colorClass} ${hoverColorClass}`}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        // Inset box-shadow draws the left/right "border" INSIDE the element's
        // box. Unlike CSS border-x, this never adds physical pixels between
        // two adjacent regions, so touching cuts have zero visual gap at any
        // zoom level.
        boxShadow: `inset 1px 0 0 0 ${borderColor}, inset -1px 0 0 0 ${borderColor}`,
      }}
      onPointerDown={handlePointerDown}
      // Native onDoubleClick kept as a fallback for desktop, though handlePointerDown will often catch it first.
      onDoubleClick={(e) => onDoubleClick(e, id)}
    >
      {/* Interactive Guide Lines (Shoots upwards to ruler) */}
      {showGuides && (
        <>
          <div
            className={`pointer-events-none absolute -left-[1px] bottom-full z-10 h-[500px] w-px border-l border-dashed transition-opacity ${guideVisibility} ${guideLeftColorClass}`}
          />
          <div
            className={`pointer-events-none absolute -right-[1px] bottom-full z-10 h-[500px] w-px border-l border-dashed transition-opacity ${guideVisibility} ${guideRightColorClass}`}
          />
        </>
      )}

      {/* Left Handle */}
      <div
        className="absolute bottom-0 right-full top-0 z-10 w-3 cursor-col-resize"
        onPointerDown={(e) => onDragStartHandle(e, id)}
      />
      {/* Right Handle */}
      <div
        className="absolute bottom-0 left-full top-0 z-10 w-3 cursor-col-resize"
        onPointerDown={(e) => onDragEndHandle(e, id)}
      />
    </div>
  );
});
