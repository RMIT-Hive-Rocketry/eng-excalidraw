import { getEngineeringData } from "./types";

export const GEOMETRY_EPSILON = 1e-6;
export const DEFAULT_LINEAR_DIMENSION_OFFSET_PX = 32;
export const DEFAULT_DIMENSION_EXT_GAP_PX = 6;
export const DEFAULT_DIMENSION_EXT_OVERSHOOT_PX = 6;
export const MIN_ANGULAR_ARC_RADIUS_PX = 12;
export const DEFAULT_ANGULAR_ARC_RADIUS_PX = 40;
export const DEFAULT_LEADER_LANDING_LENGTH_PX = 48;
export const DIMENSION_LABEL_FONT_SIZE_PX = 13;
export const DIMENSION_LABEL_CHAR_WIDTH_PX = 7.8;
export const DIMENSION_LABEL_PAD_X_PX = 5;
export const DIMENSION_LABEL_PILL_MIN_WIDTH_PX = 24;
export const DIMENSION_LABEL_PILL_HEIGHT_PX = 18;
export const DIMENSION_CANVAS_PADDING_PX = 60;
export const DIMENSION_LABEL_BOUNDS_PAD_PX = 24;

const ANGULAR_LABEL_OFFSET_PX = 14;
const ANGULAR_RAY_OVERSHOOT_PX = 8;
const ANGULAR_BOUNDS_PAD_PX = 16;
const RADIAL_CENTER_CROSS_HALF_PX = 6;
const DIAMETER_LABEL_OFFSET_RATIO = 0.45;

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
  extGap = DEFAULT_DIMENSION_EXT_GAP_PX,
  extOvershoot = DEFAULT_DIMENSION_EXT_OVERSHOOT_PX,
): LinearDimensionGeometry => {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const lengthPx = Math.hypot(dx, dy);

  const tx = lengthPx > GEOMETRY_EPSILON ? dx / lengthPx : 1;
  const ty = lengthPx > GEOMETRY_EPSILON ? dy / lengthPx : 0;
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

export const ANGULAR_SHIFT_INCREMENT_RAD = Math.PI / 18;

export const snapPointToAngleIncrement = (
  vertex: Point2D,
  target: Point2D,
  referenceRay: Point2D | null = null,
  incrementRad: number = ANGULAR_SHIFT_INCREMENT_RAD,
): [number, number] => {
  const dx = target[0] - vertex[0];
  const dy = target[1] - vertex[1];
  const radius = Math.hypot(dx, dy);
  if (radius < GEOMETRY_EPSILON) {
    return [target[0], target[1]];
  }
  const rawAngle = Math.atan2(dy, dx);
  const baseAngle = referenceRay
    ? Math.atan2(referenceRay[1] - vertex[1], referenceRay[0] - vertex[0])
    : 0;
  const snappedDelta =
    Math.round((rawAngle - baseAngle) / incrementRad) * incrementRad;
  const finalAngle = baseAngle + snappedDelta;
  return [
    vertex[0] + Math.cos(finalAngle) * radius,
    vertex[1] + Math.sin(finalAngle) * radius,
  ];
};

const normalizeAngle2Pi = (angle: number): number => {
  const twoPi = Math.PI * 2;
  return ((angle % twoPi) + twoPi) % twoPi;
};

/**
 * Computes angular dimension geometry for 3 points `[rayA, vertex, rayB]`.
 * Measures the minimal interior angle in `[0, PI]`, or the reflex/larger angle
 * in `[PI, 2*PI)` when `useLargerAngle` is true.
 */
export const computeAngularDimensionGeometry = (
  rayA: Point2D,
  vertex: Point2D,
  rayB: Point2D,
  arcRadius: number,
  useLargerAngle = false,
): AngularDimensionGeometry => {
  const r = Math.max(MIN_ANGULAR_ARC_RADIUS_PX, arcRadius);
  const dxA = rayA[0] - vertex[0];
  const dyA = rayA[1] - vertex[1];
  const dxB = rayB[0] - vertex[0];
  const dyB = rayB[1] - vertex[1];

  const lenA = Math.hypot(dxA, dyA);
  const lenB = Math.hypot(dxB, dyB);

  const angleA = lenA > GEOMETRY_EPSILON ? Math.atan2(dyA, dxA) : 0;
  const angleB = lenB > GEOMETRY_EPSILON ? Math.atan2(dyB, dxB) : Math.PI / 4;

  const ccwDelta = normalizeAngle2Pi(angleB - angleA);
  let startAngle = angleA;
  let sweepAngle = ccwDelta;

  if (useLargerAngle) {
    if (
      ccwDelta <= GEOMETRY_EPSILON ||
      Math.PI * 2 - ccwDelta <= GEOMETRY_EPSILON
    ) {
      sweepAngle = 0;
    } else if (ccwDelta < Math.PI) {
      startAngle = angleB;
      sweepAngle = Math.PI * 2 - ccwDelta;
    }
  } else if (ccwDelta > Math.PI) {
    startAngle = angleB;
    sweepAngle = Math.PI * 2 - ccwDelta;
  }

  const midAngle = startAngle + sweepAngle / 2;
  const labelRadius = r + ANGULAR_LABEL_OFFSET_PX;
  const labelPos: [number, number] = [
    vertex[0] + Math.cos(midAngle) * labelRadius,
    vertex[1] + Math.sin(midAngle) * labelRadius,
  ];

  const rayLenA = Math.max(lenA, r + ANGULAR_RAY_OVERSHOOT_PX);
  const rayLenB = Math.max(lenB, r + ANGULAR_RAY_OVERSHOOT_PX);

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

  const ux = radiusPx > GEOMETRY_EPSILON ? dx / radiusPx : 1;
  const uy = radiusPx > GEOMETRY_EPSILON ? dy / radiusPx : 0;

  const lineStart: [number, number] =
    mode === "diameter"
      ? [center[0] - ux * radiusPx, center[1] - uy * radiusPx]
      : [center[0], center[1]];
  const lineEnd: [number, number] = [rim[0], rim[1]];

  const crossHalf = RADIAL_CENTER_CROSS_HALF_PX;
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
      ? [
          center[0] + ux * (radiusPx * DIAMETER_LABEL_OFFSET_RATIO),
          center[1] + uy * (radiusPx * DIAMETER_LABEL_OFFSET_RATIO),
        ]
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
    includePt(geom.labelPos, DIMENSION_LABEL_BOUNDS_PAD_PX);
    return [minX, minY, maxX, maxY];
  }

  if (eng.kind === "dimension_angular" && points.length >= 3) {
    const geom = computeAngularDimensionGeometry(
      points[0],
      points[1],
      points[2],
      eng.arcRadius,
      eng.useLargerAngle,
    );
    const r = Math.max(MIN_ANGULAR_ARC_RADIUS_PX, eng.arcRadius);
    includePt(geom.center, r + ANGULAR_BOUNDS_PAD_PX);
    includePt(geom.ray1[1]);
    includePt(geom.ray2[1]);
    includePt(geom.labelPos, DIMENSION_LABEL_BOUNDS_PAD_PX);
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
    includePt(geom.labelPos, DIMENSION_LABEL_BOUNDS_PAD_PX);
    return [minX, minY, maxX, maxY];
  }

  return null;
};

