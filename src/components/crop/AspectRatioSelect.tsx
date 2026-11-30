import { memo } from "react";
import { useEditorStore } from "@/store/editorStore";
import { getMediaDimensions } from "@/utils/media";
import { calculateCenteredCropBox } from "@/utils/geometry";
import { AspectRatioSelectProps, CropBox } from "@/utils/types";

const BASE_ASPECT_RATIOS = [
  "Original",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
] as const;

const VIDEO_ASPECT_RATIOS = [...BASE_ASPECT_RATIOS, "Custom"] as const;
const IMAGE_ASPECT_RATIOS = [
  ...BASE_ASPECT_RATIOS,
  "7:9",
  "A4",
  "Letter",
  "Custom",
] as const;

export const AspectRatioSelect = memo(function AspectRatioSelect({
  aspectRatio,
  isCropLocked,
  playerRef,
  mediaRes,
}: AspectRatioSelectProps) {
  const setStore = useEditorStore((s) => s.set);
  const isVideo = useEditorStore(
    (s) => !s.mediaFile || Boolean(s.mediaFile.type?.startsWith("video/")),
  );
  const isProcessing = useEditorStore((s) => s.isProcessing);
  const options = isVideo ? VIDEO_ASPECT_RATIOS : IMAGE_ASPECT_RATIOS;

  return (
    <select
      id="aspect-ratio-select"
      name="aspect-ratio"
      disabled={isCropLocked || isProcessing}
      title={
        isCropLocked
          ? "Unlock crop to change aspect ratio"
          : "Select aspect ratio"
      }
      value={aspectRatio}
      onChange={(e) => {
        const ratio = e.target.value;
        if (ratio === "Custom") {
          setStore({ aspectRatio: ratio });
          return;
        }
        let newCropBox: CropBox | null = null;
        const dims = playerRef.current
          ? getMediaDimensions(playerRef.current)
          : null;
        const w = dims?.width || mediaRes?.width || 0;
        const h = dims?.height || mediaRes?.height || 0;
        if (w > 0 && h > 0) {
          newCropBox = calculateCenteredCropBox(w, h, ratio);
        }
        setStore({
          aspectRatio: ratio,
          cropBox: newCropBox,
        });
      }}
      className="h-6 w-full cursor-pointer appearance-none rounded-md border border-gray-700 bg-transparent px-1 pt-0.5 text-center text-[10px] font-medium leading-none text-gray-300 outline-none transition-colors hover:bg-[#25262b] hover:text-white focus:border-blue-500 disabled:cursor-not-allowed disabled:border-gray-800 disabled:text-gray-500 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-gray-500 sm:h-7 sm:w-auto sm:px-1.5 sm:pt-0 sm:text-xs"
    >
      {options.map((ratio) => (
        <option key={ratio} className="bg-[#1a1b1e]" value={ratio}>
          {ratio}
        </option>
      ))}
    </select>
  );
});
