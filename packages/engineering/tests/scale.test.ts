import { describe, expect, it, vi } from "vitest";

import {
  computeScaleBarSpec,
  CSS_PIXELS_PER_INCH,
  DEFAULT_DRAWING_SCALE,
  DEFAULT_SCREEN_PIXELS_PER_INCH,
  DEFAULT_SCREEN_PIXELS_PER_MM,
  estimateScreenPixelsPerInch,
  estimateScreenPixelsPerMm,
  formatAngleValue,
  formatCursorCoords,
  formatLinearValue,
  formatRadialValue,
  getEstimatedScreenDrawingScale,
  getMeasurementSystemForCountry,
  parseCloudflareTraceCountry,
  parseDimensionAngleInput,
  pxToWorld,
  sanitizeDrawingScale,
  snapPixelsPerUnitToNiceGrid,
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

  it("sanitizes invalid drawing scale input and estimates grid-aligned default screen scale", () => {
    expect(DEFAULT_SCREEN_PIXELS_PER_MM).toBe(4);
    expect(DEFAULT_SCREEN_PIXELS_PER_INCH).toBe(100);
    expect(DEFAULT_DRAWING_SCALE).toEqual({
      pixelsPerUnit: 4,
      unit: "mm",
      precision: 1,
      showScaleBar: false,
    });
    expect(estimateScreenPixelsPerMm(undefined)).toBe(4);
    expect(getEstimatedScreenDrawingScale(undefined)).toEqual(
      DEFAULT_DRAWING_SCALE,
    );

    const createElement = vi.fn();
    const appendChild = vi.fn();
    const mockDoc = {
      body: { appendChild },
      createElement,
    } as unknown as Document;
    expect(estimateScreenPixelsPerMm(mockDoc)).toBe(4);
    expect(estimateScreenPixelsPerInch(mockDoc)).toBe(100);
    expect(getEstimatedScreenDrawingScale(mockDoc, "metric")).toEqual(
      DEFAULT_DRAWING_SCALE,
    );
    expect(getEstimatedScreenDrawingScale(mockDoc, "imperial")).toEqual({
      pixelsPerUnit: 100,
      unit: "in",
      precision: 2,
      showScaleBar: false,
    });
    expect(createElement).not.toHaveBeenCalled();
    expect(appendChild).not.toHaveBeenCalled();
    expect(snapPixelsPerUnitToNiceGrid(3.78, 20)).toBe(4);
    expect(snapPixelsPerUnitToNiceGrid(7.56, 20)).toBe(10);
    expect(snapPixelsPerUnitToNiceGrid(1.89, 20)).toBe(2);
    expect(snapPixelsPerUnitToNiceGrid(96, 100)).toBe(100);
    expect(snapPixelsPerUnitToNiceGrid(48, 100)).toBe(50);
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

  it("parses angular dimension inputs in degrees and radians within (0, 180]", () => {
    expect(parseDimensionAngleInput("45")).toBe(45);
    expect(parseDimensionAngleInput(" 90.5° ")).toBe(90.5);
    expect(parseDimensionAngleInput("30 deg")).toBe(30);
    expect(parseDimensionAngleInput("180 degrees")).toBe(180);
    expect(parseDimensionAngleInput(`${Math.PI / 4} rad`)).toBeCloseTo(45, 5);
    expect(parseDimensionAngleInput("1.5708 radians")).toBeCloseTo(90, 2);

    expect(parseDimensionAngleInput("0")).toBeNull();
    expect(parseDimensionAngleInput("-15")).toBeNull();
    expect(parseDimensionAngleInput("180.1")).toBeNull();
    expect(parseDimensionAngleInput("10 mm")).toBeNull();
    expect(parseDimensionAngleInput("not-an-angle")).toBeNull();

    // Reflex angles (> 180, < 360) are allowed only when allowReflex is enabled
    expect(parseDimensionAngleInput("270", { allowReflex: true })).toBe(270);
    expect(
      parseDimensionAngleInput(`${(4 * Math.PI) / 3} rad`, {
        allowReflex: true,
      }),
    ).toBeCloseTo(240, 5);
    expect(parseDimensionAngleInput("360", { allowReflex: true })).toBeNull();
    expect(parseDimensionAngleInput("361", { allowReflex: true })).toBeNull();
  });

  it("parses Cloudflare trace countries and maps metric vs imperial defaults", () => {
    expect(
      parseCloudflareTraceCountry(
        "fl=29f123\nh=eng-excalidraw.hiverocketry.com\nip=1.2.3.4\nloc=us\ncolo=SJC\n",
      ),
    ).toBe("US");
    expect(parseCloudflareTraceCountry("loc=AU\n")).toBe("AU");
    expect(parseCloudflareTraceCountry("loc=XX\n")).toBeNull();
    expect(parseCloudflareTraceCountry("loc=T1\n")).toBeNull();
    expect(parseCloudflareTraceCountry("<!doctype html>")).toBeNull();

    expect(getMeasurementSystemForCountry("US")).toBe("imperial");
    expect(getMeasurementSystemForCountry("lr")).toBe("imperial");
    expect(getMeasurementSystemForCountry("mm")).toBe("imperial");
    expect(getMeasurementSystemForCountry("AU")).toBe("metric");
    expect(getMeasurementSystemForCountry(null)).toBe("metric");

    expect(CSS_PIXELS_PER_INCH).toBe(96);
    expect(estimateScreenPixelsPerInch(undefined)).toBe(100);
    expect(getEstimatedScreenDrawingScale(undefined, "imperial")).toEqual({
      pixelsPerUnit: 100,
      unit: "in",
      precision: 2,
      showScaleBar: false,
    });
  });

  it("formats live cursor coordinates in the active scale unit and avoids -0", () => {
    const mmScale = {
      pixelsPerUnit: 10,
      unit: "mm" as const,
      precision: 1,
      showScaleBar: false,
    };
    const pxScale = {
      pixelsPerUnit: 1,
      unit: "px" as const,
      precision: 1,
      showScaleBar: false,
    };
    const inScale = {
      pixelsPerUnit: 96,
      unit: "in" as const,
      precision: 2,
      showScaleBar: false,
    };

    expect(formatCursorCoords(null, mmScale)).toBe("X: —, Y: — mm");
    expect(formatCursorCoords(null, inScale)).toBe("X: —, Y: — in");
    expect(formatCursorCoords([250, 125], mmScale)).toBe("X: 25.0, Y: 12.5 mm");
    expect(formatCursorCoords([-0.01, -45.5], mmScale)).toBe(
      "X: 0.0, Y: -4.5 mm",
    );
    expect(formatCursorCoords([192, 48], inScale)).toBe("X: 2.00, Y: 0.50 in");
    expect(formatCursorCoords([123.6, 44.2], pxScale)).toBe("X: 124, Y: 44 px");
  });
});
