"use client";

import { Button } from "@/components/common/Button";
import { useVideoTranscoder } from "@/hooks/useVideoTranscoder";
import { useEditorStore } from "@/store/editorStore";
import { VideoTranscoderProps } from "@/utils/types";

export default function VideoTranscoder(props: VideoTranscoderProps) {
  const { status, errorMsg } = useVideoTranscoder(props);
  const currentVideoUrl = useEditorStore((s) => s.mediaUrl);

  // If the user already has the video loaded and working in the workspace, background optimization
  // errors must never block or halt the editor UI.
  if (status === "error" && !currentVideoUrl) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0a0a0a] p-8 text-center">
        <div className="w-full max-w-xs space-y-3">
          <p className="text-sm font-medium text-red-400">Conversion Failed</p>
          <p className="text-xs text-red-200/70">
            We couldn&apos;t convert this video format ({errorMsg}). Please try
            a different video.
          </p>
          <Button
            variant="danger"
            size="sm"
            onClick={() =>
              useEditorStore.getState().set({
                mediaFile: null,
                mediaUrl: null,
                transcodedUrl: null,
                globalLoadingState: null,
                globalLoadingProgress: null,
              })
            }
            className="mt-4"
          >
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