/**
 * Computes 3-point local coordinates `[target, elbow, landingEnd]` relative to `target`.
 */
export const computeLeaderPoints = (
  target: Point2D,
  elbow: Point2D,
  landingLength = DEFAULT_LEADER_LANDING_LENGTH_PX,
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

export const fromAlphaSequence = (alpha: string): number | null => {
  const cleaned = alpha.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(cleaned)) {
    return null;
  }
  let num = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    num = num * 26 + (cleaned.charCodeAt(i) - 64);
  }
  return Number.isSafeInteger(num) && num >= 1 ? num : null;
};

export const parseBalloonLabel = (
  label: string,
  expectedPrefix = "",
  style: "numeric" | "alpha" = "numeric",
): number | null => {
  const trimmed = label.trim();
  if (!trimmed) {
    return null;
  }
  let core = trimmed;
  if (expectedPrefix) {
    if (!trimmed.startsWith(expectedPrefix)) {
      return null;
    }
    core = trimmed.slice(expectedPrefix.length).trim();
  }
  if (!core) {
    return null;
  }
  if (style === "alpha") {
    return fromAlphaSequence(core);
  }
  if (!/^\d+$/.test(core)) {
    return null;
  }
  const num = Number(core);
  return Number.isSafeInteger(num) && num >= 1 ? num : null;
};

export const parseBalloonTextParts = (
  label: string,
  fallbackStyle: "numeric" | "alpha" = "numeric",
): { prefix: string; number: number; style: "numeric" | "alpha" } | null => {
  const trimmed = label.trim();
  if (!trimmed) {
    return null;
  }
  const numMatch = /^(.*?)(\d+)$/.exec(trimmed);
  if (numMatch) {
    const num = Number(numMatch[2]);
    if (Number.isSafeInteger(num) && num >= 1) {
      return {
        prefix: numMatch[1],
        number: num,
        style: "numeric",
      };
    }
  }
  if (fallbackStyle === "alpha") {
    const alphaMatch = /^([^A-Za-z]*)([A-Za-z]+)$/.exec(trimmed);
    if (alphaMatch) {
      const num = fromAlphaSequence(alphaMatch[2]);
      if (num !== null) {
        return {
          prefix: alphaMatch[1],
          number: num,
          style: "alpha",
        };
      }
    }
  }
  return null;
};

export const getNextBalloonNumber = (
  elements: readonly {
    id?: string;
    type?: string;
    containerId?: string | null;
    text?: string;
    originalText?: string;
    boundElements?: readonly { type: string; id: string }[] | null;
    isDeleted?: boolean;
    customData?: Record<string, any>;
  }[],
  prefix = "",
  style: "numeric" | "alpha" = "numeric",
): number => {
  const boundTextByContainerId = new Map<string, string>();
  for (const el of elements) {
    if (el.isDeleted) {
      continue;
    }
    if (el.type === "text" && el.containerId) {
      boundTextByContainerId.set(
        el.containerId,
        el.originalText ?? el.text ?? "",
      );
    }
  }

  let maxNum = 0;
  for (const el of elements) {
    if (el.isDeleted) {
      continue;
    }
    const eng = getEngineeringData(el);
    if (eng?.kind !== "balloon") {
      continue;
    }

    let parsedNum: number | null = null;
    const liveText = el.id ? boundTextByContainerId.get(el.id) : undefined;
    if (liveText !== undefined) {
      parsedNum = parseBalloonLabel(liveText, prefix, style);
    } else if (!el.boundElements?.some((bound) => bound.type === "text")) {
      if ((eng.prefix ?? "") === prefix && (eng.style ?? "numeric") === style) {
        parsedNum = eng.number;
      }
    }

    if (parsedNum !== null && parsedNum > maxNum) {
      maxNum = parsedNum;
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
