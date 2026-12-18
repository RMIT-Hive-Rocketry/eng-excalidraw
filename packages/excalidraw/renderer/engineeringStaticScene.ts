import { computeWireJunctionDots } from "@excalidraw/element";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";

import type { StaticSceneRenderConfig } from "../scene/types";
import type { Zoom } from "../types";

export interface GridLinePalette {
  readonly bold: string;
  readonly regular: string;
}

const MIN_RENDERABLE_GRID_PX = 4;
const MIN_MINOR_GRID_PX = 10;
const POLAR_RAY_STEP_DEG = 15;
const POLAR_BOLD_RAY_STEP_DEG = 45;
const ISO_COS_30 = Math.sqrt(3) / 2;
const ISO_SLOPE = 0.5 / ISO_COS_30; // tan(30°) = 1 / sqrt(3)

interface PolarDiameter {
  readonly cos: number;
  readonly sin: number;
  readonly isBold: boolean;
}

// Opposite rays (θ and θ + 180°) always share bold/thin parity because
// 180 % POLAR_BOLD_RAY_STEP_DEG === 0, so 12 diameters replace 24 rays and
// avoid overlapping line caps at the origin.
const POLAR_DIAMETERS: readonly PolarDiameter[] = Array.from(
  { length: 180 / POLAR_RAY_STEP_DEG },
  (_, index) => {
    const deg = index * POLAR_RAY_STEP_DEG;
    const rad = (deg * Math.PI) / 180;
    return {
      cos: Math.cos(rad),
      sin: Math.sin(rad),
      isBold: deg % POLAR_BOLD_RAY_STEP_DEG === 0,
    };
  },
);

interface GridRenderMetrics {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly thinWidth: number;
  readonly boldWidth: number;
  readonly showMinor: boolean;
}

const getGridRenderMetrics = (
  gridSize: number,
  scrollX: number,
  scrollY: number,
  zoom: Zoom,
  width: number,
  height: number,
  scale: number,
): GridRenderMetrics | null => {
  const actualGridSize = gridSize * zoom.value;
  if (actualGridSize < MIN_RENDERABLE_GRID_PX) {
    return null;
  }

  const left = -scrollX;
  const top = -scrollY;
  const devicePixels = zoom.value * scale;

  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    thinWidth: Math.min(scale, devicePixels) / devicePixels,
    boldWidth: Math.min(scale, 2 * devicePixels) / devicePixels,
    showMinor: actualGridSize >= MIN_MINOR_GRID_PX,
  };
};

const strokeIsometricGrid = (
  context: CanvasRenderingContext2D,
  gridSize: number,
  gridStep: number,
  scrollX: number,
  scrollY: number,
  zoom: Zoom,
  colors: GridLinePalette,
  width: number,
  height: number,
  scale: number,
) => {
  const metrics = getGridRenderMetrics(
    gridSize,
    scrollX,
    scrollY,
    zoom,
    width,
    height,
    scale,
  );
  if (!metrics) {
    return;
  }

  const hasBold = gridStep > 1;
  if (!metrics.showMinor && !hasBold) {
    return;
  }

  const { left, top, right, bottom, thinWidth, boldWidth, showMinor } = metrics;

  // Isometric basis: vertical lines + ±30° lines (tan 30° = 1 / sqrt(3))
  const xStep = gridSize * ISO_COS_30;
  const startK = Math.floor(left / xStep) - 1;
  const endK = Math.ceil(right / xStep) + 1;

  const cStep = gridSize / ISO_COS_30;
  const diagonalRanges = ([-1, 1] as const).map((dir) => {
    const cValues = [
      top - dir * ISO_SLOPE * left,
      top - dir * ISO_SLOPE * right,
      bottom - dir * ISO_SLOPE * left,
      bottom - dir * ISO_SLOPE * right,
    ];
    return {
      dir,
      minC: Math.floor(Math.min(...cValues) / cStep) - 1,
      maxC: Math.ceil(Math.max(...cValues) / cStep) + 1,
    };
  });

  context.save();
  context.translate(scrollX, scrollY);

  // Batch directly on the 2D context instead of `new Path2D()` because
  // Excalidraw supports headless host environments without global `Path2D`.
  if (showMinor) {
    let hasThin = false;
    context.beginPath();
    context.lineWidth = thinWidth;
    context.strokeStyle = colors.regular;

    for (let k = startK; k <= endK; k++) {
      if (hasBold && k % gridStep === 0) {
        continue;
      }
      const x = k * xStep;
      context.moveTo(x, top);
      context.lineTo(x, bottom);
      hasThin = true;
    }

    for (const { dir, minC, maxC } of diagonalRanges) {
      for (let k = minC; k <= maxC; k++) {
        if (hasBold && k % gridStep === 0) {
          continue;
        }
        const c = k * cStep;
        context.moveTo(left, dir * ISO_SLOPE * left + c);
        context.lineTo(right, dir * ISO_SLOPE * right + c);
        hasThin = true;
      }
    }

    if (hasThin) {
      context.stroke();
    }
  }

  if (hasBold) {
    let hasBoldLines = false;
    context.beginPath();
    context.lineWidth = boldWidth;
    context.strokeStyle = colors.bold;

    for (
      let k = Math.ceil(startK / gridStep) * gridStep;
      k <= endK;
      k += gridStep
    ) {
      const x = k * xStep;
      context.moveTo(x, top);
      context.lineTo(x, bottom);
      hasBoldLines = true;
    }

    for (const { dir, minC, maxC } of diagonalRanges) {
      for (
        let k = Math.ceil(minC / gridStep) * gridStep;
        k <= maxC;
        k += gridStep
      ) {
        const c = k * cStep;
        context.moveTo(left, dir * ISO_SLOPE * left + c);
        context.lineTo(right, dir * ISO_SLOPE * right + c);
        hasBoldLines = true;
      }
    }

    if (hasBoldLines) {
      context.stroke();
    }
  }

  context.restore();
};

