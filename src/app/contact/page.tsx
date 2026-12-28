import type { Metadata } from "next";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import { ContactCard } from "@/components/contact/ContactCard";
import { SITE_NAME } from "@/config/constants";

export const metadata: Metadata = {
  title: "Contact",
  description: `Request features or report bugs for ${SITE_NAME} on GitHub.`,
};

export default function ContactPage() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-y-auto bg-[#0a0a0a] text-[#c4c5cc] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center px-5 py-6 sm:justify-center sm:py-8">
        <div className="mb-5 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Contact
          </h1>
          <p className="mt-1.5 text-sm text-[#8b8c94]">
            Report a bug or request a feature to help us improve {SITE_NAME}.
          </p>
        </div>
        <ContactCard siteName={SITE_NAME} />
      </main>
      <SiteFooter />
    </div>
  );
}
