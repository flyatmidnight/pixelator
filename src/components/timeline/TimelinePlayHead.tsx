import React from "react";

interface TimelinePlayHeadProps {
  playheadRef: React.RefObject<HTMLDivElement>;
}

export const TimelinePlayHead: React.FC<TimelinePlayHeadProps> = ({
  playheadRef,
}) => {
  return (
    <div
      ref={playheadRef}
      className="pointer-events-none absolute bottom-0 top-0 z-50 w-px bg-blue-500 transition-colors"
      style={{ left: "0%", transform: "none" }}
    />
  );
};
