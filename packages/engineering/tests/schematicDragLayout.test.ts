import { describe, expect, it } from "vitest";

import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
} from "../src/electricalSymbols";
import { PID_SYMBOLS } from "../src/pidSymbols";
import { computeDraggedSchematicLayout } from "../src/schematicPlacement";

import type { SchematicSymbolDefinition } from "../src/types";

type SymbolCase = [string, SchematicSymbolDefinition];

const DRAGS: Array<[[number, number], [number, number]]> = [
  [
    [100, 100],
    [340, 100],
  ],
  [
    [100, 100],
    [100, 340],
  ],
  [
    [100, 100],
    [280, 220],
  ],
];

const ELECTRICAL_CASES: SymbolCase[] = [
  ...ELECTRICAL_SYMBOLS.map((def): SymbolCase => [`ANSI ${def.id}`, def]),
  ...ELECTRICAL_SYMBOLS_IEC.map((def): SymbolCase => [`IEC ${def.id}`, def]),
];

const ALL_CASES: SymbolCase[] = [
  ...ELECTRICAL_CASES,
  ...PID_SYMBOLS.map((def): SymbolCase => [`P&ID ${def.id}`, def]),
];

const collectDragFailures = (
  def: SchematicSymbolDefinition,
  [start, end]: [[number, number], [number, number]],
): string[] => {
  const failures: string[] = [];
  const drag = `drag [${start}] -> [${end}]`;
  const layout = computeDraggedSchematicLayout(def, start, end);

  if (layout.ports.length !== def.ports.length) {
    failures.push(
      `${drag}: expected ${def.ports.length} ports, got ${layout.ports.length}`,
    );
  }
  if (layout.primitives.length < def.primitives.length) {
    failures.push(
      `${drag}: dropped primitives, got ${layout.primitives.length} of ${def.primitives.length}`,
    );
  }

  layout.ports.forEach(([px, py], index) => {
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      failures.push(`${drag}: port ${index} is not finite ([${px}, ${py}])`);
    }
  });

  layout.primitives.forEach((prim, index) => {
    if (prim.kind === "line" || prim.kind === "arrow") {
      if (prim.points.length < 2) {
        failures.push(
          `${drag}: ${prim.kind} primitive ${index} has ${prim.points.length} points`,
        );
      }
      prim.points.forEach(([x, y], pointIndex) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          failures.push(
            `${drag}: ${prim.kind} primitive ${index} point ${pointIndex} is not finite ([${x}, ${y}])`,
          );
        }
      });
      return;
    }

    if (!Number.isFinite(prim.cx) || !Number.isFinite(prim.cy)) {
      failures.push(
        `${drag}: ${prim.kind} primitive ${index} center is not finite ([${prim.cx}, ${prim.cy}])`,
      );
    }
    if (
      (prim.kind === "rectangle" || prim.kind === "ellipse") &&
      !Number.isFinite(prim.angle)
    ) {
      failures.push(
        `${drag}: ${prim.kind} primitive ${index} angle is not finite (${prim.angle})`,
      );
    }
  });

  return failures;
};

describe("dragged schematic layout", () => {
  it.each(ALL_CASES)(
    "keeps %s ports and primitives finite across horizontal, vertical and diagonal drags",
    (_label, def) => {
      const failures = DRAGS.flatMap((drag) => collectDragFailures(def, drag));

      expect(failures).toEqual([]);
    },
  );

  it.each(ELECTRICAL_CASES)("declares at least one %s port", (_label, def) => {
    expect(def.ports.length).toBeGreaterThanOrEqual(1);
  });

  it.each(ELECTRICAL_CASES)(
    "keeps every %s port inside the symbol bounds",
    (_label, def) => {
      const outOfBounds = def.ports.filter(
        ([px, py]) => px < 0 || px > def.width || py < 0 || py > def.height,
      );

      expect(outOfBounds).toEqual([]);
    },
  );
});
