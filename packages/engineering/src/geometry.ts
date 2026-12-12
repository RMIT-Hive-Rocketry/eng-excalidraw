import { getEngineeringData } from "./types";

export type Point2D = readonly [number, number];

export interface LinearDimensionGeometry {
  dimStart: [number, number];
  dimEnd: [number, number];
  ext1: [[number, number], [number, number]];
  ext2: [[number, number], [number, number]];
  labelPos: [number, number];
  angleRad: number;
  lengthPx: number;
}

export const computeLinearDimensionGeometry = (
  p1: Point2D,
  p2: Point2D,
  offset: number,
  extGap = 6,
  extOvershoot = 6,
): LinearDimensionGeometry => {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const lengthPx = Math.hypot(dx, dy);

  const tx = lengthPx > 1e-6 ? dx / lengthPx : 1;
  const ty = lengthPx > 1e-6 ? dy / lengthPx : 0;
  const nx = -ty;
  const ny = tx;

  const dimStart: [number, number] = [p1[0] + nx * offset, p1[1] + ny * offset];
  const dimEnd: [number, number] = [p2[0] + nx * offset, p2[1] + ny * offset];

  const sign = offset >= 0 ? 1 : -1;
  const gap = Math.min(Math.max(0, extGap), Math.abs(offset)) * sign;
  const endOffset = offset + Math.max(0, extOvershoot) * sign;

  const ext1: [[number, number], [number, number]] = [
    [p1[0] + nx * gap, p1[1] + ny * gap],
    [p1[0] + nx * endOffset, p1[1] + ny * endOffset],
  ];
  const ext2: [[number, number], [number, number]] = [
    [p2[0] + nx * gap, p2[1] + ny * gap],
    [p2[0] + nx * endOffset, p2[1] + ny * endOffset],
  ];

  const labelPos: [number, number] = [
    (dimStart[0] + dimEnd[0]) / 2,
    (dimStart[1] + dimEnd[1]) / 2,
  ];

  return {
    dimStart,
    dimEnd,
    ext1,
    ext2,
    labelPos,
    angleRad: Math.atan2(dy, dx),
    lengthPx,
  };
};

export interface AngularDimensionGeometry {
  center: [number, number];
  startAngle: number;
  sweepAngle: number;
  ray1: [[number, number], [number, number]];
  ray2: [[number, number], [number, number]];
  labelPos: [number, number];
  angleRad: number;
}

const normalizeAngle2Pi = (angle: number): number => {
  const twoPi = Math.PI * 2;
  return ((angle % twoPi) + twoPi) % twoPi;
};

/**
 * Computes angular dimension geometry for 3 points `[rayA, vertex, rayB]`.
 * Measures the minimal interior angle in `[0, PI]`.
 */
export const computeAngularDimensionGeometry = (
  rayA: Point2D,
  vertex: Point2D,
  rayB: Point2D,
  arcRadius: number,
): AngularDimensionGeometry => {
  const r = Math.max(12, arcRadius);
  const dxA = rayA[0] - vertex[0];
  const dyA = rayA[1] - vertex[1];
  const dxB = rayB[0] - vertex[0];
  const dyB = rayB[1] - vertex[1];

  const lenA = Math.hypot(dxA, dyA);
  const lenB = Math.hypot(dxB, dyB);

  const angleA = lenA > 1e-6 ? Math.atan2(dyA, dxA) : 0;
  const angleB = lenB > 1e-6 ? Math.atan2(dyB, dxB) : Math.PI / 4;

  const ccwDelta = normalizeAngle2Pi(angleB - angleA);
  let startAngle = angleA;
  let sweepAngle = ccwDelta;

  if (ccwDelta > Math.PI) {
    startAngle = angleB;
    sweepAngle = Math.PI * 2 - ccwDelta;
  }

  const midAngle = startAngle + sweepAngle / 2;
  const labelRadius = r + 14;
  const labelPos: [number, number] = [
    vertex[0] + Math.cos(midAngle) * labelRadius,
    vertex[1] + Math.sin(midAngle) * labelRadius,
  ];

  const rayLenA = Math.max(lenA, r + 8);
  const rayLenB = Math.max(lenB, r + 8);

  return {
    center: [vertex[0], vertex[1]],
    startAngle,
    sweepAngle,
    ray1: [
      [vertex[0], vertex[1]],
      [
        vertex[0] + Math.cos(angleA) * rayLenA,
        vertex[1] + Math.sin(angleA) * rayLenA,
      ],
    ],
    ray2: [
      [vertex[0], vertex[1]],
      [
        vertex[0] + Math.cos(angleB) * rayLenB,
        vertex[1] + Math.sin(angleB) * rayLenB,
      ],
    ],
    labelPos,
    angleRad: sweepAngle,
  };
};

