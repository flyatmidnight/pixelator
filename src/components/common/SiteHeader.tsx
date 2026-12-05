"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#privacy", label: "Privacy" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <nav className="sticky top-0 z-40 shrink-0 border-b border-white/10 bg-[#0a0a0a]/85 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between px-5 sm:px-10">
        <Link
          href="/"
          onClick={(e) => {
            if (pathname === "/") {
              e.preventDefault();
              document
                .getElementById("home-scroll-container")
                ?.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          className="flex items-center text-base font-semibold tracking-tight text-white"
        >
          <Image
            src="/icon.svg"
            alt={`${SITE_NAME} Icon`}
            width={26}
            height={26}
            className="h-6 w-6"
            priority
            unoptimized
          />
          <span className="mt-0.5">{SITE_NAME}</span>
        </Link>

        <ul className="hidden items-center gap-7 text-sm text-gray-400 sm:flex">
          {NAV_LINKS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="transition-colors hover:text-white"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-white/10 hover:text-white sm:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <ul className="flex flex-col border-t border-white/10 bg-[#0a0a0a] px-5 py-3 sm:hidden">
          {NAV_LINKS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className="block py-2 text-sm text-gray-300 transition-colors hover:text-white"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
