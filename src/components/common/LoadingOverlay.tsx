import { memo } from "react";
import { Loader2 } from "lucide-react";
import { LoadingOverlayProps } from "@/utils/types";

export function FrameLoadingIndicator() {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
      <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-neutral-900/80 shadow-lg backdrop-blur-md sm:h-9 sm:w-9">
        <Loader2 className="sm:h-4.5 sm:w-4.5 h-4 w-4 animate-spin text-white" />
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
