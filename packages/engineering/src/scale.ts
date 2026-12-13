import { clamp } from "@excalidraw/math";

import type { DrawingScaleConfig, EngineeringUnit } from "./types";

export const ENGINEERING_UNITS: readonly EngineeringUnit[] = [
  "px",
  "mm",
  "cm",
  "m",
  "in",
  "mil",
  "ft",
];

export type MeasurementSystem = "metric" | "imperial";

export const CSS_PIXELS_PER_MM = 96 / 25.4;
export const CSS_PIXELS_PER_INCH = 96;

const DEFAULT_GRID_MINOR_PX = 20;
const DEFAULT_GRID_MAJOR_PX = 100; // 5 × 20px bold grid step

export const MAX_ENGINEERING_PRECISION = 4;
const DEFAULT_SCALE_BAR_MAX_PX = 140;
const DEFAULT_SCALE_BAR_MIN_PX = 45;
const SCALE_BAR_MIN_RENDER_PX = 12;
const SCALE_BAR_FALLBACK_PX = 100;
const SCALE_BAR_FALLBACK_WORLD_LENGTH = 100;
const SCALE_BAR_LABEL_PRECISION = 4;

const snapToNiceWholeStep = (value: number): number => {
  if (!Number.isFinite(value) || value <= 1) {
    return 1;
  }
  const exp = Math.floor(Math.log10(value));
  const candidates = [1, 2, 5, 10].map((m) => m * 10 ** exp);
  let best = candidates[0];
  let bestRatio = Math.abs(Math.log(value / best));
  for (let i = 1; i < candidates.length; i++) {
    const ratio = Math.abs(Math.log(value / candidates[i]));
    if (ratio < bestRatio) {
      bestRatio = ratio;
      best = candidates[i];
    }
  }
  return best;
};

/**
 * Rounds a raw px/unit estimate so `gridPx` canvas pixels corresponds to a
 * clean whole 1-2-5 step in world units (e.g. 20px = 5mm -> 4 px/mm;
 * 100px = 1in -> 100 px/in).
 */
export const snapPixelsPerUnitToNiceGrid = (
  rawPixelsPerUnit: number,
  gridPx: number,
): number => {
  if (!Number.isFinite(rawPixelsPerUnit) || rawPixelsPerUnit <= 0) {
    return gridPx;
  }
  const niceUnitsPerGrid = snapToNiceWholeStep(gridPx / rawPixelsPerUnit);
  return Math.round((gridPx / niceUnitsPerGrid) * 100) / 100;
};

export const DEFAULT_SCREEN_PIXELS_PER_MM = snapPixelsPerUnitToNiceGrid(
  CSS_PIXELS_PER_MM,
  DEFAULT_GRID_MINOR_PX,
);
export const DEFAULT_SCREEN_PIXELS_PER_INCH = snapPixelsPerUnitToNiceGrid(
  CSS_PIXELS_PER_INCH,
  DEFAULT_GRID_MAJOR_PX,
);

export const IMPERIAL_COUNTRIES: ReadonlySet<string> = new Set([
  "US",
  "LR",
  "MM",
]);

export const DEFAULT_DRAWING_SCALE: DrawingScaleConfig = {
  pixelsPerUnit: DEFAULT_SCREEN_PIXELS_PER_MM,
  unit: "mm",
  precision: 1,
  showScaleBar: false,
};

export const getMeasurementSystemForCountry = (
  countryCode: string | null | undefined,
): MeasurementSystem => {
  const normalized = countryCode?.trim().toUpperCase();
  return normalized && IMPERIAL_COUNTRIES.has(normalized)
    ? "imperial"
    : "metric";
};

export const parseCloudflareTraceCountry = (
  traceText: string,
): string | null => {
  const match = /^loc=([A-Za-z]{2})\s*$/m.exec(traceText);
  if (!match) {
    return null;
  }
  const code = match[1].toUpperCase();
  // Cloudflare uses "XX" for unknown and "T1" for Tor exit nodes
  if (code === "XX" || code === "T1") {
    return null;
  }
  return code;
};

const measureCssUnitRatio = (
  widthStyle: string,
  divisor: number,
  fallback: number,
  doc?: Document,
): number => {
  const targetDoc =
    doc ?? (typeof document !== "undefined" ? document : undefined);
  if (targetDoc?.body) {
    try {
      const probe = targetDoc.createElement("div");
      probe.style.cssText = `position:absolute;left:-9999px;top:-9999px;width:${widthStyle};height:0;visibility:hidden;pointer-events:none;`;
      targetDoc.body.appendChild(probe);
      const measuredPx = probe.getBoundingClientRect().width;
      probe.remove();
      if (Number.isFinite(measuredPx) && measuredPx > 0) {
        return Math.round((measuredPx / divisor) * 100) / 100;
      }
    } catch {
      // Fall back to CSS reference ratio in non-DOM environments
    }
  }
  return fallback;
};

