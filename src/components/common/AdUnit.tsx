"use client";

import { useEffect, useRef, useState } from "react";

export function AdUnit({
  slot,
  format = "auto",
  wrapperClassName = "",
  onFill,
}: {
  slot: string;
  format?: "auto" | "horizontal" | "vertical" | "autorelaxed";
  wrapperClassName?: string;
  onFill?: () => void;
}) {
  const insRef = useRef<HTMLModElement>(null);
  const [isFilled, setIsFilled] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [adSimulationMode, setAdSimulationMode] = useState<
    "none" | "unfilled" | "filled"
  >("none");
  const isDev = process.env.NODE_ENV === "development";
  const onFillRef = useRef(onFill);
  onFillRef.current = onFill;

  useEffect(() => {
    if (isFilled) {
      onFillRef.current?.();
    }
  }, [isFilled]);

  useEffect(() => {
    const sim = isDev
      ? new URLSearchParams(window.location.search).get("adSim")
      : null;

    if (sim === "unfilled") {
      setAdSimulationMode("unfilled");
      const t = setTimeout(() => setIsCollapsed(true), 1200);
      return () => clearTimeout(t);
    }
    if (sim === "filled") {
      setAdSimulationMode("filled");
      setIsFilled(true);
      return;
    }

    const el = insRef.current;
    if (!el) return;

    const observer = new MutationObserver(() => {
      const status = el.dataset.adStatus;
      if (status === "filled") {
        setIsFilled(true);
      } else if (status === "unfilled") {
        setIsCollapsed(true);
      }
    });
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["data-ad-status"],
    });

    const fallbackTimer = setTimeout(() => {
      if (el.dataset.adStatus !== "filled") {
        setIsCollapsed(true);
      }
    }, 3000);

    const raf = requestAnimationFrame(() => {
      if (el.offsetWidth === 0 || el.dataset.adStatus) return;
      try {
        const win = window as unknown as { adsbygoogle?: unknown[] };
        (win.adsbygoogle = win.adsbygoogle || []).push({});
      } catch {
        setIsCollapsed(true);
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fallbackTimer);
      observer.disconnect();
    };
  }, [isDev]);

  if (isCollapsed) return null;

  if (isDev && adSimulationMode !== "none") {
    return (
      <div className={wrapperClassName}>
        <div
          className={`flex w-full items-center justify-center rounded border text-xs font-medium transition-opacity duration-200 ${
            adSimulationMode === "unfilled"
              ? "border-dashed border-gray-500 bg-gray-900 text-gray-400"
              : "border-gray-300 bg-white text-gray-700"
          }`}
          style={{
            height:
              format === "horizontal" || format === "auto" ? "90px" : "300px",
          }}
        >
          {adSimulationMode === "unfilled"
            ? `AdUnit (${slot}) · unfilled (collapsing...)`
            : adSimulationMode === "filled"
              ? `AdUnit (${slot} · ${format}) · filled`
              : `AdUnit (${slot} · ${format})`}
        </div>
      </div>
    );
  }

  return (
    <div className={isFilled ? wrapperClassName : "h-0 overflow-hidden"}>
      <ins
        ref={insRef}
        className={`adsbygoogle transition-opacity duration-200 ${isFilled ? "opacity-100" : "opacity-0"}`}
        style={
          format === "horizontal"
            ? {
                display: "block",
                width: "100%",
                height: "90px",
                background: "transparent",
              }
            : format === "autorelaxed" || format === "auto"
              ? {
                  display: "block",
                  width: "100%",
                  background: "transparent",
                }
              : {
                  display: "block",
                  width: "100%",
                  height: "300px",
                  background: "transparent",
                }
        }
        data-ad-format={format}
        data-full-width-responsive={format === "auto" ? "true" : undefined}
        data-ad-client="ca-pub-6854605448027178"
        data-ad-slot={slot}
      />
    </div>
  );
}
