import { FC } from "react";
import { Button } from "@/components/common/Button";
import type { SettingsState } from "@/utils/types";
import { SettingsFields } from "./SettingsFields";
import { Settings, RotateCcw, ChevronLeft, ChevronRight } from "lucide-react";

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
      className="z-50 flex flex-1 items-center justify-end sm:hidden"
    >
      {/* Invisible bounding box that ends exactly at the left edge of the trigger button */}
      <div
        className={`absolute inset-y-0 left-[44px] right-[54px] z-[40] overflow-hidden sm:hidden ${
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
          <div className="flex flex-1 items-center gap-8 overflow-x-auto py-1 [&::-webkit-scrollbar]:hidden">
            <SettingsFields
              layout="horizontal"
              currentSettings={currentSettings}
              handleTypeChange={handleTypeChange}
              updateSettings={updateSettings}
            />

            <div className="flex shrink-0 items-center gap-3 border-l border-gray-800 py-1 pl-4">
              <Button
                variant="secondary"
                size="icon"
                disabled={isDefault}
                onClick={handleReset}
                className="h-7 w-7"
                title="Reset settings"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Trigger Button - Always visible on the far right */}
      <Button
        variant="none"
        size="none"
        onClick={() => setIsOpen(!isOpen)}
        className={`relative z-[50] h-7 gap-1.5 px-2 text-[11px] ${
          isOpen || activeMaskId
            ? "text-blue-400 hover:bg-[#25262b] hover:text-blue-300"
            : "text-gray-400 hover:bg-[#25262b] hover:text-white"
        }`}
      >
        {isOpen ? (
          <ChevronRight className="h-2.5 w-2.5 stroke-[3] text-blue-500" />
        ) : (
          <ChevronLeft className="h-2.5 w-2.5 stroke-[3] text-gray-500" />
        )}
        <Settings className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};
