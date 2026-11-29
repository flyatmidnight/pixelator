"use client";

import { memo } from "react";
import { Loader2, Download } from "lucide-react";

interface SaveButtonLabelProps {
  isSaving: boolean;
  isInitializing?: boolean;
}

export const SaveButtonLabel = memo(function SaveButtonLabel({
  isSaving,
  isInitializing = false,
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
  return (
    <>
      {isInitializing ? (
        <span
          key="init-icon"
          className="flex h-2.5 w-2.5 shrink-0 items-center justify-center sm:h-3 sm:w-3 sm:translate-y-[0.6px]"
        >
          <Loader2 className="h-2.5 w-2.5 animate-spin sm:h-3 sm:w-3" />
        </span>
      ) : (
        <Download
          key="save-icon"
          className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3 sm:translate-y-[0.6px]"
        />
      )}
      <span
        key="save-text"
        className="translate-y-[1px] text-[8px] font-bold uppercase leading-none tracking-tight sm:text-[9px]"
      >
        Save
      </span>
    </>
  );
});
