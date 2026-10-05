import { create } from "zustand";
import { temporal } from "zundo";

import { Mask, CropBox, Cut, Marker } from "@/types";

export interface EditorStoreState {
  masks: Mask[];
  cuts: Cut[];
  cutsEnabled: boolean;
  markers: Marker[];
  cropBox: CropBox | null;
  aspectRatio: string;
  isCropLocked: boolean;
  maskSettings: {
    type: "pixelate" | "color";
    color?: string;
    radius?: number;
    pixelSize?: number;
  };
  videoFile: File | null;
  videoUrl: string | null;
  transcodedUrl: string | null;
  videoId: string | null;
  globalLoadingState: string | null;
  globalLoadingProgress: number | null;
  zoom: number;
  set: (partial: Partial<EditorStoreState>) => void;
}

export const useEditorStore = create<EditorStoreState>()(
  temporal(
    (set) => ({
      masks: [],
      cuts: [],
      cutsEnabled: false,
      markers: [],
      cropBox: null,
      aspectRatio: "Original",
      isCropLocked: false,
      maskSettings: { type: "pixelate", radius: 0, pixelSize: 10 },
      videoFile: null,
      videoUrl: null,
      transcodedUrl: null,
      videoId: null,
      globalLoadingState: null,
      globalLoadingProgress: null,
      zoom: 1,
      set: (partial) => set((state) => ({ ...state, ...partial })),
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
          maskSettings,
        } = state;
        return {
          masks,
          cuts,
          cutsEnabled,
          markers,
          cropBox,
          aspectRatio,
          isCropLocked,
          maskSettings,
        };
      },
      limit: 50,
    },
  ),
);
