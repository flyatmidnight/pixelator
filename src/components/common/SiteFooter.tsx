import Link from "next/link";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export function SiteFooter() {
  return (
    <footer className="sm:h-13 sticky bottom-0 z-40 flex h-11 shrink-0 flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#0a0a0a]/85 px-5 text-xs text-gray-500 backdrop-blur-md sm:px-10">
      <span>
        {SITE_NAME} © {new Date().getFullYear()}
      </span>
      <div className="flex items-center gap-5">
        <Link href="/about" className="transition-colors hover:text-white">
          About
        </Link>
        <Link href="/support" className="transition-colors hover:text-white">
          Support
        </Link>
        <Link href="/privacy" className="transition-colors hover:text-white">
          Privacy policy
        </Link>
      </div>
    </footer>
  );
}
