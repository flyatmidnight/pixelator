import { memo, useState, useLayoutEffect } from "react";
import type { TimelineRulerProps, TimeLabelProps } from "@/utils/types";
import {
  getDynamicInterval,
  getMinorInterval,
  calculateRulerTicks,
} from "@/utils/timeline";
import {
  formatTimeParts,
  formatTimePlain,
  getDecimals,
} from "@/utils/formatters";
import { measureTextWidth } from "@/utils/libs";

function TimeLabel({ time, decimals, interval }: TimeLabelProps) {
  return (
    <span className="flex items-baseline justify-center gap-[2px]">
      {formatTimeParts(time, decimals, interval).map((p, i) => (
        <span key={i} className="flex items-baseline">
          <span className="font-medium tabular-nums">{p.val}</span>
          <span className="ml-[1px] text-[8px] font-normal tracking-wide text-gray-500">
            {p.unit}
          </span>
        </span>
      ))}
    </span>
  );
}

export const TimelineRuler = memo(function TimelineRuler({
  duration,
  zoom,
  scrollContainerRef,
  containerRef,
  handleTimelineMouseDown,
}: TimelineRulerProps) {
  const [scrollLeft, setScrollLeft] = useState(0);
  const [containerWidth, setContainerWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1000,
  );

  useLayoutEffect(() => {
    const updateMetrics = () => {
      const el = scrollContainerRef.current;
      if (el) {
        setScrollLeft(el.scrollLeft);
        const measured = el.getBoundingClientRect().width;
        if (measured > 0) {
          setContainerWidth(measured);
          return;
        }
      }
      if (containerRef.current) {
        const measured = containerRef.current.getBoundingClientRect().width;
        if (measured > 0) {
          setContainerWidth(measured / zoom);
          return;
        }
      }
      if (typeof window !== "undefined") {
        setContainerWidth(window.innerWidth);
      }
    };

    updateMetrics();

    const el = scrollContainerRef.current;
    if (el) {
      el.addEventListener("scroll", updateMetrics, { passive: true });
    }
    window.addEventListener("resize", updateMetrics);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.contentRect.width;
          if (width > 0) {
            if (entry.target === containerRef.current) {
              setContainerWidth(width / zoom);
            } else {
              setContainerWidth(width);
            }
          }
        }
        updateMetrics();
      });
      if (el) resizeObserver.observe(el);
      if (containerRef.current) resizeObserver.observe(containerRef.current);
    }

    return () => {
      if (el) el.removeEventListener("scroll", updateMetrics);
      window.removeEventListener("resize", updateMetrics);
      resizeObserver?.disconnect();
    };
  }, [scrollContainerRef, containerRef, zoom]);

  const visibleDuration = duration / zoom;
  const screenWidth =
    containerWidth ||
    (typeof window !== "undefined" ? window.innerWidth : 1000);

  const isMobile =
    screenWidth < 600 ||
    (typeof window !== "undefined" && window.innerWidth < 640);
  const minSlot = isMobile ? 50 : 75;
  const isSubSecond = visibleDuration < 3.5;
  const sampleLabel = formatTimePlain(visibleDuration, isSubSecond ? 1 : 0, 1);
  const sampleTextWidth = measureTextWidth(sampleLabel, "500 10px sans-serif");
  const slotWidth = Math.max(minSlot, sampleTextWidth / 0.35);
  const maxMarkersVisible = Math.max(2, Math.floor(screenWidth / slotWidth));

  const targetMajor = Math.max(0.000001, visibleDuration / maxMarkersVisible);
  const majorInterval = getDynamicInterval(targetMajor);

  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 8 * timePerPixel;
  const minorInterval = getMinorInterval(majorInterval, minMinorGap);
  const displayDecimals = getDecimals(majorInterval);

  // Virtualize ticks for visible window + buffer
  const isVirtual = zoom > 1.05;
  const timelineContentWidth = screenWidth * zoom;
  const currentScrollLeft = Math.max(
    0,
    Math.min(scrollLeft, Math.max(0, timelineContentWidth - screenWidth)),
  );

  const visibleStartTime = isVirtual
    ? Math.max(
        0,
        (currentScrollLeft / timelineContentWidth) * duration -
          visibleDuration * 0.2,
      )
    : 0;

  const visibleEndTime = isVirtual
    ? Math.min(
        duration,
        ((currentScrollLeft + screenWidth) / timelineContentWidth) * duration +
          visibleDuration * 0.2,
      )
    : duration;

  const startStep = Math.max(0, Math.floor(visibleStartTime / minorInterval));
  const endStep = Math.min(
    Math.ceil(duration / minorInterval),
    Math.ceil(visibleEndTime / minorInterval),
  );

  const { majorMarkers, minorMarkers } = calculateRulerTicks({
    duration,
    majorInterval,
    minorInterval,
    startStep,
    endStep,
    timePerPixel,
  });

  const maxLabelWidth = Math.max(
    sampleTextWidth,
    measureTextWidth(
      formatTimePlain(visibleEndTime, displayDecimals, majorInterval),
      "500 10px sans-serif",
    ),
  );

  return (
    <div
      data-timeline-ruler
      className="sticky top-0 z-30 h-8 w-full bg-[#1a1b1e]"
    >
      <div
        ref={containerRef}
        className="relative h-7 w-full cursor-pointer touch-none"
        onPointerDown={handleTimelineMouseDown}
      >
        {minorMarkers.map((m) => {
          const leftPct = duration > 0 ? (m / duration) * 100 : 0;
          return (
            <div
              key={m}
              className="absolute top-0 w-px -translate-x-1/2 bg-gray-700"
              style={{
                left: `${leftPct}%`,
                height: "4px",
              }}
            />
          );
        })}

        {/* Major ticks with text */}
        {majorMarkers.map((m) => {
          const isAtStart = m === 0;
          const pxToEnd = (duration - m) / timePerPixel;
          const isAtEnd = pxToEnd < maxLabelWidth / 2;
          const labelTransform = isAtStart
            ? "translateX(0)"
            : isAtEnd
              ? "translateX(-100%)"
              : "translateX(-50%)";

          const leftPct = duration > 0 ? (m / duration) * 100 : 0;

          return (
            <div
              key={m}
              className="absolute top-0"
              style={{ left: `${leftPct}%` }}
            >
              <div
                className={`h-2 w-px bg-gray-500 ${
                  m === 0 ? "translate-x-0" : "-translate-x-1/2"
                }`}
              />
              <div
                className="absolute top-2.5 whitespace-nowrap text-[10px] font-medium text-gray-400"
                style={{ transform: labelTransform }}
              >
                <TimeLabel
                  time={m}
                  decimals={displayDecimals}
                  interval={majorInterval}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
