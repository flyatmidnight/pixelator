import type { Metadata } from "next";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import { AdUnit } from "@/components/common/AdUnit";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy policy for ${SITE_NAME}. Learn how your media stays on your device with zero server uploads.`,
};

export default function PrivacyPage() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-y-auto bg-[#0a0a0a] text-gray-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6854605448027178"
        crossOrigin="anonymous"
      />
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 py-8 sm:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">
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

        <AdUnit slot="4979060476" format="auto" />
      </main>
      <SiteFooter />
    </div>
  );
}
