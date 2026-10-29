import { FC } from "react";
import { Button } from "@/components/common/Button";
import type { SettingsState } from "@/utils/types";
import { SettingsFields } from "./SettingsFields";
import { Settings, ChevronLeft, ChevronRight } from "lucide-react";

export const MobileDrawer: FC<SettingsState> = ({
  isOpen,
  setIsOpen,
  activeMaskId,
  currentSettings,
  updateSettings,
  handleTypeChange,
  handleReset,
  isDefault,
  overlayRefMobile,
}) => {
  return (
    <div
      ref={overlayRefMobile}
      className="z-50 flex h-full w-full items-center justify-end sm:hidden"
    >
      {/* Invisible bounding box that ends exactly at the left edge of the trigger button (8px padding + 56px button = 64px) */}
      <div
        className={`absolute inset-y-0 left-[44px] right-[64px] z-[40] overflow-hidden sm:hidden ${
          !isOpen ? "pointer-events-none" : ""
        }`}
      >
        {/* The actual sliding drawer that gets clipped by the bounding box */}
        <div
          className={`flex h-full w-full items-center justify-between border-l border-gray-800 bg-[#1a1b1e] pl-2 pr-2 shadow-xl transition-transform duration-300 ${
            isOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Middle: scrollable settings */}
          <div className="flex flex-1 items-center gap-8 overflow-x-auto py-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-500/60 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:h-[2px]">
            <SettingsFields
              layout="horizontal"
              currentSettings={currentSettings}
              handleTypeChange={handleTypeChange}
              updateSettings={updateSettings}
            />

            <div className="flex shrink-0 items-center border-l border-gray-800 py-1 pl-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={isDefault}
                onClick={handleReset}
                className="whitespace-nowrap"
                title="Reset settings"
              >
                Reset
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Trigger Button - Matches AspectRatioSelect footprint (h-6 w-full of w-14 slot) to prevent jumping */}
      <Button
        variant="none"
        size="none"
        onClick={() => setIsOpen(!isOpen)}
        className={`relative z-[50] flex h-6 w-full items-center justify-center gap-1 rounded-md border border-gray-700 transition-colors ${
          isOpen || activeMaskId
            ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30"
            : "bg-transparent text-gray-300 hover:bg-[#25262b] hover:text-white"
        }`}
      >
        {isOpen ? (
          <ChevronRight className="size-3 stroke-[2.5]" />
        ) : (
          <ChevronLeft className="size-3 stroke-[2.5]" />
        )}
        <span className="h-3 w-px bg-gray-700/80" />
        <span className="text-[10px] leading-none">🎭</span>
        <Settings className="size-3" />
      </Button>
    </div>
  );
};
