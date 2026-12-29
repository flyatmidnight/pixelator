"use client";

import { useState } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const details = [
    `Message: ${error.message}`,
    error.digest ? `Digest: ${error.digest}` : "",
    `URL: ${typeof window !== "undefined" ? window.location.href : ""}`,
    `UA: ${typeof navigator !== "undefined" ? navigator.userAgent : ""}`,
    error.stack ? `\nStack:\n${error.stack}` : "",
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
    <div className="flex h-[100dvh] flex-col items-center justify-center bg-[#0a0a0a] p-5 text-gray-100">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#14161b] p-6">
        <h1 className="text-lg font-semibold text-white">
          Something went wrong
        </h1>
        <p className="mt-1 text-sm text-gray-400">
          Copy the details below to help diagnose this error.
        </p>
        <pre className="mt-4 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/10 bg-[#0a0a0a] p-3 font-mono text-xs text-red-300">
          {details}
        </pre>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15"
          >
            {copied ? "Copied" : "Copy error"}
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-400"
          >
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}
