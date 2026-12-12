import { describe, expect, it } from "vitest";

import {
  computeAngularDimensionGeometry,
  computeDimensionExtraBounds,
  computeLinearDimensionGeometry,
  computeRadialDimensionGeometry,
  snapPointToAngleIncrement,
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

  it("snaps angular dimension rays to 10-degree increments", () => {
    const vertex: [number, number] = [0, 0];

    // 1st ray snapping (relative to horizontal): 14 deg -> 10 deg, 26 deg -> 30 deg
    const ray14 = [
      Math.cos((14 * Math.PI) / 180) * 100,
      Math.sin((14 * Math.PI) / 180) * 100,
    ] as const;
    const snapped10 = snapPointToAngleIncrement(vertex, ray14, null);
    expect(
      (Math.atan2(snapped10[1], snapped10[0]) * 180) / Math.PI,
    ).toBeCloseTo(10, 5);

    const ray26 = [
      Math.cos((26 * Math.PI) / 180) * 100,
      Math.sin((26 * Math.PI) / 180) * 100,
    ] as const;
    const snapped30 = snapPointToAngleIncrement(vertex, ray26, null);
    expect(
      (Math.atan2(snapped30[1], snapped30[0]) * 180) / Math.PI,
    ).toBeCloseTo(30, 5);

    // 2nd ray snapping relative to arbitrary 1st ray (17 deg + 37 deg -> +40 deg)
    const rayA: [number, number] = [
      Math.cos((17 * Math.PI) / 180) * 100,
      Math.sin((17 * Math.PI) / 180) * 100,
    ];
    const rayB54: [number, number] = [
      Math.cos((54 * Math.PI) / 180) * 100,
      Math.sin((54 * Math.PI) / 180) * 100,
    ];
    const snappedB = snapPointToAngleIncrement(vertex, rayB54, rayA);
    const geom = computeAngularDimensionGeometry(rayA, vertex, snappedB, 40);
    expect((geom.angleRad * 180) / Math.PI).toBeCloseTo(40, 5);

    // Crossing the +/-180 deg branch cut: rayA = 175 deg, raw rayB = -168 deg (delta +17 deg -> +20 deg)
    const rayABranch: [number, number] = [
      Math.cos((175 * Math.PI) / 180) * 100,
      Math.sin((175 * Math.PI) / 180) * 100,
    ];
    const rayBBranch: [number, number] = [
      Math.cos((-168 * Math.PI) / 180) * 100,
      Math.sin((-168 * Math.PI) / 180) * 100,
    ];
    const snappedBranch = snapPointToAngleIncrement(
      vertex,
      rayBBranch,
      rayABranch,
    );
    const geomBranch = computeAngularDimensionGeometry(
      rayABranch,
      vertex,
      snappedBranch,
      40,
    );
    expect((geomBranch.angleRad * 180) / Math.PI).toBeCloseTo(20, 5);
  });
});
