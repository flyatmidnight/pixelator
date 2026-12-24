export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";

export const SITE_SUBTITLE =
  process.env.NEXT_PUBLIC_SITE_SUBTITLE ??
  "Edit Videos & Images Without Uploading";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://pixelator.stream"
).replace(/\/$/, "");
