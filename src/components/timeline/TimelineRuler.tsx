import { memo, useState, useLayoutEffect } from "react";
import type { TimelineRulerProps, TimeLabelProps } from "@/utils/types";
import {
  getDynamicInterval,
  getMinorInterval,
  calculateRulerTicks,
  calculateLabelStride,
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
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateMetrics = () => {
      setScrollLeft(el.scrollLeft);
      const measured = el.getBoundingClientRect().width;
      if (measured > 0) {
        setContainerWidth(measured);
      } else if (typeof window !== "undefined") {
        setContainerWidth(window.innerWidth);
      }
    };

    updateMetrics();
    el.addEventListener("scroll", updateMetrics, { passive: true });
    window.addEventListener("resize", updateMetrics);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => updateMetrics());
      resizeObserver.observe(el);
      if (containerRef.current) {
        resizeObserver.observe(containerRef.current);
      }
    }

    return () => {
      el.removeEventListener("scroll", updateMetrics);
      window.removeEventListener("resize", updateMetrics);
      resizeObserver?.disconnect();
    };
  }, [scrollContainerRef, containerRef, zoom]);

  const visibleDuration = duration / zoom;
  const isMobile =
    containerWidth < 600 ||
    (typeof window !== "undefined" && window.innerWidth < 640);
  const maxMarkersVisible = isMobile ? 5 : 10;
  const targetMajor = Math.max(0.000001, visibleDuration / maxMarkersVisible);
  const majorInterval = getDynamicInterval(targetMajor);

  const screenWidth =
    containerWidth ||
    (typeof window !== "undefined" ? window.innerWidth : 1000);
  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 8 * timePerPixel;

  const displayDecimals = getDecimals(majorInterval);
  const minorInterval = getMinorInterval(majorInterval, minMinorGap);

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

  const sampleLabel = formatTimePlain(
    visibleEndTime,
    displayDecimals,
    majorInterval,
  );
  const estimatedLabelPx =
    measureTextWidth(sampleLabel, "500 10px sans-serif") + 12;
  const pixelsPerMajorTick = majorInterval / timePerPixel;
  const labelStride = calculateLabelStride(
    pixelsPerMajorTick,
    estimatedLabelPx,
  );

  return (
    <div
      data-timeline-ruler
      className="sticky top-0 z-50 h-8 w-full bg-[#1a1b1e]"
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
          const absoluteIndex = Math.round(m / majorInterval);
          const showLabel = absoluteIndex % labelStride === 0;
          const isAtStart = m === 0;
          const isAtEnd = duration > 0 && (duration - m) / duration < 0.01;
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
                  isAtStart
                    ? "translate-x-0"
                    : isAtEnd
                      ? "-translate-x-full"
                      : "-translate-x-1/2"
                }`}
              />
              {showLabel && (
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
              )}
            </div>
          );
        })}

        {/* Ending duration marker */}
        {duration > 0 && (
          <div
            className="absolute top-0 z-10"
            style={{ left: "100%", transform: "translateX(-1px)" }}
          >
            <div className="h-2.5 w-px bg-gray-400" />
            {majorMarkers.length > 0 &&
              (duration - majorMarkers[majorMarkers.length - 1]) /
                majorInterval >
                0.2 && (
                <div
                  className="absolute top-2.5 whitespace-nowrap text-[10px] font-medium text-gray-500"
                  style={{ transform: "translateX(-100%)" }}
                >
                  <TimeLabel
                    time={duration}
                    decimals={displayDecimals}
                    interval={majorInterval}
                  />
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
});
