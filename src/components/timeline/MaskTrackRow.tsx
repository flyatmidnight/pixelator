import React from "react";
import { TimelineTrack } from "./TimelineTrack";
import { TimelineRegion } from "./TimelineRegion";
import { Mask } from "@/types";

interface MaskTrackRowProps {
  mask: Mask;
  index: number;
  duration: number;
  draggingMaskId: string | null;
  masks: Mask[];
  startDrag: (
    e: React.PointerEvent<HTMLDivElement>,
    id: string,
    type: "start" | "end" | "both",
  ) => void;
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
}

export const MaskTrackRow: React.FC<MaskTrackRowProps> = ({
  mask,
  index,
  duration,
  draggingMaskId,
  masks,
  startDrag,
  setMasks,
}) => {
  const leftPct = (mask.startTime / duration) * 100;
  const widthPct = ((mask.endTime - mask.startTime) / duration) * 100;

  const isHoveredOrDragging = draggingMaskId === mask.id;

  const visualThreshold = Math.max(0.05, duration * 0.01);

  const leftOverlaps = masks.some(
    (m) =>
      m.id !== mask.id &&
      (Math.abs(m.startTime - mask.startTime) <= visualThreshold ||
        Math.abs(m.endTime - mask.startTime) <= visualThreshold),
  );
  const rightOverlaps = masks.some(
    (m) =>
      m.id !== mask.id &&
      (Math.abs(m.startTime - mask.endTime) <= visualThreshold ||
        Math.abs(m.endTime - mask.endTime) <= visualThreshold),
  );

  return (
    <TimelineTrack label={`Mask ${index + 1}`} emoji="🎭" isVisible={true}>
      <TimelineRegion
        id={mask.id}
        leftPct={leftPct}
        widthPct={widthPct}
        colorClass="bg-white/20"
        hoverColorClass="hover:bg-white/30"
        borderColorClass="border-white/50"
        showGuides={true}
        guideLeftColorClass={
          leftOverlaps ? "border-green-400" : "border-white/60"
        }
        guideRightColorClass={
          rightOverlaps ? "border-green-400" : "border-white/60"
        }
        isHoveredOrDragging={isHoveredOrDragging}
        onDragBoth={(e, id) => startDrag(e, id, "both")}
        onDragStartHandle={(e, id) => startDrag(e, id, "start")}
        onDragEndHandle={(e, id) => startDrag(e, id, "end")}
        onDoubleClick={(e, id) => {
          e.stopPropagation();
          setMasks((prev) => prev.filter((m) => m.id !== id));
        }}
      />
    </TimelineTrack>
  );
};
