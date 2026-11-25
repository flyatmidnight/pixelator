import { memo } from "react";
import { Lock, Unlock } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useEditorStore } from "@/store/editorStore";
import { CropLockButtonProps } from "@/utils/types";

export const CropLockButton = memo(function CropLockButton({
  isCropLocked,
  setIsCropLocked,
  isVideo,
  isPaused,
}: CropLockButtonProps) {
  const isProcessing = useEditorStore((s) => s.isProcessing);

  return (
    <div className="flex items-center gap-2 pr-2">
      <Button
        variant="none"
        size="none"
        disabled={isProcessing}
        onClick={() => {
          if (isProcessing) return;
          setIsCropLocked((prev) => !prev);
        }}
        className={`flex size-6 items-center justify-center rounded-md border border-gray-700 transition-colors sm:size-7 ${
          isCropLocked
            ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30"
            : "bg-transparent text-gray-300 hover:bg-[#25262b] hover:text-white"
        }`}
        title={
          isCropLocked
            ? "Unlock and choose screen size"
            : "Lock to Add/Edit Masks"
        }
      >
        {isCropLocked ? (
          <Lock className="size-3" />
        ) : (
          <Unlock className="size-3" />
        )}
      </Button>

      {isCropLocked && (
        <span className="hidden pl-1 pr-1 text-gray-400 sm:inline">
          {!isVideo
            ? "🖼️ Draw to mask"
            : isPaused
              ? "⏸ Draw to mask"
              : "▶ Preview active"}
        </span>
      )}
    </div>
  );
});
