"use client";

import { useEditorStore } from "@/store/editorStore";
import { Info } from "lucide-react";

interface ControlBarProps {
  isVideo: boolean;
  togglePlay: () => void;
  isPaused: boolean;
  timeDisplayRef: React.RefObject<HTMLDivElement>;
  processing: boolean;
  progress?: number;
  outputUrl: string | null;
  handleProcess: () => void;
  isFullscreen?: boolean;
  onFullscreen?: () => void;
}

export function ControlBar({
  isVideo,
  togglePlay,
  isPaused,
  timeDisplayRef,
  processing,
  progress = 0,
  outputUrl,
  handleProcess,
  isFullscreen,
  onFullscreen,
}: ControlBarProps) {
  const { videoFile, isCropLocked } = useEditorStore();

  return (
    <div className="relative flex h-11 shrink-0 items-center justify-between gap-2 border-b border-gray-800 bg-[#1a1b1e] px-4 sm:gap-4 sm:px-8">
      {/* LEFT: Time */}
      <div className="flex min-w-0 flex-1 items-center justify-start">
        {isVideo && (
          <div
            ref={timeDisplayRef}
            className="translate-y-[1.5px] truncate font-mono text-[10px] tracking-tight text-gray-300 sm:text-xs sm:tracking-normal"
          >
            00:00 / 00:00
          </div>
        )}
        {!isVideo && (
          <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-gray-400 sm:text-xs">
            <Info className="h-3.5 w-3.5" />
            <span>
              {isCropLocked
                ? "Draw on image to mask"
                : "Lock crop area for masking"}
            </span>
          </div>
        )}
      </div>

      {/* CENTER: Play */}
      <div className="flex shrink-0 items-center justify-center">
        {isVideo && (
          <button
            type="button"
            onClick={(e) => {
              togglePlay();
              (e.currentTarget as HTMLButtonElement).blur();
            }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors hover:bg-blue-500 sm:h-7 sm:w-7"
          >
            {isPaused ? (
              <svg
                className="ml-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg
                className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            )}
          </button>
        )}
      </div>

      {/* RIGHT: Generate Button */}
      <div className="flex flex-1 shrink-0 items-center justify-end">
        <div className="flex items-center gap-2">
          {onFullscreen && (
            <button
              onClick={onFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:text-white sm:h-7 sm:w-7"
            >
              {isFullscreen ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
              )}
            </button>
          )}
          {outputUrl ? (
            <a
              href={outputUrl}
              download={
                videoFile
                  ? `edited_${videoFile.name}`
                  : isVideo
                    ? "edited_video.mp4"
                    : "edited_image.jpg"
              }
              className="flex h-5 w-[80px] items-center justify-center whitespace-nowrap rounded bg-green-600 text-[10px] font-bold uppercase tracking-wider text-white shadow-md transition-colors hover:bg-green-500 sm:h-6 sm:w-[96px] sm:text-[11px]"
            >
              <span className="translate-y-[1px]">Download</span>
            </a>
          ) : (
            <button
              disabled={processing}
              onClick={handleProcess}
              className={`flex h-5 w-[80px] items-center justify-center whitespace-nowrap rounded text-[10px] font-bold uppercase tracking-wider text-white shadow-md transition-colors sm:h-6 sm:w-[96px] sm:text-[11px] ${processing ? "cursor-not-allowed bg-blue-800" : "bg-blue-600 hover:bg-blue-500"}`}
            >
              <span className="translate-y-[1px]">
                {processing ? `Gen... ${Math.round(progress)}%` : "Generate"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
