import { describe, expect, it } from "vitest";

import {
  computeAngularDimensionGeometry,
  computeDimensionExtraBounds,
  computeLinearDimensionGeometry,
  computeRadialDimensionGeometry,
} from "../src/geometry";

describe("dimension geometry", () => {
  it("computes perpendicular linear offset and witness lines", () => {
    const geom = computeLinearDimensionGeometry([0, 0], [100, 0], 40, 6, 8);
    expect(geom.lengthPx).toBeCloseTo(100, 6);
    expect(geom.dimStart).toEqual([0, 40]);
    expect(geom.dimEnd).toEqual([100, 40]);
    expect(geom.ext1).toEqual([
      [0, 6],
      [0, 48],
    ]);
    expect(geom.ext2).toEqual([
      [100, 6],
      [100, 48],
    ]);
    expect(geom.labelPos).toEqual([50, 40]);
  });

  it("computes minimal interior angular dimension sweep", () => {
    const geom = computeAngularDimensionGeometry(
      [100, 0],
      [0, 0],
      [0, 100],
      40,
    );
    expect(geom.angleRad).toBeCloseTo(Math.PI / 2, 5);
    expect(geom.sweepAngle).toBeCloseTo(Math.PI / 2, 5);
    expect(geom.center).toEqual([0, 0]);
  });

  it("computes radial & diameter line and center crosshairs", () => {
    const rad = computeRadialDimensionGeometry([0, 0], [50, 0], "radius");
    expect(rad.lineStart).toEqual([0, 0]);
    expect(rad.lineEnd).toEqual([50, 0]);

    const dia = computeRadialDimensionGeometry([0, 0], [50, 0], "diameter");
    expect(dia.lineStart).toEqual([-50, 0]);
    expect(dia.lineEnd).toEqual([50, 0]);
  });

  it("computes extra bounds only for engineering dimension elements", () => {
    expect(
      computeDimensionExtraBounds({
        points: [
          [0, 0],
          [100, 0],
        ],
      }),
    ).toBeNull();

    const extra = computeDimensionExtraBounds({
      points: [
        [0, 0],
        [100, 0],
      ],
      customData: {
        engineering: {
          kind: "dimension_linear",
          offset: 40,
          extGap: 6,
          extOvershoot: 6,
        },
      },
    });
    expect(extra).not.toBeNull();
    expect(extra![3]).toBeGreaterThanOrEqual(46);
  });
});
