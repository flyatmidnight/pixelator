"use client";

import { memo } from "react";
import { Loader2, Download, Check } from "lucide-react";

interface SaveButtonLabelProps {
  isSaving: boolean;
  isExported?: boolean;
  isInitializing?: boolean;
}

export const SaveButtonLabel = memo(function SaveButtonLabel({
  isSaving,
  isExported = false,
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
  if (isExported) {
    return (
      <>
        <span
          key="exported-icon"
          className="flex h-2.5 w-2.5 shrink-0 translate-y-[1px] items-center justify-center sm:h-3 sm:w-3"
        >
          <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
        </span>
        <span
          key="exported-text"
          className="-ml-0.5 translate-y-[1px] text-[8px] font-bold uppercase leading-none tracking-tight"
        >
          Exported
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
