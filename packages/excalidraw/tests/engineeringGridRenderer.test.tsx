import { describe, expect, it } from "vitest";

import { renderEngineeringGrid } from "../renderer/engineeringStaticScene";

import type { GridLinePalette } from "../renderer/engineeringStaticScene";
import type { NormalizedZoomValue, Zoom } from "../types";

type PathOp =
  | { type: "moveTo"; x: number; y: number }
  | { type: "lineTo"; x: number; y: number }
  | {
      type: "arc";
      x: number;
      y: number;
      r: number;
      startAngle: number;
      endAngle: number;
    };

interface StrokePass {
  lineWidth: number;
  strokeStyle: string;
  ops: PathOp[];
}

const COLORS: GridLinePalette = {
  bold: "#222222",
  regular: "#cccccc",
};

const makeZoom = (value: number): Zoom => ({
  value: value as NormalizedZoomValue,
});

const createRecordingContext = () => {
  const strokes: StrokePass[] = [];
  let currentOps: PathOp[] = [];
  let saveDepth = 0;
  let translations: Array<[number, number]> = [];
  let lineWidth = 1;
  let strokeStyle = "";

  const ctx = {
    get lineWidth() {
      return lineWidth;
    },
    set lineWidth(value: number) {
      lineWidth = value;
    },
    get strokeStyle() {
      return strokeStyle;
    },
    set strokeStyle(value: string) {
      strokeStyle = value;
    },
    save: () => {
      saveDepth++;
    },
    restore: () => {
      saveDepth--;
    },
    translate: (x: number, y: number) => {
      translations = [...translations, [x, y]];
    },
    beginPath: () => {
      currentOps = [];
    },
    moveTo: (x: number, y: number) => {
      currentOps.push({ type: "moveTo", x, y });
    },
    lineTo: (x: number, y: number) => {
      currentOps.push({ type: "lineTo", x, y });
    },
    arc: (
      x: number,
      y: number,
      r: number,
      startAngle: number,
      endAngle: number,
    ) => {
      currentOps.push({ type: "arc", x, y, r, startAngle, endAngle });
    },
    stroke: () => {
      strokes.push({ lineWidth, strokeStyle, ops: currentOps });
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    strokes,
    getSaveDepth: () => saveDepth,
    getTranslations: () => translations,
  };
};

const getVerticalLineXs = (pass: StrokePass): number[] => {
  const xs: number[] = [];
  for (let i = 0; i < pass.ops.length - 1; i++) {
    const start = pass.ops[i];
    const end = pass.ops[i + 1];
    if (
      start.type === "moveTo" &&
      end.type === "lineTo" &&
      start.x === end.x &&
      start.y !== end.y
    ) {
      xs.push(start.x);
    }
  }
  return xs;
};

const getLineSegments = (pass: StrokePass) => {
  const segments: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [];
  for (let i = 0; i < pass.ops.length - 1; i++) {
    const start = pass.ops[i];
    const end = pass.ops[i + 1];
    if (start.type === "moveTo" && end.type === "lineTo") {
      segments.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y });
    }
  }
  return segments;
};

const getArcs = (pass: StrokePass) =>
  pass.ops.filter(
    (op): op is Extract<PathOp, { type: "arc" }> => op.type === "arc",
  );

const expectEveryArcHasMatchingMoveTo = (pass: StrokePass) => {
  for (let i = 0; i < pass.ops.length; i++) {
    const op = pass.ops[i];
    if (op.type !== "arc") {
      continue;
    }
    const prev = pass.ops[i - 1];
    expect(prev).toBeDefined();
    expect(prev.type).toBe("moveTo");
    if (prev.type === "moveTo") {
      expect(prev.x).toBeCloseTo(op.x + op.r * Math.cos(op.startAngle), 6);
      expect(prev.y).toBeCloseTo(op.y + op.r * Math.sin(op.startAngle), 6);
    }
  }
};

