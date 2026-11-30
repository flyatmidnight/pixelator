import { memo } from "react";
import { Button } from "@/components/common/Button";
import { TypeControlProps } from "@/utils/types";

export const TypeControl = memo(function TypeControl({
  type,
  onChange,
  layout,
}: TypeControlProps) {
  const isHorizontal = layout === "horizontal";
  const isColor = type === "color";
  const isBlur = type === "blur";

  const buttons = (
    <>
      <Button
        size="sm"
        variant={!isColor && !isBlur ? "primary" : "secondary"}
        onClick={() => onChange("pixelate")}
        className={isHorizontal ? undefined : "h-6 flex-1 py-0 text-[11px]"}
      >
        Pixelate
      </Button>
      <Button
        size="sm"
        variant={isColor ? "primary" : "secondary"}
        onClick={() => onChange("color")}
        className={isHorizontal ? undefined : "h-6 flex-1 py-0 text-[11px]"}
      >
        Color
      </Button>
      <Button
        size="sm"
        variant={isBlur ? "primary" : "secondary"}
        onClick={() => onChange("blur")}
        className={isHorizontal ? undefined : "h-6 flex-1 py-0 text-[11px]"}
      >
        Blur
      </Button>
    </>
  );

  if (isHorizontal) {
    return (
      <div className="flex shrink-0 items-center gap-2 py-1">
        <span className="text-xs leading-none text-gray-500">Type</span>
        <div className="flex gap-1">{buttons}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-medium text-gray-400">Type</label>
      <div className="flex gap-1.5">{buttons}</div>
    </div>
  );
});
