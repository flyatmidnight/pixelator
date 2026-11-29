import { memo, useRef, PointerEvent as ReactPointerEvent } from "react";
import { TimelineMarkersProps } from "@/utils/types";

export const TimelineMarkers = memo(function TimelineMarkers({
  markers,
  duration,
  startMarkerDrag,
  setMarkers,
}: TimelineMarkersProps) {
  const lastTapRef = useRef<{ id: string; time: number }>({ id: "", time: 0 });
  const seenAtRef = useRef<Map<string, number>>(new Map());
  const now = Date.now();
  for (const m of markers) {
    if (!seenAtRef.current.has(m.id)) {
      seenAtRef.current.set(m.id, now);
    }
  }

  return (
    <>
      {markers.map((m) => {
        const handlePointerDown = (e: ReactPointerEvent) => {
          if (e.pointerType !== "mouse") {
            const tapNow = Date.now();
            if (
              lastTapRef.current.id === m.id &&
              tapNow - lastTapRef.current.time < 400
            ) {
              e.stopPropagation();
              lastTapRef.current = { id: "", time: 0 };
              setMarkers((prev) => prev.filter((x) => x.id !== m.id));
              return;
            }
            lastTapRef.current = { id: m.id, time: tapNow };
          }
          startMarkerDrag(e, m.id);
        };

        return (
          <div
            key={m.id}
            className="group pointer-events-none absolute bottom-0 top-0 z-40 -ml-2 flex w-4 justify-center"
            style={{ left: `${(m.time / duration) * 100}%` }}
          >
            <div className="h-full w-px border-l border-dashed border-orange-500 group-hover:border-orange-400" />
            {/* Interactive ruler hit area for dragging and double-tap/double-click to remove */}
            <div
              className="pointer-events-auto absolute top-0 h-8 w-6 cursor-ew-resize touch-none sm:w-3"
              onPointerDown={handlePointerDown}
              onDoubleClick={(e) => {
                e.stopPropagation();
                // Ignore the trailing dblclick from the same double-tap that just created this marker
                const createdAt = seenAtRef.current.get(m.id) ?? 0;
                if (Date.now() - createdAt < 500) return;
                setMarkers((prev) => prev.filter((x) => x.id !== m.id));
              }}
            />
          </div>
        );
      })}
    </>
  );
});
