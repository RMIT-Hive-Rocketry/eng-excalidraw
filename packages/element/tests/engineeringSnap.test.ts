import { describe, expect, it } from "vitest";
import { ROUNDNESS, arrayToMap } from "@excalidraw/common";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import { findDimensionSnapTarget } from "../src/engineeringSnap";
import { LinearElementEditor } from "../src/linearElementEditor";
import { newLinearElement } from "../src/newElement";

import type { ElementsMap } from "../src/types";

describe("findDimensionSnapTarget on rotated linear elements", () => {
  it("snaps to a rotated curved line using its true element rotation center", () => {
    const line = newLinearElement({
      type: "line",
      x: 200,
      y: 200,
      angle: (Math.PI / 2) as Radians,
      roughness: 0,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(40, 120),
        pointFrom<LocalPoint>(200, 0),
      ],
    });
    const elementsMap = arrayToMap([line]) as ElementsMap;

    const expectedStart = LinearElementEditor.getPointGlobalCoordinates(
      line,
      line.points[0],
      elementsMap,
    );

    const target = findDimensionSnapTarget(
      expectedStart[0],
      expectedStart[1],
      [line],
      elementsMap,
      1,
    );

    expect(target).not.toBeNull();
    expect(target!.kind).toBe("vertex");
    expect(target!.point[0]).toBeCloseTo(expectedStart[0], 4);
    expect(target!.point[1]).toBeCloseTo(expectedStart[1], 4);
  });
});
