import { memo } from "react";
import { TimelinePlayHeadProps } from "@/utils/types";

export const TimelinePlayHead = memo(function TimelinePlayHead({
  playheadRef,
}: TimelinePlayHeadProps) {
  return (
    <div
      ref={playheadRef}
      className="pointer-events-none absolute bottom-0 left-0 top-0 z-50 w-px bg-blue-500 will-change-transform"
      style={{ transform: "translate3d(0px, 0, 0) translateX(-50%)" }}
    />
  );
});
