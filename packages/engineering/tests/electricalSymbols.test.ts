import { describe, expect, it } from "vitest";

import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
  getElectricalSymbolById,
} from "../src/electricalSymbols";
import { computeDraggedSchematicLayout } from "../src/schematicPlacement";

import type { SchematicSymbolPrimitive } from "../src/types";

const GRID = 20;

const SYMBOLS = [
  ...ELECTRICAL_SYMBOLS.map(
    (symbol) => ["ansi", symbol] as ["ansi" | "iec", typeof symbol],
  ),
  ...ELECTRICAL_SYMBOLS_IEC.map(
    (symbol) => ["iec", symbol] as ["ansi" | "iec", typeof symbol],
  ),
];

const invalidPrimitive = (prim: SchematicSymbolPrimitive) => {
  if (prim.kind === "line" || prim.kind === "arrow") {
    return prim.points.length < 2;
  }
  if (prim.kind === "ellipse" || prim.kind === "rectangle") {
    return prim.width <= 0 || prim.height <= 0;
  }
  return prim.text.length === 0;
};

const offGrid = (value: number) =>
  Math.abs(value - Math.round(value / GRID) * GRID);

const CARDINAL_DRAGS = [
  ["right", 1, 0],
  ["left", -1, 0],
  ["down", 0, 1],
  ["up", 0, -1],
] as const;

const SPANS = [20, 40, 60, 80, 100, 120, 140, 160];

describe("electrical symbols library", () => {
  it("defines 14 schematic symbols in both the ANSI and IEC standards", () => {
    expect(ELECTRICAL_SYMBOLS).toHaveLength(14);
    expect(ELECTRICAL_SYMBOLS_IEC).toHaveLength(14);
  });

  it.each(SYMBOLS)("looks up %s/%s by id", (standard, symbol) => {
    expect(getElectricalSymbolById(symbol.id, standard)).toEqual(symbol);
  });

  it.each(SYMBOLS)("gives %s/%s a label and positive size", (_std, symbol) => {
    expect(symbol.label.trim().length).toBeGreaterThan(0);
    expect(symbol.width).toBeGreaterThan(0);
    expect(symbol.height).toBeGreaterThan(0);
  });

  it.each(SYMBOLS)(
    "draws %s/%s from primitives that each have drawable geometry",
    (_std, symbol) => {
      expect(symbol.primitives.length).toBeGreaterThan(0);
      expect(symbol.primitives.filter(invalidPrimitive)).toEqual([]);
    },
  );

  describe.each(["mosfet_n", "mosfet_p"] as const)("%s", (id) => {
    it("places Gate, Drain and Source on 3 grid-aligned ports", () => {
      expect(getElectricalSymbolById(id, "ansi")!.ports).toEqual([
        [0, 40],
        [60, 0],
        [60, 80],
      ]);
    });

    it("draws identically in IEC and ANSI", () => {
      expect(getElectricalSymbolById(id, "iec")).toEqual(
        getElectricalSymbolById(id, "ansi"),
      );
    });

    it("extends the Drain/Source leads on a vertical drag, keeping Gate spacing", () => {
      const dragged = computeDraggedSchematicLayout(
        getElectricalSymbolById(id, "ansi")!,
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
    });
  });

  describe.each(["pushbutton_no", "pushbutton_nc"] as const)("%s", (id) => {
    it("places both ports inline at the symbol's mid-height", () => {
      expect(getElectricalSymbolById(id, "ansi")!.ports).toEqual([
        [0, 30],
        [100, 30],
      ]);
    });

    it("draws identically in IEC and ANSI", () => {
      expect(getElectricalSymbolById(id, "iec")).toEqual(
        getElectricalSymbolById(id, "ansi"),
      );
    });

    it("extends both leads to the dragged endpoints", () => {
      const dragged = computeDraggedSchematicLayout(
        getElectricalSymbolById(id, "ansi")!,
        [100, 200],
        [260, 200],
      );

      expect(dragged.ports).toHaveLength(2);
      expect(dragged.ports[0][0]).toBeCloseTo(100, 5);
      expect(dragged.ports[0][1]).toBeCloseTo(200, 5);
      expect(dragged.ports[1][0]).toBeCloseTo(260, 5);
      expect(dragged.ports[1][1]).toBeCloseTo(200, 5);
    });
  });

  it.each(
    (
      ["mosfet_n", "mosfet_p", "pushbutton_no", "pushbutton_nc"] as const
    ).flatMap((id) => CARDINAL_DRAGS.map((drag) => [id, ...drag] as const)),
  )(
    "keeps %s ports grid-aligned when dragged %s across short and odd grid spans",
    (id, _direction, dx, dy) => {
      const symbol = getElectricalSymbolById(id, "ansi")!;

      const misaligned = SPANS.flatMap((span) =>
        computeDraggedSchematicLayout(
          symbol,
          [200, 200],
          [200 + dx * span, 200 + dy * span],
          GRID,
        )
          .ports.filter(([px, py]) => offGrid(px) > 1e-5 || offGrid(py) > 1e-5)
          .map((port) => ({ span, port })),
      );

      expect(misaligned).toEqual([]);
    },
  );

  it.each(
    (["pushbutton_no", "pushbutton_nc"] as const).flatMap((id) =>
      CARDINAL_DRAGS.map((drag) => [id, ...drag] as const),
    ),
  )(
    "keeps both %s leads visible when dragged %s across short and odd grid spans",
    (id, _direction, dx, dy) => {
      const symbol = getElectricalSymbolById(id, "ansi")!;

      const stubbed = SPANS.flatMap((span) => {
        const { primitives } = computeDraggedSchematicLayout(
          symbol,
          [200, 200],
          [200 + dx * span, 200 + dy * span],
          GRID,
        );
        // primitives[0] and [3] are the left and right leads of the button
        return [primitives[0], primitives[3]]
          .map((lead) =>
            lead.kind === "line"
              ? Math.hypot(
                  lead.points[1][0] - lead.points[0][0],
                  lead.points[1][1] - lead.points[0][1],
                )
              : NaN,
          )
          .filter((length) => !(length >= 6 - 1e-5))
          .map((length) => ({ span, length }));
      });

      expect(stubbed).toEqual([]);
    },
  );
});
