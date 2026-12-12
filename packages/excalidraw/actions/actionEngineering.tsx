import {
  disableCleanCadPreset,
  enableCleanCadPreset,
  type EngineeringGridMode,
} from "@excalidraw/engineering";
import { CaptureUpdateAction } from "@excalidraw/history";

import { register } from "./register";

export const actionToggleCleanCadPreset = register({
  name: "toggleCleanCadPreset",
  label: "Clean CAD preset",
  keywords: ["cad", "engineering", "architect", "roughness", "sketchy"],
  trackEvent: false,
  viewMode: false,
  checked: (appState) => appState.engineeringCadPresetActive,
  perform: (_elements, appState) => {
    const nextCadState = appState.engineeringCadPresetActive
      ? disableCleanCadPreset(appState.engineeringSavedSketchyPrefs)
      : enableCleanCadPreset({
          currentItemRoughness: appState.currentItemRoughness,
          currentItemRoundness: appState.currentItemRoundness,
          currentItemStrokeWidthKey: appState.currentItemStrokeWidthKey,
          currentItemFontFamily: appState.currentItemFontFamily,
          currentItemArrowType: appState.currentItemArrowType,
        });

    return {
      appState: {
        ...appState,
        ...nextCadState,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    };
  },
});

export const actionSetEngineeringGridMode = register<
  EngineeringGridMode | "none"
>({
  name: "setEngineeringGridMode",
  label: "Engineering grid mode",
  keywords: ["grid", "blank", "isometric", "polar", "cartesian"],
  trackEvent: false,
  viewMode: true,
  perform: (_elements, appState, value) => {
    if (value === "none") {
      return {
        appState: {
          ...appState,
          gridModeEnabled: false,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      };
    }

    const mode: EngineeringGridMode =
      value === "isometric" || value === "polar" ? value : "cartesian";
    return {
      appState: {
        ...appState,
        engineeringGridMode: mode,
        gridModeEnabled: true,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    };
  },
});
