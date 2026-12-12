import { newElementWith } from "@excalidraw/element";
import {
  DEFAULT_LAYER_ID,
  disableCleanCadPreset,
  enableCleanCadPreset,
  getElementLayerId,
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

export const actionSetEngineeringGridMode = register<EngineeringGridMode>({
  name: "setEngineeringGridMode",
  label: "Engineering grid mode",
  keywords: ["grid", "isometric", "polar", "cartesian"],
  trackEvent: false,
  viewMode: true,
  perform: (_elements, appState, value) => {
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

export const actionAssignEngineeringLayer = register<string>({
  name: "assignEngineeringLayer",
  label: "Assign selection to engineering layer",
  trackEvent: false,
  viewMode: false,
  perform: (elements, appState, targetLayerId) => {
    const layerId = targetLayerId || appState.activeEngineeringLayerId;
    return {
      elements: elements.map((el) =>
        appState.selectedElementIds[el.id]
          ? newElementWith(el, {
              customData: {
                ...el.customData,
                engineeringLayerId: layerId,
              },
            })
          : el,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
});

export const actionDeleteEngineeringLayer = register<string>({
  name: "deleteEngineeringLayer",
  label: "Delete engineering layer",
  trackEvent: false,
  viewMode: false,
  perform: (elements, appState, layerId) => {
    if (!layerId || layerId === DEFAULT_LAYER_ID) {
      return false;
    }
    return {
      elements: elements.map((el) =>
        getElementLayerId(el) === layerId
          ? newElementWith(el, {
              customData: {
                ...el.customData,
                engineeringLayerId: DEFAULT_LAYER_ID,
              },
            })
          : el,
      ),
      appState: {
        ...appState,
        engineeringLayers: appState.engineeringLayers.filter(
          (l) => l.id !== layerId,
        ),
        activeEngineeringLayerId:
          appState.activeEngineeringLayerId === layerId
            ? DEFAULT_LAYER_ID
            : appState.activeEngineeringLayerId,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
});
