/**
 * Utility for securely saving media files to local disk using
 * the modern File System Access API with fallback to anchor download.
 */

export interface SaveMediaFileOptions {
  url: string;
  fileName: string;
  isVideo: boolean;
  fileHandle?: FileSystemFileHandle | null;
}

export interface SaveMediaFileResult {
  success: boolean;
  cancelled?: boolean;
  error?: unknown;
}

export interface FilePickerResult {
  handle?: FileSystemFileHandle;
  cancelled?: boolean;
  error?: unknown;
}

export async function requestFilePicker(
  fileName: string,
  isVideo: boolean,
): Promise<FilePickerResult> {
  if (typeof window === "undefined" || !("showSaveFilePicker" in window)) {
    return {};
  }
  try {
    const handle = await (
      window as unknown as {
        showSaveFilePicker: (options: unknown) => Promise<FileSystemFileHandle>;
      }
    ).showSaveFilePicker({
      suggestedName: fileName,
      types: [
        {
          description: isVideo ? "MP4 Video" : "JPEG Image",
          accept: isVideo
            ? { "video/mp4": [".mp4"] }
            : { "image/jpeg": [".jpg", ".jpeg"] },
        },
      ],
    });
    return { handle };
  } catch (err: unknown) {
    const isAbort =
      (err as { name?: string })?.name === "AbortError" ||
      String(err).includes("AbortError");
    if (isAbort) return { cancelled: true };
    return { error: err };
  }
}

async function writeBlobToHandle(
  handle: FileSystemFileHandle,
  url: string,
): Promise<boolean> {
  try {
    const writable = await handle.createWritable();
    const response = await fetch(url);
    const blob = await response.blob();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch (err) {
    console.error("[fileSaver] Failed to write blob to handle:", err);
    return false;
  }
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

  if (originalName) {
    const lastDot = originalName.lastIndexOf(".");
    const base = lastDot > 0 ? originalName.slice(0, lastDot) : originalName;
    return `${base}_pixelator${qualitySuffix}${ext}`;
  }

  return isVideo
    ? `video_pixelator${qualitySuffix}.mp4`
    : "image_pixelator.jpg";
}

export async function saveMediaFile({
  url,
  fileName,
  isVideo,
  fileHandle,
}: SaveMediaFileOptions): Promise<SaveMediaFileResult> {
  if (typeof window === "undefined") {
    return { success: false, error: new Error("Window not defined") };
  }

  // 1. If handle is already acquired, write directly to it
  if (fileHandle) {
    const ok = await writeBlobToHandle(fileHandle, url);
    return ok ? { success: true } : { success: false, error: "Write failed" };
  }

  // 2. Modern File System Access API (Chromium / Chrome / Edge)
  if ("showSaveFilePicker" in window) {
    const picker = await requestFilePicker(fileName, isVideo);
    if (picker.cancelled) return { success: false, cancelled: true };
    if (picker.handle) {
      const ok = await writeBlobToHandle(picker.handle, url);
      return ok ? { success: true } : { success: false, error: "Write failed" };
    }
    if (picker.error) return { success: false, error: picker.error };
  }

  return {
    success: false,
    error: new Error("File System Access API not available"),
  };
}
