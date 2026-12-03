import type { Metadata } from "next";
import Link from "next/link";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const metadata: Metadata = {
  title: "About & FAQ",
  description: `Learn how ${SITE_NAME} edits videos and images privately in your browser without uploading files to any server.`,
};

export default function AboutPage() {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-[#0a0a0a] p-4 text-gray-200">
      <main className="mx-auto max-w-2xl space-y-8">
        <div>
          <Link
            href="/"
            className="text-xs text-sky-400 transition-colors hover:text-sky-300"
          >
            ← Back to {SITE_NAME}
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-white">
            About {SITE_NAME}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            {SITE_NAME} is a free, browser-based video and image editor built
            for speed and privacy. Unlike traditional online editors that upload
            your media to remote servers, {SITE_NAME} processes every frame
            locally on your device using WebAssembly (FFmpeg.wasm) and HTML5
            Canvas.
          </p>
        </div>

        <section className="space-y-3">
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

        <section className="space-y-4">
          <h2 className="text-base font-semibold text-white">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4 text-sm leading-relaxed">
            <div>
              <h3 className="font-medium text-gray-200">
                Are my videos or images uploaded anywhere?
              </h3>
              <p className="mt-1 text-gray-400">
                No. All decoding, masking, cropping, cutting, and encoding run
                100% locally inside your browser. Your files never leave your
                device.
              </p>
            </div>
            <div>
              <h3 className="font-medium text-gray-200">
                Does it work on mobile phones?
              </h3>
              <p className="mt-1 text-gray-400">
                Yes. {SITE_NAME} is designed for both desktop and mobile
                browsers, with touch-friendly timeline scrubbing, marker
                gestures, and responsive controls.
              </p>
            </div>
            <div>
              <h3 className="font-medium text-gray-200">
                Why does it sometimes optimize a video stream?
              </h3>
              <p className="mt-1 text-gray-400">
                Some screen recordings or compressed videos have sparse
                keyframes or unsupported codecs. {SITE_NAME} can automatically
                re-index keyframes locally so scrubbing and cuts respond
                instantly.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
