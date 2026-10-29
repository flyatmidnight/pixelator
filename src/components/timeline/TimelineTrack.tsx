import { memo } from "react";
import { TimelineTrackProps } from "@/utils/types";

export const TimelineTrack = memo(function TimelineTrack({
  label,
  emoji,
  isVisible,
  instruction,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  children,
}: TimelineTrackProps) {
  return (
    <div
      data-timeline-track
      data-visible={isVisible ? "true" : "false"}
      className={`overflow-clip transition-all duration-300 ease-in-out ${
        isVisible
          ? "max-h-12 opacity-100"
          : "pointer-events-none invisible -mt-2 max-h-0 opacity-0"
      }`}
    >
      <div
        className="group relative flex h-10 cursor-pointer touch-pan-y items-center rounded-md border border-gray-700/60 bg-[#25262b]"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {/* Watermark / Placeholder */}
        <div className="pointer-events-none sticky left-1/2 h-full w-0">
          <div className="absolute top-0 flex h-full w-max -translate-x-1/2 flex-col items-center justify-center leading-tight">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600/50">
              {emoji} {label}
            </span>
            {instruction && (
              <span className="mt-0.5 text-[8px] font-medium tracking-normal text-gray-500/60 sm:text-[9px]">
                {instruction}
              </span>
            )}
          </div>
        </div>

        {/* Content (Regions) */}
        <div className="pointer-events-none absolute inset-0 rounded">
          {children}
        </div>
      </div>
    </div>
  );
});
