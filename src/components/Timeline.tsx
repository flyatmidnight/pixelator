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

      // --- Phase 1: Reads ---
      let targetTime = playerRef.current?.currentTime || 0;
      if (lastScrubTimeRef.current !== undefined) {
        targetTime = lastScrubTimeRef.current;
      }

      const isPaused = playerRef.current ? playerRef.current.paused : true;
      const width = containerRef.current.clientWidth;

      let sl = 0;
      let cw = 0;
      let sw = 0;
      if (scrollContainerRef.current) {
        sl = scrollContainerRef.current.scrollLeft;
        cw = scrollContainerRef.current.clientWidth;
        sw = scrollContainerRef.current.scrollWidth;
      }

      // --- Phase 2: Compute ---
      const clampedTime = Math.max(0, Math.min(targetTime, duration));
      const pct = duration > 0 ? (clampedTime / duration) * 100 : 0;
      const px = Math.min(
        (clampedTime / duration) * width,
        Math.max(0, width - 1),
      );

      let newScrollLeft: number | undefined;

      // Keep playhead perfectly locked at its current screen position during playback
      if (!isPaused && scrollContainerRef.current && sw > cw) {
        if (lastTime !== undefined) {
          const dTime = targetTime - lastTime;
          const dpx = (dTime / duration) * width;

          // Detect manual scroll by checking if actual scrollLeft differs from our tracked float
          if (
            exactScrollLeft !== undefined &&
            Math.abs(sl - exactScrollLeft) > 5
          ) {
            exactScrollLeft = sl;
          }

          // Natural playback progression
          if (dTime > 0 && dTime < 0.5) {
            if (exactScrollLeft === undefined) {
              exactScrollLeft = sl;
            }
            exactScrollLeft += dpx;
            newScrollLeft = exactScrollLeft;
          } else if (Math.abs(dTime) >= 0.5) {
            // Jump or seek
            if (px < sl || px > sl + cw) {
              exactScrollLeft = Math.max(0, px - cw / 2);
              newScrollLeft = exactScrollLeft;
            }
          }
        }
      } else {
        exactScrollLeft = undefined;
      }

      lastTime = targetTime;

      // Dynamic color snapping indicator
      let alignedCount = 0;
      const epsilon = 0.001;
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

      const playheadColor =
        isCutDeleting || isMaskDeleting
          ? "#4ade80"
          : alignedCount >= 2
            ? "#4ade80"
            : "#3b82f6";

      // Scrollbar calculations
      let thumbDisplay = "none";
      let thumbLeft = "0%";
      let thumbWidth = "100%";

      if (
        customScrollbarThumbRef.current &&
        customScrollbarTrackRef.current &&
        cw > 0 &&
        sw > cw
      ) {
        thumbDisplay = "block";
        const targetSl = newScrollLeft !== undefined ? newScrollLeft : sl;
        const maxSl = Math.max(0, sw - cw);
        const clampedSl = Math.max(0, Math.min(targetSl, maxSl));

        const rawWidthPct = (cw / sw) * 100;
        const widthPct = Math.min(100, Math.max(0.1, rawWidthPct));
        const maxLeftPct = 100 - widthPct;
        const leftPct = Math.max(
          0,
          Math.min(maxLeftPct, (clampedSl / sw) * 100),
        );

        thumbLeft = `${leftPct}%`;
        thumbWidth = `${widthPct}%`;
      }

      // --- Phase 3: Writes ---
      if (playheadRef.current.style.left !== `calc(${pct}% - 0.5px)`) {
        playheadRef.current.style.left = `calc(${pct}% - 0.5px)`;
        playheadRef.current.style.transform = "none";
      }

      if (playheadRef.current.style.backgroundColor !== playheadColor) {
        playheadRef.current.style.backgroundColor = playheadColor;
      }

      if (
        newScrollLeft !== undefined &&
        scrollContainerRef.current &&
        scrollContainerRef.current.scrollLeft !== newScrollLeft
      ) {
        scrollContainerRef.current.scrollLeft = newScrollLeft;
      }

      if (customScrollbarThumbRef.current) {
        if (customScrollbarThumbRef.current.style.display !== thumbDisplay) {
          customScrollbarThumbRef.current.style.display = thumbDisplay;
        }
        if (thumbDisplay === "block") {
          if (customScrollbarThumbRef.current.style.left !== thumbLeft) {
            customScrollbarThumbRef.current.style.left = thumbLeft;
          }
          if (customScrollbarThumbRef.current.style.width !== thumbWidth) {
            customScrollbarThumbRef.current.style.width = thumbWidth;
          }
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

  const formatTime = (
    seconds: number,
    decimals: number = 0,
    interval: number = majorInterval,
  ) => {
    const totalMs = Math.round(seconds * 1000);

    const renderParts = (parts: { val: string; unit: string }[]) => (
      <span className="flex items-baseline justify-center gap-[2px]">
        {parts.map((p, i) => (
          <span key={i} className="flex items-baseline">
            <span className="font-medium tabular-nums">{p.val}</span>
            <span className="ml-[1px] text-[8px] font-normal tracking-wide text-gray-500">
              {p.unit}
            </span>
          </span>
        ))}
      </span>
    );

    if (totalMs === 0) return renderParts([{ val: "0", unit: "s" }]);

    const h = Math.floor(totalMs / 3600000);
    const m = Math.floor((totalMs % 3600000) / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const ms = totalMs % 1000;

    const parts = [];
    if (h > 0) parts.push({ val: h.toString(), unit: "h" });
    if (m > 0) parts.push({ val: m.toString(), unit: "m" });

    const secNum = s + ms / 1000;
    // Only show seconds when:
    // - no higher unit is shown (pure seconds), OR
    // - decimals are requested (sub-second zoom), OR
    // - the grid interval is finer than 60s (ruler is at seconds resolution)
    const hasHigherUnit = parts.length > 0;
    const showSeconds = !hasHigherUnit || decimals > 0 || interval < 60;
    if (showSeconds && (secNum > 0 || !hasHigherUnit || decimals > 0)) {
      const formattedVal =
        decimals === 0
          ? Math.floor(secNum).toString()
          : secNum.toFixed(decimals);
      parts.push({ val: formattedVal, unit: "s" });
    }

    return renderParts(parts);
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
    scrollContainerRef.current?.clientWidth ||
    (typeof window !== "undefined" ? window.innerWidth : 1000);
  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 10 * timePerPixel;

  // Mathematically generalized decimal precision based on grid scale
  let displayDecimals = 0;
  if (majorInterval < 0.05) displayDecimals = 3;
  else if (majorInterval < 0.1) displayDecimals = 2;
  else if (majorInterval < 1) displayDecimals = 1;
  else displayDecimals = 0;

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

  const tickClearanceTime = 4 * timePerPixel;

  for (let step = 0; step <= steps; step++) {
    const t = Math.round(step * minorInterval * 10000) / 10000;
    if (t > duration) break;

    // Prevent drawing a regular tick exactly on top of the True End Marker tick line
    if (Math.abs(duration - t) < Math.max(0.001, tickClearanceTime)) {
      continue;
    }

    const isMajor =
      Math.abs(Math.round(t / majorInterval) * majorInterval - t) < 0.001;

    if (isMajor) {
      majorMarkers.push(t);
    } else {
      minorMarkers.push(t);
    }
  }

  // ── Label-stride: prevent text overlap on narrow screens ─────────────────
  // Estimate the pixel width of one label (chars × ~6px for 10px font).
  // A typical tick label like "1h30m" is ~5 chars → ~30px. Double it for
  // the full collision zone (half of left label + half of right label).
  const sampleLabel =
    majorInterval >= 3600
      ? "1h30m"
      : majorInterval >= 60
        ? "50m"
        : majorInterval >= 1
          ? "59s"
          : "0.9s";
  const estimatedLabelPx = sampleLabel.length * 6 + 4; // rough px width
  const pixelsPerMajorTick = majorInterval / timePerPixel;
  let labelStride = 1;
  while (
    pixelsPerMajorTick / labelStride < estimatedLabelPx &&
    labelStride < 64
  ) {
    labelStride *= 2;
  }
  // ─────────────────────────────────────────────────────────────────────────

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
          className={`pointer-events-none absolute left-2 right-2 top-[32px] z-[60] transition-all duration-200 sm:left-4 sm:right-4 ${zoom === 1 ? "h-[1px] bg-gray-700" : "h-2 bg-gray-800/50"}`}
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
          className={`min-h-0 flex-1 overflow-y-auto overscroll-x-none [&::-webkit-scrollbar-corner]:bg-transparent [&::-webkit-scrollbar]:hidden ${zoom === 1 ? "overflow-x-hidden" : "overflow-x-auto"}`}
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
            className="relative flex min-h-full flex-col px-2 pb-4 sm:px-4"
          >
            <div className="relative flex w-full flex-1 flex-col">
              {/* Ruler Header (Sticky Background) */}
              <div className="sticky top-0 z-50 h-12 w-full bg-[#1a1b1e]">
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
                  {majorMarkers.map((m, index) => {
                    const showLabel = index % labelStride === 0;
                    return (
                      <div
                        key={m}
                        className="absolute top-0"
                        style={{ left: `${(m / duration) * 100}%` }}
                      >
                        <div className="h-[12px] w-px bg-gray-500" />
                        {showLabel && (
                          <div
                            className="absolute top-3 whitespace-nowrap text-[10px] text-gray-500"
                            style={{
                              transform: "translateX(-50%)",
                            }}
                          >
                            {formatTime(m, displayDecimals)}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* True End Marker */}
                  {duration > 0 && (
                    <div
                      key="end-marker"
                      className="absolute top-0"
                      style={{ left: "calc(100% - 1px)" }}
                    >
                      <div className="h-[12px] w-px bg-gray-500" />
                      {(!majorMarkers.length ||
                        duration - majorMarkers[majorMarkers.length - 1] >=
                          48 * timePerPixel) && (
                        <div
                          className="absolute top-3 whitespace-nowrap text-[10px] font-medium text-gray-500"
                          style={{ transform: "translateX(-50%)" }}
                        >
                          {formatTime(duration, displayDecimals)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Playhead */}
              <div
                ref={playheadRef}
                className="pointer-events-none absolute bottom-0 top-0 z-50 w-px bg-blue-500 transition-colors"
                style={{ left: "0%", transform: "none" }}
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
                    className={`relative flex min-h-10 w-full flex-1 items-center rounded-md border border-dashed text-xs ${
                      !isCropLocked
                        ? "cursor-not-allowed border-gray-600 bg-gray-800/30 text-gray-400"
                        : "border-gray-700 text-gray-500"
                    }`}
                  >
                    <div className="sticky left-1/2 h-full w-0">
                      <div className="absolute top-0 flex h-full w-max -translate-x-1/2 items-center justify-center gap-2">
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
                    </div>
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
