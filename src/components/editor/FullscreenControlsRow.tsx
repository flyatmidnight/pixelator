"use client";

import { memo, RefObject, MouseEvent } from "react";
import { Play, Pause, Volume2, VolumeX, Minimize2 } from "lucide-react";
import { formatDuration } from "@/utils/formatters";

export interface FullscreenControlsRowProps {
  isPlayLoading: boolean;
  isPaused: boolean;
  togglePlay: () => void;
  totalOutputDuration: number;
  currentTimeSpanRef: RefObject<HTMLSpanElement>;
  totalTimeSpanRef: RefObject<HTMLSpanElement>;
  isMuted: boolean;
  toggleMute: (e: MouseEvent) => void;
  onExitFullscreen: () => void;
}

export const FullscreenControlsRow = memo(function FullscreenControlsRow({
  isPlayLoading,
  isPaused,
  togglePlay,
  totalOutputDuration,
  currentTimeSpanRef,
  totalTimeSpanRef,
  isMuted,
  toggleMute,
  onExitFullscreen,
}: FullscreenControlsRowProps) {
  return (
    <div className="flex h-8 items-center justify-between gap-3 text-white">
      {/* Left: Play/Pause & Time */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          disabled={isPlayLoading}
          onClick={(e) => {
            e.stopPropagation();
            if (isPlayLoading) return;
            togglePlay();
          }}
          className={`flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform ${
            isPlayLoading
              ? "cursor-not-allowed opacity-75"
              : "hover:scale-110 active:scale-95"
          }`}
          title={isPaused ? "Play" : "Pause"}
          aria-label={isPaused ? "Play" : "Pause"}
        >
          {isPaused ? (
            <Play className="h-4 w-4 -translate-y-[0.55px] fill-current" />
          ) : (
            <Pause className="h-4 w-4 -translate-y-[0.55px] fill-current" />
          )}
        </button>

        <div className="flex items-center gap-1.5 font-mono text-xs leading-none text-white/90">
          <span className="inline-flex items-center whitespace-nowrap">
            <span ref={currentTimeSpanRef}>
              {formatDuration(0, totalOutputDuration)}
            </span>
            <span className="mx-0.5">/</span>
            <span ref={totalTimeSpanRef}>
              {formatDuration(totalOutputDuration, totalOutputDuration)}
            </span>
          </span>
        </div>
      </div>

      {/* Right: Mute & Exit fullscreen */}
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={toggleMute}
          className="flex h-8 w-8 items-center justify-center rounded text-white/80 transition-colors hover:text-white"
          aria-label={isMuted ? "Unmute" : "Mute"}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 -translate-y-[0.55px]" />
          ) : (
            <Volume2 className="h-4 w-4 -translate-y-[0.55px]" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExitFullscreen();
          }}
          className="flex h-8 w-8 items-center justify-center rounded text-white/80 transition-colors hover:text-white"
          aria-label="Exit fullscreen"
          title="Exit fullscreen"
        >
          <Minimize2 className="h-4 w-4 -translate-y-[0.7px]" />
        </button>
      </div>
    </div>
  );
});
