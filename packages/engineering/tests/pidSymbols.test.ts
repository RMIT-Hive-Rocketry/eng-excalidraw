import { describe, expect, it } from "vitest";

import {
  formatPidBubbleTag,
  getNextPidDesignator,
  getPidSymbolById,
  getPidSymbolGroups,
  PID_SYMBOL_CATEGORIES,
  PID_SYMBOL_CATEGORY_MAP,
  PID_SYMBOL_DESIGNATORS,
  PID_SYMBOLS,
} from "../src/pidSymbols";
import {
  applyPidLabelToLayout,
  computeAnchoredSchematicLayout,
  computeClickSchematicLayout,
  computeDraggedSchematicLayout,
  getSchematicPlacementAnchor,
} from "../src/schematicPlacement";

import type { PidSymbolId } from "../src/pidSymbols";
import type {
  ResolvedSchematicPrimitive,
  SchematicSymbolDefinition,
  SchematicSymbolPrimitive,
} from "../src/types";

const SYMBOLS = PID_SYMBOLS.map(
  (symbol) =>
    [symbol.id, symbol] as [
      PidSymbolId,
      SchematicSymbolDefinition<PidSymbolId>,
    ],
);

const outOfBounds = (
  prim: SchematicSymbolPrimitive,
  symbol: SchematicSymbolDefinition,
) => {
  if (prim.kind === "line" || prim.kind === "arrow") {
    return (
      prim.points.length < 2 ||
      prim.points.some(
        ([px, py]) =>
          px < 0 || px > symbol.width || py < 0 || py > symbol.height,
      )
    );
  }
  if (prim.kind === "rectangle" || prim.kind === "ellipse") {
    return (
      prim.width <= 0 ||
      prim.height <= 0 ||
      prim.x < 0 ||
      prim.y < 0 ||
      prim.x + prim.width > symbol.width ||
      prim.y + prim.height > symbol.height
    );
  }
  return (
    prim.text.length === 0 ||
    prim.x < 0 ||
    prim.y < 0 ||
    prim.x > symbol.width ||
    prim.y > symbol.height
  );
};

const pidLabelOf = (primitives: readonly ResolvedSchematicPrimitive[]) => {
  const label = primitives.find((p) => p.kind === "text" && p.isPidLabel);
  expect(label?.kind).toBe("text");
  return label as Extract<ResolvedSchematicPrimitive, { kind: "text" }>;
};

const labelledLayout = (id: PidSymbolId, tag: string) =>
  applyPidLabelToLayout(
    computeClickSchematicLayout(getPidSymbolById(id)!, 100, 100),
    tag,
  );

