"use client";

import { useEditorStore } from "@/store/editorStore";

interface ControlBarProps {
  isVideo: boolean;
  togglePlay: () => void;
  isPaused: boolean;
  timeDisplayRef: React.RefObject<HTMLDivElement>;
  processing: boolean;
  progress?: number;
  outputUrl: string | null;
  handleProcess: () => void;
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
}: ControlBarProps) {
  const { videoFile } = useEditorStore();

  return (
    <div className="relative flex h-11 shrink-0 items-center justify-between gap-4 border-b border-gray-800 bg-[#1a1b1e] px-2 sm:px-4">
      {/* LEFT: Time */}
      <div className="flex min-w-0 flex-1 items-center justify-start">
        {isVideo && (
          <div
            ref={timeDisplayRef}
            className="truncate font-mono text-xs text-gray-300"
          >
            00:00 / 00:00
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
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-colors hover:bg-blue-500"
          >
            {isPaused ? (
              <svg
                className="ml-0.5 h-3 w-3"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            )}
          </button>
        )}
      </div>

      {/* RIGHT: Generate Button */}
      <div className="flex flex-1 shrink-0 items-center justify-end">
        <div className="flex items-center gap-2">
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
              className="flex h-6 min-w-[100px] items-center justify-center whitespace-nowrap rounded bg-green-600 px-3 text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-green-500"
            >
              Download
            </a>
          ) : (
            <button
              disabled={processing}
              onClick={handleProcess}
              className={`flex h-6 min-w-[100px] items-center justify-center whitespace-nowrap rounded px-3 text-[11px] font-bold uppercase tracking-wider text-white transition-colors ${processing ? "cursor-not-allowed bg-blue-800" : "bg-blue-600 hover:bg-blue-500"}`}
            >
              {processing
                ? `Generating... ${Math.round(progress)}%`
                : "Process"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
