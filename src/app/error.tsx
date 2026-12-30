"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";
import { GITHUB_BUG_URL } from "@/config/constants";

export default function ErrorPage({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const details = [
    error.message || "Unknown client-side error",
    error.digest ? `Digest: ${error.digest}` : "",
    typeof window !== "undefined" ? `URL: ${window.location.href}` : "",
    typeof navigator !== "undefined" ? `UA: ${navigator.userAgent}` : "",
    error.stack ? `\n${error.stack}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(details);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = details;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0a0a0a] text-gray-100">
      <SiteHeader />

      <main className="flex flex-1 flex-col items-center overflow-y-auto px-5 py-6 [scrollbar-width:none] sm:px-8 sm:py-6 [&::-webkit-scrollbar]:hidden">
        <div className="my-auto w-full max-w-4xl">
          <div className="mb-5 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
            {/* Dark-theme illustration: artist inspecting an easel with a question mark */}
            <svg
              aria-hidden="true"
              viewBox="0 0 420 190"
              fill="none"
              className="h-24 w-auto shrink-0 sm:h-28"
            >
              {/* Soft sky backdrop blob */}
              <path
                d="M55 162C42 110 75 55 140 50C185 46 210 18 268 24C325 30 355 72 350 162H55Z"
                fill="#38bdf8"
                opacity="0.08"
              />
              {/* Distant mountain silhouette */}
              <path
                d="M270 158L318 82L368 158H270Z"
                fill="#1e293b"
                opacity="0.7"
              />
              {/* Subtle castle */}
              <g opacity="0.65">
                <rect x="92" y="96" width="52" height="58" fill="#1e293b" />
                <rect x="142" y="64" width="32" height="90" fill="#263449" />
                <polygon points="142,64 158,34 174,64" fill="#334155" />
                <rect x="174" y="114" width="28" height="40" fill="#1e293b" />
                {/* Battlements */}
                <path
                  d="M90 96v-6h8v6h8v-6h8v6h8v-6h8v6h6v6H90z"
                  fill="#334155"
                />
                <path
                  d="M140 64v-6h6v6h6v-6h6v6h6v-6h6v6h6v6h-36z"
                  fill="#475569"
                />
                {/* Windows */}
                <rect
                  x="104"
                  y="112"
                  width="4"
                  height="9"
                  rx="2"
                  fill="#0f172a"
                />
                <rect
                  x="118"
                  y="112"
                  width="4"
                  height="9"
                  rx="2"
                  fill="#0f172a"
                />
                <rect
                  x="132"
                  y="112"
                  width="4"
                  height="9"
                  rx="2"
                  fill="#0f172a"
                />
                <rect
                  x="155"
                  y="78"
                  width="6"
                  height="12"
                  rx="3"
                  fill="#0f172a"
                />
                <rect
                  x="155"
                  y="102"
                  width="6"
                  height="12"
                  rx="3"
                  fill="#0f172a"
                />
              </g>
              {/* Rolling hills */}
              <path
                d="M52 162C90 128 160 128 215 162H52Z"
                fill="#14532d"
                opacity="0.45"
              />
              <path
                d="M242 162C278 134 328 134 362 162H242Z"
                fill="#166534"
                opacity="0.4"
              />
              {/* Ground line */}
              <line
                x1="40"
                y1="162"
                x2="380"
                y2="162"
                stroke="#334155"
                strokeWidth="1.5"
              />
              {/* Easel */}
              <g>
                <line
                  x1="212"
                  y1="90"
                  x2="196"
                  y2="162"
                  stroke="#d97706"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <line
                  x1="226"
                  y1="90"
                  x2="236"
                  y2="162"
                  stroke="#b45309"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <line
                  x1="219"
                  y1="90"
                  x2="216"
                  y2="162"
                  stroke="#92400e"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Canvas */}
                <path
                  d="M196 76L238 72L248 128L206 132Z"
                  fill="#14161b"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                {/* Question mark on canvas */}
                <text
                  x="221"
                  y="112"
                  textAnchor="middle"
                  fill="#38bdf8"
                  fontSize="30"
                  fontWeight="700"
                  fontFamily="system-ui, sans-serif"
                  transform="rotate(-5 221 105)"
                >
                  ?
                </text>
              </g>
              {/* Minimal figure thinking */}
              <g>
                {/* Legs */}
                <path
                  d="M270 118L266 162H275L278 128L282 162H291L287 118Z"
                  fill="#1e3a5f"
                />
                {/* Torso */}
                <path
                  d="M266 78C266 72 271 69 278 69C286 69 292 73 292 81L290 120H267L266 78Z"
                  fill="#4a7ce0"
                />
                {/* Thinking arm */}
                <path
                  d="M268 82L258 95L268 88"
                  stroke="#60a5fa"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Head */}
                <circle cx="277" cy="56" r="8" fill="#fdba74" />
                {/* Beret */}
                <path
                  d="M268 52C269 44 286 42 290 50C284 53 272 53 268 52Z"
                  fill="#ef4444"
                />
              </g>
            </svg>

            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Something went wrong
              </h1>
              <p className="mt-1.5 text-sm text-gray-400">
                We keep track of these errors, but feel free to contact us if
                refreshing doesn&apos;t fix things.
              </p>
            </div>
          </div>

          {/* Error details box */}
          <div className="rounded-xl border border-white/10 bg-[#14161b] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-red-400/90">
                Unhandled Exception
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-gray-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <h2 className="mt-2 text-base font-semibold text-white sm:text-lg">
              A client-side exception has occurred
            </h2>
            <pre className="mt-2 h-24 max-h-[40dvh] min-h-24 select-all resize-y overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/5 bg-[#0a0a0a] p-2.5 font-mono text-xs leading-relaxed text-gray-300 sm:h-32 sm:min-h-32">
              {details}
            </pre>
          </div>

          {/* Action buttons */}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a
              href={GITHUB_BUG_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-red-400/70 bg-transparent px-5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-400/10 hover:text-red-300"
            >
              Report Issue
            </a>
            <Link
              href="/"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-sky-400/70 bg-transparent px-5 text-sm font-semibold text-sky-400 transition-colors hover:bg-sky-400/10 hover:text-sky-300"
            >
              Go Home
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