describe("P&ID symbols library", () => {
  it("defines 19 P&ID schematic symbols with unique ids", () => {
    expect(PID_SYMBOLS).toHaveLength(19);
    expect(new Set(PID_SYMBOLS.map((sym) => sym.id)).size).toBe(19);
  });

  it.each(SYMBOLS)("looks up %s by id", (id, symbol) => {
    expect(getPidSymbolById(id)).toEqual(symbol);
  });

  it.each(SYMBOLS)("gives %s an ISO designator and a category", (id) => {
    expect(PID_SYMBOL_DESIGNATORS[id].trim().length).toBeGreaterThan(0);
    expect(
      PID_SYMBOL_CATEGORIES.some((c) => c.id === PID_SYMBOL_CATEGORY_MAP[id]),
    ).toBe(true);
  });

  it.each(SYMBOLS)(
    "gives %s a label, positive size and label placement",
    (_id, symbol) => {
      expect(symbol.label.trim().length).toBeGreaterThan(0);
      expect(symbol.width).toBeGreaterThan(0);
      expect(symbol.height).toBeGreaterThan(0);
      expect(symbol.labelPlacement).toBeDefined();
    },
  );

  it.each(SYMBOLS)(
    "keeps every %s primitive inside the symbol's bounding box",
    (_id, symbol) => {
      expect(symbol.primitives.length).toBeGreaterThan(0);
      expect(
        symbol.primitives.filter((prim) => outOfBounds(prim, symbol)),
      ).toEqual([]);
    },
  );

  it("groups all 19 P&ID symbols cleanly across categories with no duplicates", () => {
    const groups = getPidSymbolGroups();
    expect(groups).toHaveLength(PID_SYMBOL_CATEGORIES.length);
    const groupedIds = groups.flatMap((group) =>
      group.symbols.map((sym) => sym.id),
    );
    expect(groupedIds).toHaveLength(PID_SYMBOLS.length);
    expect(new Set(groupedIds).size).toBe(PID_SYMBOLS.length);
  });

  describe("ISO 10628 label placement", () => {
    it("splits the sensor bubble with a horizontal divider", () => {
      const divider = labelledLayout("pressure_sensor", "PT-1").primitives.find(
        (p) =>
          p.kind === "line" &&
          p.points.length === 2 &&
          p.points[0][0] === 100 &&
          p.points[1][0] === 156 &&
          p.points[0][1] === 128 &&
          p.points[1][1] === 128,
      );

      expect(divider).toBeDefined();
    });

    it("puts the sensor code above the divider and the loop number below", () => {
      const { primitives } = labelledLayout("pressure_sensor", "PT-1");
      const code = primitives.find((p) => p.kind === "text" && p.text === "PT");

      expect(code?.kind === "text" && code.cy).toBe(116);
      expect(pidLabelOf(primitives).text).toBe("01");
      expect(pidLabelOf(primitives).cy).toBe(140);
    });

    it("keeps the sensor bubble upright when dragged out on a sideways stem", () => {
      const { primitives } = applyPidLabelToLayout(
        computeDraggedSchematicLayout(
          getPidSymbolById("pressure_sensor")!,
          [200, 200],
          [300, 200],
        ),
        "PT-12",
      );

      const divider = primitives.find(
        (p) =>
          p.kind === "line" &&
          p.points.length === 2 &&
          Math.abs(p.points[0][1] - 200) < 1e-6 &&
          Math.abs(p.points[1][1] - 200) < 1e-6 &&
          Math.abs(Math.abs(p.points[1][0] - p.points[0][0]) - 56) < 1e-6,
      );

      expect(divider).toBeDefined();
      expect(pidLabelOf(primitives).text).toBe("12");
    });

    it("stacks the fill sensor code above its tag around the bubble center", () => {
      const BUBBLE_CY = 128;
      const { primitives } = labelledLayout("capacitive_fill_sensor", "LT-3");
      const code = primitives.find((p) => p.kind === "text" && p.text === "LT");

      expect(code?.kind === "text" && code.cy).toBeLessThan(BUBBLE_CY);
      expect(pidLabelOf(primitives).text).toBe("03");
      expect(pidLabelOf(primitives).cy).toBeGreaterThan(BUBBLE_CY);
    });

    it("draws the fill sensor's capacitor icon in the upper half of the bubble", () => {
      const BUBBLE_CY = 128;
      const interiorCapLines = labelledLayout(
        "capacitive_fill_sensor",
        "LT-3",
      ).primitives.filter(
        (p) =>
          p.kind === "line" &&
          p.points.every(
            ([px, py]) => Math.hypot(px - 128, py - BUBBLE_CY) < 27,
          ),
      );

      expect(interiorCapLines).toHaveLength(4);
      expect(
        interiorCapLines.filter(
          (line) =>
            line.kind === "line" &&
            !line.points.every(([, py]) => py < BUBBLE_CY),
        ),
      ).toEqual([]);
    });

    it("centers the tank tag inside the cylindrical shell", () => {
      const tankTag = pidLabelOf(labelledLayout("tank", "TK-1").primitives);

      expect(tankTag.cx).toBeCloseTo(136, 4);
      expect(tankTag.cy).toBeCloseTo(160, 4);
    });

    it("places the horizontal solenoid valve tag below the body", () => {
      expect(
        pidLabelOf(labelledLayout("solenoid_valve", "SV-1").primitives).cy,
      ).toBeGreaterThan(176);
    });

    it("places the vertically dragged solenoid valve tag beside the body", () => {
      const { primitives } = applyPidLabelToLayout(
        computeDraggedSchematicLayout(
          getPidSymbolById("solenoid_valve")!,
          [200, 100],
          [200, 260],
        ),
        "SV-1",
      );

      expect(pidLabelOf(primitives).cx).toBeLessThan(180);
    });

    it("places the horizontal ball valve tag above the body", () => {
      expect(
        pidLabelOf(labelledLayout("ball_valve", "BV-1").primitives).cy,
      ).toBeLessThan(100);
    });

    it.each([
      ["pump", "P-1"],
      ["relief_valve", "PRV-1"],
      ["heat_exchanger", "HX-1"],
    ] as const)("keeps the %s tag clear of every port", (id, tag) => {
      const layout = labelledLayout(id, tag);
      const label = pidLabelOf(layout.primitives);

      expect(
        layout.ports.filter(
          ([px, py]) => Math.hypot(label.cx - px, label.cy - py) < 18,
        ),
      ).toEqual([]);
    });
  });

  it("formats ISO split-bubble numeric tags with a leading zero", () => {
    expect(formatPidBubbleTag("PT-1")).toBe("01");
    expect(formatPidBubbleTag("PT-12")).toBe("12");
  });

  it("increments the designator per symbol type, ignoring other types", () => {
    const label = (text: string, symbolId: string) => ({
      type: "text",
      text,
      customData: { engineering: { kind: "pid_label", symbolId } },
    });

    expect(
      getNextPidDesignator(
        [
          label("01", "pressure_sensor"),
          label("02", "temp_sensor"),
          label("SV-3", "solenoid_valve"),
        ],
        "pressure_sensor",
      ),
    ).toBe("PT-2");
    expect(
      getNextPidDesignator([label("SV-3", "solenoid_valve")], "solenoid_valve"),
    ).toBe("SV-4");
  });

  it("anchors EasyEDA-style layouts on ports[0]", () => {
    const svSym = getPidSymbolById("solenoid_valve")!;
    expect(getSchematicPlacementAnchor(svSym)).toEqual([0, 60]);

    const layout = computeAnchoredSchematicLayout(svSym, [200, 300], 0);
    expect(layout.ports[0][0]).toBeCloseTo(200, 5);
    expect(layout.ports[0][1]).toBeCloseTo(300, 5);
    expect(layout.ports[1][0]).toBeCloseTo(320, 5);
    expect(layout.ports[1][1]).toBeCloseTo(300, 5);
  });

  it("rotates an anchored layout around ports[0]", () => {
    const layout = computeAnchoredSchematicLayout(
      getPidSymbolById("solenoid_valve")!,
      [200, 300],
      Math.PI / 2,
    );

    expect(layout.ports[0][0]).toBeCloseTo(200, 5);
    expect(layout.ports[0][1]).toBeCloseTo(300, 5);
    expect(layout.ports[1][0]).toBeCloseTo(200, 5);
    expect(layout.ports[1][1]).toBeCloseTo(420, 5);
  });

  it("falls back to the symbol center when a symbol defines no ports", () => {
    const svSym = getPidSymbolById("solenoid_valve")!;

    expect(
      getSchematicPlacementAnchor({
        ...svSym,
        ports: [] as readonly [number, number][],
      }),
    ).toEqual([svSym.width / 2, svSym.height / 2]);
  });
});
