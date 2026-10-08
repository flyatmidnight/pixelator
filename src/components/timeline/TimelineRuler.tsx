import React from "react";

interface TimelineRulerProps {
  duration: number;
  zoom: number;
  scrollContainerRef: React.RefObject<HTMLDivElement>;
  containerRef: React.RefObject<HTMLDivElement>;
  handleTimelineMouseDown: (e: React.PointerEvent<HTMLDivElement>) => void;
}

export const TimelineRuler: React.FC<TimelineRulerProps> = ({
  duration,
  zoom,
  scrollContainerRef,
  containerRef,
  handleTimelineMouseDown,
}) => {
  const formatTime = (
    seconds: number,
    decimals: number = 0,
    interval: number = 1,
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

  const visibleDuration = duration / zoom;
  const maxMarkersVisible =
    typeof window !== "undefined" && window.innerWidth < 640 ? 5 : 10;
  const targetMajor = Math.max(0.1, visibleDuration / maxMarkersVisible);

  const niceIntervals = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  let majorInterval = niceIntervals[niceIntervals.length - 1];

  for (const interval of niceIntervals) {
    if (targetMajor <= interval * 1.5) {
      majorInterval = interval;
      break;
    }
  }

  const screenWidth =
    scrollContainerRef.current?.clientWidth ||
    (typeof window !== "undefined" ? window.innerWidth : 1000);
  const timePerPixel = visibleDuration / screenWidth;
  const minMinorGap = 10 * timePerPixel;

  let displayDecimals = 0;
  if (majorInterval < 0.05) displayDecimals = 3;
  else if (majorInterval < 0.1) displayDecimals = 2;
  else if (majorInterval < 1) displayDecimals = 1;
  else displayDecimals = 0;

  let minorInterval = majorInterval;
  const majorIndex = niceIntervals.indexOf(majorInterval);

  if (majorIndex > 0) {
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

  const sampleLabel =
    majorInterval >= 3600
      ? "1h30m"
      : majorInterval >= 60
        ? "50m"
        : majorInterval >= 1
          ? "59s"
          : "0.9s";
  const estimatedLabelPx = sampleLabel.length * 6 + 4;
  const pixelsPerMajorTick = majorInterval / timePerPixel;
  let labelStride = 1;
  while (
    pixelsPerMajorTick / labelStride < estimatedLabelPx &&
    labelStride < 64
  ) {
    labelStride *= 2;
  }

  return (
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
                  style={{ transform: "translateX(-50%)" }}
                >
                  {formatTime(m, displayDecimals, majorInterval)}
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
                {formatTime(duration, displayDecimals, majorInterval)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
