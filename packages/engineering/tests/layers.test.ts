import { describe, it, expect } from "vitest";

import {
  DEFAULT_ENGINEERING_LAYERS,
  DEFAULT_LAYER_ID,
  getElementLayerId,
  getElementLayerRenderModifier,
  getLayerMap,
  isEffectivelyLocked,
  isElementLockedByLayer,
  isElementVisibleInLayers,
  sanitizeEngineeringLayers,
} from "../src/layers";

describe("Engineering discipline layers", () => {
  it("resolves defaults, visibility, locks, and dimming modifiers", () => {
    const layers = DEFAULT_ENGINEERING_LAYERS.map((l) =>
      l.id === "base" ? { ...l, locked: true, dimmed: true, opacity: 0.8 } : l,
    );
    const map = getLayerMap(layers);

    const untagged = { id: "el-1" };
    expect(getElementLayerId(untagged)).toBe(DEFAULT_LAYER_ID);
    expect(isElementVisibleInLayers(untagged, map)).toBe(true);
    expect(isElementLockedByLayer(untagged, map)).toBe(false);

    const onBase = {
      id: "el-base",
      customData: { engineeringLayerId: "base" },
      locked: false,
    };
    expect(isElementLockedByLayer(onBase, map)).toBe(true);
    expect(isEffectivelyLocked(onBase, map)).toBe(true);

    const mod = getElementLayerRenderModifier(onBase, map);
    expect(mod.dimmed).toBe(true);
    expect(mod.opacity).toBeCloseTo(0.8 * 0.45, 5);
  });

  it("inherits container layer visibility and lock for bound text", () => {
    const layers = DEFAULT_ENGINEERING_LAYERS.map((l) =>
      l.id === "mechanical" ? { ...l, visible: false, locked: true } : l,
    );
    const map = getLayerMap(layers);

    const container = {
      id: "rect-1",
      customData: { engineeringLayerId: "mechanical" },
    };
    const boundText = {
      id: "text-1",
      containerId: "rect-1",
    };
    const elementsMap = new Map<string, any>([
      [container.id, container],
      [boundText.id, boundText],
    ]);

    expect(isElementVisibleInLayers(boundText, map, elementsMap)).toBe(false);
    expect(isElementLockedByLayer(boundText, map, elementsMap)).toBe(true);
  });

  it("sanitizes untrusted imported layers and preserves default layer", () => {
    const sanitized = sanitizeEngineeringLayers([
      null,
      { id: "custom", name: "Thermal", visible: false, opacity: 5 },
      { id: "custom", name: "Duplicate" },
    ]);

    expect(sanitized.some((l) => l.id === DEFAULT_LAYER_ID)).toBe(true);
    const custom = sanitized.find((l) => l.id === "custom");
    expect(custom).toBeDefined();
    expect(custom?.opacity).toBe(1);
    expect(custom?.visible).toBe(false);
  });
});
