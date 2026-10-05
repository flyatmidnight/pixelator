import React from "react";
import { cx } from "@/utils/cx";

type SliderProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

export function Slider({ className = "", ...props }: SliderProps) {
  return (
    <input
      type="range"
      className={cx(
        "flex h-3.5 w-full cursor-pointer appearance-none items-center bg-transparent focus:outline-none",
        "[&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:bg-brand-solid",
        "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-md [&::-moz-range-track]:bg-bg-secondary",
        "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-md [&::-webkit-slider-runnable-track]:bg-bg-secondary",
        "[&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand-solid",
        className,
      )}
      {...props}
    />
  );
}