/**
 * Estimates the physical CSS pixels per millimeter of the active display using
 * CSS `mm` unit sizing and rounds to a whole-number `20 px` minor grid step
 * (falling back to 96 DPI -> 4 px/mm = 5 mm minor / 25 mm major grid).
 */
export const estimateScreenPixelsPerMm = (doc?: Document): number =>
  snapPixelsPerUnitToNiceGrid(
    measureCssUnitRatio("100mm", 100, CSS_PIXELS_PER_MM, doc),
    DEFAULT_GRID_MINOR_PX,
  );

/**
 * Estimates the physical CSS pixels per inch of the active display using CSS
 * `in` unit sizing and rounds to a whole-number `100 px` bold major grid step
 * (falling back to 96 DPI -> 100 px/in = 0.2 in minor / 1 in major grid).
 */
export const estimateScreenPixelsPerInch = (doc?: Document): number =>
  snapPixelsPerUnitToNiceGrid(
    measureCssUnitRatio("10in", 10, CSS_PIXELS_PER_INCH, doc),
    DEFAULT_GRID_MAJOR_PX,
  );

export const getEstimatedScreenDrawingScale = (
  doc?: Document,
  system: MeasurementSystem = "metric",
): DrawingScaleConfig =>
  system === "imperial"
    ? {
        pixelsPerUnit: estimateScreenPixelsPerInch(doc),
        unit: "in",
        precision: 2,
        showScaleBar: false,
      }
    : {
        ...DEFAULT_DRAWING_SCALE,
        pixelsPerUnit: estimateScreenPixelsPerMm(doc),
      };

export const isDrawingScaleCalibrated = (scale?: DrawingScaleConfig): boolean =>
  Boolean(
    scale &&
      scale.unit !== "px" &&
      Number.isFinite(scale.pixelsPerUnit) &&
      scale.pixelsPerUnit > 0,
  );

const UNIT_TO_METERS: Partial<Record<EngineeringUnit, number>> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  in: 0.0254,
  mil: 0.0000254,
  ft: 0.3048,
};

export const parseDimensionLengthInput = (
  raw: string,
  targetUnit: EngineeringUnit,
): number | null => {
  const match = /^\s*([+]?(?:\d+\.?\d*|\.\d+))\s*([a-zA-Z]*)\s*$/.exec(raw);
  if (!match) {
    return null;
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  const unitSuffix = match[2].toLowerCase();
  if (!unitSuffix || unitSuffix === targetUnit) {
    return num;
  }
  const sourceMeters = UNIT_TO_METERS[unitSuffix as EngineeringUnit];
  const targetMeters = UNIT_TO_METERS[targetUnit];
  if (!sourceMeters || !targetMeters) {
    return null;
  }
  return (num * sourceMeters) / targetMeters;
};

export const parseDimensionAngleInput = (
  raw: string,
  options?: { allowReflex?: boolean },
): number | null => {
  const match =
    /^\s*([+]?(?:\d+\.?\d*|\.\d+))\s*(°|deg|degs|degree|degrees|rad|rads|radian|radians)?\s*$/i.exec(
      raw,
    );
  if (!match) {
    return null;
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  const unitSuffix = match[2]?.toLowerCase() ?? "";
  const degrees = unitSuffix.startsWith("rad") ? (num * 180) / Math.PI : num;
  const maxAllowedOk = options?.allowReflex ? degrees < 360 : degrees <= 180;
  if (!Number.isFinite(degrees) || degrees <= 0 || !maxAllowedOk) {
    return null;
  }
  return degrees;
};

export const sanitizeDrawingScale = (raw: unknown): DrawingScaleConfig => {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_DRAWING_SCALE };
  }
  const obj = raw as Record<string, unknown>;
  const unit = ENGINEERING_UNITS.includes(obj.unit as EngineeringUnit)
    ? (obj.unit as EngineeringUnit)
    : DEFAULT_DRAWING_SCALE.unit;
  const pixelsPerUnit =
    typeof obj.pixelsPerUnit === "number" &&
    Number.isFinite(obj.pixelsPerUnit) &&
    obj.pixelsPerUnit > 0
      ? obj.pixelsPerUnit
      : DEFAULT_DRAWING_SCALE.pixelsPerUnit;
  const precision =
    typeof obj.precision === "number" && Number.isFinite(obj.precision)
      ? Math.round(clamp(obj.precision, 0, MAX_ENGINEERING_PRECISION))
      : DEFAULT_DRAWING_SCALE.precision;
  const showScaleBar =
    typeof obj.showScaleBar === "boolean"
      ? obj.showScaleBar
      : DEFAULT_DRAWING_SCALE.showScaleBar;

  return {
    pixelsPerUnit,
    unit,
    precision,
    showScaleBar,
  };
};

export const getDrawingScaleSignature = (
  scale: DrawingScaleConfig | undefined,
): string => {
  const s = scale ?? DEFAULT_DRAWING_SCALE;
  return `${s.pixelsPerUnit}:${s.unit}:${s.precision}`;
};

