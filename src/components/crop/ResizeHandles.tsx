import { FC } from "react";
import { ResizeHandlesProps } from "@/utils/types";

export const ResizeHandles: FC<ResizeHandlesProps> = ({
  color,
  onResizeStart,
}) => {
  const handles: Array<{
    type: string;
    cursor: string;
    top?: number | string;
    bottom?: number | string;
    left?: number | string;
    right?: number | string;
    transform?: string;
  }> = [
    { type: "tl", cursor: "nwse-resize", top: -1, left: -1 },
    {
      type: "t",
      cursor: "ns-resize",
      top: -1,
      left: "50%",
      transform: "translateX(-50%)",
    },
    { type: "tr", cursor: "nesw-resize", top: -1, right: -1 },
    {
      type: "l",
      cursor: "ew-resize",
      top: "50%",
      left: -1,
      transform: "translateY(-50%)",
    },
    {
      type: "r",
      cursor: "ew-resize",
      top: "50%",
      right: -1,
      transform: "translateY(-50%)",
    },
    { type: "bl", cursor: "nesw-resize", bottom: -1, left: -1 },
    {
      type: "b",
      cursor: "ns-resize",
      bottom: -1,
      left: "50%",
      transform: "translateX(-50%)",
    },
    { type: "br", cursor: "nwse-resize", bottom: -1, right: -1 },
  ];

  const borderColor = color === "blue" ? "border-blue-500" : "border-green-500";

  return (
    <>
      {handles.map((h, i) => (
        <div
          key={i}
          // Large invisible touch target centered on the small visual dot
          className="absolute flex touch-none items-center justify-center"
          style={{
            width: 32,
            height: 32,
            top:
              h.top !== undefined
                ? typeof h.top === "number"
                  ? h.top - 12
                  : h.top
                : undefined,
            left:
              h.left !== undefined
                ? typeof h.left === "number"
                  ? h.left - 12
                  : h.left
                : undefined,
            right:
              h.right !== undefined
                ? typeof h.right === "number"
                  ? h.right - 12
                  : h.right
                : undefined,
            bottom:
              h.bottom !== undefined
                ? typeof h.bottom === "number"
                  ? h.bottom - 12
                  : h.bottom
                : undefined,
            transform: h.transform,
            cursor: h.cursor,
            pointerEvents: "auto",
          }}
          onPointerDown={(e) => onResizeStart(e, h.type)}
        >
          {/* Visual dot */}
          <div className={`h-2 w-2 border bg-white ${borderColor}`} />
        </div>
      ))}
    </>
  );
};
