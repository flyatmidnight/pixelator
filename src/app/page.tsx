"use client";

import Image from "next/image";
import Link from "next/link";
import { ShieldCheck, EyeOff, Crop, Scissors } from "lucide-react";
import MediaPicker from "@/components/MediaPicker";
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
    desc: "Hide faces or text with timed pixelation, blur, or color boxes.",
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

export default function Home() {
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

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      <LoadingOverlay
        message={globalLoadingState}
        progress={globalLoadingProgress}
      />

      {!mediaUrl ? (
        <main className="flex flex-1 flex-col items-center justify-start overflow-y-auto p-4 pt-8 [scrollbar-width:none] sm:pt-12 [&::-webkit-scrollbar]:hidden">
          <div className="mb-6 flex max-w-2xl flex-col items-center text-center sm:mb-5">
            <div className="mb-2 flex flex-row items-center justify-center gap-2 pr-8 sm:pr-8">
              <Image
                src="/icon.svg"
                alt={`${process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator"} Icon`}
                width={64}
                height={64}
                className="h-11 w-11 sm:h-14 sm:w-14 lg:h-16 lg:w-16"
                priority
                unoptimized
              />
              <h1 className="text-4xl font-extrabold leading-none tracking-tight text-sky-500 sm:text-5xl lg:text-6xl">
                {process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator"}
              </h1>
            </div>
            <p className="text-base text-gray-400 sm:text-lg">
              {process.env.NEXT_PUBLIC_SITE_TAGLINE ??
                "What happens in browser, stays in browser."}
            </p>
            <p className="mt-3 font-mono text-xs text-gray-500 sm:text-sm">
              Crop / Cut / Pixelate
            </p>
          </div>
          <div className="flex w-full max-w-2xl flex-col items-center gap-6 sm:gap-8">
            <div className="w-full">
              <MediaPicker onSelect={handleMediaSelect} />
            </div>

            <section
              aria-label="Key features"
              className="grid w-full grid-cols-2 gap-x-6 gap-y-4 sm:gap-x-10 sm:gap-y-5"
            >
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-2.5">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <div>
                    <h2 className="text-xs font-medium text-gray-200">
                      {title}
                    </h2>
                    <p className="mt-0.5 hidden text-xs leading-relaxed text-gray-500 sm:block">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </section>
          </div>

          <footer className="mt-auto flex items-center gap-3 pb-2 pt-6 text-xs text-gray-500">
            <Link
              href="/about"
              className="transition-colors hover:text-gray-300"
            >
              About
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href="/privacy"
              className="transition-colors hover:text-gray-300"
            >
              Privacy
            </Link>
          </footer>
        </main>
      ) : (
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
                : mediaUrl!
            }
            isVideo={Boolean(mediaFile?.type?.startsWith("video/"))}
          />
        </main>
      )}
    </div>
  );
}
