import { describe, expect, it } from "vitest";

import {
  computeScaleBarSpec,
  DEFAULT_DRAWING_SCALE,
  DEFAULT_SCREEN_PIXELS_PER_MM,
  estimateScreenPixelsPerMm,
  formatAngleValue,
  formatLinearValue,
  formatRadialValue,
  getEstimatedScreenDrawingScale,
  pxToWorld,
  sanitizeDrawingScale,
  worldToPx,
} from "../src/scale";

describe("scale & units", () => {
  it("converts between scene px and calibrated world units", () => {
    const scale = {
      pixelsPerUnit: 10,
      unit: "mm" as const,
      precision: 2,
      showScaleBar: true,
    };
    expect(pxToWorld(250, scale)).toBeCloseTo(25, 6);
    expect(worldToPx(25, scale)).toBeCloseTo(250, 6);
  });

  it("formats linear, angular, and radial values with tolerances and overrides", () => {
    const scale = {
      pixelsPerUnit: 4,
      unit: "mm" as const,
      precision: 2,
      showScaleBar: true,
    };

    expect(formatLinearValue(100, scale)).toBe("25.00 mm");
    expect(formatLinearValue(100, scale, "±0.05")).toBe("25.00 ±0.05 mm");
    expect(formatLinearValue(100, scale, "±0.05", "REF")).toBe("REF");

    expect(formatAngleValue(Math.PI / 2, 1)).toBe("90.0°");
    expect(formatAngleValue(Math.PI / 4, 2, "±0.5°")).toBe("45.00° ±0.5°");

    expect(formatRadialValue(40, "radius", scale)).toBe("R 10.00 mm");
    expect(formatRadialValue(40, "diameter", scale)).toBe("Ø 20.00 mm");
  });

  it("computes zoom-adaptive 1-2-5 scale bar steps", () => {
    const scale = {
      pixelsPerUnit: 5,
      unit: "cm" as const,
      precision: 1,
      showScaleBar: true,
    };
    const spec = computeScaleBarSpec(1, scale, 140, 45);
    expect(spec.barScreenPx).toBeGreaterThanOrEqual(45);
    expect(spec.barScreenPx).toBeLessThanOrEqual(140);
    expect(spec.label).toContain("cm");
  });

  it("sanitizes invalid drawing scale input and estimates default screen scale", () => {
    expect(DEFAULT_SCREEN_PIXELS_PER_MM).toBe(3.78);
    expect(DEFAULT_DRAWING_SCALE).toEqual({
      pixelsPerUnit: 3.78,
      unit: "mm",
      precision: 1,
      showScaleBar: false,
    });
    expect(estimateScreenPixelsPerMm(undefined)).toBe(
      DEFAULT_SCREEN_PIXELS_PER_MM,
    );
    expect(getEstimatedScreenDrawingScale(undefined)).toEqual(
      DEFAULT_DRAWING_SCALE,
    );
    expect(sanitizeDrawingScale(null)).toEqual(DEFAULT_DRAWING_SCALE);
    expect(
      sanitizeDrawingScale({
        pixelsPerUnit: -5,
        unit: "bogus",
        precision: 99,
        showScaleBar: "yes",
      }),
    ).toEqual({
      pixelsPerUnit: DEFAULT_SCREEN_PIXELS_PER_MM,
      unit: "mm",
      precision: 4,
      showScaleBar: false,
    });
  });
});
