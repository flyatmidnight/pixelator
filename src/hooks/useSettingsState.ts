import { useState, useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import {
  Mask,
  MaskType,
  ActiveSettings,
  EditorStoreState,
  SettingsState,
} from "@/utils/types";

const OPEN_MASK_SETTINGS_EVENT = "pixelator:open-mask-settings";

export const openMaskSettings = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_MASK_SETTINGS_EVENT));
  }
};

export function useSettingsState(selectedMaskId: string | null): SettingsState {
  const set = useEditorStore((s) => s.set);

  const activeMaskId = useEditorStore((s) =>
    selectedMaskId
      ? selectedMaskId
      : s.masks.length === 1
        ? s.masks[0].id
        : null,
  );

  const currentSettings = useEditorStore(
    (s: EditorStoreState): ActiveSettings => {
      const active = activeMaskId
        ? s.masks.find((m: Mask) => m.id === activeMaskId)
        : null;
      return {
        type: active?.type ?? "pixelate",
        color: active?.color,
        pixelSize: active?.pixelSize ?? 10,
        radius: active?.radius ?? 0,
        blurRadius: active?.blurRadius ?? 20,
      };
    },
  );

  const [isOpen, setIsOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Auto-open when a mask is selected, auto-close if no mask is selected or no masks exist
  useEffect(() => {
    if (selectedMaskId) {
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  }, [selectedMaskId]);

  // Reopen modal when clicking or resizing an active mask
  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener(OPEN_MASK_SETTINGS_EVENT, handleOpen);
    return () =>
      window.removeEventListener(OPEN_MASK_SETTINGS_EVENT, handleOpen);
  }, []);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const isOutside = !overlayRef.current?.contains(target);

      if (
        isOutside &&
        !target.closest(".pixelator-mask") &&
        !target.closest("[data-mask-track]")
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("pointerdown", handleClickOutside);
    }
    return () =>
      document.removeEventListener("pointerdown", handleClickOutside);
  }, [isOpen]);

  const isDefault =
    (!currentSettings.type || currentSettings.type === "pixelate") &&
    (!currentSettings.radius || currentSettings.radius === 0) &&
    (currentSettings.pixelSize === undefined ||
      currentSettings.pixelSize === 10) &&
    (currentSettings.blurRadius === undefined ||
      currentSettings.blurRadius === 20) &&
    !currentSettings.color;

  const updateSettings = (updates: Partial<Mask>) => {
    if (!activeMaskId) return;
    const s = useEditorStore.getState();
    set({
      masks: s.masks.map((m) =>
        m.id === activeMaskId ? { ...m, ...updates } : m,
      ),
    });
  };

  const handleTypeChange = (type: MaskType) => {
    if (type === "pixelate") {
      updateSettings({ type: "pixelate", color: undefined });
    } else if (type === "color") {
      updateSettings({
        type: "color",
        color: currentSettings.color ?? "#ffffff",
      });
    } else {
      updateSettings({ type: "blur", color: undefined });
    }
  };

  const handleReset = () => {
    if (activeMaskId) {
      updateSettings({
        type: "pixelate",
        radius: 0,
        pixelSize: 10,
        color: undefined,
        blurRadius: undefined,
      });
    }
  };

  return {
    isOpen,
    setIsOpen,
    activeMaskId,
    currentSettings,
    updateSettings,
    handleTypeChange,
    handleReset,
    isDefault,
    overlayRef,
  };
}
