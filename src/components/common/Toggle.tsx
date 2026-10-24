import { ToggleProps } from "@/utils/types";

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
      className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors focus:outline-none ${checked ? "bg-brand-solid" : "bg-bg-secondary"} ${className}`}
      {...props}
    >
      <span
        className={`inline-block h-3 w-3 transform rounded-full transition-transform ${checked ? "translate-x-4 bg-white" : "translate-x-1 bg-gray-400"}`}
      />
    </button>
  );
}
