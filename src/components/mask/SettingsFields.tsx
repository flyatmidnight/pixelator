import { memo } from "react";
import { SettingsFieldsProps } from "@/utils/types";
import { TypeControl } from "./TypeControl";
import { ColorControl } from "./ColorControl";
import { RangeControl } from "./RangeControl";

export const SettingsFields = memo(function SettingsFields({
  layout,
  currentSettings,
  handleTypeChange,
  updateSettings,
}: SettingsFieldsProps) {
  return (
    <>
      <TypeControl
        layout={layout}
        type={currentSettings.type}
        onChange={handleTypeChange}
      />

      {currentSettings.type === "color" ? (
        <ColorControl
          layout={layout}
          color={currentSettings.color}
          onChange={(color) => updateSettings({ color })}
        />
      ) : currentSettings.type === "blur" ? (
        <RangeControl
          layout={layout}
          label="Blur Radius"
          value={currentSettings.blurRadius ?? 20}
          min={2}
          max={60}
          unit="px"
          onChange={(blurRadius) => updateSettings({ blurRadius })}
        />
      ) : (
        <RangeControl
          layout={layout}
          label="Pixel Size"
          value={currentSettings.pixelSize ?? 10}
          min={2}
          max={100}
          unit="px"
          onChange={(pixelSize) => updateSettings({ pixelSize })}
        />
      )}

      <RangeControl
        layout={layout}
        label="Corner Radius"
        value={currentSettings.radius ?? 0}
        min={0}
        max={100}
        unit="%"
        onChange={(radius) => updateSettings({ radius })}
      />
    </>
  );
});
