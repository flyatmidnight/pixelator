import { memo, useRef } from "react";
import { TimelineTrack } from "@/components/timeline/TimelineTrack";
import { TimelineRegion } from "@/components/timeline/TimelineRegion";
import type { MaskTrackRowProps, TouchPointWithTime } from "@/utils/types";
import { calculateRegionPercentage } from "@/utils/timeline";

export const MaskTrackRow = memo(function MaskTrackRow({
  mask,
  index,
  duration,
  startDrag,
  setMasks,
  isSelected,
  onSelect,
}: MaskTrackRowProps) {
  const touchStartRef = useRef<TouchPointWithTime | null>(null);

  const { leftPct, widthPct } = calculateRegionPercentage(
    mask.startTime,
    mask.endTime,
    duration,
  );

  return (
    <div data-mask-track data-mask-track-id={mask.id}>
      <TimelineTrack
        label={`Mask ${index + 1}`}
        emoji="🎭"
        instruction={
          <>
            Drag to adjust ·{" "}
            <span className="sm:hidden">Double-tap to remove</span>
            <span className="hidden sm:inline">Double-click to remove</span>
          </>
        }
        isVisible={true}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") {
            e.stopPropagation();
            onSelect?.(mask.id);
          } else {
            // Touch: record start position to distinguish between tap (selection) and vertical scroll
            touchStartRef.current = {
              x: e.clientX,
              y: e.clientY,
              time: Date.now(),
            };
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "touch" && touchStartRef.current) {
            const dx = Math.abs(e.clientX - touchStartRef.current.x);
            const dy = Math.abs(e.clientY - touchStartRef.current.y);
            const elapsed = Date.now() - touchStartRef.current.time;
            if (dx < 8 && dy < 8 && elapsed < 400) {
              onSelect?.(mask.id);
            }
            touchStartRef.current = null;
          }
        }}
        onPointerCancel={() => {
          touchStartRef.current = null;
        }}
      >
        {mask.endTime - mask.startTime > 1e-4 && (
          <TimelineRegion
            id={mask.id}
            leftPct={leftPct}
            widthPct={widthPct}
            colorClass={isSelected ? "bg-blue-500/25" : "bg-white/20"}
            hoverColorClass={
              isSelected ? "hover:bg-blue-500/35" : "hover:bg-white/30"
            }
            borderColor={
              isSelected ? "rgba(59,130,246,0.85)" : "rgba(255,255,255,0.3)"
            }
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
        )}
      </TimelineTrack>
    </div>
  );
});
