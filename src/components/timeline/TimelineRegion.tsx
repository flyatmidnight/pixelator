import React from "react";

interface TimelineRegionProps {
  id: string;
  leftPct: number;
  widthPct: number;

  // Styling
  colorClass: string; // e.g. "bg-white/20"
  hoverColorClass: string; // e.g. "hover:bg-white/30"
  borderColorClass: string; // e.g. "border-white"

  // Snap Guides (for Masks)
  showGuides?: boolean;
  guideLeftColorClass?: string;
  guideRightColorClass?: string;
  isHoveredOrDragging?: boolean;

  // Event Handlers
  onDragBoth: (e: React.PointerEvent<HTMLDivElement>, id: string) => void;
  onDragStartHandle: (
    e: React.PointerEvent<HTMLDivElement>,
    id: string,
  ) => void;
  onDragEndHandle: (e: React.PointerEvent<HTMLDivElement>, id: string) => void;
  onDoubleClick: (e: React.MouseEvent, id: string) => void;
}

export const TimelineRegion: React.FC<TimelineRegionProps> = ({
  id,
  leftPct,
  widthPct,
  colorClass,
  hoverColorClass,
  borderColorClass,
  showGuides = false,
  guideLeftColorClass = "",
  guideRightColorClass = "",
  isHoveredOrDragging = false,
  onDragBoth,
  onDragStartHandle,
  onDragEndHandle,
  onDoubleClick,
}) => {
  const guideVisibility = isHoveredOrDragging
    ? "opacity-100"
    : "opacity-0 group-hover/region:opacity-100";

  const lastTapRef = React.useRef<number>(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double tap!
      lastTapRef.current = 0;
      onDoubleClick(e as unknown as React.MouseEvent, id);
    } else {
      lastTapRef.current = now;
      onDragBoth(e, id);
    }
  };

  return (
    <div
      className={`group/region pointer-events-auto absolute bottom-0 top-0 flex cursor-grab touch-pan-y items-center rounded-sm border-x transition-colors active:cursor-grabbing ${colorClass} ${hoverColorClass} ${borderColorClass}`}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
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
};
