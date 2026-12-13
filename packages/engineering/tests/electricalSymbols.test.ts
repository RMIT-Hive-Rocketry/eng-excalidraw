import { describe, expect, it } from "vitest";

import { AEROSPACE_MARKERS } from "../src/aerospaceSymbols";
import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
  getElectricalSymbolById,
} from "../src/electricalSymbols";
import {
  computeAnchoredSchematicLayout,
  computeDraggedSchematicLayout,
} from "../src/schematicPlacement";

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

  it("keeps all Electrical (ANSI/IEC) and Aerospace symbol ports aligned to 20px grid increments across 90-degree rotations", () => {
    const GRID = 20;
    const allSymbols = [
      ...ELECTRICAL_SYMBOLS,
      ...ELECTRICAL_SYMBOLS_IEC,
      ...AEROSPACE_MARKERS,
    ];
    for (const sym of allSymbols) {
      expect(sym.ports.length).toBeGreaterThanOrEqual(1);
      const [p0x, p0y] = sym.ports[0];
      for (const [px, py] of sym.ports) {
        const dx = Math.abs(px - p0x);
        const dy = Math.abs(py - p0y);
        expect(Math.abs(dx - Math.round(dx / GRID) * GRID)).toBeLessThan(1e-6);
        expect(Math.abs(dy - Math.round(dy / GRID) * GRID)).toBeLessThan(1e-6);
      }

      for (const rot of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        const layout = computeAnchoredSchematicLayout(sym, [0, 0], rot);
        for (const [gx, gy] of layout.ports) {
          expect(Math.abs(gx - Math.round(gx / GRID) * GRID)).toBeLessThan(
            1e-5,
          );
          expect(Math.abs(gy - Math.round(gy / GRID) * GRID)).toBeLessThan(
            1e-5,
          );
        }
      }
    }
  });

  it("keeps MOSFET and Momentary button ports grid-aligned across short and odd-grid-cell cardinal drags", () => {
    const GRID = 20;
    const start: [number, number] = [200, 200];
    const dirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const spans = [20, 40, 60, 80, 100, 120, 140, 160];

    for (const id of [
      "mosfet_n",
      "mosfet_p",
      "pushbutton_no",
      "pushbutton_nc",
    ] as const) {
      const sym = getElectricalSymbolById(id, "ansi")!;
      for (const [dx, dy] of dirs) {
        for (const span of spans) {
          const end: [number, number] = [
            start[0] + dx * span,
            start[1] + dy * span,
          ];
          const layout = computeDraggedSchematicLayout(sym, start, end, GRID);
          for (const [px, py] of layout.ports) {
            expect(Math.abs(px - Math.round(px / GRID) * GRID)).toBeLessThan(
              1e-5,
            );
            expect(Math.abs(py - Math.round(py / GRID) * GRID)).toBeLessThan(
              1e-5,
            );
          }

          if (id === "pushbutton_no" || id === "pushbutton_nc") {
            const leftLead = layout.primitives[0];
            const rightLead = layout.primitives[3];
            expect(leftLead.kind).toBe("line");
            expect(rightLead.kind).toBe("line");
            if (leftLead.kind === "line" && rightLead.kind === "line") {
              const leftLen = Math.hypot(
                leftLead.points[1][0] - leftLead.points[0][0],
                leftLead.points[1][1] - leftLead.points[0][1],
              );
              const rightLen = Math.hypot(
                rightLead.points[1][0] - rightLead.points[0][0],
                rightLead.points[1][1] - rightLead.points[0][1],
              );
              expect(leftLen).toBeGreaterThanOrEqual(6 - 1e-5);
              expect(rightLen).toBeGreaterThanOrEqual(6 - 1e-5);
            }
          }
        }
      }
    }
  });
});
