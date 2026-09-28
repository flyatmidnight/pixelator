"use client";

import { useState, useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Mask } from "@/types";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/Slider";

interface SettingsOverlayProps {
  selectedMaskId: string | null;
  setSelectedMaskId?: (id: string | null) => void;
}

export function SettingsOverlay({
  selectedMaskId,
  setSelectedMaskId,
}: SettingsOverlayProps) {
  const { masks, set, maskSettings, isCropLocked } = useEditorStore();
  const [isOpen, setIsOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Auto-open when a mask is selected
  useEffect(() => {
    if (selectedMaskId) {
      setIsOpen(true);
    }
  }, [selectedMaskId]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Element;
      if (
        overlayRef.current &&
        !overlayRef.current.contains(target) &&
        !target.closest(".pixelator-mask")
      ) {
        setIsOpen(false);
        if (setSelectedMaskId) setSelectedMaskId(null);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, setSelectedMaskId]);

  const selectedMask = selectedMaskId
    ? masks.find((m) => m.id === selectedMaskId)
    : null;
  const currentSettings = selectedMask || maskSettings;

  const isDefault =
    !selectedMask ||
    ((selectedMask.type === "pixelate" || !selectedMask.type) &&
      (selectedMask.radius === 0 || !selectedMask.radius) &&
      (selectedMask.pixelSize === 10 || !selectedMask.pixelSize));

  const updateSettings = (updates: Partial<Mask>) => {
    if (selectedMask) {
      set({
        masks: masks.map((m) =>
          m.id === selectedMaskId ? { ...m, ...updates } : m,
        ),
      });
    } else {
      set({
        maskSettings: { ...maskSettings, ...updates },
      });
    }
  };

  if (!isCropLocked) return null;

  return (
    <div className="relative z-50" ref={overlayRef}>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex h-7 items-center gap-1 px-2 text-[11px] ${selectedMask ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30" : "bg-[#25262b] text-gray-300 hover:bg-white/10 hover:text-white"} border-none transition-colors`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
        Mask
      </Button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 flex w-52 flex-col gap-2 rounded-lg border border-gray-700 bg-gray-900 p-3 shadow-2xl sm:w-64 sm:gap-3 sm:p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300">
              {isDefault ? "settings (default)" : "settings"}
            </h3>
            <button
              onClick={() => {
                if (selectedMask) {
                  updateSettings({
                    type: "pixelate",
                    radius: 0,
                    pixelSize: 10,
                    color: undefined,
                  });
                } else {
                  set({
                    maskSettings: {
                      type: "pixelate",
                      radius: 0,
                      pixelSize: 10,
                    },
                  });
                }
              }}
              className="text-gray-400 transition-colors hover:text-white"
              title="Reset to Defaults"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-gray-400">Type</label>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={
                  currentSettings.type !== "color" ? "primary" : "secondary"
                }
                onClick={() =>
                  updateSettings({ type: "pixelate", color: undefined })
                }
                className="flex-1"
              >
                Pixelate
              </Button>
              <Button
                size="sm"
                variant={
                  currentSettings.type === "color" ? "primary" : "secondary"
                }
                onClick={() =>
                  updateSettings({
                    type: "color",
                    color: currentSettings.color ?? "#ffffff",
                  })
                }
                className="flex-1"
              >
                Color
              </Button>
            </div>
          </div>

          {currentSettings.type === "color" && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={currentSettings.color || "#ffffff"}
                  onChange={(e) => updateSettings({ color: e.target.value })}
                  className="h-7 w-14 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
                />
                <span className="font-mono text-xs uppercase text-gray-400">
                  {currentSettings.color || "#FFFFFF"}
                </span>
              </div>
            </div>
          )}
          {currentSettings.type !== "color" && (
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between">
                <label className="text-xs text-gray-400">Pixel Size</label>
                <span className="text-xs text-gray-500">
                  {currentSettings.pixelSize ?? 10}px
                </span>
              </div>
              <Slider
                min="2"
                max="100"
                value={currentSettings.pixelSize ?? 10}
                onChange={(e) =>
                  updateSettings({ pixelSize: parseInt(e.target.value) })
                }
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between">
              <label className="text-xs text-gray-400">Roundness</label>
              <span className="text-xs text-gray-500">
                {currentSettings.radius || 0}%
              </span>
            </div>
            <Slider
              min="0"
              max="100"
              value={currentSettings.radius ?? 0}
              onChange={(e) =>
                updateSettings({ radius: parseInt(e.target.value) })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
