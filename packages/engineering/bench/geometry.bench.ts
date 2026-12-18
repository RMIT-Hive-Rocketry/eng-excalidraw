import { bench, describe } from "vitest";

import {
  computeAngularDimensionGeometry,
  computeDimensionExtraBounds,
  computeLinearDimensionGeometry,
  computeRadialDimensionGeometry,
  getNextBalloonNumber,
  parseBalloonLabel,
} from "../src/geometry";

const BALLOON_ELEMENTS = Array.from({ length: 120 }, (_, i) => ({
  id: `balloon-${i}`,
  type: "ellipse",
  customData: {
    engineering: {
      kind: "balloon",
      number: i + 1,
      prefix: i % 3 === 0 ? "A-" : "",
      style: "numeric",
    },
  },
}));

const DIMENSION_ELEMENT = {
  points: [[0, 0] as const, [240, 40] as const],
  customData: {
    engineering: {
      kind: "dimension_linear" as const,
      offset: 32,
      extGap: 6,
      extOvershoot: 6,
    },
  },
};

describe("geometry", () => {
  bench("computeLinearDimensionGeometry (100 calls)", () => {
    for (let i = 0; i < 100; i++) {
      computeLinearDimensionGeometry([0, 0], [240, 40 + (i % 20)], 32, 6, 6);
    }
  });

  bench("computeAngularDimensionGeometry (100 calls)", () => {
    for (let i = 0; i < 100; i++) {
      computeAngularDimensionGeometry(
        [100, 0],
        [0, 0],
        [Math.cos(i * 0.05) * 100, Math.sin(i * 0.05) * 100],
        40,
        i % 2 === 0,
      );
    }
  });

  bench("computeRadialDimensionGeometry (100 calls)", () => {
    for (let i = 0; i < 100; i++) {
      computeRadialDimensionGeometry(
        [50, 50],
        [120 + (i % 30), 90],
        i % 2 === 0 ? "radius" : "diameter",
      );
    }
  });

  bench("computeDimensionExtraBounds (100 calls)", () => {
    for (let i = 0; i < 100; i++) {
      computeDimensionExtraBounds(DIMENSION_ELEMENT);
    }
  });

  bench("parseBalloonLabel + getNextBalloonNumber", () => {
    for (let i = 0; i < 60; i++) {
      parseBalloonLabel(i % 3 === 0 ? `A-${i + 1}` : String(i + 1));
    }
    getNextBalloonNumber(BALLOON_ELEMENTS, "", "numeric");
  });
});
