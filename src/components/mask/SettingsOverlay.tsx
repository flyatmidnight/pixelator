"use client";

import { useEditorStore } from "@/store/editorStore";
import { SettingsOverlayProps } from "@/utils/types";
import { useSettingsState } from "@/hooks/useSettingsState";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { MobileDrawer } from "./MobileDrawer";
import { DesktopDropdown } from "./DesktopDropdown";

export function SettingsOverlay({ selectedMaskId }: SettingsOverlayProps) {
  const isCropLocked = useEditorStore((s) => s.isCropLocked);
  const masksLength = useEditorStore((s) => s.masks.length);
  const isDesktop = useIsDesktop();
  const state = useSettingsState(selectedMaskId);

  if (!isCropLocked || masksLength === 0) return null;

  return (
    <div data-mask-settings className="contents">
      {isDesktop ? <DesktopDropdown {...state} /> : <MobileDrawer {...state} />}
    </div>
  );
}
