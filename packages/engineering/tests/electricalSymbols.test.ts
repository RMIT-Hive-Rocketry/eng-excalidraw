import { describe, expect, it } from "vitest";

import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
  getElectricalSymbolById,
} from "../src/electricalSymbols";
import { computeDraggedSchematicLayout } from "../src/schematicPlacement";

describe("electrical symbols library", () => {
  it("defines 14 electrical schematic symbols with valid positive geometry", () => {
    expect(ELECTRICAL_SYMBOLS).toHaveLength(14);
    expect(ELECTRICAL_SYMBOLS_IEC).toHaveLength(14);
    for (const sym of [...ELECTRICAL_SYMBOLS, ...ELECTRICAL_SYMBOLS_IEC]) {
      const standard = ELECTRICAL_SYMBOLS_IEC.includes(sym) ? "iec" : "ansi";
      expect(getElectricalSymbolById(sym.id, standard)).toEqual(sym);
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

  it("includes N-MOSFET and P-MOSFET with 3 grid-aligned ports and extendable Drain/Source leads", () => {
    for (const id of ["mosfet_n", "mosfet_p"] as const) {
      const ansi = getElectricalSymbolById(id, "ansi");
      const iec = getElectricalSymbolById(id, "iec");
      expect(ansi).toBeDefined();
      expect(iec).toEqual(ansi);
      expect(ansi!.ports).toEqual([
        [0, 40],
        [60, 0],
        [60, 80],
      ]);

      // Drag vertically from Drain (160, 100) to Source (160, 260) -> extends Drain/Source while preserving Gate spacing
      const dragged = computeDraggedSchematicLayout(
        ansi!,
        [160, 100],
        [160, 260],
      );
      expect(dragged.ports).toHaveLength(3);
      expect(dragged.ports[0][0]).toBeCloseTo(100, 5);
      expect(dragged.ports[0][1]).toBeCloseTo(180, 5);
      expect(dragged.ports[1][0]).toBeCloseTo(160, 5);
      expect(dragged.ports[1][1]).toBeCloseTo(100, 5);
      expect(dragged.ports[2][0]).toBeCloseTo(160, 5);
      expect(dragged.ports[2][1]).toBeCloseTo(260, 5);
    }
  });

  it("includes Momentary button (NO) and (NC) with inline ports and extendable leads", () => {
    for (const id of ["pushbutton_no", "pushbutton_nc"] as const) {
      const ansi = getElectricalSymbolById(id, "ansi");
      const iec = getElectricalSymbolById(id, "iec");
      expect(ansi).toBeDefined();
      expect(iec).toEqual(ansi);
      expect(ansi!.ports).toEqual([
        [0, 30],
        [100, 30],
      ]);

      const dragged = computeDraggedSchematicLayout(
        ansi!,
        [100, 200],
        [260, 200],
      );
      expect(dragged.ports).toHaveLength(2);
      expect(dragged.ports[0][0]).toBeCloseTo(100, 5);
      expect(dragged.ports[0][1]).toBeCloseTo(200, 5);
      expect(dragged.ports[1][0]).toBeCloseTo(260, 5);
      expect(dragged.ports[1][1]).toBeCloseTo(200, 5);
    }
  });

});
