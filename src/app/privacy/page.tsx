import type { Metadata } from "next";
import Link from "next/link";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy policy for ${SITE_NAME}. Learn how your media stays on your device with zero server uploads.`,
};

export default function PrivacyPage() {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-[#0a0a0a] p-4 text-gray-200">
      <main className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link
            href="/"
            className="text-xs text-sky-400 transition-colors hover:text-sky-300"
          >
            ← Back to {SITE_NAME}
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-white">Privacy Policy</h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            {SITE_NAME} is built around a strict privacy-first principle: your
            videos and images belong to you and never leave your device.
          </p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-gray-400">
          <h2 className="text-base font-semibold text-white">
            1. Zero Server Uploads
          </h2>
          <p>
            All media editing—including pixelation masks, blur masks, solid
            color masks, cropping, cutting, and snapshot saving—is executed
            locally in your browser using WebAssembly and HTML5 Canvas. We do
            not upload, store, or have access to any files you open in{" "}
            {SITE_NAME}.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-gray-400">
          <h2 className="text-base font-semibold text-white">
            2. Local Browser Storage
          </h2>
          <p>
            {SITE_NAME} may use your browser&apos;s local storage and IndexedDB
            solely to cache FFmpeg WebAssembly binaries for faster loading and
            to preserve your in-progress edits locally if you refresh the page.
            This data stays on your device and can be cleared anytime through
            your browser settings.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-gray-400">
          <h2 className="text-base font-semibold text-white">
            3. Analytics &amp; Advertising
          </h2>
          <p>
            To keep {SITE_NAME} free, we may display third-party advertisements
            (such as Google AdSense). Third-party vendors may use cookies or
            similar technologies to serve ads based on your prior visits to this
            or other websites. You can manage or opt out of personalized
            advertising through your browser or Google&apos;s Ad Settings.
          </p>
        </section>
      </main>
    </div>
  );
}
