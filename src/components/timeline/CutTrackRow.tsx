import React from "react";
import { TimelineTrack } from "./TimelineTrack";
import { TimelineRegion } from "./TimelineRegion";
import { Cut } from "@/types";

interface CutTrackRowProps {
  cutsEnabled: boolean;
  cuts: Cut[];
  duration: number;
  handleCutsTrackMouseDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  startCutDrag: (
    e: React.PointerEvent<HTMLDivElement>,
    id: string,
    type: "start" | "end" | "both",
  ) => void;
  setCuts: React.Dispatch<React.SetStateAction<Cut[]>>;
}

export const CutTrackRow: React.FC<CutTrackRowProps> = ({
  cutsEnabled,
  cuts,
  duration,
  handleCutsTrackMouseDown,
  startCutDrag,
  setCuts,
}) => {
  return (
    <TimelineTrack
      label="Cuts"
      emoji="✂️"
      isVisible={cutsEnabled}
      onPointerDown={handleCutsTrackMouseDown}
    >
      {cuts.map((cut) => {
        const leftPct = (cut.startTime / duration) * 100;
        const widthPct = ((cut.endTime - cut.startTime) / duration) * 100;

        return (
          <TimelineRegion
            key={cut.id}
            id={cut.id}
            leftPct={leftPct}
            widthPct={widthPct}
            colorClass="bg-red-500/20"
            hoverColorClass="hover:bg-red-500/30"
            borderColorClass="border-red-500/50"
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
};
