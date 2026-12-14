import type { Metadata } from "next";
import Image from "next/image";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import { AdUnit } from "@/components/common/AdUnit";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const metadata: Metadata = {
  title: "About",
  description: `Learn how ${SITE_NAME} edits videos and images privately in your browser without uploading files to any server.`,
};

export default function AboutPage() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-y-auto bg-[#0a0a0a] text-gray-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6854605448027178"
        crossOrigin="anonymous"
      />
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-5 py-8 sm:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            About {SITE_NAME}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">
            {SITE_NAME} is a free, browser-based video and image editor built
            for speed and privacy. Unlike traditional online editors that upload
            your media to remote servers, {SITE_NAME} processes every frame
            locally on your device using WebAssembly (FFmpeg.wasm) and HTML5
            Canvas.
          </p>
        </div>

        <div className="flex items-start gap-1 rounded-xl border border-white/10 bg-[#14161b] p-4 text-sm text-gray-300">
          <Image
            src="https://www.google.com/chrome/static/images/chrome-logo-m100.svg"
            alt="Google Chrome"
            width={4}
            height={4}
            unoptimized
            className="mt-1 h-3 w-3 shrink-0"
          />
          <span className="leading-relaxed">
            <p className="font-semibold text-white">Recommended:</p> {SITE_NAME}{" "}
            is built and tested with the latest Google Chrome Browser for
            desktop and mobile for the best editing and export experience.
          </span>
        </div>

        <section className="space-y-3 rounded-xl border border-white/10 bg-[#14161b] p-6">
          <h2 className="text-base font-semibold text-white">How It Works</h2>
          <ol className="list-inside list-decimal space-y-2 text-sm leading-relaxed text-gray-400">
            <li>
              <strong className="text-gray-200">Select a file:</strong> Drop or
              choose any supported video (MP4, WebM, MOV) or image (JPEG, PNG,
              WebP) directly from your computer or phone.
            </li>
            <li>
              <strong className="text-gray-200">Crop &amp; Frame:</strong> Pick
              an aspect ratio (16:9, 9:16, 1:1, 4:3, or custom), adjust the crop
              box, and lock framing before drawing masks.
            </li>
            <li>
              <strong className="text-gray-200">
                Add Pixelation, Blur, or Color Masks:
              </strong>{" "}
              Draw boxes over faces, license plates, or sensitive text. Adjust
              pixelation intensity, blur radius, solid color, corner roundness,
              and exact start/end times on the timeline.
            </li>
            <li>
              <strong className="text-gray-200">Cut &amp; Save:</strong> Trim
              unwanted video segments, capture or copy a snapshot of any frame,
              or save the final edited file directly to your device.
            </li>
          </ol>
        </section>

        <AdUnit slot="3677762106" format="auto" />
      </main>
      <SiteFooter />
    </div>
  );
}
