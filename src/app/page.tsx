"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowUp } from "lucide-react";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import MediaPicker from "@/components/MediaPicker";
import VideoEditor from "@/components/editor/VideoEditor";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useProjectStorage } from "@/hooks/useProjectStorage";
import { useEditorStore } from "@/store/editorStore";
import { sendVideoToEditor } from "@/utils/mediaTransfer";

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
  const [showScrollTop, setShowScrollTop] = useState(false);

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
        <div
          id="home-scroll-container"
          onScroll={(e) => setShowScrollTop(e.currentTarget.scrollTop > 300)}
          className="flex flex-1 flex-col overflow-y-auto bg-[#0a0a0a] text-gray-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <SiteHeader />

          <main className="flex flex-col">
            {/* Hero */}
            <section className="flex h-[70dvh] flex-col items-center px-5 pt-8 text-center sm:h-[105dvh] sm:px-8">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-medium text-sky-400">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                100% client-side · no uploads · no accounts
              </div>

              <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
                Pixelate. Crop. Export.{" "}
                <span className="text-sky-400">Privately.</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm italic text-gray-400 sm:text-base">
                {process.env.NEXT_PUBLIC_SITE_TAGLINE ??
                  "What happens in browser, stays in browser."}
              </p>

              <div className="mt-4 flex w-full max-w-7xl items-start justify-center gap-8">
                {isWideDesktop === true && (
                  <aside
                    aria-label="Advertisement"
                    className="max-h-[380px] w-52 shrink-0 overflow-hidden xl:w-64"
                  >
                    <AdUnit slot="4723155005" format="vertical" />
                  </aside>
                )}

                <div className="flex w-full max-w-2xl flex-col items-center">
                  <MediaPicker onSelect={onSelectMedia} />

                  <p className="mt-4 text-xs text-gray-500">
                    Files never leave your device — processing is entirely local
                  </p>
                  <p className="max-w-md text-center text-xs text-gray-500">
                    For the best Browser experience, use the latest version of{" "}
                    <Image
                      src="https://www.google.com/chrome/static/images/chrome-logo-m100.svg"
                      alt="Google Chrome"
                      width={4}
                      height={4}
                      unoptimized
                      className="mx-0.5 mb-0.5 inline-block h-3 w-3 align-text-bottom"
                    />
                    Google Chrome on desktop or mobile.
                  </p>

                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {["JPEG", "PNG", "WebP", "MP4", "WebM"].map((fmt) => (
                      <span
                        key={fmt}
                        className="rounded border border-white/10 bg-[#14161b] px-2.5 pt-1 font-mono text-[11px] text-gray-400"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>

                  {isWideDesktop === false && (
                    <div className="mt-6 h-[90px] w-full shrink-0 overflow-hidden text-center">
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
            </section>

            {/* How it works */}
            <section
              id="how-it-works"
              className="border-y border-white/10 bg-[#0f1116] px-5 py-14 sm:px-8"
            >
              <div className="mx-auto max-w-5xl">
                <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                  How it works
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Three steps, nothing uploaded.
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-400 sm:text-base">
                  Pixelator runs entirely in your browser using WebAssembly.
                  Your media is processed locally at every stage — loading,
                  editing, and export.
                </p>

                <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3">
                  {[
                    {
                      n: "01",
                      title: "Open your file",
                      desc: "Drop a JPEG, PNG, WebP, MP4, or WebM onto the picker above. No account needed — your file stays on your device.",
                    },
                    {
                      n: "02",
                      title: "Draw masks and crop",
                      desc: "Lock the crop region, then drag rectangles over faces, text, or plates. Choose pixelate, blur, or solid colour, and time masks on the timeline.",
                    },
                    {
                      n: "03",
                      title: "Export locally",
                      desc: "Hit Save. FFmpeg.wasm renders your output — crop, cuts, and timed masks baked in — and downloads it directly to your device.",
                    },
                  ].map((step) => (
                    <div key={step.n} className="bg-[#14161b] p-6">
                      <span className="font-mono text-xs font-semibold text-sky-400">
                        {step.n}
                      </span>
                      <h3 className="mt-2 text-base font-semibold text-white">
                        {step.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-gray-400">
                        {step.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Features */}
            <section id="features" className="px-5 py-14 sm:px-8">
              <div className="mx-auto max-w-5xl">
                <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                  Editor capabilities
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Everything you need to pixelate and capture frame.
                </h2>

                <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    {
                      title: "Pixel, Blur, and Color masks",
                      desc: "Draw rectangles directly on the canvas. Adjust block size for pixelate, radius for blur, or pick a solid fill colour.",
                    },
                    {
                      title: "Timed masks for video",
                      desc: "Each mask appears on the Mask Track. Drag its edges to control exactly when it shows and hides.",
                    },
                    {
                      title: "Flexible cropping",
                      desc: "Resize and reposition the crop box, then lock it. Switch between Original, 16:9, 9:16, 1:1, 4:5, or Custom aspect ratios.",
                    },
                    {
                      title: "Cut and trim segments",
                      desc: "Enable Cuts mode and drag over the Cut Track to mark segments to trim. Double-click a cut or collapse its edges together to remove it.",
                    },
                    {
                      title: "Frame snapshot & clipboard",
                      desc: "Download any video frame as a PNG or copy it straight to your clipboard with the active crop and masks applied.",
                    },
                    {
                      title: "50-step undo / redo",
                      desc: "Masks, cuts, markers, crop changes, and lock state are tracked so you can step backward through up to 50 edits.",
                    },
                  ].map((item) => (
                    <div key={item.title} className="bg-[#14161b] p-6">
                      <h3 className="text-sm font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-gray-400">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Privacy */}
            <section
              id="privacy"
              className="border-y border-sky-500/20 bg-sky-500/[0.04] px-5 py-14 sm:px-8"
            >
              <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-2 md:items-center">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                    Privacy architecture
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    Your files never reach a server.
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">
                    Pixelator uses your browser as the entire processing stack.
                    FFmpeg runs locally in a WebAssembly Worker, large files are
                    mounted via WORKERFS without copying into RAM, and
                    intermediate chunks are cached in IndexedDB with a 24-hour
                    TTL.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {[
                    { label: "Your file", status: "On-device ✓", ok: true },
                    {
                      label: "FFmpeg.wasm",
                      status: "Local worker ✓",
                      ok: true,
                    },
                    {
                      label: "IndexedDB cache",
                      status: "24 hr TTL ✓",
                      ok: true,
                    },
                    {
                      label: "Remote server upload",
                      status: "Never",
                      ok: false,
                    },
                    { label: "Account / sign-in", status: "Never", ok: false },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className={`flex items-center justify-between rounded-md border border-white/10 bg-[#14161b] px-4 py-3 text-sm ${
                        row.ok ? "" : "opacity-55"
                      }`}
                    >
                      <span
                        className={
                          row.ok ? "text-white" : "text-gray-400 line-through"
                        }
                      >
                        {row.label}
                      </span>
                      <span
                        className={
                          row.ok ? "text-emerald-400" : "text-pink-400"
                        }
                      >
                        {row.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* FAQ */}
            <section id="faq" className="px-5 py-14 sm:px-8">
              <div className="mx-auto max-w-3xl">
                <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                  Common questions
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  FAQ
                </h2>

                <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
                  {[
                    {
                      q: "Does Pixelator upload my files anywhere?",
                      a: "No. Pixelator is entirely client-side. Your files are read by your browser, processed locally with FFmpeg.wasm, and downloaded back to your device.",
                    },
                    {
                      q: "What happens when Pixelator prompts me to Optimize a video?",
                      a: "Some videos — especially screen recordings — have sparse keyframes that stall browser seeking. Pixelator offers to re-encode a browser-friendly proxy locally via FFmpeg.wasm.",
                    },
                    {
                      q: "Can I undo changes if I make a mistake?",
                      a: "Yes. Pixelator tracks up to 50 steps of undo/redo history covering masks, cuts, markers, crop adjustments, aspect ratio changes, and crop lock state.",
                    },
                    {
                      q: "Why is my exported video larger than the original file?",
                      a: "To save your edits quickly, Pixelator rebuilds the video so it plays smoothly everywhere. If your original file was heavily compressed or skipped frames (like a screen recording), filling in those missing frames ensures smooth playback, and it also causes the exported file to be larger.",
                    },
                    {
                      q: "Is Pixelator free? Are there watermarks?",
                      a: "Yes, Pixelator is free to use and exports clean files with no watermarks or branding added.",
                    },
                  ].map((item) => (
                    <details key={item.q} className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-white sm:text-base">
                        {item.q}
                        <span className="ml-4 text-lg font-light text-sky-400 transition-transform group-open:rotate-45">
                          +
                        </span>
                      </summary>
                      <p className="mt-2 text-sm leading-relaxed text-gray-400">
                        {item.a}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            </section>
          </main>

          <SiteFooter />
          {showScrollTop && (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById("home-scroll-container")
                  ?.scrollTo({ top: 0, behavior: "smooth" })
              }
              aria-label="Scroll to top"
              className="fixed bottom-14 right-2 z-40 flex size-8 items-center justify-center rounded-full border border-white/15 bg-[#14161b]/90 text-gray-300 shadow-lg backdrop-blur-md transition-colors hover:text-white sm:right-8 sm:size-10"
            >
              <ArrowUp className="size-3 sm:size-4" />
            </button>
          )}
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
