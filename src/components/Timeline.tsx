"use client";

import { useEffect, useRef, useState } from "react";
import { Mask, Cut, Marker } from "@/app/page";

interface TimelineProps {
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  cuts: Cut[];
  setCuts: React.Dispatch<React.SetStateAction<Cut[]>>;
  cutsEnabled: boolean;
  setCutsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  markers: Marker[];
  setMarkers: React.Dispatch<React.SetStateAction<Marker[]>>;
  playerRef: React.MutableRefObject<HTMLVideoElement | null>;
  duration: number;
  commitHistory: () => void;
}

export default function Timeline({
  masks,
  setMasks,
  cuts,
  setCuts,
  cutsEnabled,
  setCutsEnabled,
  markers,
  setMarkers,
  playerRef,
  duration,
  commitHistory,
}: TimelineProps) {
  const [zoom, setZoom] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const masksRef = useRef(masks);
  useEffect(() => {
    masksRef.current = masks;
  }, [masks]);

  const cutsRef = useRef(cuts);
  useEffect(() => {
    cutsRef.current = cuts;
  }, [cuts]);

  // Playhead syncing loop
  useEffect(() => {
    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (
        !playerRef.current ||
        !containerRef.current ||
        !playheadRef.current ||
        duration <= 0
      )
        return;

      let targetTime = playerRef.current.currentTime;
      // Native video currentTime lags significantly when seeking repeatedly.
      // Use the exact mouse calculation for a perfectly smooth UI during drags.
      if (lastScrubTimeRef.current !== undefined) {
        targetTime = lastScrubTimeRef.current;
      }

      const width = containerRef.current.clientWidth;
      const clampedTime = Math.max(0, Math.min(targetTime, duration));
      const px = Math.min(
        (clampedTime / duration) * width,
        Math.max(0, width - 1),
      );
      playheadRef.current.style.transform = `translateX(${px}px)`;

      // Dynamic color snapping indicator
      let alignedCount = 0;
      const epsilon = 0.001; // 1ms strict mathematical tolerance
      for (const m of masksRef.current) {
        if (
          Math.abs(targetTime - m.startTime) < epsilon ||
          Math.abs(targetTime - m.endTime) < epsilon
        ) {
          alignedCount++;
        }
      }

      let isCutDeleting = false;
      for (const c of cutsRef.current) {
        // If a cut's duration is at or below the delete threshold (0.05s)
        if (Math.abs(c.endTime - c.startTime) <= 0.05) {
          isCutDeleting = true;
          break;
        }
      }

      let isMaskDeleting = false;
      for (const m of masksRef.current) {
        if (Math.abs(m.endTime - m.startTime) <= 0.05) {
          isMaskDeleting = true;
          break;
        }
      }

      if (isCutDeleting || isMaskDeleting) {
        playheadRef.current.style.backgroundColor = "#4ade80"; // Green for delete
      } else {
        playheadRef.current.style.backgroundColor =
          alignedCount >= 2 ? "#4ade80" : "#3b82f6";
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playerRef, duration]);

  // Scrubbing logic

  const handleTimelineMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || !playerRef.current || duration <= 0) return;

    isScrubbingRef.current = true;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const time = (x / rect.width) * duration;

    lastScrubTimeRef.current = time;
    playerRef.current.currentTime = time;
  };

  // Dragging logic for mask segments
  const isScrubbingRef = useRef(false);
  const draggingIdRef = useRef<string | null>(null);
  const [draggingMaskId, setDraggingMaskId] = useState<string | null>(null);
  const draggingTypeRef = useRef<"start" | "end" | "both" | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const lastScrubTimeRef = useRef<number | undefined>(undefined);
  const lastVideoSeekRef = useRef<number>(0);

  // Dragging logic for cuts
  const draggingCutIdRef = useRef<string | null>(null);
  const draggingCutTypeRef = useRef<"start" | "end" | "both" | "create" | null>(
    null,
  );
  const cutDragStartOffsetRef = useRef<number>(0);
  const cutCreationAnchorRef = useRef<number>(0);

  // Dragging logic for markers
  const draggingMarkerIdRef = useRef<string | null>(null);

  const startDrag = (
    e: React.MouseEvent,
    id: string,
    type: "start" | "end" | "both",
  ) => {
    e.stopPropagation();
    draggingIdRef.current = id;
    setDraggingMaskId(id);
    draggingTypeRef.current = type;
    dragStartOffsetRef.current = e.clientX;
  };

  const startCutDrag = (
    e: React.MouseEvent,
    id: string,
    type: "start" | "end" | "both",
  ) => {
    e.stopPropagation();
    draggingCutIdRef.current = id;
    draggingCutTypeRef.current = type;
    cutDragStartOffsetRef.current = e.clientX;
  };

  const startMarkerDrag = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    draggingMarkerIdRef.current = id;
  };

  const handleCutsTrackMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || !playerRef.current || duration <= 0) return;

    // Prevent overlapping with existing cuts dragging
    if (e.target !== e.currentTarget) return;

    // Snap start to current playhead time
    const startTime = playerRef.current.currentTime;

    const newCutId = Math.random().toString(36).substring(7);
    setCuts((prev) => [
      ...prev,
      { id: newCutId, startTime, endTime: startTime },
    ]);

    // Start dragging immediately in create mode
    draggingCutIdRef.current = newCutId;
    draggingCutTypeRef.current = "create";
    cutCreationAnchorRef.current = startTime;
    cutDragStartOffsetRef.current = e.clientX;
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!containerRef.current || duration <= 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      let timeAtCursor = (x / rect.width) * duration;

      // Magnetic Snapping (for mask/cut edges)
      if (
        draggingTypeRef.current === "start" ||
        draggingTypeRef.current === "end" ||
        draggingCutTypeRef.current === "start" ||
        draggingCutTypeRef.current === "end"
      ) {
        const snapThreshold = (5 / rect.width) * duration; // 5 pixels
        let minDistance = Infinity;
        let snapTime = timeAtCursor;
        for (const m of markers) {
          const dist = Math.abs(m.time - timeAtCursor);
          if (dist < snapThreshold && dist < minDistance) {
            minDistance = dist;
            snapTime = m.time;
          }
        }
        timeAtCursor = snapTime;
      }

      // Throttle heavy native video seeks
      const seekVideo = (time: number) => {
        const now = performance.now();
        if (now - lastVideoSeekRef.current > 60 && playerRef.current) {
          playerRef.current.currentTime = time;
          lastVideoSeekRef.current = now;
        }
      };

      // Marker Dragging
      if (draggingMarkerIdRef.current) {
        setMarkers((prev) =>
          prev.map((m) =>
            m.id === draggingMarkerIdRef.current
              ? { ...m, time: timeAtCursor }
              : m,
          ),
        );
        lastScrubTimeRef.current = timeAtCursor;
        seekVideo(timeAtCursor);
      }

      // Timeline Scrubbing
      if (isScrubbingRef.current && playerRef.current) {
        lastScrubTimeRef.current = timeAtCursor;
        seekVideo(timeAtCursor);
      }

      // Mask Dragging
      if (draggingIdRef.current && draggingTypeRef.current) {
        const dt =
          ((e.clientX - dragStartOffsetRef.current) / rect.width) * duration;
        dragStartOffsetRef.current = e.clientX;

        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== draggingIdRef.current) return m;

            if (draggingTypeRef.current === "start") {
              const newStart = Math.max(
                0,
                Math.min(timeAtCursor, m.endTime - 0.001),
              );
              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return { ...m, startTime: newStart };
            }
            if (draggingTypeRef.current === "end") {
              const newEnd = Math.max(
                m.startTime + 0.001,
                Math.min(timeAtCursor, duration),
              );
              lastScrubTimeRef.current = newEnd;
              seekVideo(newEnd);
              return { ...m, endTime: newEnd };
            }
            if (draggingTypeRef.current === "both") {
              let newStart = m.startTime + dt;
              let newEnd = m.endTime + dt;

              if (newStart < 0) {
                newEnd -= newStart;
                newStart = 0;
              }
              if (newEnd > duration) {
                newStart -= newEnd - duration;
                newEnd = duration;
              }

              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return {
                ...m,
                startTime: Math.max(0, newStart),
                endTime: Math.min(duration, newEnd),
              };
            }
            return m;
          }),
        );
      }

      // Cut Dragging
      if (draggingCutIdRef.current && draggingCutTypeRef.current) {
        const dt =
          ((e.clientX - cutDragStartOffsetRef.current) / rect.width) * duration;
        cutDragStartOffsetRef.current = e.clientX;

        setCuts((prev) =>
          prev.map((c) => {
            if (c.id !== draggingCutIdRef.current) return c;

            const others = prev.filter((o) => o.id !== c.id);
            const leftBounds = others
              .filter((o) => o.endTime <= c.startTime + 0.01)
              .map((o) => o.endTime);
            const rightBounds = others
              .filter((o) => o.startTime >= c.endTime - 0.01)
              .map((o) => o.startTime);
            const minBound =
              leftBounds.length > 0 ? Math.max(...leftBounds) : 0;
            const maxBound =
              rightBounds.length > 0 ? Math.min(...rightBounds) : duration;

            if (draggingCutTypeRef.current === "create") {
              const anchor = cutCreationAnchorRef.current;
              const rawNewStart = Math.min(anchor, timeAtCursor);
              const rawNewEnd = Math.max(anchor, timeAtCursor);

              // Prevent dragging past existing cuts during creation
              const newStart = Math.max(minBound, rawNewStart);
              const newEnd = Math.min(maxBound, rawNewEnd);

              const scrubTime = timeAtCursor < anchor ? newStart : newEnd;
              lastScrubTimeRef.current = scrubTime;
              seekVideo(scrubTime);
              return { ...c, startTime: newStart, endTime: newEnd };
            }
            if (draggingCutTypeRef.current === "start") {
              const newStart = Math.max(
                minBound,
                Math.min(timeAtCursor, c.endTime - 0.001),
              );
              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return { ...c, startTime: newStart };
            }
            if (draggingCutTypeRef.current === "end") {
              const newEnd = Math.max(
                c.startTime + 0.001,
                Math.min(timeAtCursor, maxBound),
              );
              lastScrubTimeRef.current = newEnd;
              seekVideo(newEnd);
              return { ...c, endTime: newEnd };
            }
            if (draggingCutTypeRef.current === "both") {
              const width = c.endTime - c.startTime;
              let newStart = c.startTime + dt;
              newStart = Math.max(
                minBound,
                Math.min(newStart, maxBound - width),
              );
              const newEnd = newStart + width;

              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return {
                ...c,
                startTime: Math.max(0, newStart),
                endTime: Math.min(duration, newEnd),
              };
            }
            return c;
          }),
        );
      }
    };

    const onMouseUp = () => {
      let stateChanged = false;
      if (
        draggingIdRef.current ||
        draggingCutIdRef.current ||
        draggingMarkerIdRef.current
      ) {
        stateChanged = true;
      }

      // If we were scrubbing, ensure the final video frame perfectly matches the drop location
      if (
        (isScrubbingRef.current ||
          draggingIdRef.current ||
          draggingCutIdRef.current ||
          draggingMarkerIdRef.current) &&
        lastScrubTimeRef.current !== undefined &&
        playerRef.current
      ) {
        playerRef.current.currentTime = lastScrubTimeRef.current;
      }

      isScrubbingRef.current = false;
      draggingIdRef.current = null;
      setDraggingMaskId(null);
      draggingTypeRef.current = null;

      draggingCutIdRef.current = null;
      draggingCutTypeRef.current = null;
      draggingMarkerIdRef.current = null;

      lastScrubTimeRef.current = undefined;

      if (stateChanged) {
        commitHistory();
      }
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [
    duration,
    setMasks,
    setCuts,
    setMarkers,
    markers,
    playerRef,
    commitHistory,
  ]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");
    const ms = Math.floor((seconds % 1) * 1000)
      .toString()
      .padStart(3, "0");
    return `${m}:${s}.${ms}`;
  };

  // Generate ruler markers dynamically based on zoom
  let majorInterval = 10;
  let minorInterval = 1;

  if (zoom >= 10) {
    majorInterval = 1;
    minorInterval = 0.1;
  } else if (zoom >= 5) {
    majorInterval = 2;
    minorInterval = 0.5;
  } else if (zoom >= 2) {
    majorInterval = 5;
    minorInterval = 1;
  } else {
    // Normal calculation based on duration
    if (duration > 300) {
      majorInterval = 60;
      minorInterval = 10;
    } else if (duration > 60) {
      majorInterval = 15;
      minorInterval = 1;
    } else if (duration > 10) {
      majorInterval = 5;
      minorInterval = 1;
    } else {
      majorInterval = 1;
      minorInterval = 0.1;
    }
  }

  const majorMarkers = [];
  const minorMarkers = [];
  for (let i = 0; i <= duration; i += minorInterval) {
    // Due to floating point math, use a small epsilon
    if (Math.abs(Math.round(i / majorInterval) * majorInterval - i) < 0.001) {
      majorMarkers.push(i);
    } else {
      minorMarkers.push(i);
    }
  }

  return (
    <div className="flex select-none flex-col bg-[#1a1b1e] p-4">
      {/* Header & Zoom Controls */}
      <div className="mb-2 flex flex-col px-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-300">Tracks</span>
          <div className="flex items-center space-x-6">
            {/* Cuts Toggle */}
            <div className="flex items-center space-x-2">
              <span className="text-xs text-gray-500">Cuts</span>
              <button
                onClick={() => {
                  setCutsEnabled(!cutsEnabled);
                  commitHistory();
                }}
                className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors ${cutsEnabled ? "bg-blue-500" : "bg-[#383535]"}`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full transition-transform ${cutsEnabled ? "translate-x-4 bg-white" : "translate-x-1 bg-gray-400"}`}
                />
              </button>
            </div>

            {/* Speed Control */}
            <div className="flex items-center space-x-3">
              <span className="text-xs text-gray-500">
                Speed ({playbackRate}x)
              </span>
              <input
                type="range"
                min="0.25"
                max="2"
                step="0.25"
                value={playbackRate}
                onChange={(e) => {
                  const speed = parseFloat(e.target.value);
                  setPlaybackRate(speed);
                  if (playerRef.current) {
                    playerRef.current.playbackRate = speed;
                  }
                }}
                className="w-24 cursor-pointer appearance-none bg-transparent focus:outline-none [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:bg-blue-500 [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-md [&::-moz-range-track]:bg-[#383535] [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-md [&::-webkit-slider-runnable-track]:bg-[#383535] [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-500"
              />
            </div>

            {/* Zoom Control */}
            <div className="flex items-center space-x-3">
              <span className="text-xs text-gray-500">
                Zoom ({Math.round(zoom * 100)}%)
              </span>
              <input
                type="range"
                min="1"
                max="15"
                step="0.5"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-32 cursor-pointer appearance-none bg-transparent focus:outline-none [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:bg-blue-500 [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-md [&::-moz-range-track]:bg-[#383535] [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-md [&::-webkit-slider-runnable-track]:bg-[#383535] [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-500"
              />
            </div>
          </div>
        </div>
        <span className="mt-4 text-[10px] text-gray-500">
          Press <strong>M</strong> to drop marker •{" "}
          <strong>Double-click</strong> to remove • <strong>Shift+M</strong> to
          clear
        </span>
      </div>
      <div className="relative flex">
        {/* Scrollable Area (Timeline & Tracks) */}
        <div className="max-h-[150px] flex-grow overflow-auto [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-700 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2">
          <div
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
            className="relative pb-4 pl-4 pr-4"
          >
            <div className="relative w-full">
              {/* Ruler */}
              <div
                ref={containerRef}
                className="sticky top-0 z-50 mb-2 h-8 cursor-pointer border-b border-gray-700 bg-[#141517]"
                onMouseDown={handleTimelineMouseDown}
              >
                {/* Minor ticks */}
                {minorMarkers.map((m) => (
                  <div
                    key={m}
                    className="absolute top-0 w-px bg-gray-700"
                    style={{ left: `${(m / duration) * 100}%`, height: "4px" }}
                  />
                ))}

                {/* Major ticks with text */}
                {majorMarkers.map((m) => (
                  <div
                    key={m}
                    className="absolute top-0 text-[10px] text-gray-500"
                    style={{
                      left: `${(m / duration) * 100}%`,
                      transform: "translateX(-50%)",
                    }}
                  >
                    <div className="mx-auto mb-1 h-3 w-px bg-gray-500"></div>
                    {formatTime(m)}
                  </div>
                ))}
              </div>

              {/* Playhead */}
              <div
                ref={playheadRef}
                className="pointer-events-none absolute bottom-0 top-0 z-50 w-px bg-blue-500 transition-colors"
                style={{ transform: "translateX(0px)" }}
              />

              {/* Markers */}
              {markers.map((m) => (
                <div
                  key={m.id}
                  className="absolute bottom-0 top-0 z-40 w-px border-l border-dashed border-orange-500"
                  style={{ left: `${(m.time / duration) * 100}%` }}
                >
                  <svg
                    className="absolute -left-[5px] -top-3 h-3 w-[11px] cursor-ew-resize text-orange-500"
                    viewBox="0 0 10 10"
                    fill="currentColor"
                    onMouseDown={(e) => startMarkerDrag(e, m.id)}
                    onDoubleClick={() => {
                      setMarkers((prev) => prev.filter((x) => x.id !== m.id));
                      commitHistory();
                    }}
                  >
                    <polygon points="0,0 10,0 5,10" />
                  </svg>
                </div>
              ))}

              {/* Tracks */}
              <div className="space-y-2">
                {/* Cuts Track Accordion */}
                <div
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${cutsEnabled ? "max-h-[60px] opacity-100" : "max-h-0 opacity-0"}`}
                >
                  <div
                    className="group relative flex h-10 cursor-pointer items-center rounded-md border border-gray-800 bg-[#25262b]"
                    onMouseDown={handleCutsTrackMouseDown}
                  >
                    {/* Watermark */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-600/50">
                        ✂️ Cuts
                      </span>
                    </div>

                    <div className="pointer-events-none absolute inset-0 rounded">
                      {cuts.map((cut) => {
                        const leftPct = (cut.startTime / duration) * 100;
                        const widthPct =
                          ((cut.endTime - cut.startTime) / duration) * 100;

                        return (
                          <div
                            key={cut.id}
                            className="group/cut pointer-events-auto absolute bottom-0 top-0 flex cursor-grab items-center rounded-sm border-x border-red-500/50 bg-red-500/20 transition-all hover:bg-red-500/30 active:cursor-grabbing"
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                            }}
                            onMouseDown={(e) => startCutDrag(e, cut.id, "both")}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setCuts((prev) =>
                                prev.filter((c) => c.id !== cut.id),
                              );
                              commitHistory();
                            }}
                          >
                            {/* Left Handle */}
                            <div
                              className="absolute bottom-0 right-full top-0 z-10 w-3 cursor-col-resize"
                              onMouseDown={(e) =>
                                startCutDrag(e, cut.id, "start")
                              }
                            />
                            {/* Right Handle */}
                            <div
                              className="absolute bottom-0 left-full top-0 z-10 w-3 cursor-col-resize"
                              onMouseDown={(e) =>
                                startCutDrag(e, cut.id, "end")
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {masks.length === 0 && (
                  <div className="flex h-10 items-center justify-center rounded-md border border-dashed border-gray-700 text-xs text-gray-600">
                    No masks added. Draw on video to add masks.
                  </div>
                )}

                {masks.map((mask, index) => {
                  const leftPct = (mask.startTime / duration) * 100;
                  const widthPct =
                    ((mask.endTime - mask.startTime) / duration) * 100;

                  const isHoveredOrDragging = draggingMaskId === mask.id;
                  const guideVisibility = isHoveredOrDragging
                    ? "opacity-100"
                    : "opacity-0 group-hover/mask:opacity-100";

                  const leftOverlaps = masks.some(
                    (m) =>
                      m.id !== mask.id &&
                      (Math.abs(m.startTime - mask.startTime) < 0.05 ||
                        Math.abs(m.endTime - mask.startTime) < 0.05),
                  );

                  const rightOverlaps = masks.some(
                    (m) =>
                      m.id !== mask.id &&
                      (Math.abs(m.startTime - mask.endTime) < 0.05 ||
                        Math.abs(m.endTime - mask.endTime) < 0.05),
                  );

                  const leftColor = leftOverlaps
                    ? "border-green-400"
                    : "border-white/60";
                  const rightColor = rightOverlaps
                    ? "border-green-400"
                    : "border-white/60";

                  return (
                    <div
                      key={mask.id}
                      className="group relative flex h-10 items-center rounded-md border border-gray-800 bg-[#25262b]"
                    >
                      {/* Watermark */}
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-600/50">
                          🎭 Mask {index + 1}
                        </span>
                      </div>

                      <div className="pointer-events-none absolute inset-0 rounded">
                        {/* Draggable Mask Segment */}
                        <div
                          className="group/mask pointer-events-auto absolute bottom-0 top-0 flex cursor-grab items-center rounded-sm border-x border-white bg-white/20 transition-all hover:bg-white/30 active:cursor-grabbing"
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          onMouseDown={(e) => startDrag(e, mask.id, "both")}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setMasks((prev) =>
                              prev.filter((m) => m.id !== mask.id),
                            );
                            commitHistory();
                          }}
                        >
                          {/* Interactive Guide Lines (Shoots upwards to ruler) */}
                          <div
                            className={`pointer-events-none absolute -left-[1px] bottom-full z-10 h-[500px] w-px border-l border-dashed transition-opacity ${guideVisibility} ${leftColor}`}
                          />
                          <div
                            className={`pointer-events-none absolute -right-[1px] bottom-full z-10 h-[500px] w-px border-l border-dashed transition-opacity ${guideVisibility} ${rightColor}`}
                          />

                          {/* Left Handle */}
                          <div
                            className="absolute bottom-0 right-full top-0 z-10 w-3 cursor-col-resize"
                            onMouseDown={(e) => startDrag(e, mask.id, "start")}
                          />
                          {/* Right Handle */}
                          <div
                            className="absolute bottom-0 left-full top-0 z-10 w-3 cursor-col-resize"
                            onMouseDown={(e) => startDrag(e, mask.id, "end")}
                          />
                        </div>
                      </div>
                    </div>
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
