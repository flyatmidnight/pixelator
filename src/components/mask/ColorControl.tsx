import { memo, ChangeEvent } from "react";
import { ColorControlProps } from "@/utils/types";

export const ColorControl = memo(function ColorControl({
  color,
  onChange,
  layout,
}: ColorControlProps) {
  const isHorizontal = layout === "horizontal";
  const hex = color || "#ffffff";
  const handleColorChange = (e: ChangeEvent<HTMLInputElement>) =>
    onChange(e.target.value);

  if (isHorizontal) {
    return (
      <div className="flex shrink-0 items-center gap-3 py-1">
        <span className="text-xs leading-none text-gray-500">Color</span>
        <input
          type="color"
          value={hex}
          onChange={handleColorChange}
          className="h-6 w-10 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-medium text-gray-400">Color</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex}
          onChange={handleColorChange}
          className="h-6 w-10 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
        />
        <span className="font-mono text-[10px] uppercase text-gray-400">
          {hex.toUpperCase()}
        </span>
      </div>
    </div>
  );
});
