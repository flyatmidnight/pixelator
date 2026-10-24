import { FC } from "react";
import { Button } from "@/components/common/Button";
import type { SettingsState } from "@/utils/types";
import { SettingsFields } from "./SettingsFields";
import { Settings, RotateCcw } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";

export const DesktopDropdown: FC<SettingsState> = ({
  isOpen,
  setIsOpen,
  activeMaskId,
  currentSettings,
  updateSettings,
  handleTypeChange,
  handleReset,
  isDefault,
  overlayRefDesktop,
}) => {
  const masks = useEditorStore((s) => s.masks);
  const maskIndex = masks.findIndex((m) => m.id === activeMaskId);
  const title =
    maskIndex !== -1 ? `mask ${maskIndex + 1} settings` : "mask settings";

  return (
    <div
      className="relative z-50 hidden h-full items-center sm:flex"
      ref={overlayRefDesktop}
    >
      <Button
        variant="none"
        size="none"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] transition-colors ${
          isOpen
            ? "bg-[#25262b] text-white"
            : activeMaskId
              ? "bg-transparent text-blue-400"
              : "bg-[#25262b] text-gray-300"
        } border-none`}
      >
        <span className="text-sm leading-none">🎭</span>
        <Settings className="h-3.5 w-3.5" />
      </Button>

      {isOpen && (
        <div className="absolute -right-4 top-full -mt-px flex w-48 flex-col gap-2 rounded-b-lg rounded-t-none border border-gray-800 bg-[#1a1b1e] p-2.5 shadow-xl sm:w-52">
          <div className="flex items-center justify-between gap-1.5">
            <h3
              className="truncate text-[10px] font-bold uppercase tracking-wider text-gray-300"
              title={
                maskIndex !== -1
                  ? `Settings for Mask ${maskIndex + 1}`
                  : "Mask settings"
              }
            >
              {title}
            </h3>
            <Button
              variant="ghost"
              size="icon"
              disabled={isDefault}
              onClick={handleReset}
              className="h-5 w-5 shrink-0 p-0 text-gray-400 hover:text-white"
              title="Reset settings"
            >
              <RotateCcw className="h-3 w-3" />
            </Button>
          </div>

          <SettingsFields
            layout="vertical"
            currentSettings={currentSettings}
            handleTypeChange={handleTypeChange}
            updateSettings={updateSettings}
          />
        </div>
      )}
    </div>
  );
};
