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

interface PolarArcBounds {
  readonly startAngle: number;
  readonly endAngle: number;
  readonly startCos: number;
  readonly startSin: number;
}

const FULL_CIRCLE_ARC_BOUNDS: PolarArcBounds = {
  startAngle: 0,
  endAngle: Math.PI * 2,
  startCos: 1,
  startSin: 0,
};

const normalizeAngleDelta = (angle: number): number => {
  let delta = angle;
  while (delta <= -Math.PI) {
    delta += Math.PI * 2;
  }
  while (delta > Math.PI) {
    delta -= Math.PI * 2;
  }
  return delta;
};

const getVisiblePolarArcBounds = (
  left: number,
  top: number,
  right: number,
  bottom: number,
  minRadius: number,
  strokePadding: number,
): PolarArcBounds => {
  if (minRadius === 0) {
    return FULL_CIRCLE_ARC_BOUNDS;
  }

  // Since the origin is strictly outside the viewport rectangle, the viewport
  // subtends less than π radians around its center angle. Measuring corner
  // deltas relative to centerAngle handles the ±π wraparound seam seamlessly.
  const centerAngle = Math.atan2((top + bottom) / 2, (left + right) / 2);
  let minDelta = Infinity;
  let maxDelta = -Infinity;

  for (const x of [left, right]) {
    for (const y of [top, bottom]) {
      const delta = normalizeAngleDelta(Math.atan2(y, x) - centerAngle);
      if (delta < minDelta) {
        minDelta = delta;
      }
      if (delta > maxDelta) {
        maxDelta = delta;
      }
    }
  }

  const anglePad = strokePadding / Math.max(minRadius, 1);
  if (maxDelta - minDelta + 2 * anglePad >= Math.PI * 2) {
    return FULL_CIRCLE_ARC_BOUNDS;
  }

  const startAngle = centerAngle + minDelta - anglePad;
  const endAngle = centerAngle + maxDelta + anglePad;
  return {
    startAngle,
    endAngle,
    startCos: Math.cos(startAngle),
    startSin: Math.sin(startAngle),
  };
};

// Liang–Barsky slab test clipping a line through the origin with unit direction
// (cos, sin) against [minX, maxX] × [minY, maxY].
const clipDiameterToRect = (
  cos: number,
  sin: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): readonly [number, number] | null => {
  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(cos) < 1e-12) {
    if (0 < minX || 0 > maxX) {
      return null;
    }
  } else {
    const tx1 = minX / cos;
    const tx2 = maxX / cos;
    tMin = Math.max(tMin, Math.min(tx1, tx2));
    tMax = Math.min(tMax, Math.max(tx1, tx2));
  }

  if (Math.abs(sin) < 1e-12) {
    if (0 < minY || 0 > maxY) {
      return null;
    }
  } else {
    const ty1 = minY / sin;
    const ty2 = maxY / sin;
    tMin = Math.max(tMin, Math.min(ty1, ty2));
    tMax = Math.min(tMax, Math.max(ty1, ty2));
  }

  return tMin < tMax ? [tMin, tMax] : null;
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
  const strokePadding = boldWidth * 2;
  const arcBounds = getVisiblePolarArcBounds(
    left,
    top,
    right,
    bottom,
    minRadius,
    strokePadding,
  );
  const clipMinX = left - strokePadding;
  const clipMaxX = right + strokePadding;
  const clipMinY = top - strokePadding;
  const clipMaxY = bottom + strokePadding;

  context.save();
  context.translate(scrollX, scrollY);

  // Batch directly on the 2D context instead of `new Path2D()` because
  // Excalidraw supports headless host environments without global `Path2D`.
  // Pass 1: thin/regular rings + diameters.
  let hasThin = false;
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
      context.moveTo(r * arcBounds.startCos, r * arcBounds.startSin);
      context.arc(0, 0, r, arcBounds.startAngle, arcBounds.endAngle);
      hasThin = true;
    }
  }

  for (const diameter of POLAR_DIAMETERS) {
    if (diameter.isBold) {
      continue;
    }
    const clipped = clipDiameterToRect(
      diameter.cos,
      diameter.sin,
      clipMinX,
      clipMaxX,
      clipMinY,
      clipMaxY,
    );
    if (!clipped) {
      continue;
    }
    const [tMin, tMax] = clipped;
    context.moveTo(diameter.cos * tMin, diameter.sin * tMin);
    context.lineTo(diameter.cos * tMax, diameter.sin * tMax);
    hasThin = true;
  }
  if (hasThin) {
    context.stroke();
  }

  // Pass 2: bold/major rings + diameters.
  let hasBold = false;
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
      context.moveTo(r * arcBounds.startCos, r * arcBounds.startSin);
      context.arc(0, 0, r, arcBounds.startAngle, arcBounds.endAngle);
      hasBold = true;
    }
  }

  for (const diameter of POLAR_DIAMETERS) {
    if (!diameter.isBold) {
      continue;
    }
    const clipped = clipDiameterToRect(
      diameter.cos,
      diameter.sin,
      clipMinX,
      clipMaxX,
      clipMinY,
      clipMaxY,
    );
    if (!clipped) {
      continue;
    }
    const [tMin, tMax] = clipped;
    context.moveTo(diameter.cos * tMin, diameter.sin * tMin);
    context.lineTo(diameter.cos * tMax, diameter.sin * tMax);
    hasBold = true;
  }
  if (hasBold) {
    context.stroke();
  }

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
