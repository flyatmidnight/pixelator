export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const SITE_SUBTITLE =
  process.env.NEXT_PUBLIC_SITE_SUBTITLE ??
  "Edit Videos & Images Without Uploading";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://pixelator.stream"
).replace(/\/$/, "");

export const GITHUB_ISSUES_URL =
  "https://github.com/flyatmidnight/pixelator/issues";

export const GITHUB_FEATURE_URL = `${GITHUB_ISSUES_URL}/new?template=feature_request.md`;

export const GITHUB_BUG_URL = `${GITHUB_ISSUES_URL}/new?template=bug_report.md`;

export const KOFI_IFRAME_URL =
  "https://ko-fi.com/flyatmidnight/?hidefeed=true&widget=true&embed=true&preview=true";

export const KOFI_FALLBACK_URL = "https://ko-fi.com/V6L02DABS5";
