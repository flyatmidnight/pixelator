import { memo } from "react";
import { TimelineTrack } from "@/components/timeline/TimelineTrack";
import { TimelineRegion } from "@/components/timeline/TimelineRegion";
import { CutTrackRowProps } from "@/utils/types";
import { calculateRegionPercentage } from "@/utils/timeline";

export const CutTrackRow = memo(function CutTrackRow({
  cutsEnabled,
  cuts,
  duration,
  handleCutsTrackMouseDown,
  startCutDrag,
  setCuts,
}: CutTrackRowProps) {
  return (
    <TimelineTrack
      label="Cuts"
      emoji="✂️"
      isVisible={cutsEnabled}
      onPointerDown={handleCutsTrackMouseDown}
    >
      {cuts.map((cut) => {
        const { leftPct, widthPct } = calculateRegionPercentage(
          cut.startTime,
          cut.endTime,
          duration,
        );

        return (
          <TimelineRegion
            key={cut.id}
            id={cut.id}
            leftPct={leftPct}
            widthPct={widthPct}
            colorClass="bg-red-500/20"
            hoverColorClass="hover:bg-red-500/30"
            borderColor="rgba(239,68,68,0.5)"
            onDragBoth={(e, id) => startCutDrag(e, id, "both")}
            onDragStartHandle={(e, id) => startCutDrag(e, id, "start")}
            onDragEndHandle={(e, id) => startCutDrag(e, id, "end")}
            onDoubleClick={(e, id) => {
              e.stopPropagation();
              setCuts((prev) => prev.filter((c) => c.id !== id));
            }}
          />
        );
      })}
    </TimelineTrack>
  );
});
