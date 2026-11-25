"use client";

import { memo } from "react";
import { Loader2, Check, Download } from "lucide-react";

interface SaveButtonLabelProps {
  isSaving: boolean;
  isSaved: boolean;
  outputUrl: string | null;
  isVideo: boolean;
  transcodedUrl: string | null;
}

export const SaveButtonLabel = memo(function SaveButtonLabel({
  isSaving,
  isSaved,
  outputUrl,
  isVideo,
  transcodedUrl,
}: SaveButtonLabelProps) {
  if (isSaving) {
    return (
      <>
        <span
          key="saving-icon"
          className="flex h-2.5 w-2.5 shrink-0 items-center justify-center sm:h-3 sm:w-3"
        >
          <Loader2 className="h-2.5 w-2.5 animate-spin sm:h-3 sm:w-3" />
        </span>
        <span
          key="saving-text"
          className="translate-y-0 text-[8px] font-bold uppercase leading-none tracking-tight sm:translate-y-[1px] sm:text-[9px]"
        >
          Saving...
        </span>
      </>
    );
  }
  if (isSaved) {
    return (
      <>
        <span
          key="saved-icon"
          className="flex h-2.5 w-2.5 shrink-0 items-center justify-center sm:h-3 sm:w-3"
        >
          <Check className="h-2.5 w-2.5 shrink-0 -translate-y-[0.4px] sm:h-3 sm:w-3 sm:translate-y-[0.6px]" />
        </span>
        <span
          key="saved-text"
          className="translate-y-0 text-[8px] font-bold uppercase leading-none tracking-tight sm:translate-y-[1px] sm:text-[9px]"
        >
          Saved
        </span>
      </>
    );
  }
  if (outputUrl) {
    return (
      <>
        <Download
          key="save-icon"
          className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3"
        />
        <span
          key="save-text"
          className="translate-y-[0.3px] text-[8px] font-bold uppercase leading-none tracking-tight sm:translate-y-[0.5px] sm:text-[9px]"
        >
          Save
        </span>
      </>
    );
  }
  const hasArrow = isVideo && Boolean(transcodedUrl);

  return (
    <>
      <Download
        key="save-icon"
        className="h-2.5 w-2.5 shrink-0 -translate-y-[0.4px] sm:h-3 sm:w-3 sm:translate-y-[0.6px]"
      />
      <span
        key="save-text"
        className={`text-[8px] font-bold uppercase leading-none tracking-tight ${
          hasArrow
            ? "translate-y-[0.35px] sm:translate-y-[1.5px] sm:text-[9px]"
            : "-translate-y-[0.4px] sm:translate-y-[0.5px] sm:text-[9px]"
        }`}
      >
        Save
      </span>
    </>
  );
});
