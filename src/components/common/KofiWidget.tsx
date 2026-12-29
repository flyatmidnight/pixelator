"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

const KOFI_IFRAME_URL =
  "https://ko-fi.com/flyatmidnight/?hidefeed=true&widget=true&embed=true&preview=true";

function KofiCupIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 38 30"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* White outer sticker border */}
      <path
        d="M27.5 6.5H25.8C25.1 3.9 22.7 2 19.8 2H8.2C4.78 2 2 4.78 2 8.2V15.4C2 22.36 7.64 28 14.6 28H16.4C21.8 28 26.4 24.4 27.9 19.5H28.2C32.51 19.5 36 16.01 36 11.7V11.3C36 8.65 32.19 6.5 27.5 6.5Z"
        fill="#ffffff"
      />
      {/* Dark cup + handle outline */}
      <path
        d="M28.2 8.5H24.5V8.2C24.5 5.88 22.62 4 20.3 4H8.2C5.88 4 4 5.88 4 8.2V15.4C4 21.25 8.75 26 14.6 26H16.4C21.45 26 25.68 22.45 26.73 17.7H28.2C31.4 17.7 34 15.1 34 11.9V11.5C34 9.84 31.4 8.5 28.2 8.5Z"
        fill="#222222"
      />
      {/* White cup body */}
      <path
        d="M22 8.2V15.4C22 19.6 18.6 23 14.4 23H14.6C10.4 23 7 19.6 7 15.4V8.2C7 7.54 7.54 7 8.2 7H20.8C21.46 7 22 7.54 22 8.2Z"
        fill="#ffffff"
      />
      {/* White handle loop */}
      <path
        d="M24.8 10.6H28.1C30.14 10.6 31.8 11.54 31.8 12.7V13.3C31.8 14.46 30.14 15.4 28.1 15.4H24.8V10.6Z"
        fill="#ffffff"
      />
      {/* Dark D-shaped handle hole */}
      <path
        d="M25.6 11.9H27.6C28.59 11.9 29.4 12.35 29.4 12.9V13.1C29.4 13.65 28.59 14.1 27.6 14.1H25.6V11.9Z"
        fill="#222222"
      />
      {/* Plump orange-red heart */}
      <path
        d="M14.5 20.1C14.22 20.1 13.95 20 13.74 19.81C10.6 17.05 9 15.15 9 12.75C9 10.85 10.48 9.4 12.3 9.4C13.35 9.4 14.22 9.92 14.5 10.55C14.78 9.92 15.65 9.4 16.7 9.4C18.52 9.4 20 10.85 20 12.75C20 15.15 18.4 17.05 15.26 19.81C15.05 20 14.78 20.1 14.5 20.1Z"
        fill="#ff5e1a"
      />
    </svg>
  );
}

export function KofiWidget() {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !dialogRef.current?.contains(target) &&
        !buttonRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const scrollEl = document.getElementById("home-scroll-container");
    if (scrollEl) {
      scrollEl.style.overflowY = "hidden";
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      if (scrollEl) {
        scrollEl.style.removeProperty("overflow-y");
      }
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="pointer-events-none fixed bottom-14 right-3 z-50 flex flex-col items-end sm:right-8">
      {hasOpened && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-label="Support on Ko-fi"
          aria-hidden={!open}
          className={`mb-3 flex h-[min(640px,calc(100dvh-8.5rem))] w-[min(360px,calc(100vw-1.5rem))] origin-bottom-right flex-col overflow-hidden overscroll-contain rounded-2xl border border-white/15 bg-[#f9f9f9] shadow-2xl transition-all duration-200 ease-out ${
            open
              ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
              : "pointer-events-none invisible translate-y-2 scale-95 opacity-0"
          }`}
        >
          <div className="flex items-center justify-between border-b border-black/10 bg-white px-4 py-2.5 text-sm font-medium text-gray-800">
            <span className="flex items-center gap-2">
              <KofiCupIcon className="h-5 w-6" />
              Buy me a coffee
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Ko-fi widget"
              className="rounded-md p-1 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <iframe
            id="kofiframe"
            src={KOFI_IFRAME_URL}
            title="Support flyatmidnight on Ko-fi"
            className="w-full flex-1 overscroll-contain border-0 bg-[#f9f9f9]"
          />
          <div className="border-t border-black/10 bg-white px-4 py-2 text-center text-xs text-gray-500">
            Trouble viewing?{" "}
            <a
              href="https://ko-fi.com/V6L02DABS5"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#4a7ce0] underline underline-offset-2 hover:text-[#3c6ed4]"
            >
              Open on Ko-fi
            </a>
          </div>
        </div>
      )}

      <div className="pointer-events-auto relative flex h-9 w-9 items-center justify-center sm:h-10 sm:w-10">
        {!open && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 animate-ping rounded-full bg-[#6d9bf1]/70 [animation-duration:2.4s]"
          />
        )}

        <button
          ref={buttonRef}
          type="button"
          onClick={() => {
            setHasOpened(true);
            setOpen((prev) => !prev);
          }}
          aria-expanded={open}
          aria-label={
            open ? "Close Buy me a coffee widget" : "Buy me a coffee on Ko-fi"
          }
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#4a7ce0] p-0 leading-none text-white shadow-lg transition-colors hover:bg-[#3c6ed4] sm:h-10 sm:w-10"
        >
          {open ? (
            <X
              strokeWidth={2.25}
              className="block h-4 w-4 shrink-0 translate-y-[0.5px]"
            />
          ) : (
            <KofiCupIcon className="block h-[18px] w-[24px] shrink-0 translate-x-[1.5px] translate-y-[1px] sm:h-5 sm:w-[26px]" />
          )}
        </button>
      </div>
    </div>
  );
}
