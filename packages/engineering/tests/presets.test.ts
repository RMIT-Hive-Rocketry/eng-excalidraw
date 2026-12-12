import { describe, it, expect } from "vitest";

import { ARROW_TYPE, FONT_FAMILY, ROUGHNESS } from "@excalidraw/common";

import {
  CLEAN_CAD_PRESET,
  disableCleanCadPreset,
  enableCleanCadPreset,
} from "../src/presets";

describe("Clean CAD preset", () => {
  it("snapshots prior sketchy preferences and restores them when toggled off", () => {
    const initial = {
      currentItemRoughness: ROUGHNESS.artist,
      currentItemRoundness: "round" as const,
      currentItemStrokeWidthKey: "medium" as const,
      currentItemFontFamily: FONT_FAMILY.Excalifont,
      currentItemArrowType: ARROW_TYPE.round,
    };

    const enabled = enableCleanCadPreset(initial);
    expect(enabled.engineeringCadPresetActive).toBe(true);
    expect(enabled.currentItemRoughness).toBe(
      CLEAN_CAD_PRESET.currentItemRoughness,
    );
    expect(enabled.currentItemRoundness).toBe("sharp");
    expect(enabled.currentItemStrokeWidthKey).toBe("thin");
    expect(enabled.currentItemFontFamily).toBe(FONT_FAMILY.Cascadia);
    expect(enabled.currentItemArrowType).toBe(ARROW_TYPE.sharp);
    expect(enabled.engineeringSavedSketchyPrefs).toEqual(initial);

    const disabled = disableCleanCadPreset(
      enabled.engineeringSavedSketchyPrefs,
    );
    expect(disabled.engineeringCadPresetActive).toBe(false);
    expect(disabled.engineeringSavedSketchyPrefs).toBeNull();
    expect(disabled.currentItemRoughness).toBe(ROUGHNESS.artist);
    expect(disabled.currentItemRoundness).toBe("round");
    expect(disabled.currentItemStrokeWidthKey).toBe("medium");
    expect(disabled.currentItemFontFamily).toBe(FONT_FAMILY.Excalifont);
    expect(disabled.currentItemArrowType).toBe(ARROW_TYPE.round);
  });

  it("falls back to sketchy defaults if no snapshot was saved", () => {
    const disabled = disableCleanCadPreset(null);
    expect(disabled.engineeringCadPresetActive).toBe(false);
    expect(disabled.currentItemRoughness).toBe(ROUGHNESS.artist);
    expect(disabled.currentItemRoundness).toBe("round");
  });
});
