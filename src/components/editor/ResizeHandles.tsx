import React from "react";

interface ResizeHandlesProps {
  color: "blue" | "green";
  onResizeStart: (e: React.PointerEvent, type: string) => void;
}

export const ResizeHandles: React.FC<ResizeHandlesProps> = ({
  color,
  onResizeStart,
}) => {
  const handles = [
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
          className={`absolute border bg-white ${borderColor}`}
          style={{
            width: 8,
            height: 8,
            top: h.top,
            left: h.left,
            right: h.right,
            bottom: h.bottom,
            transform: h.transform,
            cursor: h.cursor,
            pointerEvents: "auto",
          }}
          onPointerDown={(e) => onResizeStart(e, h.type)}
        />
      ))}
    </>
  );
};
