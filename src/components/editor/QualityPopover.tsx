"use client";

import { memo } from "react";
import { Button } from "@/components/common/Button";
import { Video, Film, ChevronRight } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";

export interface QualityPopoverProps {
  popoverRef: React.RefObject<HTMLDivElement>;
  proxyBitrateMbps?: number | null;
  proxyFps?: number | null;
  originalBitrateMbps?: number | null;
  originalFps?: number | null;
  videoWidth?: number;
  videoHeight?: number;
  duration?: number;
  hasEdits?: boolean;
  onSelectQuality: (quality: "standard" | "original") => void;
}

export const QualityPopover = memo(function QualityPopover({
  popoverRef,
  proxyBitrateMbps,
  proxyFps,
  originalBitrateMbps,
  originalFps,
  videoWidth,
  videoHeight,
  duration,
  hasEdits: propHasEdits,
  onSelectQuality,
}: QualityPopoverProps) {
  const { masks, cuts, cutsEnabled, cropBox } = useEditorStore(
    "masks",
    "cuts",
    "cutsEnabled",
    "cropBox",
  );

  const effectiveFps = proxyFps || originalFps || 30;

  const videoEl =
    typeof document !== "undefined" ? document.querySelector("video") : null;
  const vWidth = videoWidth || videoEl?.videoWidth || 0;
  const vHeight = videoHeight || videoEl?.videoHeight || 0;
  const vDur = duration || videoEl?.duration || 1;

  let cropFactor = 1;
  if (cropBox && vWidth > 0 && vHeight > 0) {
    const areaRatio = (cropBox.width * cropBox.height) / (vWidth * vHeight);
    if (areaRatio > 0 && areaRatio < 0.98) {
      cropFactor = Math.max(0.2, Math.pow(areaRatio, 0.75));
    }
  }

  let maskFactor = 1;
  if (masks.length > 0 && vWidth > 0 && vHeight > 0) {
    const frameArea = vWidth * vHeight;
    let reduction = 0;
    for (const m of masks) {
      const areaFrac = (m.width * m.height) / frameArea;
      const durFrac = Math.max(0.1, (m.endTime - m.startTime) / vDur);
      reduction += areaFrac * durFrac * 0.25;
    }
    maskFactor = Math.max(0.85, 1 - Math.min(0.12, reduction));
  }

  const hasEdits = Boolean(
    propHasEdits ||
    (cutsEnabled && cuts.length > 0) ||
    masks.length > 0 ||
    cropFactor < 0.98,
  );

  // Universal dynamic bitrate calculations:
  // Original is derived directly from the probed container bitrate of the uploaded video.
  const originalBase =
    originalBitrateMbps && originalBitrateMbps > 0 ? originalBitrateMbps : null;
  const originalVal = originalBase
    ? Math.max(0.5, originalBase * (hasEdits ? cropFactor * maskFactor : 1))
    : null;
  const originalBitrate = originalVal
    ? `~${originalVal.toFixed(1)} Mbps`
    : "Native";

  // Standard is derived from the real generated proxy bitrate for this video,
  // or universally ~63% of original (CRF 22 -> CRF 26 theoretical curve), scaled by active edits.
  const standardBase =
    proxyBitrateMbps && proxyBitrateMbps > 0
      ? hasEdits
        ? proxyBitrateMbps * 0.88
        : proxyBitrateMbps
      : originalBase
        ? originalBase * 0.63
        : null;
  const standardVal = standardBase
    ? Math.max(0.5, standardBase * cropFactor * maskFactor)
    : null;
  const standardBitrate = standardVal
    ? `~${standardVal.toFixed(1)} Mbps`
    : "Standard";

  const qualityOptions = [
    {
      key: "standard" as const,
      label: "Standard",
      bitrate: standardBitrate,
      fps: effectiveFps,
      icon: Video,
      iconBg: "bg-blue-500/15",
      iconColor: "text-blue-400",
      iconClass: "translate-x-[0.5px]",
    },
    {
      key: "original" as const,
      label: "Original",
      bitrate: originalBitrate,
      fps: originalFps || effectiveFps,
      icon: Film,
      iconBg: "bg-purple-500/15",
      iconColor: "text-purple-400",
      iconClass: "",
    },
  ];

  return (
    <div
      ref={popoverRef}
      className="absolute bottom-full right-0 z-[110] mb-2.5 w-max rounded-lg border border-gray-800 bg-[#1a1b1e] p-1 shadow-2xl backdrop-blur-xl sm:mb-1.5 sm:p-1.5"
    >
      <div className="px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-gray-400 sm:px-2.5 sm:text-[8.5px]">
        Quality{" "}
        <span className="font-normal text-gray-500">(Bitrate, Framerate)</span>
      </div>

      <div className="mt-0.5 flex flex-col gap-0.5 sm:mt-1 sm:gap-1">
        {qualityOptions.map(
          ({
            key,
            label,
            bitrate,
            fps,
            icon: Icon,
            iconBg,
            iconColor,
            iconClass,
          }) => (
            <Button
              key={key}
              variant="none"
              size="none"
              type="button"
              onClick={() => onSelectQuality(key)}
              className="group flex min-h-[28px] w-full items-center gap-1.5 rounded px-2 py-1 text-left transition-colors hover:bg-white/10 active:bg-white/15 sm:min-h-[32px] sm:gap-2 sm:px-2.5 sm:py-1.5"
            >
              <div
                className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full sm:h-4 sm:w-4 ${iconBg}`}
              >
                <Icon
                  className={`block h-2 w-2 shrink-0 sm:h-2.5 sm:w-2.5 ${iconColor} ${iconClass}`}
                />
              </div>
              <span className="flex-1 whitespace-nowrap text-[11px] font-medium text-white sm:text-xs">
                {label}{" "}
                <span className="text-[9px] font-normal text-gray-400 sm:text-[10px]">
                  ({bitrate}, {fps} fps)
                </span>
              </span>
              <ChevronRight className="ml-1 h-2.5 w-2.5 shrink-0 text-gray-500 transition-colors group-hover:text-gray-300 sm:ml-1.5 sm:h-3 sm:w-3" />
            </Button>
          ),
        )}
      </div>
    </div>
  );
});
