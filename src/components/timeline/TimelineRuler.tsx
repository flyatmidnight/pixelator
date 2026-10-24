import { memo, useState, useLayoutEffect } from "react";
import { TimelineRulerProps } from "@/utils/types";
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

export const TimelineRuler = memo(function TimelineRuler({
  duration,
  zoom,
  scrollContainerRef,
  containerRef,
  handleTimelineMouseDown,
}: TimelineRulerProps) {
  const [scrollLeft, setScrollLeft] = useState(0);
  const [clientWidth, setClientWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1000,
  );

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateScroll = () => {
      setScrollLeft(el.scrollLeft);
      setClientWidth(el.getBoundingClientRect().width);
    };
    updateScroll();
    el.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => updateScroll());
      resizeObserver.observe(el);
    }

    return () => {
      el.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
      resizeObserver?.disconnect();
    };
  }, [scrollContainerRef, zoom]);

  const visibleDuration = duration / zoom;
  const maxMarkersVisible =
    typeof window !== "undefined" && window.innerWidth < 640 ? 5 : 10;
  const targetMajor = Math.max(0.000001, visibleDuration / maxMarkersVisible);
  const majorInterval = getDynamicInterval(targetMajor);

  const screenWidth =
    scrollContainerRef.current?.getBoundingClientRect().width ||
    clientWidth ||
    (typeof window !== "undefined" ? window.innerWidth : 1000);
  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 8 * timePerPixel; // 8px minimum physical spacing between minor ticks

  const displayDecimals = getDecimals(majorInterval);
  const minorInterval = getMinorInterval(majorInterval, minMinorGap);

  // Viewport virtualization: only generate ticks for the visible window + 20% buffer.
  // 1. When zoom <= 1.05, the entire duration is in view, so virtualization is disabled
  //    to guarantee all ticks from 0s to duration are completely rendered.
  // 2. When zoom > 1.05, content width is calculated mathematically as `screenWidth * zoom`
  //    rather than reading stale DOM `scrollWidth` during render, which causes truncated ticks.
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

  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const contentWidth = timelineContentWidth;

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
        {/* Minor ticks */}
        {minorMarkers.map((m) => {
          const rawPx = duration > 0 ? (m / duration) * contentWidth : 0;
          const tickPx = Math.round(rawPx * dpr) / dpr;
          return (
            <div
              key={m}
              className="absolute top-0 w-px -translate-x-1/2 bg-gray-700"
              style={{
                left: `${tickPx}px`,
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

          const rawPx = duration > 0 ? (m / duration) * contentWidth : 0;
          const tickPx = Math.round(rawPx * dpr) / dpr;

          return (
            <div
              key={m}
              className="absolute top-0"
              style={{ left: `${tickPx}px` }}
            >
              <div className="h-2 w-px -translate-x-1/2 bg-gray-500" />
              {showLabel && (
                <div
                  className="absolute top-2.5 whitespace-nowrap text-[10px] font-medium text-gray-400"
                  style={{ transform: labelTransform }}
                >
                  <span className="flex items-baseline justify-center gap-[2px]">
                    {formatTimeParts(m, displayDecimals, majorInterval).map(
                      (p, i) => (
                        <span key={i} className="flex items-baseline">
                          <span className="font-medium tabular-nums">
                            {p.val}
                          </span>
                          <span className="ml-[1px] text-[8px] font-normal tracking-wide text-gray-500">
                            {p.unit}
                          </span>
                        </span>
                      ),
                    )}
                  </span>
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
                  <span className="flex items-baseline justify-center gap-[2px]">
                    {formatTimeParts(
                      duration,
                      displayDecimals,
                      majorInterval,
                    ).map((p, i) => (
                      <span key={i} className="flex items-baseline">
                        <span className="font-medium tabular-nums">
                          {p.val}
                        </span>
                        <span className="ml-[1px] text-[8px] font-normal tracking-wide text-gray-500">
                          {p.unit}
                        </span>
                      </span>
                    ))}
                  </span>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
});
