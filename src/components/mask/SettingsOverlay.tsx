"use client";

import { useEditorStore } from "@/store/editorStore";
import { SettingsOverlayProps } from "@/utils/types";
import { useSettingsState } from "@/hooks/useSettingsState";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { MobileDrawer } from "./MobileDrawer";
import { DesktopDropdown } from "./DesktopDropdown";

export function SettingsOverlay({ selectedMaskId }: SettingsOverlayProps) {
  const {
    isCropLocked,
    masks,
    isProcessing,
    globalLoadingState,
    selfHealingState,
  } = useEditorStore(
    "isCropLocked",
    "masks",
    "isProcessing",
    "globalLoadingState",
    "selfHealingState",
  );
  const isDesktop = useIsDesktop();
  const state = useSettingsState(selectedMaskId);

  if (
    !isCropLocked ||
    masks.length === 0 ||
    isProcessing ||
    globalLoadingState ||
    selfHealingState
  ) {
    return null;
  }

  return (
    <div data-mask-settings className="contents">
      {isDesktop ? <DesktopDropdown {...state} /> : <MobileDrawer {...state} />}
    </div>
  );
}
