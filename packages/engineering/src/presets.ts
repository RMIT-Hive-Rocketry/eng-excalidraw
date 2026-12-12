import {
  ARROW_TYPE,
  DEFAULT_ELEMENT_PROPS,
  DEFAULT_ELEMENT_STROKE_WIDTH_KEY,
  DEFAULT_FONT_FAMILY,
  FONT_FAMILY,
  ROUGHNESS,
} from "@excalidraw/common";

import type { SketchyPrefsSnapshot } from "./types";

export const CLEAN_CAD_PRESET = {
  currentItemRoughness: ROUGHNESS.architect,
  currentItemRoundness: "sharp" as const,
  currentItemStrokeWidthKey: "thin" as const,
  currentItemFontFamily: FONT_FAMILY.Cascadia,
  currentItemArrowType: ARROW_TYPE.sharp,
};

export const DEFAULT_SKETCHY_FALLBACK: SketchyPrefsSnapshot = {
  currentItemRoughness: DEFAULT_ELEMENT_PROPS.roughness,
  currentItemRoundness: "round",
  currentItemStrokeWidthKey: DEFAULT_ELEMENT_STROKE_WIDTH_KEY,
  currentItemFontFamily: DEFAULT_FONT_FAMILY,
  currentItemArrowType: ARROW_TYPE.round,
};

/**
 * Snapshots the user's current sketchy drafting preferences and returns the
 * Clean CAD style overrides to apply to AppState.
 */
export const enableCleanCadPreset = (
  state: SketchyPrefsSnapshot,
): SketchyPrefsSnapshot & {
  engineeringCadPresetActive: true;
  engineeringSavedSketchyPrefs: SketchyPrefsSnapshot;
} => {
  const snapshot: SketchyPrefsSnapshot = {
    currentItemRoughness: state.currentItemRoughness,
    currentItemRoundness: state.currentItemRoundness,
    currentItemStrokeWidthKey: state.currentItemStrokeWidthKey,
    currentItemFontFamily: state.currentItemFontFamily,
    currentItemArrowType: state.currentItemArrowType,
  };

  return {
    ...CLEAN_CAD_PRESET,
    engineeringCadPresetActive: true,
    engineeringSavedSketchyPrefs: snapshot,
  };
};

/**
 * Restores the previously snapshotted sketchy preferences (or defaults when
 * none were saved) and clears the Clean CAD preset flag.
 */
export const disableCleanCadPreset = (
  snapshot: SketchyPrefsSnapshot | null | undefined,
): SketchyPrefsSnapshot & {
  engineeringCadPresetActive: false;
  engineeringSavedSketchyPrefs: null;
} => {
  const restored = snapshot ?? DEFAULT_SKETCHY_FALLBACK;
  return {
    currentItemRoughness: restored.currentItemRoughness,
    currentItemRoundness: restored.currentItemRoundness,
    currentItemStrokeWidthKey: restored.currentItemStrokeWidthKey,
    currentItemFontFamily: restored.currentItemFontFamily,
    currentItemArrowType: restored.currentItemArrowType,
    engineeringCadPresetActive: false,
    engineeringSavedSketchyPrefs: null,
  };
};
