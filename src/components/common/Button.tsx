import { ElementType } from "react";
import { ButtonProps } from "@/utils/types";

export function Button<E extends ElementType = "button">({
  as,
  className = "",
  variant = "primary",
  size = "md",
  children,
  disabled,
  ...props
}: ButtonProps<E>) {
  const Component = as ?? "button";
  const baseStyles =
    "inline-flex items-center justify-center rounded transition-colors font-medium focus:outline-none leading-none";

  const variants = {
    primary:
      "bg-brand-solid text-text-primary-on-brand hover:bg-brand-solid-hover disabled:opacity-50",
    secondary:
      "bg-bg-secondary text-gray-200 hover:bg-gray-700 disabled:opacity-50",
    outline:
      "border border-border-primary bg-transparent text-gray-300 hover:bg-bg-secondary",
    ghost:
      "bg-transparent text-gray-400 hover:bg-bg-secondary hover:text-white",
    danger:
      "bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/50",
    none: "",
  };

  const sizes = {
    sm: "px-2 py-1 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-6 py-3 text-base",
    icon: "p-2", // square for icons
    none: "",
  };

  return (
    <Component
      className={`${baseStyles} ${variants[variant] ?? ""} ${sizes[size] ?? ""} ${disabled ? "cursor-not-allowed opacity-60" : ""} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </Component>
  );
}
