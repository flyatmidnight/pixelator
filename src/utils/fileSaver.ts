/**
 * Utility for saving media files to local disk via browser download.
 */

interface SaveMediaFileOptions {
  url: string;
  fileName: string;
  isVideo: boolean;
}

interface SaveMediaFileResult {
  success: boolean;
  error?: unknown;
}

export function buildExportFileName({
  originalName,
  isVideo,
  quality,
}: {
  originalName?: string;
  isVideo: boolean;
  quality?: "standard" | "original";
}): string {
  const ext = isVideo ? ".mp4" : ".jpg";
  const qualitySuffix = isVideo && quality === "standard" ? "_standard" : "";

  const appSlug = (process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator")
    .toLowerCase()
    .replace(/\s+/g, "-");

  if (originalName) {
    const lastDot = originalName.lastIndexOf(".");
    const base = lastDot > 0 ? originalName.slice(0, lastDot) : originalName;
    return `${base}_${appSlug}${qualitySuffix}${ext}`;
  }

  return isVideo
    ? `video_${appSlug}${qualitySuffix}.mp4`
    : `image_${appSlug}.jpg`;
}

export async function saveMediaFile({
  url,
  fileName,
}: SaveMediaFileOptions): Promise<SaveMediaFileResult> {
  if (typeof window === "undefined") {
    return { success: false, error: new Error("Window not defined") };
  }

  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { success: true };
}