const strokePolarGrid = (
  context: CanvasRenderingContext2D,
  gridSize: number,
  gridStep: number,
  scrollX: number,
  scrollY: number,
  zoom: Zoom,
  colors: GridLinePalette,
  width: number,
  height: number,
  scale: number,
) => {
  const metrics = getGridRenderMetrics(
    gridSize,
    scrollX,
    scrollY,
    zoom,
    width,
    height,
    scale,
  );
  if (!metrics) {
    return;
  }

  const { left, top, right, bottom, thinWidth, boldWidth, showMinor } = metrics;

  const maxRadius = Math.hypot(
    Math.max(Math.abs(left), Math.abs(right)),
    Math.max(Math.abs(top), Math.abs(bottom)),
  );
  const minRadius =
    left <= 0 && right >= 0 && top <= 0 && bottom >= 0
      ? 0
      : Math.hypot(
          left > 0 ? left : right < 0 ? right : 0,
          top > 0 ? top : bottom < 0 ? bottom : 0,
        );

  const hasBoldRings = gridStep > 1;
  const startRing = Math.max(1, Math.floor(minRadius / gridSize));
  const endRing = Math.ceil(maxRadius / gridSize) + 1;
  const rayLength = maxRadius + gridSize;

  context.save();
  context.translate(scrollX, scrollY);

  // Batch directly on the 2D context instead of `new Path2D()` because
  // Excalidraw supports headless host environments without global `Path2D`.
  // Pass 1: thin/regular rings + diameters.
  context.beginPath();
  context.lineWidth = thinWidth;
  context.strokeStyle = colors.regular;

  if (showMinor) {
    for (let k = startRing; k <= endRing; k++) {
      if (hasBoldRings && k % gridStep === 0) {
        continue;
      }
      const r = k * gridSize;
      // Canvas 2D connects the previous subpath's endpoint to the start of a
      // new `arc()` with a straight line unless we explicitly `moveTo` first.
      context.moveTo(r, 0);
      context.arc(0, 0, r, 0, Math.PI * 2);
    }
  }

  for (const diameter of POLAR_DIAMETERS) {
    if (diameter.isBold) {
      continue;
    }
    const dx = diameter.cos * rayLength;
    const dy = diameter.sin * rayLength;
    context.moveTo(-dx, -dy);
    context.lineTo(dx, dy);
  }
  context.stroke();

  // Pass 2: bold/major rings + diameters.
  context.beginPath();
  context.lineWidth = boldWidth;
  context.strokeStyle = colors.bold;

  if (hasBoldRings) {
    for (
      let k = Math.ceil(startRing / gridStep) * gridStep;
      k <= endRing;
      k += gridStep
    ) {
      const r = k * gridSize;
      // Explicitly start a new subpath so Canvas does not connect rings.
      context.moveTo(r, 0);
      context.arc(0, 0, r, 0, Math.PI * 2);
    }
  }

  for (const diameter of POLAR_DIAMETERS) {
    if (!diameter.isBold) {
      continue;
    }
    const dx = diameter.cos * rayLength;
    const dy = diameter.sin * rayLength;
    context.moveTo(-dx, -dy);
    context.lineTo(dx, dy);
  }
  context.stroke();

  context.restore();
};

export const renderEngineeringGrid = (
  context: CanvasRenderingContext2D,
  gridMode: StaticSceneRenderConfig["appState"]["engineeringGridMode"] = "cartesian",
  gridSize: number,
  gridStep: number,
  scrollX: number,
  scrollY: number,
  zoom: Zoom,
  colors: GridLinePalette,
  width: number,
  height: number,
  scale: number,
): boolean => {
  if (gridMode === "isometric") {
    strokeIsometricGrid(
      context,
      gridSize,
      gridStep,
      scrollX,
      scrollY,
      zoom,
      colors,
      width,
      height,
      scale,
    );
    return true;
  }
  if (gridMode === "polar") {
    strokePolarGrid(
      context,
      gridSize,
      gridStep,
      scrollX,
      scrollY,
      zoom,
      colors,
      width,
      height,
      scale,
    );
    return true;
  }
  return false;
};

/**
 * Renders computed junction dots at wire/pipe T-junctions and 3+ branch nodes.
 */
export const renderWireJunctionDots = (
  context: CanvasRenderingContext2D,
  elements: Iterable<NonDeletedExcalidrawElement>,
  scrollX: number,
  scrollY: number,
): void => {
  const dots = computeWireJunctionDots(elements);
  if (dots.length === 0) {
    return;
  }

  for (const dot of dots) {
    context.save();
    context.globalAlpha = dot.opacity / 100;
    context.fillStyle = dot.strokeColor;
    context.beginPath();
    context.arc(dot.x + scrollX, dot.y + scrollY, dot.radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
};
