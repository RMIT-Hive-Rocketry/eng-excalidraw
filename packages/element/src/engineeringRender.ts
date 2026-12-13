import { applyDarkModeFilter, THEME } from "@excalidraw/common";
import {
  computeAngularDimensionGeometry,
  computeLinearDimensionGeometry,
  computeRadialDimensionGeometry,
  DEFAULT_DRAWING_SCALE,
  DIMENSION_CANVAS_PADDING_PX,
  DIMENSION_LABEL_CHAR_WIDTH_PX,
  DIMENSION_LABEL_FONT_SIZE_PX,
  DIMENSION_LABEL_PAD_X_PX,
  DIMENSION_LABEL_PILL_HEIGHT_PX,
  formatAngleValue,
  formatLinearValue,
  formatRadialValue,
  getDrawingScaleSignature,
  getEngineeringData,
  MIN_ANGULAR_ARC_RADIUS_PX,
  type DrawingScaleConfig,
} from "@excalidraw/engineering";

import { isLinearElement } from "./typeChecks";

import type { ExcalidrawElement, StaticCanvasRenderConfig } from "./types";

export const getDimensionScaleSignature = (
  element: ExcalidrawElement,
  scale: DrawingScaleConfig | undefined,
): string | undefined => {
  const eng = getEngineeringData(element);
  if (
    eng &&
    (eng.kind === "dimension_linear" ||
      eng.kind === "dimension_angular" ||
      eng.kind === "dimension_radial")
  ) {
    return getDrawingScaleSignature(scale);
  }
  return undefined;
};

export interface DimensionLabelInfo {
  text: string;
  x: number;
  y: number;
  angleRad: number;
}

export const getDimensionLabelInfo = (
  element: ExcalidrawElement,
  scale: DrawingScaleConfig = DEFAULT_DRAWING_SCALE,
): DimensionLabelInfo | null => {
  const eng = getEngineeringData(element);
  if (!eng || !isLinearElement(element) || element.points.length < 2) {
    return null;
  }

  let rawAngle = 0;
  let text = "";
  let x = 0;
  let y = 0;

  if (eng.kind === "dimension_linear") {
    const geom = computeLinearDimensionGeometry(
      element.points[0],
      element.points[element.points.length - 1],
      eng.offset,
      eng.extGap,
      eng.extOvershoot,
    );
    text = formatLinearValue(
      geom.lengthPx,
      scale,
      eng.tolerance,
      eng.overrideText,
    );
    [x, y] = geom.labelPos;
    rawAngle = geom.angleRad;
  } else if (eng.kind === "dimension_angular" && element.points.length >= 3) {
    const geom = computeAngularDimensionGeometry(
      element.points[0],
      element.points[1],
      element.points[2],
      eng.arcRadius,
      eng.useLargerAngle,
    );
    text = formatAngleValue(
      geom.angleRad,
      scale.precision,
      eng.tolerance,
      eng.overrideText,
    );
    [x, y] = geom.labelPos;
    rawAngle = 0;
  } else if (eng.kind === "dimension_radial") {
    const geom = computeRadialDimensionGeometry(
      element.points[0],
      element.points[element.points.length - 1],
      eng.mode,
    );
    text = formatRadialValue(
      geom.radiusPx,
      eng.mode,
      scale,
      eng.tolerance,
      eng.overrideText,
    );
    [x, y] = geom.labelPos;
    rawAngle = geom.angleRad;
  } else {
    return null;
  }

  // Keep label upright (between -90° and +90°)
  let uprightAngle = rawAngle;
  if (uprightAngle > Math.PI / 2) {
    uprightAngle -= Math.PI;
  } else if (uprightAngle <= -Math.PI / 2) {
    uprightAngle += Math.PI;
  }

  return { text, x, y, angleRad: uprightAngle };
};

export const getEngineeringCanvasPadding = (
  element: ExcalidrawElement,
): number | null => {
  const eng = getEngineeringData(element);
  if (eng?.kind === "dimension_linear") {
    return Math.ceil(
      Math.abs(eng.offset) + eng.extOvershoot + DIMENSION_CANVAS_PADDING_PX,
    );
  }
  if (eng?.kind === "dimension_angular") {
    return Math.ceil(
      Math.max(MIN_ANGULAR_ARC_RADIUS_PX, eng.arcRadius) +
        DIMENSION_CANVAS_PADDING_PX,
    );
  }
  if (eng?.kind === "dimension_radial") {
    return DIMENSION_CANVAS_PADDING_PX;
  }
  return null;
};

export const drawEngineeringDimensionLabel = (
  context: CanvasRenderingContext2D,
  element: ExcalidrawElement,
  renderConfig: Pick<
    StaticCanvasRenderConfig,
    "engineeringScale" | "theme" | "canvasBackgroundColor"
  >,
) => {
  const dimLabel = getDimensionLabelInfo(
    element,
    renderConfig.engineeringScale,
  );
  if (!dimLabel) {
    return;
  }

  context.save();
  try {
    const isDark = renderConfig.theme === THEME.DARK;
    context.translate(dimLabel.x, dimLabel.y);
    context.rotate(dimLabel.angleRad);
    context.font = `600 ${DIMENSION_LABEL_FONT_SIZE_PX}px monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const metrics = context.measureText(dimLabel.text);
    const textWidth =
      metrics?.width > 0
        ? metrics.width
        : dimLabel.text.length * DIMENSION_LABEL_CHAR_WIDTH_PX;
    const padX = DIMENSION_LABEL_PAD_X_PX;
    const pillH = DIMENSION_LABEL_PILL_HEIGHT_PX;
    context.fillStyle = applyDarkModeFilter(
      renderConfig.canvasBackgroundColor,
      isDark,
    );
    context.fillRect(
      -textWidth / 2 - padX,
      -pillH / 2,
      textWidth + padX * 2,
      pillH,
    );
    context.fillStyle = applyDarkModeFilter(element.strokeColor, isDark);
    context.fillText(dimLabel.text, 0, 0);
  } finally {
    context.restore();
  }
};
