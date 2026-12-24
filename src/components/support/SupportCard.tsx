"use client";

import { useState } from "react";
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  List,
  Monitor,
  SlidersHorizontal,
  Target,
} from "lucide-react";

const GITHUB_ISSUES_URL = "https://github.com/flyatmidnight/pixelator/issues";
const GITHUB_FEATURE_URL = `${GITHUB_ISSUES_URL}/new?template=feature_request.md`;
const GITHUB_BUG_URL = `${GITHUB_ISSUES_URL}/new?template=bug_report.md`;

type SupportTab = "feature" | "bug";

function ChecklistRow({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-t border-[#2a2b31] py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#303138] bg-[#222329] text-[#c4c5cc]">
        {icon}
      </span>
      <span className="text-sm leading-snug text-[#c4c5cc]">{children}</span>
    </li>
  );
}

export function SupportCard({ siteName }: { siteName?: string }) {
  const [activeTab, setActiveTab] = useState<SupportTab>("feature");
  const isFeature = activeTab === "feature";

  return (
    <section className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-[#2c2d33] bg-[#1a1b1f] shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
      <div className="px-5 pb-3 pt-5 sm:px-8 sm:pt-6">
        <div className="mb-4 flex justify-center">
          <div
            role="tablist"
            aria-label="Support type"
            className="inline-flex gap-1 rounded-full border border-[#2a2b31] bg-[#131316] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isFeature}
              onClick={() => setActiveTab("feature")}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
                isFeature
                  ? "border-[#3a3b43] bg-[#2b2c33] text-white"
                  : "border-transparent bg-transparent text-[#a4a5ad] hover:text-white"
              }`}
            >
              <Lightbulb
                className={`h-4 w-4 shrink-0 ${
                  isFeature ? "text-yellow-300" : ""
                }`}
              />
              Feature
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isFeature}
              onClick={() => setActiveTab("bug")}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
                !isFeature
                  ? "border-[#3a3b43] bg-[#2b2c33] text-white"
                  : "border-transparent bg-transparent text-[#a4a5ad] hover:text-white"
              }`}
            >
              <span
                aria-hidden="true"
                className={isFeature ? "opacity-60 grayscale" : ""}
              >
                🐛
              </span>
              Bug
            </button>
          </div>
        </div>

        <div className="grid">
          <div
            aria-hidden={!isFeature}
            className={`col-start-1 row-start-1 ${
              isFeature ? "visible" : "pointer-events-none invisible"
            }`}
          >
            <p className="mx-auto mb-4 max-w-[440px] text-center text-sm leading-relaxed text-[#c4c5cc] [text-wrap:balance]">
              {`Have an idea to improve ${siteName}? Share your use case and what you'd like to see in ${siteName}.`}
            </p>
            <h2 className="mb-2 text-xs font-medium text-[#f4f4f6]">
              What to include
            </h2>
            <ul className="m-0 list-none p-0">
              <ChecklistRow icon={<Target className="h-4 w-4" />}>
                What you&apos;re trying to do or what&apos;s missing
              </ChecklistRow>
              <ChecklistRow icon={<SlidersHorizontal className="h-4 w-4" />}>
                How you&apos;d expect it to work
              </ChecklistRow>
              <ChecklistRow icon={<ImageIcon className="h-4 w-4" />}>
                Any examples or mockups (optional)
              </ChecklistRow>
            </ul>
          </div>

          <div
            aria-hidden={isFeature}
            className={`col-start-1 row-start-1 ${
              !isFeature ? "visible" : "pointer-events-none invisible"
            }`}
          >
            <p className="mx-auto mb-4 max-w-[440px] text-center text-sm leading-relaxed text-[#c4c5cc] [text-wrap:balance]">
              {`Found something broken in ${siteName}? Open a bug report with details about what happened and how to reproduce it.`}
            </p>
            <h2 className="mb-2 text-xs font-medium text-[#f4f4f6]">
              What to include
            </h2>
            <ul className="m-0 list-none p-0">
              <ChecklistRow icon={<Monitor className="h-4 w-4" />}>
                Browser &amp; version, OS / device
              </ChecklistRow>
              <ChecklistRow icon={<FileText className="h-4 w-4" />}>
                Media format &amp; approximate file size
              </ChecklistRow>
              <ChecklistRow icon={<List className="h-4 w-4" />}>
                Steps to reproduce (and any console error or screenshot)
              </ChecklistRow>
            </ul>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5 border-t border-[#2a2b31] bg-[#17181b] px-5 py-4">
        <a
          href={isFeature ? GITHUB_FEATURE_URL : GITHUB_BUG_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 min-w-[180px] items-center justify-center gap-2 rounded-lg border border-[#f0f0f2] bg-[#e8e8eb] text-sm font-medium text-[#141416] transition hover:brightness-110"
        >
          Continue
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <div className="flex items-center gap-1 text-xs text-[#8b8c94]">
          or{" "}
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center py-1 underline underline-offset-4 transition-colors hover:text-white"
          >
            browse existing issues
          </a>
        </div>
      </div>
    </section>
  );
}
