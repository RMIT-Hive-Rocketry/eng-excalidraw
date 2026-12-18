import { describe, expect, it } from "vitest";

import { AEROSPACE_MARKERS } from "../src/aerospaceSymbols";
import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
} from "../src/electricalSymbols";
import { PID_SYMBOLS } from "../src/pidSymbols";
import { computeAnchoredSchematicLayout } from "../src/schematicPlacement";

import type { SchematicSymbolDefinition } from "../src/types";

const GRID = 20;

const ROTATIONS = [0, 90, 180, 270];

const library = (
  prefix: string,
  symbols: readonly SchematicSymbolDefinition[],
) =>
  symbols.map(
    (symbol) => [`${prefix}/${symbol.id}`, symbol] as [string, typeof symbol],
  );

const ALL_SYMBOLS = [
  ...library("ansi", ELECTRICAL_SYMBOLS),
  ...library("iec", ELECTRICAL_SYMBOLS_IEC),
  ...library("pid", PID_SYMBOLS),
  ...library("aerospace", AEROSPACE_MARKERS),
];

const offGrid = (value: number) =>
  Math.abs(value - Math.round(value / GRID) * GRID);

// Shared across every symbol library: AGENTS.md requires leads, pipe ends and
// ports to land on the 20px grid so symbols stay connectable after grid-snapped
// moves and 90-degree rotations.
describe("schematic symbol libraries", () => {
  it("defines at least one port on every symbol", () => {
    expect(
      ALL_SYMBOLS.filter(([, symbol]) => symbol.ports.length === 0).map(
        ([name]) => name,
      ),
    ).toEqual([]);
  });

  it.each(ALL_SYMBOLS)(
    "%s spaces every port from ports[0] by whole 20px grid cells",
    (_name, symbol) => {
      const [p0x, p0y] = symbol.ports[0];

      expect(
        symbol.ports.filter(
          ([px, py]) => offGrid(px - p0x) > 1e-6 || offGrid(py - p0y) > 1e-6,
        ),
      ).toEqual([]);
    },
  );

  it.each(ALL_SYMBOLS)(
    "%s anchors every port on the 20px grid at 0/90/180/270 degrees",
    (_name, symbol) => {
      const misplaced = ROTATIONS.flatMap((degrees) =>
        computeAnchoredSchematicLayout(
          symbol,
          [0, 0],
          (degrees * Math.PI) / 180,
        )
          .ports.filter(([gx, gy]) => offGrid(gx) > 1e-5 || offGrid(gy) > 1e-5)
          .map((port) => ({ degrees, port })),
      );

      expect(misplaced).toEqual([]);
    },
  );
});
