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
  onDragBoth: (e: React.MouseEvent, id: string) => void;
  onDragStartHandle: (e: React.MouseEvent, id: string) => void;
  onDragEndHandle: (e: React.MouseEvent, id: string) => void;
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

  return (
    <div
      className={`group/region pointer-events-auto absolute bottom-0 top-0 flex cursor-grab items-center rounded-sm border-x transition-colors active:cursor-grabbing ${colorClass} ${hoverColorClass} ${borderColorClass}`}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
      }}
      onMouseDown={(e) => onDragBoth(e, id)}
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
        onMouseDown={(e) => onDragStartHandle(e, id)}
      />
      {/* Right Handle */}
      <div
        className="absolute bottom-0 left-full top-0 z-10 w-3 cursor-col-resize"
        onMouseDown={(e) => onDragEndHandle(e, id)}
      />
    </div>
  );
};
