import type { Metadata } from "next";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import { SupportCard } from "@/components/support/SupportCard";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const metadata: Metadata = {
  title: "Support",
  description: `Request features or report bugs for ${SITE_NAME} on GitHub.`,
};

export default function SupportPage() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-y-auto bg-[#0a0a0a] text-gray-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-5 py-8 sm:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Support
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">
            Have an idea to improve {SITE_NAME} or found an issue? Choose an
            option below to open a pre-filled template on GitHub.
          </p>
        </div>

        <SupportCard />
      </main>
      <SiteFooter />
    </div>
  );
}
