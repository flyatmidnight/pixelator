import { ToggleProps } from "@/utils/types";

export function Toggle({
  checked,
  onCheckedChange,
  className = "",
  size = "responsive",
  ...props
}: ToggleProps & { size?: "sm" | "md" | "responsive" }) {
  const track =
    size === "sm"
      ? "h-3 w-6 p-[1px]"
      : size === "md"
        ? "h-4 w-8 p-0.5"
        : "h-3 w-6 p-[1px] sm:h-4 sm:w-8 sm:p-0.5";

  const thumb =
    size === "sm"
      ? `h-2.5 w-2.5 ${checked ? "translate-x-3" : "translate-x-0"}`
      : size === "md"
        ? `h-3 w-3 ${checked ? "translate-x-4" : "translate-x-0"}`
        : `h-2.5 w-2.5 sm:h-3 sm:w-3 ${
            checked ? "translate-x-3 sm:translate-x-4" : "translate-x-0"
          }`;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        onCheckedChange(!checked);
        e.currentTarget.blur();
      }}
      className={`relative inline-flex shrink-0 items-center rounded-full border-0 border-none bg-blue-500/10 outline-none ring-0 transition-colors focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 ${track} ${className}`}
      {...props}
    >
      <span
        className={`inline-block transform rounded-full shadow-sm transition-all duration-200 ${thumb} ${
          checked ? "bg-brand-solid" : "bg-gray-400"
        }`}
      />
    </button>
  );
}
