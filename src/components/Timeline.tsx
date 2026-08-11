"use client";

import { useEffect, useRef, useState } from "react";
import { Mask } from "@/app/page";

interface TimelineProps {
  masks: Mask[];
  setMasks: React.Dispatch<React.SetStateAction<Mask[]>>;
  playerRef: React.MutableRefObject<HTMLVideoElement | null>;
  duration: number;
}

export default function Timeline({
  masks,
  setMasks,
  playerRef,
  duration,
}: TimelineProps) {
  const [zoom, setZoom] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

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
      const px = (targetTime / duration) * width;
      playheadRef.current.style.transform = `translateX(${px}px)`;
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
  const draggingTypeRef = useRef<"start" | "end" | "both" | null>(null);
  const dragStartOffsetRef = useRef<number>(0);
  const lastScrubTimeRef = useRef<number | undefined>(undefined);
  const lastVideoSeekRef = useRef<number>(0);

  const startDrag = (
    e: React.MouseEvent,
    id: string,
    type: "start" | "end" | "both",
  ) => {
    e.stopPropagation();
    draggingIdRef.current = id;
    draggingTypeRef.current = type;
    dragStartOffsetRef.current = e.clientX;
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!containerRef.current || duration <= 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      const timeAtCursor = (x / rect.width) * duration;

      // Throttle heavy native video seeks
      const seekVideo = (time: number) => {
        const now = performance.now();
        if (now - lastVideoSeekRef.current > 60 && playerRef.current) {
          playerRef.current.currentTime = time;
          lastVideoSeekRef.current = now;
        }
      };

      // Timeline Scrubbing
      if (isScrubbingRef.current && playerRef.current) {
        lastScrubTimeRef.current = timeAtCursor;
        seekVideo(timeAtCursor);
      }

      // Mask Dragging
      if (draggingIdRef.current && draggingTypeRef.current) {
        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== draggingIdRef.current) return m;

            if (draggingTypeRef.current === "start") {
              const newStart = Math.max(
                0,
                Math.min(timeAtCursor, m.endTime - 0.1),
              );
              lastScrubTimeRef.current = newStart;
              seekVideo(newStart);
              return { ...m, startTime: newStart };
            }
            if (draggingTypeRef.current === "end") {
              const newEnd = Math.max(
                m.startTime + 0.1,
                Math.min(timeAtCursor, duration),
              );
              lastScrubTimeRef.current = newEnd;
              seekVideo(newEnd);
              return { ...m, endTime: newEnd };
            }
            if (draggingTypeRef.current === "both") {
              const dt =
                ((e.clientX - dragStartOffsetRef.current) / rect.width) *
                duration;
              dragStartOffsetRef.current = e.clientX;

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
    };

    const onMouseUp = () => {
      // If we were scrubbing, ensure the final video frame perfectly matches the drop location
      if (
        (isScrubbingRef.current || draggingIdRef.current) &&
        lastScrubTimeRef.current !== undefined &&
        playerRef.current
      ) {
        playerRef.current.currentTime = lastScrubTimeRef.current;
      }

      isScrubbingRef.current = false;
      draggingIdRef.current = null;
      draggingTypeRef.current = null;
      lastScrubTimeRef.current = undefined;
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [duration, setMasks, playerRef]);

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
    <div className="mt-4 flex select-none flex-col rounded-xl border border-gray-800 bg-[#1a1b1e] p-4 shadow-lg">
      {/* Header & Zoom Controls */}
      <div className="mb-4 flex items-center justify-between pl-28 pr-4">
        <span className="text-sm font-medium text-gray-300">Tracks</span>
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
            className="w-32 accent-blue-500"
          />
        </div>
      </div>

      <div className="relative flex">
        {/* Fixed Left Sidebar (Labels) */}
        <div className="z-10 w-28 flex-shrink-0 border-r border-gray-800 bg-[#1a1b1e] pb-4">
          <div className="mb-2 h-8" /> {/* Empty space for ruler */}
          <div className="space-y-2">
            {masks.length === 0 && <div className="h-10" />}
            {masks.map((mask, i) => (
              <div
                key={`label-${mask.id}`}
                className="flex h-10 items-center pr-2"
              >
                <span className="truncate text-xs text-gray-400">
                  Area {i + 1}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable Right Area (Timeline & Tracks) */}
        <div className="flex-grow overflow-x-auto overflow-y-hidden">
          <div
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
            className="relative pb-4 pl-4 pr-4"
          >
            {/* Ruler */}
            <div
              ref={containerRef}
              className="relative mb-2 h-8 cursor-pointer border-b border-gray-700"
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

              {/* Playhead */}
              <div
                ref={playheadRef}
                className="pointer-events-none absolute bottom-[-500px] top-0 z-50 w-px bg-white"
                style={{ transform: "translateX(0px)" }}
              >
                <div className="h-3 w-3 -translate-x-[5px] -translate-y-1 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]" />
              </div>
            </div>

            {/* Tracks */}
            <div className="space-y-2">
              {masks.length === 0 && (
                <div className="flex h-10 items-center justify-center rounded-md border border-dashed border-gray-700 text-xs text-gray-600">
                  No masks added. Draw on video to add masks.
                </div>
              )}

              {masks.map((mask) => {
                const leftPct = (mask.startTime / duration) * 100;
                const widthPct =
                  ((mask.endTime - mask.startTime) / duration) * 100;

                return (
                  <div
                    key={mask.id}
                    className="group relative flex h-10 items-center rounded-md border border-gray-800 bg-[#25262b]"
                  >
                    <div className="absolute inset-0 overflow-hidden rounded bg-[#1a1b1e]">
                      {/* Draggable Mask Segment */}
                      <div
                        className="absolute bottom-0 top-0 flex cursor-grab items-center rounded-sm border-x-2 border-white bg-white/20 transition-all hover:bg-white/30 active:cursor-grabbing"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        onMouseDown={(e) => startDrag(e, mask.id, "both")}
                      >
                        {/* Left Handle */}
                        <div
                          className="absolute -left-2 bottom-0 top-0 z-10 w-4 cursor-col-resize"
                          onMouseDown={(e) => startDrag(e, mask.id, "start")}
                        />
                        {/* Right Handle */}
                        <div
                          className="absolute -right-2 bottom-0 top-0 z-10 w-4 cursor-col-resize"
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
  );
}
