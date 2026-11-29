import { memo } from "react";
import { LoadingOverlayProps } from "@/utils/types";

export function FrameLoadingIndicator() {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black/10 backdrop-blur-md sm:h-9 sm:w-9">
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 animate-spin sm:h-5 sm:w-5"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className="text-white/25"
          />
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="11 56"
            className="text-white/90"
          />
        </svg>
      </div>
    </div>
  );
}

export const LoadingOverlay = memo(function LoadingOverlay({
  message,
  progress,
}: LoadingOverlayProps) {
  if (!message) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0a0a0a]">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        <div>
          <p className="text-xl font-medium text-gray-200">{message}</p>
          {progress !== null && (
            <div className="mt-4 flex flex-col items-center">
              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-gray-800 sm:w-64">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                {Math.round(progress)}%
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