export interface RadialDimensionGeometry {
  lineStart: [number, number];
  lineEnd: [number, number];
  crossH: [[number, number], [number, number]];
  crossV: [[number, number], [number, number]];
  labelPos: [number, number];
  angleRad: number;
  radiusPx: number;
}

export const computeRadialDimensionGeometry = (
  center: Point2D,
  rim: Point2D,
  mode: "radius" | "diameter",
): RadialDimensionGeometry => {
  const dx = rim[0] - center[0];
  const dy = rim[1] - center[1];
  const radiusPx = Math.hypot(dx, dy);

  const ux = radiusPx > 1e-6 ? dx / radiusPx : 1;
  const uy = radiusPx > 1e-6 ? dy / radiusPx : 0;

  const lineStart: [number, number] =
    mode === "diameter"
      ? [center[0] - ux * radiusPx, center[1] - uy * radiusPx]
      : [center[0], center[1]];
  const lineEnd: [number, number] = [rim[0], rim[1]];

  const crossHalf = 6;
  const crossH: [[number, number], [number, number]] = [
    [center[0] - crossHalf, center[1]],
    [center[0] + crossHalf, center[1]],
  ];
  const crossV: [[number, number], [number, number]] = [
    [center[0], center[1] - crossHalf],
    [center[0], center[1] + crossHalf],
  ];

  const labelPos: [number, number] =
    mode === "diameter"
      ? [center[0] + ux * (radiusPx * 0.45), center[1] + uy * (radiusPx * 0.45)]
      : [(center[0] + rim[0]) / 2, (center[1] + rim[1]) / 2];

  return {
    lineStart,
    lineEnd,
    crossH,
    crossV,
    labelPos,
    angleRad: Math.atan2(dy, dx),
    radiusPx,
  };
};

/**
 * Computes additional local bounding-box `[minX, minY, maxX, maxY]` for
 * engineering dimension elements (relative to element.points[0] = [0, 0]).
 * Returns `null` for non-dimension elements so upstream geometry is untouched.
 */
