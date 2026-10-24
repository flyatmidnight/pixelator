"use client";

import Image from "next/image";
import VideoUploader from "@/components/VideoUploader";
import VideoEditor from "@/components/editor/VideoEditor";
import VideoTranscoder from "@/components/VideoTranscoder";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useEditorHistory } from "@/hooks/useEditorHistory";
import { useProjectStorage } from "@/hooks/useProjectStorage";
import { useEditorStore } from "@/store/editorStore";

export default function Home() {
  const {
    videoFile,
    videoUrl,
    transcodedUrl,
    globalLoadingState,
    globalLoadingProgress,
    set,
  } = useEditorStore(
    "videoFile",
    "videoUrl",
    "transcodedUrl",
    "globalLoadingState",
    "globalLoadingProgress",
    "set",
  );

  useEditorHistory();
  const { handleVideoUpload } = useProjectStorage();

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      <LoadingOverlay
        message={globalLoadingState}
        progress={globalLoadingProgress}
      />

      {!videoUrl ? (
        <main className="flex flex-1 flex-col items-center justify-start p-4 pt-16 sm:pt-24">
          <div className="mb-12 flex max-w-2xl flex-col items-center text-center">
            <div className="mb-6 flex flex-row items-center justify-center gap-2 pr-5 sm:pr-10">
              <Image
                src="/icon.svg"
                alt="Pixelator Icon"
                width={64}
                height={64}
                className="h-12 w-12 sm:h-14 sm:w-14 lg:h-16 lg:w-16"
                priority
                unoptimized
              />
              <h1 className="text-4xl font-extrabold leading-none tracking-tight text-sky-500 sm:text-5xl lg:text-6xl">
                Pixelator
              </h1>
            </div>
            <p className="text-base text-gray-400 sm:text-lg">
              What happens in browser, stays in browser.
            </p>
            <p className="mt-3 font-mono text-xs text-gray-500 sm:text-sm">
              .crop .cut .pixelate
            </p>
          </div>
          <VideoUploader onUpload={handleVideoUpload} />
        </main>
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          {videoFile?.type.startsWith("video/") && !transcodedUrl && (
            <div className="flex flex-1 items-center justify-center p-4">
              <VideoTranscoder
                file={videoFile}
                onReady={(url) => set({ transcodedUrl: url })}
              />
            </div>
          )}

          {(!videoFile?.type.startsWith("video/") || transcodedUrl) && (
            <VideoEditor
              videoFile={videoFile}
              videoUrl={transcodedUrl ?? videoUrl!}
              isVideo={videoFile?.type.startsWith("video/")}
            />
          )}
        </main>
      )}
    </div>
  );
}
