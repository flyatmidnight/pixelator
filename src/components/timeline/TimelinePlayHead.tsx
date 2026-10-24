import { memo } from "react";
import { TimelinePlayHeadProps } from "@/utils/types";

export const TimelinePlayHead = memo(function TimelinePlayHead({
  playheadRef,
}: TimelinePlayHeadProps) {
  return (
    <div
      ref={playheadRef}
      className="pointer-events-none absolute bottom-0 top-0 z-50 w-px -translate-x-1/2 bg-blue-500"
      style={{ left: "0px", transform: "translateX(-50%)" }}
    />
  );
});
