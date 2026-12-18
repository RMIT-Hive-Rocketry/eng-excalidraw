import { bench, describe } from "vitest";

import {
  getEstimatedScreenDrawingScale,
  parseDimensionLengthInput,
  snapPixelsPerUnitToNiceGrid,
} from "../src/scale";

const LENGTH_INPUTS = [
  "25.4 mm",
  "100",
  "12.5 cm",
  "2.5 m",
  "3.25 in",
  "500 mil",
  "6.5 ft",
  "120 px",
];

describe("scale", () => {
  bench("snapPixelsPerUnitToNiceGrid (100 calls)", () => {
    for (let i = 1; i <= 100; i++) {
      snapPixelsPerUnitToNiceGrid(i * 0.37, 20);
    }
  });

  bench("parseDimensionLengthInput batch", () => {
    for (const input of LENGTH_INPUTS) {
      parseDimensionLengthInput(input, "mm");
    }
  });

  bench("getEstimatedScreenDrawingScale (100 calls)", () => {
    for (let i = 0; i < 100; i++) {
      getEstimatedScreenDrawingScale(
        undefined,
        i % 2 === 0 ? "metric" : "imperial",
      );
    }
  });
});
