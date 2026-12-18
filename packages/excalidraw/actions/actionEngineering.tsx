import {
  disableCleanCadPreset,
  enableCleanCadPreset,
  type EngineeringGridMode,
} from "@excalidraw/engineering";
import { CaptureUpdateAction } from "@excalidraw/history";

import { register } from "./register";

export const actionToggleCleanCadPreset = register<boolean | undefined>({
  name: "toggleCleanCadPreset",
  label: "engineering.toggleCadPreset",
  keywords: ["cad", "engineering", "architect", "roughness", "sketchy"],
  trackEvent: false,
  viewMode: false,
  checked: (appState) => appState.engineeringCadPresetActive,
  perform: (_elements, appState, value) => {
    const targetActive =
      typeof value === "boolean" ? value : !appState.engineeringCadPresetActive;
    if (targetActive === appState.engineeringCadPresetActive) {
      return {
        appState,
        captureUpdate: CaptureUpdateAction.NEVER,
      };
    }

    const nextCadState = targetActive
      ? enableCleanCadPreset({
          currentItemRoughness: appState.currentItemRoughness,
          currentItemRoundness: appState.currentItemRoundness,
          currentItemFontFamily: appState.currentItemFontFamily,
          currentItemArrowType: appState.currentItemArrowType,
        })
      : disableCleanCadPreset(appState.engineeringSavedSketchyPrefs);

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
  label: "engineering.gridLabel",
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
