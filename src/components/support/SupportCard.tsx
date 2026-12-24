"use client";

import { useState } from "react";
import { ExternalLink, Lightbulb } from "lucide-react";

const GITHUB_ISSUES_URL = "https://github.com/flyatmidnight/pixelator/issues";
const GITHUB_FEATURE_URL = `${GITHUB_ISSUES_URL}/new?template=feature_request.md`;
const GITHUB_BUG_URL = `${GITHUB_ISSUES_URL}/new?template=bug_report.md`;

type SupportTab = "feature" | "bug";

export function SupportCard() {
  const [activeTab, setActiveTab] = useState<SupportTab>("feature");
  const isFeature = activeTab === "feature";

  return (
    <div className="rounded-2xl border border-white/10 bg-[#14161b] p-6 sm:p-8">
      <div
        role="tablist"
        aria-label="Support type"
        className="inline-flex rounded-lg border border-white/10 bg-[#0a0a0a] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isFeature}
          onClick={() => setActiveTab("feature")}
          className={`flex items-center gap-x-0.5 gap-y-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
            isFeature
              ? "bg-white/10 text-white"
              : "text-gray-400 hover:text-gray-200"
          }`}
        >
          <Lightbulb
            className={`h-3.5 w-3.5 ${isFeature ? "text-yellow-300" : ""}`}
          />
          Feature
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isFeature}
          onClick={() => setActiveTab("bug")}
          className={`flex items-center gap-x-0.5 gap-y-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
            !isFeature
              ? "bg-white/10 text-white"
              : "text-gray-400 hover:text-gray-200"
          }`}
        >
          <span aria-hidden="true">🐛</span>
          Bug
        </button>
      </div>

      <div className="mt-6 space-y-4">
        <div className="flex items-start gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isFeature ? "Request a feature" : "Report a bug"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-400">
              {isFeature
                ? "Have an idea for a new tool, format, or workflow improvement? Share your use case and what you'd like to see on GitHub."
                : "Found something broken or behaving unexpectedly? Open a bug report on GitHub with your browser, OS, and media format/size."}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-5">
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gray-400 underline-offset-4 transition-colors hover:text-white hover:underline"
          >
            Browse existing issues
          </a>
          <a
            href={isFeature ? GITHUB_FEATURE_URL : GITHUB_BUG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/15"
          >
            Continue
            <ExternalLink className="h-3.5 w-3.5 text-gray-300" />
          </a>
        </div>
      </div>
    </div>
  );
}
