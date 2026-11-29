"use client";

import Image from "next/image";
import { ShieldCheck, EyeOff, Crop, Scissors } from "lucide-react";
import VideoUploader from "@/components/VideoUploader";
import VideoEditor from "@/components/editor/VideoEditor";
import VideoTranscoder from "@/components/VideoTranscoder";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useProjectStorage } from "@/hooks/useProjectStorage";
import { useEditorStore } from "@/store/editorStore";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Zero Uploads",
    desc: "Runs locally in your browser. Files never leave your device.",
  },
  {
    icon: EyeOff,
    title: "Pixel & Color Masks",
    desc: "Hide faces or text with timed pixelation or color boxes.",
  },
  {
    icon: Crop,
    title: "Crop & Aspect Ratio",
    desc: "Reframe videos and images to 16:9, 9:16, 1:1, or custom.",
  },
  {
    icon: Scissors,
    title: "Cut & Snapshot",
    desc: "Trim unwanted video clips or save any frame as an image.",
  },
];

const FEATURE_GROUPS = [
  {
    label: "Core privacy and masking features",
    items: FEATURES.slice(0, 2),
    sectionClass: "order-2 lg:order-1",
    itemClass: "lg:flex-row-reverse lg:text-right",
  },
  {
    label: "Editing and export features",
    items: FEATURES.slice(2),
    sectionClass: "order-3",
    itemClass: "",
  },
];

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

  const { handleVideoUpload } = useProjectStorage();

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      <LoadingOverlay
        message={globalLoadingState}
        progress={globalLoadingProgress}
      />

      {!videoUrl ? (
        <main className="flex flex-1 flex-col items-center justify-start overflow-y-auto p-4 pt-10 [scrollbar-width:none] sm:pt-20 [&::-webkit-scrollbar]:hidden">
          <div className="mb-6 flex max-w-2xl flex-col items-center text-center sm:mb-12">
            <div className="mb-6 flex flex-row items-center justify-center gap-2 pr-3 sm:pr-8">
              <Image
                src="/icon.svg"
                alt="Pixelator Icon"
                width={64}
                height={64}
                className="h-11 w-11 sm:h-14 sm:w-14 lg:h-16 lg:w-16"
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
          <div className="flex w-full max-w-6xl flex-col items-center gap-3 sm:gap-5 lg:flex-row lg:items-center lg:justify-center lg:gap-10">
            <div className="order-1 mb-5 w-full max-w-2xl sm:mb-3 lg:order-2 lg:mb-0 lg:flex-1">
              <VideoUploader onUpload={handleVideoUpload} />
            </div>

            {FEATURE_GROUPS.map(({ label, items, sectionClass, itemClass }) => (
              <section
                key={label}
                aria-label={label}
                className={`${sectionClass} mx-auto grid w-full max-w-[290px] grid-cols-2 gap-3 sm:max-w-2xl sm:gap-5 lg:mx-0 lg:w-56 lg:grid-cols-1 lg:gap-8`}
              >
                {items.map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className={`flex items-start gap-2 sm:gap-3 ${itemClass}`}
                  >
                    <Icon className="mt-px h-3.5 w-3.5 shrink-0 text-sky-400 sm:mt-0 sm:h-4 sm:w-4" />
                    <div>
                      <h2 className="text-[11px] font-medium text-gray-200 sm:text-xs">
                        {title}
                      </h2>
                      <p className="mt-0.5 hidden text-xs leading-relaxed text-gray-500 sm:block">
                        {desc}
                      </p>
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </main>
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          {videoFile && videoFile.type?.startsWith("video/") && (
            <VideoTranscoder
              file={videoFile}
              onReady={(url) => set({ transcodedUrl: url })}
            />
          )}

          <VideoEditor
            videoFile={videoFile}
            videoUrl={
              videoFile?.type?.startsWith("video/") && transcodedUrl
                ? transcodedUrl
                : videoUrl!
            }
            isVideo={Boolean(videoFile?.type?.startsWith("video/"))}
          />
        </main>
      )}
    </div>
  );
}
