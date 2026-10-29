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
            className="group absolute bottom-0 top-0 z-40 -ml-2 flex w-4 cursor-pointer justify-center"
            style={{ left: `${(m.time / duration) * 100}%` }}
          >
            <div className="h-full w-px border-l border-dashed border-orange-500 group-hover:border-orange-400" />
            <svg
              className="absolute -top-3 h-3 w-[11px] cursor-ew-resize text-orange-500 hover:text-orange-400"
              viewBox="0 0 10 10"
              fill="currentColor"
              onPointerDown={handlePointerDown}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setMarkers((prev) => prev.filter((x) => x.id !== m.id));
              }}
            >
              <polygon points="0,0 10,0 5,10" />
            </svg>
          </div>
        );
      })}
    </>
  );
});
