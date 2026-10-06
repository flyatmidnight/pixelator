import React from "react";

interface TimelineTrackProps {
  label: string;
  emoji: string;
  isVisible: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}

export const TimelineTrack: React.FC<TimelineTrackProps> = ({
  label,
  emoji,
  isVisible,
  onPointerDown,
  children,
}) => {
  return (
    <div
      className={`overflow-clip transition-all duration-300 ease-in-out ${isVisible ? "max-h-[60px] opacity-100" : "max-h-0 opacity-0"}`}
    >
      <div
        className="group relative flex h-10 cursor-pointer touch-pan-y items-center rounded-md border border-gray-800 bg-[#25262b]"
        onPointerDown={onPointerDown}
      >
        {/* Watermark */}
        <div className="pointer-events-none sticky left-1/2 h-full w-0">
          <div className="absolute top-0 flex h-full w-max -translate-x-1/2 items-center justify-center">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600/50">
              {emoji} {label}
            </span>
          </div>
        </div>

        {/* Content (Regions) */}
        <div className="pointer-events-none absolute inset-0 rounded">
          {children}
        </div>
      </div>
    </div>
  );
};