describe("renderEngineeringGrid", () => {
  describe("dispatch", () => {
    it("returns false and draws nothing for cartesian mode", () => {
      const rec = createRecordingContext();

      const handled = renderEngineeringGrid(
        rec.ctx,
        "cartesian",
        20,
        5,
        0,
        0,
        makeZoom(1),
        COLORS,
        800,
        600,
        1,
      );

      expect(handled).toBe(false);
      expect(rec.strokes).toHaveLength(0);
    });

    it("returns true and draws nothing when zoomed below MIN_RENDERABLE_GRID_PX", () => {
      for (const mode of ["isometric", "polar"] as const) {
        const rec = createRecordingContext();

        const handled = renderEngineeringGrid(
          rec.ctx,
          mode,
          20,
          5,
          0,
          0,
          makeZoom(0.15), // actualGridSize = 3 < 4
          COLORS,
          800,
          600,
          1,
        );

        expect(handled).toBe(true);
        expect(rec.strokes).toHaveLength(0);
      }
    });
  });

  describe("isometric grid batching", () => {
    it("batches thin and bold lines into two strokes without duplicating bold lines", () => {
      const rec = createRecordingContext();

      const handled = renderEngineeringGrid(
        rec.ctx,
        "isometric",
        20,
        5,
        100,
        80,
        makeZoom(0.5), // actualGridSize = 10 >= MIN_MINOR_GRID_PX, boldWidth > thinWidth
        COLORS,
        400,
        300,
        1,
      );

      expect(handled).toBe(true);
      expect(rec.getSaveDepth()).toBe(0);
      expect(rec.getTranslations()).toEqual([[100, 80]]);
      expect(rec.strokes).toHaveLength(2);

      const [thinPass, boldPass] = rec.strokes;
      expect(thinPass.strokeStyle).toBe(COLORS.regular);
      expect(thinPass.lineWidth).toBe(1);
      expect(boldPass.strokeStyle).toBe(COLORS.bold);
      expect(boldPass.lineWidth).toBe(2);

      const thinSegments = getLineSegments(thinPass);
      const boldSegments = getLineSegments(boldPass);
      expect(thinSegments.length).toBeGreaterThan(10);
      expect(boldSegments.length).toBeGreaterThan(3);

      const boldXs = new Set(
        getVerticalLineXs(boldPass).map((x) => x.toFixed(6)),
      );
      const thinXs = getVerticalLineXs(thinPass).map((x) => x.toFixed(6));
      expect(boldXs.size).toBeGreaterThan(0);
      expect(thinXs.some((x) => boldXs.has(x))).toBe(false);
    });

    it("issues a single bold stroke when zoomed below MIN_MINOR_GRID_PX", () => {
      const rec = createRecordingContext();

      renderEngineeringGrid(
        rec.ctx,
        "isometric",
        20,
        5,
        0,
        0,
        makeZoom(0.25), // actualGridSize = 5 (4 <= 5 < 10)
        COLORS,
        400,
        300,
        1,
      );

      expect(rec.strokes).toHaveLength(1);
      expect(rec.strokes[0].strokeStyle).toBe(COLORS.bold);
    });

    it("issues a single regular stroke when gridStep is 1 at normal zoom", () => {
      const rec = createRecordingContext();

      renderEngineeringGrid(
        rec.ctx,
        "isometric",
        20,
        1,
        0,
        0,
        makeZoom(1),
        COLORS,
        400,
        300,
        1,
      );

      expect(rec.strokes).toHaveLength(1);
      expect(rec.strokes[0].strokeStyle).toBe(COLORS.regular);
    });

    it("issues zero strokes when gridStep is 1 and zoomed below MIN_MINOR_GRID_PX", () => {
      const rec = createRecordingContext();

      renderEngineeringGrid(
        rec.ctx,
        "isometric",
        20,
        1,
        0,
        0,
        makeZoom(0.25),
        COLORS,
        400,
        300,
        1,
      );

      expect(rec.strokes).toHaveLength(0);
    });
  });

  describe("polar grid batching and culling", () => {
    it("batches rings and diameters into two strokes with moveTo before every arc", () => {
      const rec = createRecordingContext();

      const handled = renderEngineeringGrid(
        rec.ctx,
        "polar",
        20,
        5,
        200,
        150,
        makeZoom(1),
        COLORS,
        400,
        300,
        1,
      );

      expect(handled).toBe(true);
      expect(rec.getSaveDepth()).toBe(0);
      expect(rec.getTranslations()).toEqual([[200, 150]]);
      expect(rec.strokes).toHaveLength(2);

      const [thinPass, boldPass] = rec.strokes;
      expect(thinPass.strokeStyle).toBe(COLORS.regular);
      expect(boldPass.strokeStyle).toBe(COLORS.bold);

      expectEveryArcHasMatchingMoveTo(thinPass);
      expectEveryArcHasMatchingMoveTo(boldPass);

      const thinArcs = getArcs(thinPass);
      const boldArcs = getArcs(boldPass);
      expect(thinArcs.length).toBeGreaterThan(0);
      expect(boldArcs.length).toBeGreaterThan(0);

      for (const arc of [...thinArcs, ...boldArcs]) {
        expect(arc.startAngle).toBe(0);
        expect(arc.endAngle).toBeCloseTo(Math.PI * 2, 6);
      }

      expect(getLineSegments(thinPass)).toHaveLength(8);
      expect(getLineSegments(boldPass)).toHaveLength(4);
    });

    it("omits minor rings while keeping diameters when zoomed below MIN_MINOR_GRID_PX", () => {
      const rec = createRecordingContext();

      renderEngineeringGrid(
        rec.ctx,
        "polar",
        20,
        5,
        200,
        150,
        makeZoom(0.25), // actualGridSize = 5 (4 <= 5 < 10)
        COLORS,
        400,
        300,
        1,
      );

      expect(rec.strokes).toHaveLength(2);
      const [thinPass, boldPass] = rec.strokes;
      expect(thinPass.strokeStyle).toBe(COLORS.regular);
      expect(boldPass.strokeStyle).toBe(COLORS.bold);

      expect(getArcs(thinPass)).toHaveLength(0);
      expect(getLineSegments(thinPass)).toHaveLength(8);

      expect(getArcs(boldPass).length).toBeGreaterThan(0);
      expectEveryArcHasMatchingMoveTo(boldPass);
      expect(getLineSegments(boldPass)).toHaveLength(4);
    });

    it("culls polar arcs and clips diameters when panned far into quadrant I", () => {
      const rec = createRecordingContext();
      const scrollX = -5000;
      const scrollY = -5000;
      const width = 400;
      const height = 300;
      const left = -scrollX; // 5000
      const top = -scrollY; // 5000
      const right = left + width; // 5400
      const bottom = top + height; // 5300
      const centerAngle = Math.atan2((top + bottom) / 2, (left + right) / 2);

      renderEngineeringGrid(
        rec.ctx,
        "polar",
        20,
        5,
        scrollX,
        scrollY,
        makeZoom(1),
        COLORS,
        width,
        height,
        1,
      );

      expect(rec.strokes).toHaveLength(2);

      const allArcs = rec.strokes.flatMap(getArcs);
      expect(allArcs.length).toBeGreaterThan(0);
      for (const pass of rec.strokes) {
        expectEveryArcHasMatchingMoveTo(pass);
      }
      for (const arc of allArcs) {
        const span = arc.endAngle - arc.startAngle;
        expect(span).toBeGreaterThan(0);
        expect(span).toBeLessThan(Math.PI);
        expect(arc.startAngle).toBeLessThanOrEqual(centerAngle);
        expect(arc.endAngle).toBeGreaterThanOrEqual(centerAngle);
      }

      // Only the 45° bold diameter intersects [5000, 5400] × [5000, 5300].
      const boldSegments = getLineSegments(rec.strokes[1]);
      expect(boldSegments).toHaveLength(1);
      const [seg] = boldSegments;
      const pad = 2; // boldWidth (1) * 2
      expect(seg.x1).toBeGreaterThanOrEqual(left - pad - 1e-6);
      expect(seg.y1).toBeGreaterThanOrEqual(top - pad - 1e-6);
      expect(seg.x2).toBeLessThanOrEqual(right + pad + 1e-6);
      expect(seg.y2).toBeLessThanOrEqual(bottom + pad + 1e-6);
    });

    it("sweeps culled polar arcs cleanly across the negative X-axis ±π seam", () => {
      const rec = createRecordingContext();

      renderEngineeringGrid(
        rec.ctx,
        "polar",
        20,
        5,
        1200,
        150,
        makeZoom(1),
        COLORS,
        400,
        300,
        1,
      );

      expect(rec.strokes).toHaveLength(2);
      for (const pass of rec.strokes) {
        expectEveryArcHasMatchingMoveTo(pass);
      }

      const allArcs = rec.strokes.flatMap(getArcs);
      expect(allArcs.length).toBeGreaterThan(0);
      for (const arc of allArcs) {
        expect(arc.startAngle).toBeLessThan(Math.PI);
        expect(arc.endAngle).toBeGreaterThan(Math.PI);
        expect(arc.endAngle - arc.startAngle).toBeLessThan(Math.PI);
      }
    });
  });
});
