"use client";

import { useRef, useMemo } from "react";
import { Lock } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { useTimelineInteractions } from "@/hooks/useTimelineInteractions";
import { useTimelineResize } from "@/hooks/useTimelineResize";
import { useTimelineSync } from "@/hooks/useTimelineSync";
import { useTimelineVerticalFollow } from "@/hooks/useTimelineVerticalFollow";
import { sortMasksByNearestNeighbor } from "@/utils/timelineGrouping";

import { TimelineHeader } from "@/components/timeline/TimelineHeader";
import { TimelineScrollbar } from "@/components/timeline/TimelineScrollbar";
import { TimelineRuler } from "@/components/timeline/TimelineRuler";
import { TimelinePlayHead } from "@/components/timeline/TimelinePlayHead";
import { TimelineMarkers } from "@/components/timeline/TimelineMarkers";
import { CutTrackRow } from "@/components/timeline/CutTrackRow";
import { MaskTrackRow } from "@/components/timeline/MaskTrackRow";

import { TimelineProps, Mask } from "@/utils/types";

export default function Timeline({
  playerRef,
  duration,
  onEnterCinema,
  lastScrubTimeRef,
  selectedMaskId,
  onSelectMask,
}: TimelineProps) {
  const {
    masks,
    cuts,
    cutsEnabled,
    markers,
    isCropLocked,
    zoom,
    setZoom,
    setMasks,
    setCuts,
    setCutsEnabled,
    setMarkers,
  } = useEditorStore(
    "masks",
    "cuts",
    "cutsEnabled",
    "markers",
    "isCropLocked",
    "zoom",
    "setZoom",
    "setMasks",
    "setCuts",
    "setCutsEnabled",
    "setMarkers",
  );

  const timelineRootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const customScrollbarTrackRef = useRef<HTMLDivElement>(null);
  const customScrollbarThumbRef = useRef<HTMLDivElement>(null);

  const tracksCount =
    (cutsEnabled ? 1 : 0) + (masks.length > 0 ? masks.length : 1);

  const {
    effectiveHeight,
    isDragging,
    dragIntent,
    elasticOffset,
    handleResizeStart,
  } = useTimelineResize(onEnterCinema, tracksCount, timelineRootRef);

  const prevOrderedMasksRef = useRef<Mask[]>([]);
  const timeOrderedMasksRef = useRef<Mask[]>([]);

  const timeOrderedMasks = useMemo(() => {
    if (masks.length <= 1) {
      prevOrderedMasksRef.current = masks;
      timeOrderedMasksRef.current = masks;
      return masks;
    }

    // Keep established lane assignments during resize/edit
    if (
      prevOrderedMasksRef.current.length === masks.length &&
      prevOrderedMasksRef.current.length > 0
    ) {
      const maskMap = new Map(masks.map((m) => [m.id, m]));
      const allExist = prevOrderedMasksRef.current.every((m) =>
        maskMap.has(m.id),
      );
      if (allExist) {
        const updated = prevOrderedMasksRef.current.map((m) =>
          maskMap.get(m.id)!,
        );
        timeOrderedMasksRef.current = updated;
        return updated;
      }
    }

    const sorted = sortMasksByNearestNeighbor(
      masks,
      prevOrderedMasksRef.current,
    );
    prevOrderedMasksRef.current = sorted;
    timeOrderedMasksRef.current = sorted;
    return sorted;
  }, [masks]);

  const {
    handleTimelineMouseDown,
    handleCutsTrackMouseDown,
    startDrag,
    startCutDrag,
    startMarkerDrag,
    draggingMaskId,
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    draggingIdRef,
    draggingTypeRef,
  } = useTimelineInteractions({
    containerRef,
    playerRef,
    duration,
    markers,
    setMarkers,
    masks,
    setMasks,
    cuts,
    setCuts,
    lastScrubTimeRef,
    scrollContainerRef,
  });

  useTimelineSync({
    playerRef,
    containerRef,
    scrollContainerRef,
    playheadRef,
    customScrollbarTrackRef,
    customScrollbarThumbRef,
    duration,
    zoom,
    masks,
    cuts,
    lastScrubTimeRef,
    draggingCutIdRef,
    draggingCutTypeRef,
    hasCutDragMovedRef,
    draggingIdRef,
    draggingTypeRef,
  });

  useTimelineVerticalFollow({
    playerRef,
    scrollContainerRef,
    masks: timeOrderedMasks,
    cutsEnabled,
    selectedMaskId,
    lastScrubTimeRef,
  });

  return (
    <div
      ref={timelineRootRef}
      className={`relative flex shrink-0 select-none flex-col bg-[#1a1b1e] p-2 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] pt-5 sm:px-4 sm:pb-3 sm:pt-6 ${
        isDragging ? "" : "transition-[height] duration-300 ease-in-out"
      }`}
      style={{ height: `${effectiveHeight}px` }}
    >
      <div
        className="absolute left-0 top-0 z-50 flex h-4 w-full cursor-ns-resize touch-none items-center justify-center bg-gray-800/20 hover:bg-gray-800/40"
        onPointerDown={handleResizeStart}
        onContextMenu={(e) => e.preventDefault()}
        title="Drag up to expand · Drag down for full screen"
        aria-label="Resize timeline or enter full screen"
      >
        <div
          className={`relative flex items-center justify-center ${
            isDragging ? "" : "transition-transform duration-200 ease-out"
          }`}
          style={{ transform: `translateY(${elasticOffset}px)` }}
        >
          <div
            className={`h-1 w-12 rounded-full bg-gray-600 transition-opacity duration-150 ${
              isDragging && dragIntent !== "idle" ? "opacity-0" : "opacity-100"
            }`}
          />
          {isDragging && dragIntent !== "idle" && (
            <div
              className={`pointer-events-none absolute whitespace-nowrap text-[10px] font-medium tracking-tight ${
                dragIntent === "fullscreen-ready"
                  ? "font-semibold text-blue-400"
                  : "text-gray-300"
              }`}
            >
              {dragIntent === "fullscreen-ready"
                ? "↓ Release for full screen"
                : dragIntent === "fullscreen-pending"
                  ? "↓ Pull for full screen"
                  : dragIntent === "collapse"
                    ? "↓ Collapse"
                    : "↑ Expand"}
            </div>
          )}
        </div>
      </div>

      <TimelineHeader
        playerRef={playerRef}
        zoom={zoom}
        setZoom={setZoom}
        cutsEnabled={cutsEnabled}
        setCutsEnabled={setCutsEnabled}
      />

      <div className="relative mx-2 flex min-h-0 flex-1 flex-col overflow-hidden sm:mx-4">
        <TimelineScrollbar
          customScrollbarTrackRef={customScrollbarTrackRef}
          customScrollbarThumbRef={customScrollbarThumbRef}
          scrollContainerRef={scrollContainerRef}
          zoom={zoom}
        />

        <div
          ref={scrollContainerRef}
          className={`min-h-0 w-full flex-1 overflow-y-auto overscroll-x-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:h-0 [&::-webkit-scrollbar]:w-0 ${
            zoom > 1 ? "overflow-x-auto" : "overflow-x-hidden"
          }`}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const newZoom = Math.max(1, Math.min(15, zoom - e.deltaY * 0.01));
              setZoom(newZoom);
            }
          }}
        >
          <div
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
            className="relative flex min-h-full flex-col pb-8 sm:pb-6"
          >
            <div className="relative flex w-full flex-1 flex-col">
              <TimelineRuler
                duration={duration}
                zoom={zoom}
                scrollContainerRef={scrollContainerRef}
                containerRef={containerRef}
                handleTimelineMouseDown={handleTimelineMouseDown}
              />
              <TimelinePlayHead playheadRef={playheadRef} />

              {/* Markers */}
              <TimelineMarkers
                markers={markers}
                duration={duration}
                startMarkerDrag={startMarkerDrag}
                setMarkers={setMarkers}
              />

              {/* Tracks */}
              <div className="mt-2 flex flex-1 flex-col gap-1.5 sm:gap-2">
                <CutTrackRow
                  cutsEnabled={cutsEnabled}
                  cuts={cuts}
                  duration={duration}
                  handleCutsTrackMouseDown={handleCutsTrackMouseDown}
                  startCutDrag={startCutDrag}
                  setCuts={setCuts}
                />

                {masks.length === 0 && (
                  <div
                    data-timeline-placeholder
                    className={`relative flex min-h-8 w-full flex-1 items-center rounded-md border border-dashed text-[10px] transition-all duration-300 ease-in-out sm:min-h-10 sm:text-xs ${
                      !isCropLocked
                        ? "cursor-not-allowed border-gray-600 bg-gray-800/30 text-gray-400"
                        : "border-gray-700 text-gray-500"
                    }`}
                  >
                    <div className="sticky left-1/2 h-full w-0">
                      <div className="absolute top-0 flex h-full w-max -translate-x-1/2 items-center justify-center gap-1.5 sm:gap-2">
                        {!isCropLocked ? (
                          <>
                            <Lock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                            Lock crop area for masking
                          </>
                        ) : (
                          "No masks added. Draw on video to add masks."
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {timeOrderedMasks.map((mask, visualIndex) => {
                  const originalIndex = masks.findIndex(
                    (m) => m.id === mask.id,
                  );
                  return (
                    <MaskTrackRow
                      key={mask.id}
                      mask={mask}
                      index={originalIndex !== -1 ? originalIndex : visualIndex}
                      duration={duration}
                      draggingMaskId={draggingMaskId}
                      masks={masks}
                      startDrag={startDrag}
                      setMasks={setMasks}
                      isSelected={selectedMaskId === mask.id}
                      onSelect={onSelectMask}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
