import { memo, PointerEvent as ReactPointerEvent } from "react";
import { TimelineMarkersProps } from "@/utils/types";

export const TimelineMarkers = memo(function TimelineMarkers({
  markers,
  duration,
  startMarkerDrag,
  setMarkers,
}: TimelineMarkersProps) {
  return (
    <>
      {markers.map((m) => {
        const handlePointerDown = (e: ReactPointerEvent) => {
          startMarkerDrag(e, m.id);
        };

        return (
          <div
            key={m.id}
            className="group pointer-events-none absolute bottom-0 top-0 z-40 -ml-2 flex w-4 justify-center"
            style={{ left: `${(m.time / duration) * 100}%` }}
          >
            <div className="h-full w-px border-l border-dashed border-orange-500 group-hover:border-orange-400" />
            {/* Interactive ruler hit area for dragging and double-click to remove */}
            <div
              className="pointer-events-auto absolute top-0 h-8 w-3 cursor-ew-resize"
              onPointerDown={handlePointerDown}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setMarkers((prev) => prev.filter((x) => x.id !== m.id));
              }}
            />
          </div>
        );
      })}
    </>
  );
});
