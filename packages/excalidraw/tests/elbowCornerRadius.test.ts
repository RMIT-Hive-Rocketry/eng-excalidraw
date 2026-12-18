import { pointFrom } from "@excalidraw/math";
import { describe, expect, it } from "vitest";

import {
  ELBOW_ARROW_CORNER_RADIUS,
  generateElbowArrowShape,
  getElbowCornerRadius,
} from "@excalidraw/element";

import type { LocalPoint } from "@excalidraw/math";

import { API } from "./helpers/api";

const toLocalPoints = (points: [number, number][]) =>
  points.map(([x, y]) => pointFrom<LocalPoint>(x, y));

describe("sharp elbow arrow shapes", () => {
  it("emits an M/L-only path when the corner radius is 0", () => {
    const points = toLocalPoints([
      [0, 0],
      [60, 0],
      [60, 40],
      [120, 40],
    ]);

    expect(generateElbowArrowShape(points, 0)).toBe(
      "M 0 0 L 60 0 L 60 40 L 120 40",
    );
    expect(
      generateElbowArrowShape(points, ELBOW_ARROW_CORNER_RADIUS),
    ).toContain("Q");
  });

  it("still filters sub-pixel jogs when the corner radius is 0", () => {
    const points = toLocalPoints([
      [0, 0],
      [44, 0],
      [44, -1e-12],
      [195, -1e-12],
      [195, 34],
    ]);

    expect(generateElbowArrowShape(points, 0)).toBe(
      "M 0 0 L 195 -1e-12 L 195 34",
    );
  });
});

describe("getElbowCornerRadius", () => {
  const elbowArrowWith = (engineering?: Record<string, unknown>) => {
    const arrow = API.createElement({ type: "arrow", elbowed: true });
    return engineering ? { ...arrow, customData: { engineering } } : arrow;
  };

  it.each<[string, Record<string, unknown> | undefined, number]>([
    ["a sharp wire", { kind: "wire", sharpElbow: true }, 0],
    ["a sharp elbow_style arrow", { kind: "elbow_style", sharpElbow: true }, 0],
    ["a rounded wire", { kind: "wire" }, ELBOW_ARROW_CORNER_RADIUS],
    ["a plain elbow arrow", undefined, ELBOW_ARROW_CORNER_RADIUS],
  ])("resolves the corner radius of %s", (_label, engineering, radius) => {
    expect(getElbowCornerRadius(elbowArrowWith(engineering))).toBe(radius);
  });
});
