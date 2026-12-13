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
      expect(sym.labelPlacement).toBeDefined();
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

  it("places ISO 10628 split sensor bubbles, interior tank tags, and oriented valve/equipment labels", () => {
    // 1. Standard sensor bubble (PT) split line & shifted code + numeric loop tag
    const ptSym = getPidSymbolById("pressure_sensor")!;
    const ptClick = applyPidLabelToLayout(
      computeClickSchematicLayout(ptSym, 100, 100),
      "PT-1",
    );
    const ptDivider = ptClick.primitives.find(
      (p) =>
        p.kind === "line" &&
        p.points.length === 2 &&
        p.points[0][0] === 100 &&
        p.points[1][0] === 156 &&
        p.points[0][1] === 128 &&
        p.points[1][1] === 128,
    );
    expect(ptDivider).toBeDefined();
    const ptCode = ptClick.primitives.find(
      (p) => p.kind === "text" && p.text === "PT",
    );
    const ptTag = ptClick.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(ptCode?.kind === "text" && ptCode.cy).toBe(116);
    expect(ptTag?.kind === "text" && ptTag.text).toBe("01");
    expect(ptTag?.kind === "text" && ptTag.cy).toBe(140);

    // Dragged sideways stem keeps bubble upright with horizontal divider line
    const ptDragged = applyPidLabelToLayout(
      computeDraggedSchematicLayout(ptSym, [200, 200], [300, 200]),
      "PT-12",
    );
    const ptDragDivider = ptDragged.primitives.find(
      (p) =>
        p.kind === "line" &&
        p.points.length === 2 &&
        Math.abs(p.points[0][1] - 200) < 1e-6 &&
        Math.abs(p.points[1][1] - 200) < 1e-6 &&
        Math.abs(Math.abs(p.points[1][0] - p.points[0][0]) - 56) < 1e-6,
    );
    expect(ptDragDivider).toBeDefined();
    const ptDragTag = ptDragged.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(ptDragTag?.kind === "text" && ptDragTag.text).toBe("12");

    // 2. Capacitive fill sensor (LT): divider, compact upper-half capacitor + LT, numeric tag underneath
    const ltSym = getPidSymbolById("capacitive_fill_sensor")!;
    const ltLayout = applyPidLabelToLayout(
      computeClickSchematicLayout(ltSym, 100, 100),
      "LT-3",
    );
    const ltCircleCy = 128;
    const ltCode = ltLayout.primitives.find(
      (p) => p.kind === "text" && p.text === "LT",
    );
    const ltTag = ltLayout.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(ltCode?.kind === "text" && ltCode.cy).toBeLessThan(ltCircleCy);
    expect(ltTag?.kind === "text" && ltTag.text).toBe("03");
    expect(ltTag?.kind === "text" && ltTag.cy).toBeGreaterThan(ltCircleCy);
    // All capacitor icon lines lie strictly in the upper half (y < cy)
    const interiorCapLines = ltLayout.primitives.filter(
      (p) =>
        p.kind === "line" &&
        p.points.every(
          ([px, py]) => Math.hypot(px - 128, py - ltCircleCy) < 27,
        ),
    );
    expect(interiorCapLines).toHaveLength(4);
    for (const line of interiorCapLines) {
      if (line.kind === "line") {
        expect(line.points.every(([, py]) => py < ltCircleCy)).toBe(true);
      }
    }

    // 3. Tank places tag centered inside cylindrical shell
    const tankSym = getPidSymbolById("tank")!;
    const tankLayout = applyPidLabelToLayout(
      computeClickSchematicLayout(tankSym, 100, 100),
      "TK-1",
    );
    const tankTag = tankLayout.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(tankTag?.kind === "text" && tankTag.cx).toBeCloseTo(136, 4);
    expect(tankTag?.kind === "text" && tankTag.cy).toBeCloseTo(160, 4);
    if (tankTag?.kind === "text") {
      expect(tankTag.cy).toBeGreaterThan(128);
      expect(tankTag.cy).toBeLessThan(192);
    }

    // 4. Solenoid valve: horizontal places below body; vertical drag places to the side
    const svSym = getPidSymbolById("solenoid_valve")!;
    const svHoriz = applyPidLabelToLayout(
      computeClickSchematicLayout(svSym, 100, 100),
      "SV-1",
    );
    const svHorizTag = svHoriz.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(svHorizTag?.kind === "text" && svHorizTag.cy).toBeGreaterThan(176);

    const svVert = applyPidLabelToLayout(
      computeDraggedSchematicLayout(svSym, [200, 100], [200, 260]),
      "SV-1",
    );
    const svVertTag = svVert.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(svVertTag?.kind === "text" && svVertTag.cx).toBeLessThan(180);

    // 5. Ball valve: horizontal places above body; vertical drag rotates label cleanly away from ports
    const bvSym = getPidSymbolById("ball_valve")!;
    const bvHoriz = applyPidLabelToLayout(
      computeClickSchematicLayout(bvSym, 100, 100),
      "BV-1",
    );
    const bvHorizTag = bvHoriz.primitives.find(
      (p) => p.kind === "text" && p.isPidLabel,
    );
    expect(bvHorizTag?.kind === "text" && bvHorizTag.cy).toBeLessThan(100);

    // 6. Pump, Relief Valve, Heat Exchanger labels keep clear of every port
    for (const [id, tag] of [
      ["pump", "P-1"],
      ["relief_valve", "PRV-1"],
      ["heat_exchanger", "HX-1"],
    ] as const) {
      const sym = getPidSymbolById(id)!;
      const layout = applyPidLabelToLayout(
        computeClickSchematicLayout(sym, 100, 100),
        tag,
      );
      const labelPrim = layout.primitives.find(
        (p) => p.kind === "text" && p.isPidLabel,
      );
      expect(labelPrim).toBeDefined();
      if (labelPrim?.kind === "text") {
        for (const [px, py] of layout.ports) {
          expect(
            Math.hypot(labelPrim.cx - px, labelPrim.cy - py),
          ).toBeGreaterThanOrEqual(18);
        }
      }
    }
  });

  it("increments designators across both PREFIX-N labels and ISO split-bubble numeric tags", () => {
    expect(formatPidBubbleTag("PT-1")).toBe("01");
    expect(formatPidBubbleTag("PT-12")).toBe("12");

    expect(
      getNextPidDesignator(
        [
          {
            type: "text",
            text: "01",
            customData: {
              engineering: { kind: "pid_label", symbolId: "pressure_sensor" },
            },
          },
          {
            type: "text",
            text: "02",
            customData: {
              engineering: { kind: "pid_label", symbolId: "temp_sensor" },
            },
          },
          {
            type: "text",
            text: "SV-3",
            customData: {
              engineering: { kind: "pid_label", symbolId: "solenoid_valve" },
            },
          },
        ],
        "pressure_sensor",
      ),
    ).toBe("PT-2");

    expect(
      getNextPidDesignator(
        [
          {
            type: "text",
            text: "SV-3",
            customData: {
              engineering: { kind: "pid_label", symbolId: "solenoid_valve" },
            },
          },
        ],
        "solenoid_valve",
      ),
    ).toBe("SV-4");
  });

  it("computes EasyEDA-style anchored layouts pinned to ports[0] and rotates around the anchor", () => {
    const svSym = getPidSymbolById("solenoid_valve")!;
    expect(getSchematicPlacementAnchor(svSym)).toEqual([0, 60]);

    const layout0 = computeAnchoredSchematicLayout(svSym, [200, 300], 0);
    expect(layout0.ports[0][0]).toBeCloseTo(200, 5);
    expect(layout0.ports[0][1]).toBeCloseTo(300, 5);
    expect(layout0.ports[1][0]).toBeCloseTo(320, 5);
    expect(layout0.ports[1][1]).toBeCloseTo(300, 5);

    const layout90 = computeAnchoredSchematicLayout(
      svSym,
      [200, 300],
      Math.PI / 2,
    );
    expect(layout90.ports[0][0]).toBeCloseTo(200, 5);
    expect(layout90.ports[0][1]).toBeCloseTo(300, 5);
    expect(layout90.ports[1][0]).toBeCloseTo(200, 5);
    expect(layout90.ports[1][1]).toBeCloseTo(420, 5);

    // Falls back to symbol center if a symbol defines no ports
    const customNoPort = {
      ...svSym,
      ports: [] as readonly [number, number][],
    };
    expect(getSchematicPlacementAnchor(customNoPort)).toEqual([
      svSym.width / 2,
      svSym.height / 2,
    ]);
  });

  it("keeps all P&ID symbol ports aligned to 20px grid increments across 90-degree rotations", () => {
    const GRID = 20;
    for (const sym of PID_SYMBOLS) {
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
});
