import { describe, expect, it } from "vitest";

import {
  getPidSymbolById,
  getPidSymbolGroups,
  PID_SYMBOL_CATEGORIES,
  PID_SYMBOL_CATEGORY_MAP,
  PID_SYMBOL_DESIGNATORS,
  PID_SYMBOLS,
} from "../src/pidSymbols";

describe("P&ID symbols library", () => {
  it("defines 19 P&ID schematic symbols with valid positive bounded geometry", () => {
    expect(PID_SYMBOLS).toHaveLength(19);
    const ids = new Set<string>();
    for (const sym of PID_SYMBOLS) {
      expect(ids.has(sym.id)).toBe(false);
      ids.add(sym.id);
      expect(getPidSymbolById(sym.id)).toEqual(sym);
      expect(PID_SYMBOL_DESIGNATORS[sym.id].trim().length).toBeGreaterThan(0);
      expect(
        PID_SYMBOL_CATEGORIES.some(
          (c) => c.id === PID_SYMBOL_CATEGORY_MAP[sym.id],
        ),
      ).toBe(true);
      expect(sym.label.trim().length).toBeGreaterThan(0);
      expect(sym.width).toBeGreaterThan(0);
      expect(sym.height).toBeGreaterThan(0);
      expect(sym.primitives.length).toBeGreaterThan(0);
      for (const prim of sym.primitives) {
        if (prim.kind === "line" || prim.kind === "arrow") {
          expect(prim.points.length).toBeGreaterThanOrEqual(2);
          for (const [px, py] of prim.points) {
            expect(px).toBeGreaterThanOrEqual(0);
            expect(px).toBeLessThanOrEqual(sym.width);
            expect(py).toBeGreaterThanOrEqual(0);
            expect(py).toBeLessThanOrEqual(sym.height);
          }
        } else if (prim.kind === "rectangle" || prim.kind === "ellipse") {
          expect(prim.width).toBeGreaterThan(0);
          expect(prim.height).toBeGreaterThan(0);
          expect(prim.x).toBeGreaterThanOrEqual(0);
          expect(prim.y).toBeGreaterThanOrEqual(0);
          expect(prim.x + prim.width).toBeLessThanOrEqual(sym.width);
          expect(prim.y + prim.height).toBeLessThanOrEqual(sym.height);
        } else {
          expect(prim.text.length).toBeGreaterThan(0);
          expect(prim.x).toBeGreaterThanOrEqual(0);
          expect(prim.y).toBeGreaterThanOrEqual(0);
          expect(prim.x).toBeLessThanOrEqual(sym.width);
          expect(prim.y).toBeLessThanOrEqual(sym.height);
        }
      }
    }
  });

  it("groups all 19 P&ID symbols cleanly across categories with no duplicates", () => {
    const groups = getPidSymbolGroups();
    expect(groups).toHaveLength(PID_SYMBOL_CATEGORIES.length);
    const groupedIds = groups.flatMap((group) =>
      group.symbols.map((sym) => sym.id),
    );
    expect(groupedIds).toHaveLength(PID_SYMBOLS.length);
    expect(new Set(groupedIds).size).toBe(PID_SYMBOLS.length);
  });
});
