import { describe, it, expect, beforeEach } from "vitest";

import { newArrowElement, newElement } from "../src/newElement";
import { mutateElement, newElementWith } from "../src/mutateElement";
import { ShapeCache } from "../src/shape";

import type { ExcalidrawRectangleElement } from "../src/types";

describe("Engineering stroke styles, arch_tick & ShapeCache invalidation", () => {
  beforeEach(() => {
    ShapeCache.destroy();
  });

  it("generates distinct dash patterns for center and phantom stroke styles", () => {
    const centerLine = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      strokeStyle: "center",
      strokeWidth: 2,
    }) as ExcalidrawRectangleElement;
    const phantomLine = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      strokeStyle: "phantom",
      strokeWidth: 2,
    }) as ExcalidrawRectangleElement;

    const centerShape = ShapeCache.generateElementShape(centerLine, null);
    const phantomShape = ShapeCache.generateElementShape(phantomLine, null);

    expect(centerShape?.options.strokeLineDash).toEqual([18, 6, 3, 6]);
    expect(phantomShape?.options.strokeLineDash).toEqual([18, 6, 3, 6, 3, 6]);
  });

  it("generates arch_tick arrowheads on arrows", () => {
    const arrow = newArrowElement({
      type: "arrow",
      x: 0,
      y: 0,
      points: [[0, 0] as any, [100, 0] as any],
      startArrowhead: "arch_tick",
      endArrowhead: "arch_tick",
    });

    const shapes = ShapeCache.generateElementShape(arrow, null);
    // main line + start arch_tick + end arch_tick
    expect(shapes.length).toBe(3);
  });

  it("invalidates inherited ShapeCache when customData.engineering changes but reuses on move", () => {
    const base = newArrowElement({
      type: "arrow",
      x: 10,
      y: 20,
      points: [[0, 0] as any, [120, 0] as any],
      customData: {
        engineering: {
          kind: "dimension_linear",
          offset: 32,
          extGap: 6,
          extOvershoot: 6,
        },
      },
    });
    ShapeCache.generateElementShape(base, null);

    // Moving x/y with same customData.engineering should inherit shape
    const moved = newElementWith(base, { x: 50, y: 60 });
    ShapeCache.inherit(base, moved);
    expect(ShapeCache.get(moved, null)).toBeDefined();

    // Mutating customData.engineering must NOT inherit stale shape
    const edited = newElementWith(base, {
      customData: {
        engineering: {
          kind: "dimension_linear",
          offset: 48,
          extGap: 6,
          extOvershoot: 6,
        },
      },
    });
    ShapeCache.inherit(base, edited);
    expect(ShapeCache.get(edited, null)).toBeUndefined();
  });

  it("evicts ShapeCache on in-place mutateElement of customData or strokeStyle", () => {
    const rect = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    }) as ExcalidrawRectangleElement;
    ShapeCache.generateElementShape(rect, null);
    expect(ShapeCache.get(rect, null)).toBeDefined();

    mutateElement(rect, new Map(), { strokeStyle: "center" });
    expect(ShapeCache.get(rect, null)).toBeUndefined();

    ShapeCache.generateElementShape(rect, null);
    expect(ShapeCache.get(rect, null)).toBeDefined();

    mutateElement(rect, new Map(), {
      customData: {
        engineering: {
          kind: "balloon",
          number: 1,
          prefix: "",
          style: "numeric",
        },
      },
    });
    expect(ShapeCache.get(rect, null)).toBeUndefined();
  });
});
