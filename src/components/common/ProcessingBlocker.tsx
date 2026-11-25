import { memo } from "react";

interface ProcessingBlockerProps {
  zIndex?: string;
  preventWheel?: boolean;
}

export const ProcessingBlocker = memo(function ProcessingBlocker({
  zIndex = "z-50",
  preventWheel = false,
}: ProcessingBlockerProps) {
  return (
    <div
      className={`absolute inset-0 ${zIndex} cursor-not-allowed bg-black/35 transition-opacity`}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      onWheel={
        preventWheel
          ? (e) => {
              e.stopPropagation();
              e.preventDefault();
            }
          : undefined
      }
    />
  );
});
