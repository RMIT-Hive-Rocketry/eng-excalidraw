import { describe, expect, it } from "vitest";

import {
  ELECTRICAL_SYMBOLS,
  getElectricalSymbolById,
} from "../src/electricalSymbols";

describe("electrical symbols library", () => {
  it("defines 10 electrical schematic symbols with valid positive geometry", () => {
    expect(ELECTRICAL_SYMBOLS).toHaveLength(10);
    for (const sym of ELECTRICAL_SYMBOLS) {
      expect(getElectricalSymbolById(sym.id)).toEqual(sym);
      expect(sym.label.trim().length).toBeGreaterThan(0);
      expect(sym.width).toBeGreaterThan(0);
      expect(sym.height).toBeGreaterThan(0);
      expect(sym.primitives.length).toBeGreaterThan(0);
      for (const prim of sym.primitives) {
        if (prim.kind === "line" || prim.kind === "arrow") {
          expect(prim.points.length).toBeGreaterThanOrEqual(2);
        } else if (prim.kind === "ellipse" || prim.kind === "rectangle") {
          expect(prim.width).toBeGreaterThan(0);
          expect(prim.height).toBeGreaterThan(0);
        } else {
          expect(prim.text.length).toBeGreaterThan(0);
        }
      }
    }
  });
});
