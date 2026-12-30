import Link from "next/link";
import { SiteHeader } from "@/components/common/SiteHeader";
import { SiteFooter } from "@/components/common/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden bg-[#0a0a0a] text-gray-100">
      <SiteHeader />

      <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-5 pb-32 pt-10 text-center sm:pb-44">
        {/* Subtle floating stars / plus marks */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 500"
          fill="none"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
        >
          <circle cx="140" cy="90" r="2" fill="#38bdf8" opacity="0.6" />
          <circle cx="310" cy="180" r="1.5" fill="#7dd3fc" opacity="0.4" />
          <circle cx="480" cy="60" r="1.5" fill="#38bdf8" opacity="0.5" />
          <circle cx="760" cy="95" r="2" fill="#7dd3fc" opacity="0.4" />
          <circle cx="960" cy="150" r="1.5" fill="#38bdf8" opacity="0.5" />
          <circle cx="1090" cy="70" r="2" fill="#38bdf8" opacity="0.45" />
          <path
            d="M220 120h8M224 116v8"
            stroke="#38bdf8"
            strokeWidth="1.5"
            opacity="0.4"
          />
          <path
            d="M900 110h8M904 106v8"
            stroke="#7dd3fc"
            strokeWidth="1.5"
            opacity="0.4"
          />
          <path
            d="M1020 220h6M1023 217v6"
            stroke="#38bdf8"
            strokeWidth="1.5"
            opacity="0.35"
          />
        </svg>

        {/* Main centered copy */}
        <div className="relative z-10 flex flex-col items-center">
          <p className="text-7xl font-bold leading-none tracking-tight text-sky-400 sm:text-8xl">
            404
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Page not found
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-gray-400 sm:text-base">
            We can&apos;t seem to find the page you&apos;re looking for. Try
            going back home or visit{" "}
            <Link
              href="/contact"
              className="font-medium text-sky-400 underline-offset-4 transition-colors hover:text-sky-300 hover:underline"
            >
              Contact
            </Link>{" "}
            for more information.
          </p>
          <Link
            href="/"
            className="mt-7 inline-flex h-10 items-center justify-center rounded-lg border border-sky-400/70 bg-transparent px-6 text-sm font-semibold text-sky-400 transition-colors hover:bg-sky-400/10 hover:text-sky-300"
          >
            Return to home
          </Link>
        </div>

        {/* Bottom horizon mountains & telescope illustration */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 220"
          preserveAspectRatio="xMidYMax slice"
          fill="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full sm:h-44"
        >
          {/* Curved horizon */}
          <path
            d="M0 190 Q720 110 1440 190 L1440 220 L0 220 Z"
            fill="#0ea5e9"
            opacity="0.12"
          />

          {/* Left geometric peaks */}
          <polygon
            points="-20,220 45,65 110,220"
            fill="#38bdf8"
            opacity="0.28"
          />
          <polygon
            points="75,220 130,115 185,220"
            fill="#7dd3fc"
            opacity="0.18"
          />
          <polygon
            points="225,220 250,155 275,220"
            fill="#38bdf8"
            opacity="0.16"
          />

          {/* Right geometric peaks */}
          <polygon
            points="1160,220 1190,155 1220,220"
            fill="#7dd3fc"
            opacity="0.14"
          />
          <polygon
            points="1220,220 1270,110 1320,220"
            fill="#38bdf8"
            opacity="0.2"
          />
          <polygon
            points="1285,220 1365,30 1455,220"
            fill="#38bdf8"
            opacity="0.32"
          />

          {/* Minimal telescope on tripod */}
          <g
            transform="translate(720, 148)"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Tripod legs */}
            <line x1="0" y1="14" x2="-24" y2="58" opacity="0.85" />
            <line x1="0" y1="14" x2="24" y2="58" opacity="0.85" />
            <line x1="0" y1="14" x2="0" y2="58" opacity="0.65" />
            {/* Telescope body */}
            <g transform="rotate(-32)">
              <rect
                x="-26"
                y="-8"
                width="52"
                height="14"
                rx="3"
                fill="#0a0a0a"
                stroke="#38bdf8"
                strokeWidth="2.5"
              />
              <rect
                x="24"
                y="-10"
                width="10"
                height="18"
                rx="2"
                fill="#0ea5e9"
                fillOpacity="0.25"
                stroke="#38bdf8"
                strokeWidth="2.5"
              />
              <line x1="-26" y1="-1" x2="-34" y2="-1" />
            </g>
            <circle
              cx="0"
              cy="14"
              r="3.5"
              fill="#0a0a0a"
              stroke="#7dd3fc"
              strokeWidth="2"
            />
          </g>
        </svg>
      </main>

      <SiteFooter />
    </div>
  );
}
