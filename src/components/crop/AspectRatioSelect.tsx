import { memo } from "react";
import { useEditorStore } from "@/store/editorStore";
import { getMediaWidth, getMediaHeight } from "@/utils/media";
import { calculateCenteredCropBox } from "@/utils/geometry";
import { AspectRatioSelectProps, CropBox } from "@/utils/types";

const ASPECT_RATIO_OPTIONS = [
  "Original",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "Custom",
] as const;

export const AspectRatioSelect = memo(function AspectRatioSelect({
  aspectRatio,
  isCropLocked,
  playerRef,
}: AspectRatioSelectProps) {
  const setStore = useEditorStore((s) => s.set);

  return (
    <select
      id="aspect-ratio-select"
      name="aspect-ratio"
      disabled={isCropLocked}
      title={
        isCropLocked
          ? "Unlock crop to change aspect ratio"
          : "Select aspect ratio"
      }
      value={aspectRatio}
      onChange={(e) => {
        const ratio = e.target.value;
        let newCropBox: CropBox | undefined;
        if (ratio !== "Custom" && playerRef.current) {
          const w = getMediaWidth(playerRef.current);
          const h = getMediaHeight(playerRef.current);
          newCropBox = calculateCenteredCropBox(w, h, ratio);
        }
        setStore({
          aspectRatio: ratio,
          ...(newCropBox ? { cropBox: newCropBox } : {}),
        });
      }}
      className="h-6 cursor-pointer appearance-none rounded-md border border-gray-700 bg-transparent px-1.5 pt-0.5 text-center text-[10px] font-medium leading-none text-gray-300 outline-none transition-colors hover:bg-[#25262b] hover:text-white focus:border-blue-500 disabled:cursor-not-allowed disabled:border-gray-800 disabled:text-gray-500 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-gray-500 sm:h-7 sm:pt-0 sm:text-xs"
    >
      {ASPECT_RATIO_OPTIONS.map((ratio) => (
        <option key={ratio} className="bg-[#1a1b1e]" value={ratio}>
          {ratio}
        </option>
      ))}
    </select>
  );
});
