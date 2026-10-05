"use client";

import { useEditorStore } from "@/store/editorStore";
import { Mask, Cut, Marker } from "@/types";
import {
  useEffect,
  useRef,
  useState,
  useCallback,
  useLayoutEffect,
} from "react";
import { useTimelineInteractions } from "@/hooks/useTimelineInteractions";
import { TimelineTrack } from "./timeline/TimelineTrack";
import { TimelineRegion } from "./timeline/TimelineRegion";
import { Toggle } from "@/components/ui/Toggle";
import { Slider } from "@/components/ui/Slider";

interface TimelineProps {
  playerRef: React.MutableRefObject<HTMLVideoElement | null>;
  duration: number;
}

export default function Timeline({ playerRef, duration }: TimelineProps) {
  const {
    masks,
    cuts,
    cutsEnabled,
    markers,
    isCropLocked,
    zoom,
    set: setStore,
  } = useEditorStore();

  const setZoom = useCallback((z: number) => setStore({ zoom: z }), [setStore]);

  const setMasks = useCallback(
    (arg: React.SetStateAction<Mask[]>) => {
      if (typeof arg === "function")
        setStore({ masks: arg(useEditorStore.getState().masks) });
      else setStore({ masks: arg });
    },
    [setStore],
  );

  const setCuts = useCallback(
    (arg: React.SetStateAction<Cut[]>) => {
      if (typeof arg === "function")
        setStore({ cuts: arg(useEditorStore.getState().cuts) });
      else setStore({ cuts: arg });
    },
    [setStore],
  );

  const setCutsEnabled = useCallback(
    (arg: React.SetStateAction<boolean>) => {
      if (typeof arg === "function")
        setStore({ cutsEnabled: arg(useEditorStore.getState().cutsEnabled) });
      else setStore({ cutsEnabled: arg });
    },
    [setStore],
  );

  const setMarkers = useCallback(
    (arg: React.SetStateAction<Marker[]>) => {
      if (typeof arg === "function")
        setStore({ markers: arg(useEditorStore.getState().markers) });
      else setStore({ markers: arg });
    },
    [setStore],
  );
  const [playbackRate, setPlaybackRate] = useState(1);

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  // Center playhead on zoom
  useLayoutEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    const player = playerRef.current;
    if (scrollContainer && player && duration > 0) {
      const playheadPct = player.currentTime / duration;
      const timelineWidth = scrollContainer.scrollWidth;
      const targetScrollLeft =
        playheadPct * timelineWidth - scrollContainer.clientWidth / 2;
      scrollContainer.scrollLeft = targetScrollLeft;
    }
  }, [zoom, duration, playerRef]);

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
    let lastPx: number | undefined;
    let lastTime: number | undefined;
    let exactScrollLeft: number | undefined;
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

      // Keep playhead perfectly locked at its current screen position during playback
      if (!playerRef.current.paused && scrollContainerRef.current) {
        if (lastPx !== undefined && lastTime !== undefined) {
          const dpx = px - lastPx;
          const dTime = targetTime - lastTime;

          // Detect manual scroll by checking if actual scrollLeft differs from our tracked float
          if (
            exactScrollLeft !== undefined &&
            Math.abs(scrollContainerRef.current.scrollLeft - exactScrollLeft) >
              5
          ) {
            exactScrollLeft = scrollContainerRef.current.scrollLeft;
          }

          // Natural playback progression
          if (dTime > 0 && dTime < 0.5) {
            if (exactScrollLeft === undefined)
              exactScrollLeft = scrollContainerRef.current.scrollLeft;
            exactScrollLeft += dpx;
            scrollContainerRef.current.scrollLeft = exactScrollLeft;
          } else if (Math.abs(dTime) >= 0.5) {
            // Jump or seek
            const sl = scrollContainerRef.current.scrollLeft;
            const cw = scrollContainerRef.current.clientWidth;
            if (px < sl || px > sl + cw) {
              exactScrollLeft = Math.max(0, px - cw / 2);
              scrollContainerRef.current.scrollLeft = exactScrollLeft;
            }
          }
        }
      } else {
        exactScrollLeft = undefined;
      }

      lastPx = px;
      lastTime = targetTime;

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

      const deletionThreshold = 0.01;

      let isCutDeleting = false;
      for (const c of cutsRef.current) {
        if (Math.abs(c.endTime - c.startTime) <= deletionThreshold) {
          isCutDeleting = true;
          break;
        }
      }

      let isMaskDeleting = false;
      for (const m of masksRef.current) {
        if (Math.abs(m.endTime - m.startTime) <= deletionThreshold) {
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

      // Update custom scrollbar thumb position
      if (
        customScrollbarThumbRef.current &&
        customScrollbarTrackRef.current &&
        scrollContainerRef.current
      ) {
        const sw = scrollContainerRef.current.scrollWidth;
        const cw = scrollContainerRef.current.clientWidth;
        const sl = scrollContainerRef.current.scrollLeft;

        // Ensure scrollbar is only visible if zoomed in
        if (sw > cw) {
          customScrollbarThumbRef.current.style.display = "block";

          // Match the track width to the client width exactly (no padding)
          customScrollbarTrackRef.current.style.width = `${cw}px`;

          // Clamp sl to prevent overscroll from pushing the thumb out of bounds
          const maxSl = Math.max(0, sw - cw);
          const clampedSl = Math.max(0, Math.min(sl, maxSl));

          const rawWidthPct = (cw / sw) * 100;
          const widthPct = Math.min(100, Math.max(0.1, rawWidthPct));
          const maxLeftPct = 100 - widthPct;
          const leftPct = Math.max(
            0,
            Math.min(maxLeftPct, (clampedSl / sw) * 100),
          );

          customScrollbarThumbRef.current.style.left = `${leftPct}%`;
          customScrollbarThumbRef.current.style.width = `${widthPct}%`;
        } else {
          customScrollbarThumbRef.current.style.display = "none";
        }
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playerRef, duration, zoom]);

  const lastScrubTimeRef = useRef<number | undefined>(undefined);
  const customScrollbarTrackRef = useRef<HTMLDivElement>(null);
  const customScrollbarThumbRef = useRef<HTMLDivElement>(null);

  const handleScrollbarPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!scrollContainerRef.current) return;
    const startX = e.clientX;
    const startScroll = scrollContainerRef.current.scrollLeft;
    const cw = scrollContainerRef.current.clientWidth;
    const sw = scrollContainerRef.current.scrollWidth;

    // The track width is cw. The thumb moves inside this track.
    const multiplier = sw / cw;

    const handleMove = (moveEvent: PointerEvent) => {
      if (!scrollContainerRef.current) return;
      const dx = moveEvent.clientX - startX;
      scrollContainerRef.current.scrollLeft = startScroll + dx * multiplier;
    };

    const handleUp = () => {
      document.removeEventListener("pointermove", handleMove);
      document.removeEventListener("pointerup", handleUp);
      document.removeEventListener("pointercancel", handleUp);
    };

    document.addEventListener("pointermove", handleMove);
    document.addEventListener("pointerup", handleUp);
    document.addEventListener("pointercancel", handleUp);
  };

  const {
    handleTimelineMouseDown,
    handleCutsTrackMouseDown,
    startDrag,
    startCutDrag,
    startMarkerDrag,
    draggingMaskId,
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

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(m > 0 ? 2 : 1, "0");
    const ms = Math.floor((seconds % 1) * 1000);

    // Drop milliseconds if the timeline is zoomed out enough that our major interval is >= 1 second
    if (majorInterval >= 1) {
      return m > 0 ? `${m}:${s}` : `${s}s`;
    }

    // Also drop them if they are exactly 0 and zoom is low
    if (ms === 0 && zoom < 5) {
      return m > 0 ? `${m}:${s}` : `${s}s`;
    }

    const msStr = ms.toString().padStart(3, "0");
    return m > 0 ? `${m}:${s}.${msStr}` : `${s}.${msStr}`;
  };

  // Calculate how many seconds are roughly visible on screen
  // (Assuming a standard screen width, zoom = 1 means full duration is visible)
  const visibleDuration = duration / zoom;

  // We want roughly 5 major markers visible on mobile, and 10 on desktop.
  const maxMarkersVisible =
    typeof window !== "undefined" && window.innerWidth < 640 ? 5 : 10;
  const targetMajor = Math.max(0.1, visibleDuration / maxMarkersVisible);

  // Standard "nice" time intervals in seconds
  const niceIntervals = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  let majorInterval = niceIntervals[niceIntervals.length - 1];

  for (const interval of niceIntervals) {
    // If the target interval is smaller than or close to this nice interval, pick it
    if (targetMajor <= interval * 1.5) {
      majorInterval = interval;
      break;
    }
  }

  // Dynamically calculate the minor interval to ensure ticks are always spaced nicely on screen.
  // We want minor ticks to be at least ~10 physical pixels apart to prevent visual crowding.
  const screenWidth =
    typeof window !== "undefined" ? window.innerWidth || 1000 : 1000;
  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 10 * timePerPixel;

  let minorInterval = majorInterval;
  const majorIndex = niceIntervals.indexOf(majorInterval);

  if (majorIndex > 0) {
    // Loop backwards through smaller nice intervals to find the smallest one that fits
    for (let i = majorIndex - 1; i >= 0; i--) {
      const candidate = niceIntervals[i];
      if (candidate >= minMinorGap) {
        if (
          Math.abs(majorInterval % candidate) < 0.001 ||
          Math.abs((majorInterval % candidate) - candidate) < 0.001
        ) {
          minorInterval = candidate;
        }
      } else {
        break;
      }
    }
  }

  const majorMarkers = [];
  const minorMarkers = [];
  const steps = Math.ceil(duration / minorInterval);

  const textClearanceTime = 60 * timePerPixel;
  const tickClearanceTime = 4 * timePerPixel;

  for (let step = 0; step <= steps; step++) {
    const t = Math.round(step * minorInterval * 10000) / 10000;
    if (t > duration) break;

    // Prevent drawing a regular tick exactly on top of the True End Marker tick line
    if (Math.abs(duration - t) < Math.max(0.001, tickClearanceTime)) {
      continue;
    }

    let isMajor =
      Math.abs(Math.round(t / majorInterval) * majorInterval - t) < 0.001;

    // To prevent text overlap with the True End Marker text, we downgrade any major marker
    // that is physically too close on the screen to a minor marker. This keeps the tick line
    // but removes the text label, avoiding empty gaps while keeping text readable!
    if (isMajor && duration - t < textClearanceTime) {
      isMajor = false;
    }

    if (isMajor) {
      majorMarkers.push(t);
    } else {
      minorMarkers.push(t);
    }
  }

  const [customHeight, setCustomHeight] = useState<number | null>(null);
  const dragStartY = useRef<number | null>(null);
  const startHeight = useRef<number>(0);

  const handleResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    dragStartY.current = e.clientY;
    startHeight.current = customHeight || (window.innerWidth < 640 ? 200 : 240);

    const onMove = (e2: PointerEvent) => {
      if (dragStartY.current === null) return;
      const dy = dragStartY.current - e2.clientY; // swiping up means negative clientY delta, so dy is positive
      const minHeight = window.innerWidth < 640 ? 200 : 240;
      setCustomHeight(
        Math.max(
          minHeight,
          Math.min(window.innerHeight * 0.8, startHeight.current + dy),
        ),
      );
    };

    const onEnd = () => {
      dragStartY.current = null;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);
  };

  return (
    <div
      className={`relative flex shrink-0 select-none flex-col bg-[#1a1b1e] p-2 pt-6 sm:p-4 sm:pt-8 ${!customHeight ? "h-[200px] sm:h-[240px]" : ""}`}
      style={{ height: customHeight ? `${customHeight}px` : undefined }}
    >
      {/* Draggable Resize Handle */}
      <div
        className="absolute left-0 top-0 z-50 flex h-4 w-full cursor-ns-resize touch-none items-center justify-center bg-gray-800/20 hover:bg-gray-700/50"
        onPointerDown={handleResizeStart}
      >
        <div className="h-1 w-12 rounded-full bg-gray-500" />
      </div>

      {/* Header & Zoom Controls */}
      <div className="mb-2 flex flex-col px-2 sm:px-4">
        <div className="flex w-full items-center justify-between gap-2 overflow-hidden py-2 sm:gap-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            {/* Speed Control */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden shrink-0 text-[10px] tabular-nums text-gray-500 sm:inline sm:text-xs">
                Speed ({playbackRate}x)
              </span>
              <span className="shrink-0 text-[10px] tabular-nums text-gray-500 sm:hidden">
                {playbackRate}x
              </span>
              <div className="w-16 sm:w-24">
                <Slider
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
                  className="flex-1"
                />
              </div>
            </div>

            {/* Zoom Control */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden shrink-0 text-[10px] tabular-nums text-gray-500 sm:inline sm:text-xs">
                Zoom ({Math.round(zoom * 100)}%)
              </span>
              <span className="shrink-0 text-[10px] tabular-nums text-gray-500 sm:hidden">
                {Math.round(zoom * 100)}%
              </span>
              <div className="w-16 sm:w-24">
                <Slider
                  min="1"
                  max="15"
                  step="0.5"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="flex-1"
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center">
            {/* Cuts Toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-[10px] text-gray-500 sm:text-xs">Cuts</span>
              <Toggle
                checked={cutsEnabled}
                onCheckedChange={() => setCutsEnabled(!cutsEnabled)}
              />
            </div>
          </div>
        </div>
        <span className="mt-2 hidden text-[10px] text-gray-500 sm:mt-4 sm:block">
          Press <strong>M</strong> to add marker • <strong>Double-click</strong>{" "}
          a marker to remove it • <strong>Shift+M</strong> to clear all markers
        </span>
        <span className="mt-2 block text-[9px] leading-tight text-gray-500 sm:hidden">
          <strong>Double-tap</strong> ruler to add marker •{" "}
          <strong>Long-press</strong> to clear all
        </span>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {/* Custom Horizontal Scrollbar / Minimap Overlay */}
        <div
          ref={customScrollbarTrackRef}
          className={`pointer-events-none absolute left-0 top-[32px] z-[60] transition-all duration-200 ${zoom === 1 ? "h-[1px] bg-gray-700" : "h-2 bg-gray-800/50"}`}
          style={{ width: "100%" }}
        >
          <div
            ref={customScrollbarThumbRef}
            className="pointer-events-auto absolute top-0 h-full cursor-grab touch-none rounded-full bg-gray-600 hover:bg-gray-500 active:cursor-grabbing active:bg-gray-500"
            onPointerDown={handleScrollbarPointerDown}
            style={{ display: zoom === 1 ? "none" : "block" }}
          />
        </div>

        {/* Scrollable Area (Timeline & Tracks) */}
        <div
          ref={scrollContainerRef}
          className={`min-h-0 flex-1 overflow-y-auto overscroll-x-none px-2 sm:px-4 [&::-webkit-scrollbar-corner]:bg-transparent [&::-webkit-scrollbar]:hidden ${zoom === 1 ? "overflow-x-hidden" : "overflow-x-auto"}`}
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
            className="relative flex min-h-full flex-col pb-4"
          >
            <div className="relative flex w-full flex-1 flex-col">
              {/* Ruler Header (Sticky Background) */}
              <div className="sticky top-0 z-50 h-12 w-full bg-[#141517]">
                <div
                  ref={containerRef}
                  className="relative h-8 w-full cursor-pointer touch-none"
                  onPointerDown={handleTimelineMouseDown}
                >
                  {/* Minor ticks */}
                  {minorMarkers.map((m) => (
                    <div
                      key={m}
                      className="absolute top-0 w-px bg-gray-700"
                      style={{
                        left: `${(m / duration) * 100}%`,
                        height: "4px",
                      }}
                    />
                  ))}

                  {/* Major ticks with text */}
                  {majorMarkers.map((m) => (
                    <div
                      key={m}
                      className="absolute top-0"
                      style={{ left: `${(m / duration) * 100}%` }}
                    >
                      <div className="h-[12px] w-px bg-gray-500" />
                      <div
                        className="absolute top-3 text-[10px] text-gray-500"
                        style={{
                          transform:
                            m === 0 ? "translateX(0)" : "translateX(-50%)",
                        }}
                      >
                        {formatTime(m)}
                      </div>
                    </div>
                  ))}

                  {/* True End Marker */}
                  {duration > 0 && (
                    <div
                      key="end-marker"
                      className="absolute top-0"
                      style={{ left: "calc(100% - 1px)" }}
                    >
                      <div className="h-[12px] w-px bg-gray-600" />
                      <div
                        className="absolute top-3 text-[10px] font-medium text-gray-600"
                        style={{ transform: "translateX(-100%)" }}
                      >
                        {formatTime(duration)}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Playhead */}
              <div
                ref={playheadRef}
                className="pointer-events-none absolute bottom-0 top-0 z-50 w-px bg-blue-500 transition-colors"
                style={{ transform: "translateX(0px)" }}
              />

              {/* Markers */}
              {markers.map((m) => {
                const handlePointerDown = (e: React.PointerEvent) => {
                  startMarkerDrag(e, m.id);
                };

                return (
                  <div
                    key={m.id}
                    className="group absolute bottom-0 top-0 z-40 -ml-2 flex w-4 cursor-pointer justify-center"
                    style={{ left: `${(m.time / duration) * 100}%` }}
                  >
                    <div className="h-full w-px border-l border-dashed border-orange-500 group-hover:border-orange-400" />
                    <svg
                      className="absolute -top-3 h-3 w-[11px] cursor-ew-resize text-orange-500 hover:text-orange-400"
                      viewBox="0 0 10 10"
                      fill="currentColor"
                      onPointerDown={handlePointerDown}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setMarkers((prev) => prev.filter((x) => x.id !== m.id));
                      }}
                    >
                      <polygon points="0,0 10,0 5,10" />
                    </svg>
                  </div>
                );
              })}

              {/* Tracks */}
              <div className="space-y-2">
                {/* Cuts Track Accordion */}
                {/* Cuts Track Accordion */}
                <TimelineTrack
                  label="Cuts"
                  emoji="✂️"
                  isVisible={cutsEnabled}
                  onPointerDown={handleCutsTrackMouseDown}
                >
                  {cuts.map((cut) => {
                    const leftPct = (cut.startTime / duration) * 100;
                    const widthPct =
                      ((cut.endTime - cut.startTime) / duration) * 100;

                    return (
                      <TimelineRegion
                        key={cut.id}
                        id={cut.id}
                        leftPct={leftPct}
                        widthPct={widthPct}
                        colorClass="bg-red-500/20"
                        hoverColorClass="hover:bg-red-500/30"
                        borderColorClass="border-red-500/50"
                        onDragBoth={(e, id) => startCutDrag(e, id, "both")}
                        onDragStartHandle={(e, id) =>
                          startCutDrag(e, id, "start")
                        }
                        onDragEndHandle={(e, id) => startCutDrag(e, id, "end")}
                        onDoubleClick={(e, id) => {
                          e.stopPropagation();
                          setCuts((prev) => prev.filter((c) => c.id !== id));
                        }}
                      />
                    );
                  })}
                </TimelineTrack>

                {masks.length === 0 && (
                  <div
                    className={`flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md border border-dashed text-xs ${
                      !isCropLocked
                        ? "cursor-not-allowed border-gray-600 bg-gray-800/30 text-gray-400"
                        : "border-gray-700 text-gray-500"
                    }`}
                  >
                    {!isCropLocked ? (
                      <>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect
                            x="3"
                            y="11"
                            width="18"
                            height="11"
                            rx="2"
                            ry="2"
                          />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        Lock crop area for masking
                      </>
                    ) : (
                      "No masks added. Draw on video to add masks."
                    )}
                  </div>
                )}

                {masks.map((mask, index) => {
                  const leftPct = (mask.startTime / duration) * 100;
                  const widthPct =
                    ((mask.endTime - mask.startTime) / duration) * 100;

                  const isHoveredOrDragging = draggingMaskId === mask.id;

                  const visualThreshold = Math.max(0.05, duration * 0.01);

                  const leftOverlaps = masks.some(
                    (m) =>
                      m.id !== mask.id &&
                      (Math.abs(m.startTime - mask.startTime) <=
                        visualThreshold ||
                        Math.abs(m.endTime - mask.startTime) <=
                          visualThreshold),
                  );
                  const rightOverlaps = masks.some(
                    (m) =>
                      m.id !== mask.id &&
                      (Math.abs(m.startTime - mask.endTime) <=
                        visualThreshold ||
                        Math.abs(m.endTime - mask.endTime) <= visualThreshold),
                  );

                  return (
                    <TimelineTrack
                      key={mask.id}
                      label={`Mask ${index + 1}`}
                      emoji="🎭"
                      isVisible={true}
                    >
                      <TimelineRegion
                        id={mask.id}
                        leftPct={leftPct}
                        widthPct={widthPct}
                        colorClass="bg-white/20"
                        hoverColorClass="hover:bg-white/30"
                        borderColorClass="border-white/50"
                        showGuides={true}
                        guideLeftColorClass={
                          leftOverlaps ? "border-green-400" : "border-white/60"
                        }
                        guideRightColorClass={
                          rightOverlaps ? "border-green-400" : "border-white/60"
                        }
                        isHoveredOrDragging={isHoveredOrDragging}
                        onDragBoth={(e, id) => startDrag(e, id, "both")}
                        onDragStartHandle={(e, id) => startDrag(e, id, "start")}
                        onDragEndHandle={(e, id) => startDrag(e, id, "end")}
                        onDoubleClick={(e, id) => {
                          e.stopPropagation();
                          setMasks((prev) => prev.filter((m) => m.id !== id));
                        }}
                      />
                    </TimelineTrack>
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
