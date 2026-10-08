import React from "react";
import { useEditorStore } from "@/store/editorStore";
import { getMediaWidth, getMediaHeight } from "@/utils/media";
import { SettingsOverlay } from "./SettingsOverlay";

interface TopMenuBarProps {
  isFullscreen: boolean;
  isVideo: boolean;
  isPaused: boolean;
  mediaRes: { w: number; h: number } | null;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
}

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  isFullscreen,
  isVideo,
  isPaused,
  mediaRes,
  playerRef,
  selectedMaskId,
  setSelectedMaskId,
}) => {
  const {
    isCropLocked,
    videoFile,
    aspectRatio,
    set: setStore,
  } = useEditorStore();

  return (
    <div
      className={`relative shrink-0 flex-col border-b border-gray-800 bg-[#1a1b1e] ${isFullscreen ? "hidden" : ""}`}
    >
      <div className="flex min-h-11 items-center justify-between px-2 py-1 sm:px-4 sm:py-0">
        {/* Left: Crop Controls */}
        <div className="flex flex-1 items-center gap-2 text-xs font-medium text-gray-200">
          <div className="flex items-center gap-2 border-r border-gray-700 pr-2">
            <button
              onClick={() => setStore({ isCropLocked: !isCropLocked })}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                isCropLocked
                  ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30"
                  : "text-gray-400 hover:bg-[#25262b] hover:text-white"
              }`}
              title={
                isCropLocked
                  ? "Unlock and choose screen size"
                  : "Lock to Add/Edit Masks"
              }
            >
              {isCropLocked ? (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                </svg>
              )}
            </button>

            {isCropLocked && (
              <span className="hidden pl-1 pr-1 text-gray-400 sm:inline">
                {!isVideo
                  ? "🖼️ Draw to mask"
                  : isPaused
                    ? "⏸ Draw to mask"
                    : "▶ Preview active"}
              </span>
            )}
          </div>
        </div>

        {/* Center: Filename */}
        <div className="pointer-events-none mx-2 flex flex-1 items-center justify-center overflow-hidden text-[10px] font-medium text-gray-400 sm:text-xs">
          <svg
            className="mr-1 h-3 w-3 shrink-0 opacity-50 sm:mr-2 sm:h-4 sm:w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z"
            />
          </svg>
          <span className="min-w-0 truncate">
            {videoFile?.name || (isVideo ? "video.mp4" : "image.jpg")}
          </span>
          {mediaRes && (
            <span className="ml-1 shrink-0 whitespace-nowrap">
              ({mediaRes.w}x{mediaRes.h})
            </span>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex flex-1 items-center justify-end gap-2">
          {!isCropLocked ? (
            <select
              value={aspectRatio}
              onChange={(e) => {
                const ratio = e.target.value;
                setStore({ aspectRatio: ratio });
                if (ratio === "Original" && playerRef.current) {
                  const w = getMediaWidth(playerRef.current);
                  const h = getMediaHeight(playerRef.current);
                  setStore({
                    cropBox: { x: 0, y: 0, width: w, height: h },
                  });
                } else if (
                  ratio !== "Original" &&
                  ratio !== "Custom" &&
                  playerRef.current
                ) {
                  const w = getMediaWidth(playerRef.current);
                  const h = getMediaHeight(playerRef.current);
                  const [num, den] = ratio.split(":").map(Number);
                  const r = num / den;

                  let cw = w;
                  let ch = Math.round(cw / r);

                  if (ch > h) {
                    ch = h;
                    cw = Math.round(ch * r);
                  }

                  const cx = Math.round((w - cw) / 2);
                  const cy = Math.round((h - ch) / 2);

                  setStore({
                    cropBox: { x: cx, y: cy, width: cw, height: ch },
                  });
                }
              }}
              className="cursor-pointer appearance-none rounded-md border border-gray-700 bg-transparent px-2 py-1 text-xs font-medium text-gray-200 outline-none transition-colors hover:bg-[#25262b] focus:border-blue-500"
            >
              {["Original", "1:1", "16:9", "9:16", "4:3", "3:4", "Custom"].map(
                (ratio) => (
                  <option key={ratio} className="bg-[#1a1b1e]" value={ratio}>
                    {ratio}
                  </option>
                ),
              )}
            </select>
          ) : (
            <>
              <div className="hidden sm:block">
                <SettingsOverlay
                  selectedMaskId={selectedMaskId}
                  setSelectedMaskId={setSelectedMaskId}
                />
              </div>
              <div className="sm:hidden">
                <SettingsOverlay
                  selectedMaskId={selectedMaskId}
                  setSelectedMaskId={setSelectedMaskId}
                  inline
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
