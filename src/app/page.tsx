"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck, EyeOff, Crop, Scissors } from "lucide-react";
import MediaPicker from "@/components/MediaPicker";
import VideoEditor from "@/components/editor/VideoEditor";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useProjectStorage } from "@/hooks/useProjectStorage";
import { useEditorStore } from "@/store/editorStore";
import { sendVideoToEditor } from "@/utils/mediaTransfer";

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

function AdUnit({
  slot,
  format = "auto",
}: {
  slot: string;
  format?: "auto" | "horizontal" | "vertical";
}) {
  const insRef = useRef<HTMLModElement>(null);
  const [isFilled, setIsFilled] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  useEffect(() => {
    if (isLocalhost) return;
    const el = insRef.current;
    if (!el) return;

    const observer = new MutationObserver(() => {
      const status = el.dataset.adStatus;
      if (status === "filled") {
        setIsFilled(true);
      } else if (status === "unfilled") {
        setIsCollapsed(true);
      }
    });
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["data-ad-status"],
    });

    const fallbackTimer = setTimeout(() => {
      if (el.dataset.adStatus !== "filled") {
        setIsCollapsed(true);
      }
    }, 3000);

    const raf = requestAnimationFrame(() => {
      if (el.offsetWidth === 0 || el.dataset.adStatus) return;
      try {
        const win = window as unknown as { adsbygoogle?: unknown[] };
        (win.adsbygoogle = win.adsbygoogle || []).push({});
      } catch {
        setIsCollapsed(true);
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fallbackTimer);
      observer.disconnect();
    };
  }, [isLocalhost]);

  if (isLocalhost) {
    return (
      <div
        className="w-full bg-[#0a0a0a]"
        style={{ height: format === "horizontal" ? "90px" : "300px" }}
      />
    );
  }

  if (isCollapsed) return null;

  return (
    <ins
      ref={insRef}
      className={`adsbygoogle transition-opacity duration-200 ${isFilled ? "opacity-100" : "opacity-0"}`}
      style={
        format === "horizontal"
          ? {
              display: "block",
              width: "100%",
              height: "90px",
              background: "transparent",
            }
          : {
              display: "block",
              width: "100%",
              height: "300px",
              background: "transparent",
            }
      }
      data-ad-format="autorelaxed"
      data-ad-client="ca-pub-6854605448027178"
      data-ad-slot={slot}
    />
  );
}

export default function Home() {
  const { mediaFile, mediaUrl, globalLoadingState, globalLoadingProgress } =
    useEditorStore(
      "mediaFile",
      "mediaUrl",
      "globalLoadingState",
      "globalLoadingProgress",
    );

  const { handleMediaSelect } = useProjectStorage();
  const [isWideDesktop, setIsWideDesktop] = useState<boolean | null>(null);

  const onSelectMedia = async (file: File) => {
    if (file.type?.startsWith("video/")) {
      try {
        await sendVideoToEditor(file);
        window.location.assign("/editor");
      } catch (err) {
        alert("Please enable browser storage to edit videos.");
        throw err;
      }
      return;
    }
    handleMediaSelect(file);
  };

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const update = () => setIsWideDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6854605448027178"
        crossOrigin="anonymous"
      />
      <LoadingOverlay
        message={globalLoadingState}
        progress={globalLoadingProgress}
      />

      {!mediaUrl ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <main className="flex flex-1 flex-col items-center justify-start overflow-y-auto p-4 pt-6 [scrollbar-width:none] sm:pt-12 [&::-webkit-scrollbar]:hidden">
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
            <div className="flex w-full max-w-7xl items-start justify-center gap-8">
              {isWideDesktop === true && (
                <aside
                  aria-label="Advertisement"
                  className="max-h-[380px] w-52 shrink-0 overflow-hidden xl:w-64"
                >
                  <AdUnit slot="4723155005" format="vertical" />
                </aside>
              )}

              <div className="flex w-full max-w-2xl flex-col items-center gap-6 sm:gap-8">
                <div className="w-full">
                  <MediaPicker onSelect={onSelectMedia} />
                </div>

                <section
                  aria-label="Key features"
                  className="grid w-full grid-cols-2 gap-x-6 gap-y-4 sm:gap-x-10 sm:gap-y-5"
                >
                  {FEATURES.map(({ icon: Icon, title, desc }) => (
                    <div
                      key={title}
                      className="flex items-center gap-2.5 sm:items-start"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-sky-400" />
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

                {isWideDesktop === false && (
                  <div className="h-[90px] w-full shrink-0 overflow-hidden text-center">
                    <AdUnit slot="4723155005" format="horizontal" />
                  </div>
                )}
              </div>

              {isWideDesktop === true && (
                <aside
                  aria-label="Advertisement"
                  className="max-h-[380px] w-52 shrink-0 overflow-hidden xl:w-64"
                >
                  <AdUnit slot="4986878886" format="vertical" />
                </aside>
              )}
            </div>

            <footer className="mt-auto flex items-center justify-center gap-3 pb-4 pt-6 text-xs text-gray-500">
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
        </div>
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          <VideoEditor
            mediaFile={mediaFile}
            mediaUrl={mediaUrl!}
            isVideo={false}
          />
        </main>
      )}
    </div>
  );
}
