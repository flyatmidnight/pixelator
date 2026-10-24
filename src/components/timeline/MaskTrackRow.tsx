import { memo } from "react";
import { TimelineTrack } from "@/components/timeline/TimelineTrack";
import { TimelineRegion } from "@/components/timeline/TimelineRegion";
import { MaskTrackRowProps } from "@/utils/types";
import {
  calculateRegionPercentage,
  detectRegionOverlaps,
} from "@/utils/timeline";

export const MaskTrackRow = memo(function MaskTrackRow({
  mask,
  index,
  duration,
  draggingMaskId,
  masks,
  startDrag,
  setMasks,
  isSelected,
  onSelect,
}: MaskTrackRowProps) {
  const { leftPct, widthPct } = calculateRegionPercentage(
    mask.startTime,
    mask.endTime,
    duration,
  );

  const isHoveredOrDragging = draggingMaskId === mask.id;
  const visualThreshold = Math.max(0.05, duration * 0.01);
  const { leftOverlaps, rightOverlaps } = detectRegionOverlaps(
    masks,
    mask,
    visualThreshold,
  );

  return (
    <div data-mask-track className="contents">
      <TimelineTrack
        label={`Mask ${index + 1}`}
        emoji="🎭"
        isVisible={true}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect?.(mask.id);
        }}
      >
        <TimelineRegion
          id={mask.id}
          leftPct={leftPct}
          widthPct={widthPct}
          colorClass={isSelected ? "bg-blue-500/25" : "bg-white/20"}
          hoverColorClass={
            isSelected ? "hover:bg-blue-500/35" : "hover:bg-white/30"
          }
          borderColor={
            isSelected ? "rgba(59,130,246,0.9)" : "rgba(255,255,255,0.5)"
          }
          showGuides={true}
          guideLeftColorClass={
            leftOverlaps ? "border-green-400" : "border-white/60"
          }
          guideRightColorClass={
            rightOverlaps ? "border-green-400" : "border-white/60"
          }
          isHoveredOrDragging={isHoveredOrDragging}
          onDragBoth={(e, id) => {
            onSelect?.(id);
            startDrag(e, id, "both");
          }}
          onDragStartHandle={(e, id) => {
            onSelect?.(id);
            startDrag(e, id, "start");
          }}
          onDragEndHandle={(e, id) => {
            onSelect?.(id);
            startDrag(e, id, "end");
          }}
          onDoubleClick={(e, id) => {
            e.stopPropagation();
            setMasks((prev) => prev.filter((m) => m.id !== id));
          }}
        />
      </TimelineTrack>
    </div>
  );
});
