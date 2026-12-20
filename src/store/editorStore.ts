import { create } from "zustand";
import { temporal } from "zundo";
import { shallow } from "zustand/shallow";
import { useShallow } from "zustand/react/shallow";

import { EditorStoreState } from "@/utils/types";

const useBaseEditorStore = create<EditorStoreState>()(
  temporal(
    (set) => ({
      masks: [],
      cuts: [],
      cutsEnabled: false,
      markers: [],
      cropBox: null,
      aspectRatio: "Original",
      isCropLocked: false,
      mediaFile: null,
      mediaUrl: null,
      transcodedUrl: null,
      mediaId: null,
      globalLoadingState: null,
      globalLoadingProgress: null,
      selfHealingState: null,
      selfHealingProgress: null,
      ffmpegLoaded: false,
      ffmpegProgress: 0,
      ffmpegSpeedKbps: null,
      ffmpegSlow: false,
      ffmpegError: false,
      ffmpegErrorMessage: null,
      zoom: 1,
      isHardwareConstrained: false,
      videoKeyframes: null,
      needsTranscode: false,
      originalBitrateMbps: null,
      originalFps: null,
      proxyBitrateMbps: null,
      proxyFps: null,
      isTranscodeCancelled: false,
      transcodeReason: null,
      transcodeError: null,
      isProcessing: false,
      set: (partial) => set((state) => ({ ...state, ...partial })),
      setMasks: (arg) =>
        set((state) => ({
          masks: typeof arg === "function" ? arg(state.masks) : arg,
        })),
      setCuts: (arg) =>
        set((state) => ({
          cuts: typeof arg === "function" ? arg(state.cuts) : arg,
        })),
      setCutsEnabled: (arg) =>
        set((state) => ({
          cutsEnabled: typeof arg === "function" ? arg(state.cutsEnabled) : arg,
        })),
      setMarkers: (arg) =>
        set((state) => ({
          markers: typeof arg === "function" ? arg(state.markers) : arg,
        })),
      setCropBox: (arg) =>
        set((state) => ({
          cropBox: typeof arg === "function" ? arg(state.cropBox) : arg,
        })),
      setAspectRatio: (arg) =>
        set((state) => ({
          aspectRatio: typeof arg === "function" ? arg(state.aspectRatio) : arg,
        })),
      setIsCropLocked: (arg) =>
        set((state) => ({
          isCropLocked:
            typeof arg === "function" ? arg(state.isCropLocked) : arg,
        })),
      setZoom: (zoom) => set({ zoom }),
    }),
    {
      partialize: (state) => {
        // We only want to track edits in history, not file/url states
        const {
          masks,
          cuts,
          cutsEnabled,
          markers,
          cropBox,
          aspectRatio,
          isCropLocked,
        } = state;
        return {
          masks,
          cuts,
          cutsEnabled,
          markers,
          cropBox,
          aspectRatio,
          isCropLocked,
        };
      },
      equality: shallow,
      limit: 50,
    },
  ),
);

export function useEditorStore(): EditorStoreState;
export function useEditorStore<K extends keyof EditorStoreState>(
  ...keys: [K, ...K[]]
): Pick<EditorStoreState, K>;
export function useEditorStore<T>(selector: (state: EditorStoreState) => T): T;
export function useEditorStore<T, K extends keyof EditorStoreState>(
  ...args: [K, ...K[]] | [(state: EditorStoreState) => T] | []
): unknown {
  const selector = (state: EditorStoreState) => {
    if (args.length === 0) return state;
    const first = args[0];
    if (typeof first === "function") {
      return (first as (s: EditorStoreState) => T)(state);
    }
    const picked = {} as Pick<EditorStoreState, K>;
    for (let i = 0; i < args.length; i++) {
      const k = args[i] as K;
      picked[k] = state[k];
    }
    return picked;
  };

  return useBaseEditorStore(useShallow(selector));
}

// Preserve static Zustand and Zundo temporal store APIs
useEditorStore.getState = useBaseEditorStore.getState;
useEditorStore.setState = useBaseEditorStore.setState;
useEditorStore.subscribe = useBaseEditorStore.subscribe;
useEditorStore.temporal = useBaseEditorStore.temporal;

/**
 * Navigates back to the home page on `/editor`, or revokes and resets the
 * current media state when already on `/`.
 */
export function returnToHome(): void {
  if (window.location.pathname.startsWith("/editor")) {
    window.location.replace("/");
    return;
  }
  const store = useEditorStore.getState();
  if (store.mediaUrl?.startsWith("blob:")) {
    URL.revokeObjectURL(store.mediaUrl);
  }
  store.set({
    mediaFile: null,
    mediaUrl: null,
    transcodedUrl: null,
    transcodeError: null,
    needsTranscode: false,
    isTranscodeCancelled: false,
    transcodeReason: null,
    globalLoadingState: null,
    globalLoadingProgress: null,
  });
}
