import { useEffect } from "react";
import { useEditorStore } from "@/store/editorStore";
import type {
  SavedProjectPayload,
  UseProjectStorageResult,
} from "@/utils/types";

export function useProjectStorage(): UseProjectStorageResult {
  const {
    masks,
    cuts,
    markers,
    aspectRatio,
    isCropLocked,
    cropBox,
    videoId,
    set,
  } = useEditorStore(
    "masks",
    "cuts",
    "markers",
    "aspectRatio",
    "isCropLocked",
    "cropBox",
    "videoId",
    "set",
  );

  // Save masks, cuts, markers, and settings to localStorage whenever they change
  useEffect(() => {
    if (videoId) {
      const key = `pixelator-${videoId}`;
      const hasContent =
        masks.length > 0 ||
        cuts.length > 0 ||
        markers.length > 0 ||
        aspectRatio !== "Original" ||
        isCropLocked ||
        cropBox !== null;

      if (hasContent) {
        const payload: SavedProjectPayload = {
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          masks,
          isCropLocked,
          cropBox,
        };
        if (aspectRatio !== "Original") payload.aspectRatio = aspectRatio;
        if (cuts.length > 0) payload.cuts = cuts;
        if (markers.length > 0) payload.markers = markers;
        localStorage.setItem(key, JSON.stringify(payload));
      } else {
        localStorage.removeItem(key);
      }
    }
  }, [masks, cuts, markers, aspectRatio, isCropLocked, cropBox, videoId]);

  // Purge expired keys
  useEffect(() => {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("pixelator-")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
              toRemove.push(key);
            }
          }
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleVideoUpload = (file: File) => {
    useEditorStore.temporal.getState().pause();

    const current = useEditorStore.getState();
    if (current.videoUrl?.startsWith("blob:"))
      URL.revokeObjectURL(current.videoUrl);
    if (current.transcodedUrl?.startsWith("blob:"))
      URL.revokeObjectURL(current.transcodedUrl);

    set({
      videoFile: file,
      videoUrl: URL.createObjectURL(file),
      transcodedUrl: null,
      needsTranscode: false,
    });

    setTimeout(async () => {
      try {
        const metadata = `${file.name}-${file.size}-${file.lastModified}`;
        const chunk = file.slice(0, Math.min(file.size, 1024 * 1024));
        const chunkBuffer = await chunk.arrayBuffer();
        const encoder = new TextEncoder();
        const metaBuffer = encoder.encode(metadata);
        const combined = new Uint8Array(
          metaBuffer.byteLength + chunkBuffer.byteLength,
        );
        combined.set(metaBuffer, 0);
        combined.set(new Uint8Array(chunkBuffer), metaBuffer.byteLength);

        const hashBuffer = await crypto.subtle.digest("SHA-1", combined);
        const hashHex = Array.from(new Uint8Array(hashBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");

        set({ videoId: hashHex });

        const key = `pixelator-${hashHex}`;
        const savedRaw = localStorage.getItem(key);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (
            parsed &&
            typeof parsed === "object" &&
            parsed.expiresAt &&
            Date.now() <= parsed.expiresAt
          ) {
            const updateObj: Record<string, unknown> = {
              masks: (parsed.masks || [])
                .map((m: Record<string, unknown>) => ({
                  ...m,
                  startTime:
                    typeof m.startTime === "number" && !isNaN(m.startTime)
                      ? m.startTime
                      : 0,
                  endTime:
                    typeof m.endTime === "number" && !isNaN(m.endTime)
                      ? m.endTime
                      : 9999,
                }))
                .filter(
                  (m: { startTime: number; endTime: number }) =>
                    m.endTime - m.startTime >= 0.01,
                ),
              cuts: (parsed.cuts || []).filter(
                (c: { startTime: number; endTime: number }) =>
                  c.endTime - c.startTime >= 0.01,
              ),
              cutsEnabled: Boolean(parsed.cuts && parsed.cuts.length > 0),
              markers: parsed.markers || [],
            };
            if (parsed.aspectRatio !== undefined) {
              updateObj.aspectRatio = parsed.aspectRatio;
            }
            if (parsed.isCropLocked !== undefined)
              updateObj.isCropLocked = parsed.isCropLocked;
            if (parsed.cropBox !== undefined)
              updateObj.cropBox = parsed.cropBox;
            set(updateObj);
          } else {
            localStorage.removeItem(key);
            set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
          }
        } else {
          set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
        }
      } catch (e) {
        console.error("Failed to parse from localStorage", e);
        set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
      } finally {
        useEditorStore.temporal.getState().clear();
        useEditorStore.temporal.getState().resume();
      }
    }, 100);
  };

  return { handleVideoUpload };
}
