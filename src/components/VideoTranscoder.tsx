"use client";

import { useVideoTranscoder } from "@/hooks/useVideoTranscoder";
import { useEditorStore } from "@/store/editorStore";
import { VideoTranscoderProps } from "@/utils/types";

export default function VideoTranscoder(props: VideoTranscoderProps) {
  const { status, errorMsg } = useVideoTranscoder(props);

  if (status === "error") {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0a0a0a] p-8 text-center">
        <div className="w-full max-w-xs space-y-3">
          <p className="text-sm font-medium text-red-400">Conversion Failed</p>
          <p className="text-xs text-red-200/70">
            We couldn&apos;t convert this video format ({errorMsg}). Please try
            a different video.
          </p>
          <button
            onClick={() =>
              useEditorStore.getState().set({
                videoFile: null,
                videoUrl: null,
                transcodedUrl: null,
                globalLoadingState: null,
                globalLoadingProgress: null,
              })
            }
            className="mt-4 rounded-md bg-red-900/50 px-4 py-2 text-xs font-medium text-red-200 transition-colors hover:bg-red-900/80"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return null;
}
