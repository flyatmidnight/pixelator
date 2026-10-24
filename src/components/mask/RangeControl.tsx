import { memo, ChangeEvent } from "react";
import { Slider } from "@/components/common/Slider";
import { RangeControlProps } from "@/utils/types";

export const RangeControl = memo(function RangeControl({
  label,
  value,
  min,
  max,
  unit = "",
  onChange,
  layout,
}: RangeControlProps) {
  const isHorizontal = layout === "horizontal";

  const handleSliderChange = (e: ChangeEvent<HTMLInputElement>) => {
    const num = parseInt(e.target.value, 10);
    onChange(Number.isNaN(num) ? min : num);
  };

  const minStr = String(min);
  const maxStr = String(max);
  const ariaLabel = `${label}: ${value}${unit}`;

  if (isHorizontal) {
    return (
      <div className="flex shrink-0 items-center gap-3 py-1">
        <span className="pr-2 text-xs leading-none text-gray-500">{label}</span>
        <Slider
          min={minStr}
          max={maxStr}
          value={value}
          onChange={handleSliderChange}
          aria-label={ariaLabel}
          title={ariaLabel}
          className="w-20"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex justify-between">
        <label className="text-[10px] font-medium text-gray-400">{label}</label>
        <span className="font-mono text-[10px] text-gray-400">
          {value}
          {unit}
        </span>
      </div>
      <Slider
        min={minStr}
        max={maxStr}
        value={value}
        onChange={handleSliderChange}
        aria-label={ariaLabel}
        title={ariaLabel}
        className="w-full"
      />
    </div>
  );
});
