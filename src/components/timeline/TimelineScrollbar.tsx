import { memo, PointerEvent as ReactPointerEvent } from "react";
import { TimelineScrollbarProps } from "@/utils/types";
import { capturePointer, setDragCursor } from "@/utils/timeline";

export const TimelineScrollbar = memo(function TimelineScrollbar({
  customScrollbarTrackRef,
  customScrollbarThumbRef,
  scrollContainerRef,
  zoom,
}: TimelineScrollbarProps) {
  const handleScrollbarPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    capturePointer(e);
    setDragCursor("grabbing");
    if (!scrollContainerRef.current) return;
    const startX = e.clientX;
    const startScroll = scrollContainerRef.current.scrollLeft;
    const cw = scrollContainerRef.current.getBoundingClientRect().width;
    const sw = cw * zoom;
    const multiplier = cw > 0 ? sw / cw : 1;

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerType === "mouse" && moveEvent.buttons === 0) {
        handleUp();
        return;
      }
      if (!scrollContainerRef.current) return;
      const dx = moveEvent.clientX - startX;
      scrollContainerRef.current.scrollLeft = startScroll + dx * multiplier;
    };

    const handleUp = () => {
      setDragCursor();
      document.removeEventListener("pointermove", handleMove);
      document.removeEventListener("pointerup", handleUp);
      document.removeEventListener("pointercancel", handleUp);
    };

    document.addEventListener("pointermove", handleMove);
    document.addEventListener("pointerup", handleUp);
    document.addEventListener("pointercancel", handleUp);
  };

  return (
    <div
      ref={customScrollbarTrackRef}
      className={`pointer-events-none absolute left-0 right-0 top-[28px] z-[60] h-[2px] transition-opacity duration-150 ${
        zoom === 1 ? "opacity-0" : "bg-gray-800/80 opacity-100"
      }`}
    >
      <div
        ref={customScrollbarThumbRef}
        className="pointer-events-auto absolute top-0 h-full cursor-grab touch-none rounded-full bg-gray-500 before:absolute before:-inset-y-2 before:inset-x-0 hover:bg-gray-400 active:cursor-grabbing active:bg-blue-400"
        onPointerDown={handleScrollbarPointerDown}
        style={{ display: zoom === 1 ? "none" : "block" }}
      />
    </div>
  );
});