export const computeDimensionExtraBounds = (element: {
  points?: readonly Point2D[];
  customData?: Record<string, any>;
}): [number, number, number, number] | null => {
  const eng = getEngineeringData(element);
  const points = element.points;
  if (!eng || !points || points.length < 2) {
    return null;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includePt = (p: Point2D, pad = 0) => {
    if (p[0] - pad < minX) {
      minX = p[0] - pad;
    }
    if (p[1] - pad < minY) {
      minY = p[1] - pad;
    }
    if (p[0] + pad > maxX) {
      maxX = p[0] + pad;
    }
    if (p[1] + pad > maxY) {
      maxY = p[1] + pad;
    }
  };

  if (eng.kind === "dimension_linear") {
    const geom = computeLinearDimensionGeometry(
      points[0],
      points[points.length - 1],
      eng.offset,
      eng.extGap,
      eng.extOvershoot,
    );
    includePt(points[0]);
    includePt(points[points.length - 1]);
    includePt(geom.dimStart);
    includePt(geom.dimEnd);
    includePt(geom.ext1[0]);
    includePt(geom.ext1[1]);
    includePt(geom.ext2[0]);
    includePt(geom.ext2[1]);
    includePt(geom.labelPos, 24);
    return [minX, minY, maxX, maxY];
  }

  if (eng.kind === "dimension_angular" && points.length >= 3) {
    const geom = computeAngularDimensionGeometry(
      points[0],
      points[1],
      points[2],
      eng.arcRadius,
    );
    const r = Math.max(12, eng.arcRadius);
    includePt(geom.center, r + 16);
    includePt(geom.ray1[1]);
    includePt(geom.ray2[1]);
    includePt(geom.labelPos, 24);
    return [minX, minY, maxX, maxY];
  }

  if (eng.kind === "dimension_radial") {
    const geom = computeRadialDimensionGeometry(
      points[0],
      points[points.length - 1],
      eng.mode,
    );
    includePt(geom.lineStart);
    includePt(geom.lineEnd);
    includePt(geom.crossH[0]);
    includePt(geom.crossH[1]);
    includePt(geom.crossV[0]);
    includePt(geom.crossV[1]);
    includePt(geom.labelPos, 24);
    return [minX, minY, maxX, maxY];
  }

  return null;
};

/**
 * Generates a closed scalloped SVG path around `[0, 0, width, height]` for revision clouds.
 */
export const generateRevisionCloudPath = (
  width: number,
  height: number,
  arcRadius = 12,
): string => {
  const w = Math.max(8, Math.abs(width));
  const h = Math.max(8, Math.abs(height));
  const safeRadius = Math.max(4, Math.min(arcRadius, Math.min(w, h) * 0.45));
  const targetChord = safeRadius * 1.8;
  const bulge = safeRadius * 0.65;

  const corners: readonly [number, number][] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];

  const segments: string[] = ["M 0 0"];

  for (let i = 0; i < 4; i++) {
    const start = corners[i];
    const end = corners[(i + 1) % 4];
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const edgeLen = Math.hypot(dx, dy);
    const tx = dx / edgeLen;
    const ty = dy / edgeLen;
    // Outward normal for clockwise traversal in screen coordinates (+Y down)
    const nx = ty;
    const ny = -tx;

    const count = Math.max(1, Math.round(edgeLen / targetChord));
    const step = edgeLen / count;

    for (let j = 0; j < count; j++) {
      const d0 = j * step;
      const d1 = (j + 1) * step;
      const x0 = start[0] + tx * d0;
      const y0 = start[1] + ty * d0;
      const x1 = start[0] + tx * d1;
      const y1 = start[1] + ty * d1;

      const cp1x = x0 + tx * (step * 0.2) + nx * bulge;
      const cp1y = y0 + ty * (step * 0.2) + ny * bulge;
      const cp2x = x1 - tx * (step * 0.2) + nx * bulge;
      const cp2y = y1 - ty * (step * 0.2) + ny * bulge;

      segments.push(
        `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(
          2,
        )} ${cp2y.toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      );
    }
  }

  segments.push("Z");
  return segments.join(" ");
};

const roundedRectClockwisePath = (
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): string => {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  return [
    `M ${x + cr} ${y}`,
    `L ${x + w - cr} ${y}`,
    `Q ${x + w} ${y}, ${x + w} ${y + cr}`,
    `L ${x + w} ${y + h - cr}`,
    `Q ${x + w} ${y + h}, ${x + w - cr} ${y + h}`,
    `L ${x + cr} ${y + h}`,
    `Q ${x} ${y + h}, ${x} ${y + h - cr}`,
    `L ${x} ${y + cr}`,
    `Q ${x} ${y}, ${x + cr} ${y}`,
    "Z",
  ].join(" ");
};

/**
 * Generates an outer + inset inner clockwise compound path for double-bordered stamps.
 */
export const generateStampDoubleBorderPath = (
  width: number,
  height: number,
  inset = 4,
  radius = 4,
): string => {
  const w = Math.max(8, Math.abs(width));
  const h = Math.max(8, Math.abs(height));
  const outer = roundedRectClockwisePath(0, 0, w, h, radius);
  if (w <= inset * 4 || h <= inset * 4) {
    return outer;
  }
  const inner = roundedRectClockwisePath(
    inset,
    inset,
    w - inset * 2,
    h - inset * 2,
    Math.max(1, radius - 1),
  );
  return `${outer} ${inner}`;
};

/**
 * Computes 3-point local coordinates `[target, elbow, landingEnd]` relative to `target`.
 */
export const computeLeaderPoints = (
  target: Point2D,
  elbow: Point2D,
  landingLength = 48,
): [[number, number], [number, number], [number, number]] => {
  const dx = elbow[0] - target[0];
  const dy = elbow[1] - target[1];
  const dir = dx >= 0 ? 1 : -1;
  return [
    [0, 0],
    [dx, dy],
    [dx + dir * Math.abs(landingLength), dy],
  ];
};

export const getNextBalloonNumber = (
  elements: readonly {
    isDeleted?: boolean;
    customData?: Record<string, any>;
  }[],
  prefix = "",
): number => {
  let maxNum = 0;
  for (const el of elements) {
    if (el.isDeleted) {
      continue;
    }
    const eng = getEngineeringData(el);
    if (eng?.kind === "balloon" && (eng.prefix ?? "") === prefix) {
      if (eng.number > maxNum) {
        maxNum = eng.number;
      }
    }
  }
  return maxNum + 1;
};

const toAlphaSequence = (n: number): string => {
  let num = Math.max(1, Math.floor(n));
  let res = "";
  while (num > 0) {
    const rem = (num - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    num = Math.floor((num - 1) / 26);
  }
  return res;
};

export const formatBalloonLabel = (
  num: number,
  prefix = "",
  style: "numeric" | "alpha" = "numeric",
): string => {
  const core = style === "alpha" ? toAlphaSequence(num) : String(num);
  return `${prefix}${core}`;
};