export const pxToWorld = (
  px: number,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
): number => px / (scale.pixelsPerUnit > 0 ? scale.pixelsPerUnit : 1);

export const worldToPx = (
  world: number,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
): number => world * (scale.pixelsPerUnit > 0 ? scale.pixelsPerUnit : 1);

const formatNumber = (val: number, precision: number): string => {
  const factor = Math.pow(10, precision);
  const rounded = Math.round(val * factor) / factor;
  // Avoid "-0.00"
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return safe.toFixed(precision);
};

export const formatLinearValue = (
  px: number,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
  tolerance?: string,
  overrideText?: string,
): string => {
  if (overrideText && overrideText.trim().length > 0) {
    return overrideText.trim();
  }
  const world = pxToWorld(px, scale);
  const effectivePrecision =
    scale.unit === "px" && scale.pixelsPerUnit === 1
      ? Math.min(scale.precision, 1)
      : scale.precision;
  const numStr = formatNumber(world, effectivePrecision);
  const tol = tolerance?.trim();
  return tol ? `${numStr} ${tol} ${scale.unit}` : `${numStr} ${scale.unit}`;
};

export const formatCursorCoords = (
  pos: readonly [number, number] | null,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
): string => {
  if (!pos) {
    return `X: —, Y: — ${scale.unit}`;
  }
  const effectivePrecision =
    scale.unit === "px" && scale.pixelsPerUnit === 1 ? 0 : scale.precision;
  const xStr = formatNumber(pxToWorld(pos[0], scale), effectivePrecision);
  const yStr = formatNumber(pxToWorld(pos[1], scale), effectivePrecision);
  return `X: ${xStr}, Y: ${yStr} ${scale.unit}`;
};

export const formatAngleValue = (
  radians: number,
  precision = 1,
  tolerance?: string,
  overrideText?: string,
): string => {
  if (overrideText && overrideText.trim().length > 0) {
    return overrideText.trim();
  }
  const deg = (Math.abs(radians) * 180) / Math.PI;
  const numStr = formatNumber(deg, clamp(precision, 0, 2));
  const tol = tolerance?.trim();
  return tol ? `${numStr}° ${tol}` : `${numStr}°`;
};

export const formatRadialValue = (
  radiusPx: number,
  mode: "radius" | "diameter",
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
  tolerance?: string,
  overrideText?: string,
): string => {
  if (overrideText && overrideText.trim().length > 0) {
    return overrideText.trim();
  }
  const prefix = mode === "diameter" ? "Ø" : "R";
  const spanPx = mode === "diameter" ? radiusPx * 2 : radiusPx;
  return `${prefix} ${formatLinearValue(spanPx, scale, tolerance)}`;
};

export interface ScaleBarSpec {
  barScreenPx: number;
  worldLength: number;
  label: string;
}

/**
 * Computes a zoom-adaptive engineering scale bar using the 1-2-5 sequence.
 */
export const computeScaleBarSpec = (
  zoomValue: number,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
  maxBarScreenPx = DEFAULT_SCALE_BAR_MAX_PX,
  minBarScreenPx = DEFAULT_SCALE_BAR_MIN_PX,
): ScaleBarSpec => {
  const safeZoom = zoomValue > 0 ? zoomValue : 1;
  const screenPxPerUnit = scale.pixelsPerUnit * safeZoom;
  const maxWorld = maxBarScreenPx / screenPxPerUnit;

  if (!Number.isFinite(maxWorld) || maxWorld <= 0) {
    return {
      barScreenPx: SCALE_BAR_FALLBACK_PX,
      worldLength: SCALE_BAR_FALLBACK_WORLD_LENGTH,
      label: `${SCALE_BAR_FALLBACK_WORLD_LENGTH} ${scale.unit}`,
    };
  }

  const exponent = Math.floor(Math.log10(maxWorld));
  const multipliers = [5, 2, 1];

  let chosenWorld = Math.pow(10, exponent);
  for (let exp = exponent + 1; exp >= exponent - 2; exp--) {
    const pow = Math.pow(10, exp);
    let found = false;
    for (const m of multipliers) {
      const candidate = m * pow;
      const candidatePx = candidate * screenPxPerUnit;
      if (candidatePx <= maxBarScreenPx && candidatePx >= minBarScreenPx) {
        chosenWorld = candidate;
        found = true;
        break;
      }
    }
    if (found) {
      break;
    }
  }

  const barScreenPx = Math.max(
    SCALE_BAR_MIN_RENDER_PX,
    Math.min(maxBarScreenPx, chosenWorld * screenPxPerUnit),
  );
  const label =
    chosenWorld >= 1
      ? `${Number(chosenWorld.toPrecision(SCALE_BAR_LABEL_PRECISION))} ${
          scale.unit
        }`
      : `${Number(chosenWorld.toFixed(SCALE_BAR_LABEL_PRECISION))} ${
          scale.unit
        }`;

  return {
    barScreenPx,
    worldLength: chosenWorld,
    label,
  };
};
