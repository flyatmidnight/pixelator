import { memo } from "react";
import type { CSSProperties } from "react";
import { ResizeHandlesProps } from "@/utils/types";

const HANDLES = [
  {
    type: "tl",
    cursor: "nwse-resize",
    isMid: false,
    style: { top: 0, left: 0, transform: "translate(-50%, -50%)" },
  },
  {
    type: "t",
    cursor: "ns-resize",
    isMid: true,
    style: { top: 0, left: "50%", transform: "translate(-50%, -50%)" },
  },
  {
    type: "tr",
    cursor: "nesw-resize",
    isMid: false,
    style: { top: 0, right: 0, transform: "translate(50%, -50%)" },
  },
  {
    type: "l",
    cursor: "ew-resize",
    isMid: true,
    style: { top: "50%", left: 0, transform: "translate(-50%, -50%)" },
  },
  {
    type: "r",
    cursor: "ew-resize",
    isMid: true,
    style: { top: "50%", right: 0, transform: "translate(50%, -50%)" },
  },
  {
    type: "bl",
    cursor: "nesw-resize",
    isMid: false,
    style: { bottom: 0, left: 0, transform: "translate(-50%, 50%)" },
  },
  {
    type: "b",
    cursor: "ns-resize",
    isMid: true,
    style: { bottom: 0, left: "50%", transform: "translate(-50%, 50%)" },
  },
  {
    type: "br",
    cursor: "nwse-resize",
    isMid: false,
    style: { bottom: 0, right: 0, transform: "translate(50%, 50%)" },
  },
] as const;

export const ResizeHandles = memo(function ResizeHandles({
  color,
  onResizeStart,
  width,
  height,
  handleSize: explicitHandleSize,
  isSmall = false,
}: ResizeHandlesProps) {
  const borderColor = color === "blue" ? "border-blue-500" : "border-green-500";

  const handleSize =
    explicitHandleSize ??
    (width !== undefined && height !== undefined
      ? Math.max(18, Math.min(32, Math.round(Math.min(width, height) * 0.45)))
      : 32);

  // Middle resize handles are only removed when the close button moves out of the resize handles (isSmall)
  const showMidpoints = !isSmall;

  return (
    <>
      {HANDLES.map(({ type, cursor, isMid, style }) => {
        if (isMid && !showMidpoints) return null;

        return (
          <div
            key={type}
            className="pointer-events-auto absolute flex touch-none items-center justify-center"
            style={
              {
                width: handleSize,
                height: handleSize,
                cursor,
                ...style,
              } as CSSProperties
            }
            onPointerDown={(e) => onResizeStart(e, type)}
          >
            <div className={`h-2 w-2 border bg-white ${borderColor}`} />
          </div>
        );
      })}
    </>
  );
});
