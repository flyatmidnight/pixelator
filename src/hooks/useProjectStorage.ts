import { useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { scanUniversalVideoKeyframes } from "@/utils/universalScanner";
import { computeFileHash, cleanExpiredChunks } from "@/utils/chunkStorage";
import type {
  SavedProjectPayload,
  UseProjectStorageResult,
} from "@/utils/types";

export function useProjectStorage(): UseProjectStorageResult {
  const isRestoringRef = useRef(false);
  const {
    masks,
    cuts,
    markers,
    aspectRatio,
    isCropLocked,
    cropBox,
    mediaId,
    set,
  } = useEditorStore(
    "masks",
    "cuts",
    "markers",
    "aspectRatio",
    "isCropLocked",
    "cropBox",
    "mediaId",
    "set",
  );

  useEffect(() => {
    if (isRestoringRef.current) return;
    if (mediaId) {
      const key = `pixelator-${mediaId}`;
      const hasRealCrop = Boolean(
        cropBox &&
        (cropBox.x > 4 ||
          cropBox.y > 4 ||
          cropBox.width > 0 ||
          cropBox.height > 0),
      );
      const hasContent =
        masks.length > 0 ||
        cuts.length > 0 ||
        markers.length > 0 ||
        hasRealCrop;

      try {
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
      } catch (err) {
        console.warn("[useProjectStorage] Failed to save project state:", err);
      }
    }
  }, [masks, cuts, markers, aspectRatio, isCropLocked, cropBox, mediaId]);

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
      cleanExpiredChunks().catch(() => {});
    } catch (err) {
      console.warn("[useProjectStorage] Failed to clean expired state:", err);
    }
  }, []);

  const handleMediaSelect = (file: File) => {
    isRestoringRef.current = true;
    useEditorStore.temporal.getState().pause();

    const current = useEditorStore.getState();
    if (current.mediaUrl?.startsWith("blob:"))
      URL.revokeObjectURL(current.mediaUrl);
    if (current.transcodedUrl?.startsWith("blob:"))
      URL.revokeObjectURL(current.transcodedUrl);

    set({
      mediaId: null,
      mediaFile: file,
      mediaUrl: URL.createObjectURL(file),
      transcodedUrl: null,
      needsTranscode: false,
      isTranscodeCancelled: false,
      transcodeReason: null,
      videoKeyframes: null,
      aspectRatio: "Original",
      cropBox: null,
      isCropLocked: false,
      masks: [],
      cuts: [],
      cutsEnabled: false,
      markers: [],
    });

    scanUniversalVideoKeyframes(file, file.name).then((res) => {
      const updates: {
        videoKeyframes?: number[];
        originalFps?: number;
        proxyFps?: number;
      } = {};
      if (res.keyframes.length > 0) {
        updates.videoKeyframes = res.keyframes;
      }
      if (res.fps && res.fps > 0) {
        updates.originalFps = res.fps;
        if (!useEditorStore.getState().proxyFps) {
          updates.proxyFps = res.fps;
        }
      }
      if (Object.keys(updates).length > 0) {
        set(updates);
      }
    });

    (async () => {
      try {
        const hashHex = await computeFileHash(file);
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
            const restoredMasks = (parsed.masks || [])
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
                blurRadius:
                  typeof m.blurRadius === "number" &&
                  !isNaN(m.blurRadius) &&
                  m.blurRadius >= 1
                    ? Math.min(m.blurRadius, 200)
                    : m.blurRadius === undefined
                      ? undefined
                      : 20,
              }))
              .filter(
                (m: { startTime: number; endTime: number }) =>
                  m.endTime - m.startTime >= 0.01,
              );
            const restoredCuts = (parsed.cuts || []).filter(
              (c: { startTime: number; endTime: number }) =>
                c.endTime - c.startTime >= 0.01,
            );
            const restoredMarkers = parsed.markers || [];
            const hasRestoredCrop = Boolean(
              parsed.cropBox &&
              (parsed.cropBox.x > 4 ||
                parsed.cropBox.y > 4 ||
                parsed.cropBox.width > 0 ||
                parsed.cropBox.height > 0),
            );

            if (
              restoredMasks.length === 0 &&
              restoredCuts.length === 0 &&
              restoredMarkers.length === 0 &&
              !hasRestoredCrop
            ) {
              localStorage.removeItem(key);
              set({
                mediaId: hashHex,
                masks: [],
                cuts: [],
                cutsEnabled: false,
                markers: [],
                cropBox: null,
                isCropLocked: false,
              });
              return;
            }

            const updateObj: Record<string, unknown> = {
              mediaId: hashHex,
              masks: restoredMasks,
              cuts: restoredCuts,
              cutsEnabled: Boolean(restoredCuts.length > 0),
              markers: restoredMarkers,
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
            set({
              mediaId: hashHex,
              masks: [],
              cuts: [],
              cutsEnabled: false,
              markers: [],
            });
          }
        } else {
          set({
            mediaId: hashHex,
            masks: [],
            cuts: [],
            cutsEnabled: false,
            markers: [],
          });
        }
      } catch {
        set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
      } finally {
        isRestoringRef.current = false;
        useEditorStore.temporal.getState().clear();
        useEditorStore.temporal.getState().resume();
      }
    })();
  };

  return { handleMediaSelect };
}
