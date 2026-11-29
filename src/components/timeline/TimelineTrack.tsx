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
          ? "max-h-10 opacity-100 sm:max-h-12"
          : "pointer-events-none invisible -mt-1.5 max-h-0 opacity-0 sm:-mt-2"
      }`}
    >
      <div
        className="group relative flex h-8 cursor-default touch-pan-y items-center rounded-md border border-gray-700/60 bg-[#25262b] sm:h-10"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {/* Watermark / Placeholder */}
        <div className="pointer-events-none sticky left-1/2 h-full w-0">
          <div className="absolute top-0 flex h-full w-max -translate-x-1/2 flex-col items-center justify-center leading-tight">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-600/50 sm:text-xs">
              {emoji} {label}
            </span>
            {instruction && (
              <span className="mt-0.5 text-[7.5px] font-medium tracking-normal text-gray-500/60 sm:text-[9px]">
                {instruction}
              </span>
            )}
          </div>
        </div>

        {/* Content (Regions) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[5px]">
          {children}
        </div>
      </div>
    </div>
  );
});
