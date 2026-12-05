"use client";

import { useEffect, useRef, useState } from "react";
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
  const navRef = useRef<HTMLElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <nav
      ref={navRef}
      className="sticky top-0 z-40 shrink-0 border-b border-white/10 bg-[#0a0a0a]/85 backdrop-blur-md"
    >
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="sm:h-13 flex h-11 items-center justify-between px-4 sm:px-10"
      >
        <Link
          href="/"
          onClick={(e) => {
            setOpen(false);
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
          <span className="mt-0.5 text-sky-400">{SITE_NAME}</span>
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
          className="flex size-6 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-white/10 hover:text-white sm:hidden"
        >
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </div>

      {open && (
        <ul className="absolute left-0 right-0 top-full flex flex-col border-b border-white/10 bg-[#0a0a0a]/95 px-5 py-1.5 backdrop-blur-md sm:hidden">
          {NAV_LINKS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className="block py-2 text-xs text-gray-300 transition-colors hover:text-white"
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
