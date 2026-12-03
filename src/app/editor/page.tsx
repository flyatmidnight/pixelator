"use client";

import { useEffect, useRef, useState } from "react";
import VideoEditor from "@/components/editor/VideoEditor";
import VideoTranscoder from "@/components/VideoTranscoder";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useProjectStorage } from "@/hooks/useProjectStorage";
import { useEditorStore } from "@/store/editorStore";
import { receiveVideoForEditor } from "@/utils/mediaTransfer";

export default function EditorPage() {
  const {
    mediaFile,
    mediaUrl,
    transcodedUrl,
    globalLoadingState,
    globalLoadingProgress,
    set,
  } = useEditorStore(
    "mediaFile",
    "mediaUrl",
    "transcodedUrl",
    "globalLoadingState",
    "globalLoadingProgress",
    "set",
  );

  const { handleMediaSelect } = useProjectStorage();
  const handleSelectRef = useRef(handleMediaSelect);
  handleSelectRef.current = handleMediaSelect;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    receiveVideoForEditor()
      .then((file) => {
        if (!active) return;
        if (file) {
          handleSelectRef.current(file);
        }
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (ready && !mediaUrl) {
      window.location.replace("/");
    }
  }, [ready, mediaUrl]);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      <LoadingOverlay
        message={globalLoadingState}
        progress={globalLoadingProgress}
      />
      {mediaUrl && (
        <main className="flex flex-1 flex-col overflow-hidden">
          {mediaFile && mediaFile.type?.startsWith("video/") && (
            <VideoTranscoder
              file={mediaFile}
              onReady={(url) => set({ transcodedUrl: url })}
            />
          )}
          <VideoEditor
            mediaFile={mediaFile}
            mediaUrl={
              mediaFile?.type?.startsWith("video/") && transcodedUrl
                ? transcodedUrl
                : mediaUrl
            }
            isVideo={Boolean(mediaFile?.type?.startsWith("video/"))}
          />
        </main>
      )}
    </div>
  );
}
