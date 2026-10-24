import { FC } from "react";
import { Toggle } from "@/components/common/Toggle";
import { Slider } from "@/components/common/Slider";
import { TimelineHeaderProps } from "@/utils/types";

export const TimelineHeader: FC<TimelineHeaderProps> = ({
  playbackRate,
  setPlaybackRate,
  playerRef,
  zoom,
  setZoom,
  cutsEnabled,
  setCutsEnabled,
}) => {
  return (
    <div data-timeline-header className="mx-2 mb-2 flex flex-col sm:mx-4">
      <div className="flex w-full items-center justify-between gap-2 overflow-hidden py-2 sm:gap-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          {/* Speed Control */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden shrink-0 text-[10px] tabular-nums text-gray-500 sm:inline sm:text-xs">
              Speed ({playbackRate}x)
            </span>
            <span className="shrink-0 text-[10px] tabular-nums text-gray-500 sm:hidden">
              {playbackRate}x
            </span>
            <div className="w-16 sm:w-24">
              <Slider
                min="0.25"
                max="2"
                step="0.25"
                value={playbackRate}
                onChange={(e) => {
                  const speed = parseFloat(e.target.value);
                  setPlaybackRate(speed);
                  if (playerRef.current) {
                    playerRef.current.playbackRate = speed;
                  }
                }}
                className="w-full flex-1"
              />
            </div>
          </div>

          {/* Zoom Control */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden shrink-0 text-[10px] tabular-nums text-gray-500 sm:inline sm:text-xs">
              Zoom ({Math.round(zoom * 100)}%)
            </span>
            <span className="shrink-0 text-[10px] tabular-nums text-gray-500 sm:hidden">
              {Math.round(zoom * 100)}%
            </span>
            <div className="w-16 sm:w-24">
              <Slider
                min="1"
                max="15"
                step="0.5"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full flex-1"
              />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          {/* Cuts Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-[10px] text-gray-500 sm:text-xs">Cuts</span>
            <Toggle checked={cutsEnabled} onCheckedChange={setCutsEnabled} />
          </div>
        </div>
      </div>
      <span className="mt-2 hidden text-[10px] text-gray-500 sm:mt-4 sm:block">
        Press <strong>M</strong> to add marker • <strong>Shift+M</strong> to
        clear all markers
      </span>
      <span className="mt-2 block text-[9px] leading-tight text-gray-500 sm:hidden">
        <strong>Double-tap</strong> ruler to add marker •{" "}
        <strong>Long-press</strong> to clear all
      </span>
    </div>
  );
};
