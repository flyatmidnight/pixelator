import React from "react";
import { cx } from "@/utils/cx";

interface ToggleProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function Toggle({
  checked,
  onCheckedChange,
  className = "",
  ...props
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cx(
        "relative inline-flex h-4 w-8 items-center rounded-full transition-colors focus:outline-none",
        checked ? "bg-brand-solid" : "bg-bg-secondary",
        className,
      )}
      {...props}
    >
      <span
        className={cx(
          "inline-block h-3 w-3 transform rounded-full transition-transform",
          checked ? "translate-x-4 bg-white" : "translate-x-1 bg-gray-400",
        )}
      />
    </button>
  );
}
