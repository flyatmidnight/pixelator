"use client";

import { useState, useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Mask } from "@/types";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/Slider";

interface SettingsOverlayProps {
  selectedMaskId: string | null;
  setSelectedMaskId?: (id: string | null) => void;
  inline?: boolean;
}

export function SettingsOverlay({
  selectedMaskId,
  setSelectedMaskId,
  inline = false,
}: SettingsOverlayProps) {
  const { masks, set, maskSettings, isCropLocked } = useEditorStore();
  const [isOpen, setIsOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Auto-open when a mask is selected, auto-close if no masks exist
  useEffect(() => {
    if (selectedMaskId) {
      setIsOpen(true);
    } else if (masks.length === 0) {
      setIsOpen(false);
    }
  }, [selectedMaskId, masks.length]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: PointerEvent) => {
      const target = e.target as Element;
      if (
        overlayRef.current &&
        !overlayRef.current.contains(target) &&
        !target.closest(".pixelator-mask")
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("pointerdown", handleClickOutside);
    }
    return () =>
      document.removeEventListener("pointerdown", handleClickOutside);
  }, [isOpen, setSelectedMaskId]);

  // If there's exactly 1 mask and none is explicitly selected, implicitly select it.
  const selectedMask = selectedMaskId
    ? masks.find((m) => m.id === selectedMaskId)
    : masks.length === 1
      ? masks[0]
      : null;

  const currentSettings = selectedMask || maskSettings;

  const isDefault =
    !selectedMask ||
    ((selectedMask.type === "pixelate" || !selectedMask.type) &&
      (selectedMask.radius === 0 || !selectedMask.radius) &&
      (selectedMask.pixelSize === 10 || !selectedMask.pixelSize));

  const updateSettings = (updates: Partial<Mask>) => {
    set({
      maskSettings: { ...maskSettings, ...updates },
      ...(selectedMask && {
        masks: masks.map((m) =>
          m.id === selectedMask.id ? { ...m, ...updates } : m,
        ),
      }),
    });
  };

  if (!isCropLocked || masks.length === 0) return null;

  if (inline) {
    return (
      <div
        ref={overlayRef}
        className="z-50 flex flex-1 items-center justify-end"
      >
        {/* Invisible bounding box that ends exactly at the left edge of the trigger button */}
        <div
          className={`absolute inset-y-0 left-[44px] right-[54px] z-[40] overflow-hidden sm:hidden ${!isOpen ? "pointer-events-none" : ""}`}
        >
          {/* The actual sliding drawer that gets clipped by the bounding box */}
          <div
            className={`flex h-full w-full items-center justify-between border-l border-gray-800 bg-[#1a1b1e] pl-2 pr-2 shadow-xl transition-transform duration-300 ${
              isOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            {/* Middle: scrollable settings */}
            <div className="flex flex-1 items-center gap-8 overflow-x-auto py-1 [&::-webkit-scrollbar]:hidden">
              <div className="flex shrink-0 items-center gap-2 py-1">
                <span className="text-xs text-gray-500">Type</span>
                <div className="flex gap-1">
                  <button
                    onClick={() =>
                      updateSettings({ type: "pixelate", color: undefined })
                    }
                    className={`rounded px-3 py-1 text-[10px] font-medium ${
                      currentSettings.type !== "color"
                        ? "bg-blue-600 text-white"
                        : "bg-gray-800 text-gray-400"
                    }`}
                  >
                    Pixelate
                  </button>
                  <button
                    onClick={() =>
                      updateSettings({
                        type: "color",
                        color: currentSettings.color ?? "#ffffff",
                      })
                    }
                    className={`rounded px-3 py-1 text-[10px] font-medium ${
                      currentSettings.type === "color"
                        ? "bg-blue-600 text-white"
                        : "bg-gray-800 text-gray-400"
                    }`}
                  >
                    Color
                  </button>
                </div>
              </div>

              {currentSettings.type === "color" ? (
                <div className="flex shrink-0 items-center gap-3 py-1">
                  <span className="text-xs text-gray-500">Color</span>
                  <input
                    type="color"
                    value={currentSettings.color || "#ffffff"}
                    onChange={(e) => updateSettings({ color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
                  />
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-3 py-1">
                  <span className="pr-2 text-xs text-gray-500">Size</span>
                  <Slider
                    min="2"
                    max="100"
                    value={currentSettings.pixelSize ?? 10}
                    onChange={(e) =>
                      updateSettings({ pixelSize: parseInt(e.target.value) })
                    }
                    className="w-20"
                  />
                </div>
              )}

              <div className="flex shrink-0 items-center gap-3 py-1">
                <span className="pr-2 text-xs text-gray-500">Roundness</span>
                <Slider
                  min="0"
                  max="100"
                  value={currentSettings.radius ?? 0}
                  onChange={(e) =>
                    updateSettings({ radius: parseInt(e.target.value) })
                  }
                  className="w-20"
                />
              </div>
              <div className="flex shrink-0 items-center gap-3 border-l border-gray-800 py-1 pl-4">
                <button
                  onClick={() => {
                    if (selectedMask)
                      updateSettings({
                        type: "pixelate",
                        radius: 0,
                        pixelSize: 10,
                        color: undefined,
                      });
                    else
                      set({
                        maskSettings: {
                          type: "pixelate",
                          radius: 0,
                          pixelSize: 10,
                        },
                      });
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-gray-800 text-gray-400"
                >
                  <ResetIcon />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Trigger Button - Always visible on the far right */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`relative z-[50] flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] transition-colors ${
            isOpen || selectedMask
              ? "bg-transparent text-blue-400"
              : "text-gray-400 hover:bg-[#25262b] hover:text-white"
          }`}
        >
          {isOpen ? (
            <>
              <span className="text-blue-500">
                <ChevronRightIcon />
              </span>
              <SettingsIcon />
            </>
          ) : (
            <>
              <span className="text-gray-500">
                <ChevronLeftIcon />
              </span>
              <SettingsIcon />
            </>
          )}
        </button>
      </div>
    );
  }

  // Desktop Dropdown mode
  return (
    <div className="relative z-50" ref={overlayRef}>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex h-7 items-center gap-1 px-2 text-[11px] ${selectedMask ? "bg-transparent text-blue-400" : "bg-[#25262b] text-gray-300"} border-none`}
      >
        <span className="text-sm leading-none">🎭</span>
        <SettingsIcon />
      </Button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 flex w-52 flex-col gap-2 rounded-lg border border-gray-700 bg-gray-900 p-3 shadow-2xl sm:w-64 sm:gap-3 sm:p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300">
              {isDefault ? "settings (default)" : "settings"}
            </h3>
            <button
              onClick={() => {
                if (selectedMask)
                  updateSettings({
                    type: "pixelate",
                    radius: 0,
                    pixelSize: 10,
                    color: undefined,
                  });
                else
                  set({
                    maskSettings: {
                      type: "pixelate",
                      radius: 0,
                      pixelSize: 10,
                    },
                  });
              }}
              className="text-gray-400 hover:text-white"
            >
              <ResetIcon />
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

          {currentSettings.type === "color" ? (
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
          ) : (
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

function SettingsIcon() {
  return (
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
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function ResetIcon() {
  return (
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
  );
}
function ChevronLeftIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
