import {
  FONT_FAMILY,
  ROUNDNESS,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  getSizeFromPoints,
  randomId,
} from "@excalidraw/common";
import {
  LinearElementEditor,
  computeWireJunctionDots,
  getBoundsFromPoints,
  getDimensionLabelInfo,
  isLinearElement,
  newArrowElement,
  newElement,
  newLinearElement,
  newTextElement,
  syncInvalidIndicesImmutable,
} from "@excalidraw/element";
import {
  DEFAULT_DRAWING_SCALE,
  DIMENSION_LABEL_FONT_SIZE_PX,
  DIMENSION_LABEL_PAD_X_PX,
  DIMENSION_LABEL_PILL_HEIGHT_PX,
  DIMENSION_LABEL_PILL_MIN_WIDTH_PX,
  GEOMETRY_EPSILON,
  MIN_ANGULAR_ARC_RADIUS_PX,
  computeAngularDimensionGeometry,
  computeLinearDimensionGeometry,
  computeRadialDimensionGeometry,
  getEngineeringData,
} from "@excalidraw/engineering";
import {
  degreesToRadians,
  pointFrom,
  pointRotateRads,
  type Degrees,
  type GlobalPoint,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";

import type {
  Arrowhead,
  ElementsMap,
  ExcalidrawArrowElement,
  ExcalidrawElement,
  ExcalidrawLinearElement,
} from "@excalidraw/element/types";
import type { StrokeStyle } from "@excalidraw/common";

import type { AppState } from "../types";

export const STANDARD_EXCALIDRAW_ELEMENT_TYPES = new Set<string>([
  "rectangle",
  "diamond",
  "ellipse",
  "text",
  "line",
  "arrow",
  "freedraw",
  "image",
  "frame",
  "magicframe",
  "iframe",
  "embeddable",
  "stickynote",
]);

export const STANDARD_EXCALIDRAW_STROKE_STYLES = new Set<string>([
  "solid",
  "dashed",
  "dotted",
]);

export const STANDARD_EXCALIDRAW_ARROWHEADS = new Set<string>([
  "arrow",
  "bar",
  "circle",
  "circle_outline",
  "triangle",
  "triangle_outline",
  "diamond",
  "diamond_outline",
  "crowfoot_one",
  "crowfoot_many",
  "crowfoot_one_or_many",
  "cardinality_one",
  "cardinality_many",
  "cardinality_one_or_many",
  "cardinality_exactly_one",
  "cardinality_zero_or_one",
  "cardinality_zero_or_many",
  "dot",
]);

export const INCOMPATIBLE_ENGINEERING_KINDS = new Set<string>([
  "dimension_linear",
  "dimension_angular",
  "dimension_radial",
]);

export type StandardStrokeStyle = "solid" | "dashed" | "dotted";

export const normalizeStrokeStyleForStandardExcalidraw = (
  strokeStyle: StrokeStyle,
): StandardStrokeStyle => {
  if (strokeStyle === "center" || strokeStyle === "phantom") {
    return "dashed";
  }
  return strokeStyle;
};

const normalizeArrowheadForStandardExcalidraw = (
  arrowhead: Arrowhead | null,
): Arrowhead | null => {
  if (arrowhead === "arch_tick") {
    return null;
  }
  return arrowhead;
};

export const needsEngineeringExportBaking = (
  element: ExcalidrawElement,
): boolean => {
  if (element.strokeStyle === "center" || element.strokeStyle === "phantom") {
    return true;
  }
  if (
    element.type === "arrow" &&
    (element.startArrowhead === "arch_tick" ||
      element.endArrowhead === "arch_tick")
  ) {
    return true;
  }
  if (!element.isDeleted) {
    const eng = getEngineeringData(element);
    if (eng && INCOMPATIBLE_ENGINEERING_KINDS.has(eng.kind)) {
      return true;
    }
  }
  return false;
};

export interface EngineeringBakedSource {
  /**
   * Synthetic groupId added during baking to group all fallback primitives
   * for one live engineering element. Omitted for single-element normalizations
   * (e.g., center/phantom stroke styles).
   */
  bakedGroupId?: string;
  /**
   * Original live eng-excalidraw element JSON (with any nested
   * `customData.engineeringSource` stripped so repeated save/load cycles
   * never nest or bloat).
   */
  element: ExcalidrawElement;
}

const stripEngineeringSourceFromCustomData = (
  customData: Record<string, any> | undefined,
): Record<string, any> | undefined => {
  if (!customData || !("engineeringSource" in customData)) {
    return customData;
  }
  const { engineeringSource: _removed, ...rest } = customData;
  return Object.keys(rest).length > 0 ? rest : undefined;
};

const stripEngineeringSourceFromElement = <T extends ExcalidrawElement>(
  element: T,
): T => {
  if (!element.customData || !("engineeringSource" in element.customData)) {
    return element;
  }
  const nextCustomData = stripEngineeringSourceFromCustomData(
    element.customData,
  );
  if (nextCustomData !== undefined) {
    return { ...element, customData: nextCustomData };
  }
  const { customData: _removed, ...rest } = element;
  return rest as T;
};

const withEngineeringSource = <T extends ExcalidrawElement>(
  element: T,
  source: EngineeringBakedSource,
): T => ({
  ...element,
  customData: {
    ...(element.customData ?? {}),
    engineeringSource: source,
  },
});

const attachEngineeringSourceToFirst = (
  baked: ExcalidrawElement[],
  startIndex: number,
  originalElement: ExcalidrawElement,
  bakedGroupId: string,
) => {
  if (startIndex < baked.length) {
    baked[startIndex] = withEngineeringSource(baked[startIndex], {
      bakedGroupId,
      element: stripEngineeringSourceFromElement(originalElement),
    });
  }
};

const stripEngineeringCustomData = (
  customData: Record<string, any> | undefined,
): Record<string, any> | undefined => {
  if (
    !customData ||
    (!("engineering" in customData) && !("engineeringSource" in customData))
  ) {
    return customData;
  }
  const {
    engineering: _removedEng,
    engineeringSource: _removedSource,
    ...rest
  } = customData;
  return Object.keys(rest).length > 0 ? rest : undefined;
};

const normalizeUprightAngle = (angleRad: number): number => {
  let angle = angleRad % (Math.PI * 2);
  if (angle > Math.PI) {
    angle -= Math.PI * 2;
  } else if (angle <= -Math.PI) {
    angle += Math.PI * 2;
  }
  if (angle > Math.PI / 2) {
    angle -= Math.PI;
  } else if (angle <= -Math.PI / 2) {
    angle += Math.PI;
  }
  return angle;
};

const EMPTY_ELEMENTS_MAP: ElementsMap = new Map();

const makeToScenePoint = (element: ExcalidrawLinearElement) => {
  if (!element.angle || element.points.length < 2) {
    return (p: readonly [number, number]): [number, number] => [
      element.x + p[0],
      element.y + p[1],
    ];
  }

  const [, , , , absCx, absCy] = LinearElementEditor.getElementAbsoluteCoords(
    element,
    EMPTY_ELEMENTS_MAP,
  );
  let cx = absCx;
  let cy = absCy;
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
    const [minX, minY, maxX, maxY] = getBoundsFromPoints(element.points);
    cx = element.x + (minX + maxX) / 2;
    cy = element.y + (minY + maxY) / 2;
  }
  const center = pointFrom<GlobalPoint>(cx, cy);

  return (p: readonly [number, number]): [number, number] => {
    const rotated = pointRotateRads(
      pointFrom<GlobalPoint>(element.x + p[0], element.y + p[1]),
      center,
      element.angle,
    );
    return [rotated[0], rotated[1]];
  };
};

interface BakedStyleBase {
  strokeColor: string;
  strokeWidth: number;
  strokeStyle: StandardStrokeStyle;
  roughness: number;
  opacity: number;
  groupIds: readonly string[];
  frameId: string | null;
  locked: boolean;
}

const createBakedLine = (
  p1: readonly [number, number],
  p2: readonly [number, number],
  base: BakedStyleBase,
  overrides?: {
    strokeStyle?: StandardStrokeStyle;
    roughness?: number;
  },
) => {
  const points: LocalPoint[] = [
    pointFrom<LocalPoint>(0, 0),
    pointFrom<LocalPoint>(p2[0] - p1[0], p2[1] - p1[1]),
  ];
  return newLinearElement({
    type: "line",
    x: p1[0],
    y: p1[1],
    points,
    ...getSizeFromPoints(points),
    strokeColor: base.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: base.strokeWidth,
    strokeStyle: overrides?.strokeStyle ?? base.strokeStyle,
    roughness: overrides?.roughness ?? base.roughness,
    opacity: base.opacity,
    roundness: null,
    groupIds: base.groupIds,
    frameId: base.frameId,
    locked: base.locked,
  });
};

const ARCH_TICK_MAX_HALF_LENGTH_PX = 12;
const DIMENSION_LABEL_PILL_PAD_Y_PX = 4;
const BAKED_ANGULAR_ARC_MIN_SEGMENTS = 20;
const WITNESS_LINE_MAX_ROUGHNESS = 0.5;

const createArchTickLine = (
  tipLocal: readonly [number, number],
  adjacentLocal: readonly [number, number],
  toScenePoint: (p: readonly [number, number]) => [number, number],
  base: BakedStyleBase,
) => {
  const tx = tipLocal[0];
  const ty = tipLocal[1];
  const dx = tx - adjacentLocal[0];
  const dy = ty - adjacentLocal[1];
  const segLen = Math.hypot(dx, dy);
  if (segLen < GEOMETRY_EPSILON) {
    return null;
  }
  const nx = dx / segLen;
  const ny = dy / segLen;
  const r = Math.min(ARCH_TICK_MAX_HALF_LENGTH_PX, segLen / 2);
  const xs = tx - nx * r;
  const ys = ty - ny * r;

  const [x3, y3] = pointRotateRads(
    pointFrom(xs, ys),
    pointFrom(tx, ty),
    degreesToRadians(-135 as Degrees),
  );
  const [x4, y4] = pointRotateRads(
    pointFrom(xs, ys),
    pointFrom(tx, ty),
    degreesToRadians(45 as Degrees),
  );

  return createBakedLine(toScenePoint([x3, y3]), toScenePoint([x4, y4]), base, {
    strokeStyle: "solid",
    roughness: Math.min(WITNESS_LINE_MAX_ROUGHNESS, base.roughness),
  });
};

const createDimensionLabelPrimitives = (
  labelScene: readonly [number, number],
  labelAngleRad: number,
  text: string,
  base: BakedStyleBase,
  canvasBg: string,
): ExcalidrawElement[] => {
  const angle = normalizeUprightAngle(labelAngleRad) as Radians;
  const textEl = newTextElement({
    x: labelScene[0],
    y: labelScene[1],
    angle,
    text,
    fontSize: DIMENSION_LABEL_FONT_SIZE_PX,
    fontFamily: FONT_FAMILY.Cascadia,
    strokeColor: base.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: base.strokeWidth,
    strokeStyle: "solid",
    roughness: 0,
    opacity: base.opacity,
    textAlign: TEXT_ALIGN.CENTER,
    verticalAlign: VERTICAL_ALIGN.MIDDLE,
    groupIds: base.groupIds,
    frameId: base.frameId,
    locked: base.locked,
  });

  const pillWidth = Math.max(
    DIMENSION_LABEL_PILL_MIN_WIDTH_PX,
    textEl.width + DIMENSION_LABEL_PAD_X_PX * 2,
  );
  const pillHeight = Math.max(
    DIMENSION_LABEL_PILL_HEIGHT_PX,
    textEl.height + DIMENSION_LABEL_PILL_PAD_Y_PX,
  );
  const pillEl = newElement({
    type: "rectangle",
    x: labelScene[0] - pillWidth / 2,
    y: labelScene[1] - pillHeight / 2,
    width: pillWidth,
    height: pillHeight,
    angle,
    strokeColor: "transparent",
    backgroundColor: canvasBg,
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: base.opacity,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: base.groupIds,
    frameId: base.frameId,
    locked: base.locked,
  });

  return [pillEl, textEl];
};

const cloneNormalizedElement = <T extends ExcalidrawElement>(
  element: T,
  overrides?: { groupIds?: readonly string[] },
): T => {
  const normalizedStroke = normalizeStrokeStyleForStandardExcalidraw(
    element.strokeStyle,
  );
  const nextGroupIds = overrides?.groupIds ?? element.groupIds;
  const customData = stripEngineeringCustomData(element.customData);

  if (element.type === "arrow") {
    return {
      ...element,
      strokeStyle: normalizedStroke,
      startArrowhead: normalizeArrowheadForStandardExcalidraw(
        element.startArrowhead,
      ),
      endArrowhead: normalizeArrowheadForStandardExcalidraw(
        element.endArrowhead,
      ),
      groupIds: nextGroupIds,
      ...(customData !== undefined
        ? { customData }
        : { customData: undefined }),
    };
  }

  return {
    ...element,
    strokeStyle: normalizedStroke,
    groupIds: nextGroupIds,
    ...(customData !== undefined ? { customData } : { customData: undefined }),
  };
};

/**
 * Bakes `eng-excalidraw`-only constructs (dimensions, `arch_tick` arrowheads,
 * and `center`/`phantom` stroke styles) into regular Excalidraw primitives so
 * exported `.excalidraw` JSON files render cleanly in upstream Excalidraw.
 */
export const bakeEngineeringElementsForStandardExcalidraw = (
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState> = {},
): readonly ExcalidrawElement[] => {
  const wireJunctions = computeWireJunctionDots(elements);
  if (
    !elements.some(needsEngineeringExportBaking) &&
    wireJunctions.length === 0
  ) {
    return elements;
  }

  const scale = appState.engineeringScale ?? DEFAULT_DRAWING_SCALE;
  const canvasBg = appState.viewBackgroundColor || "#ffffff";
  const baked: ExcalidrawElement[] = [];

  for (const element of elements) {
    if (!needsEngineeringExportBaking(element)) {
      baked.push(element);
      continue;
    }

    const eng = !element.isDeleted ? getEngineeringData(element) : null;
    const normalizedStroke = normalizeStrokeStyleForStandardExcalidraw(
      element.strokeStyle,
    );

    if (
      eng &&
      isLinearElement(element) &&
      INCOMPATIBLE_ENGINEERING_KINDS.has(eng.kind)
    ) {
      const toScenePoint = makeToScenePoint(element);
      const bakedGroupId = randomId();
      const groupIds = [...element.groupIds, bakedGroupId];
      const groupStartIndex = baked.length;
      const base: BakedStyleBase = {
        strokeColor: element.strokeColor,
        strokeWidth: element.strokeWidth,
        strokeStyle: normalizedStroke,
        roughness: element.roughness,
        opacity: element.opacity,
        groupIds,
        frameId: element.frameId,
        locked: element.locked,
      };
      const dimLabel = getDimensionLabelInfo(element, scale);

      if (eng.kind === "dimension_linear" && element.points.length >= 2) {
        const geom = computeLinearDimensionGeometry(
          element.points[0],
          element.points[element.points.length - 1],
          eng.offset,
          eng.extGap,
          eng.extOvershoot,
        );
        const witnessRoughness = Math.min(
          WITNESS_LINE_MAX_ROUGHNESS,
          base.roughness || 0,
        );
        baked.push(
          createBakedLine(
            toScenePoint(geom.ext1[0]),
            toScenePoint(geom.ext1[1]),
            base,
            { strokeStyle: "solid", roughness: witnessRoughness },
          ),
          createBakedLine(
            toScenePoint(geom.ext2[0]),
            toScenePoint(geom.ext2[1]),
            base,
            { strokeStyle: "solid", roughness: witnessRoughness },
          ),
        );

        const dimStartScene = toScenePoint(geom.dimStart);
        const dimEndScene = toScenePoint(geom.dimEnd);
        const dimPoints: LocalPoint[] = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(
            dimEndScene[0] - dimStartScene[0],
            dimEndScene[1] - dimStartScene[1],
          ),
        ];
        const arrowEl = element as ExcalidrawArrowElement;
        baked.push(
          newArrowElement({
            type: "arrow",
            x: dimStartScene[0],
            y: dimStartScene[1],
            points: dimPoints,
            ...getSizeFromPoints(dimPoints),
            strokeColor: base.strokeColor,
            backgroundColor: "transparent",
            fillStyle: element.fillStyle,
            strokeWidth: base.strokeWidth,
            strokeStyle: base.strokeStyle,
            roughness: base.roughness,
            opacity: base.opacity,
            roundness: null,
            elbowed: false,
            startArrowhead: normalizeArrowheadForStandardExcalidraw(
              arrowEl.startArrowhead,
            ),
            endArrowhead: normalizeArrowheadForStandardExcalidraw(
              arrowEl.endArrowhead,
            ),
            groupIds,
            frameId: base.frameId,
            locked: base.locked,
          }),
        );

        if (arrowEl.startArrowhead === "arch_tick") {
          const tick = createArchTickLine(
            geom.dimStart,
            geom.dimEnd,
            toScenePoint,
            base,
          );
          if (tick) {
            baked.push(tick);
          }
        }
        if (arrowEl.endArrowhead === "arch_tick") {
          const tick = createArchTickLine(
            geom.dimEnd,
            geom.dimStart,
            toScenePoint,
            base,
          );
          if (tick) {
            baked.push(tick);
          }
        }

        if (dimLabel) {
          baked.push(
            ...createDimensionLabelPrimitives(
              toScenePoint([dimLabel.x, dimLabel.y]),
              dimLabel.angleRad + element.angle,
              dimLabel.text,
              base,
              canvasBg,
            ),
          );
        }
        attachEngineeringSourceToFirst(
          baked,
          groupStartIndex,
          element,
          bakedGroupId,
        );
        continue;
      }

      if (eng.kind === "dimension_angular" && element.points.length >= 3) {
        const geom = computeAngularDimensionGeometry(
          element.points[0],
          element.points[1],
          element.points[2],
          eng.arcRadius,
          eng.useLargerAngle,
        );
        const witnessRoughness = Math.min(
          WITNESS_LINE_MAX_ROUGHNESS,
          base.roughness || 0,
        );
        baked.push(
          createBakedLine(
            toScenePoint(geom.ray1[0]),
            toScenePoint(geom.ray1[1]),
            base,
            { strokeStyle: "solid", roughness: witnessRoughness },
          ),
          createBakedLine(
            toScenePoint(geom.ray2[0]),
            toScenePoint(geom.ray2[1]),
            base,
            { strokeStyle: "solid", roughness: witnessRoughness },
          ),
        );

        const r = Math.max(MIN_ANGULAR_ARC_RADIUS_PX, eng.arcRadius);
        const steps = Math.max(
          BAKED_ANGULAR_ARC_MIN_SEGMENTS,
          Math.ceil(
            (geom.sweepAngle / Math.PI) * BAKED_ANGULAR_ARC_MIN_SEGMENTS,
          ),
        );
        const arcScenePts: [number, number][] = [];
        for (let i = 0; i <= steps; i++) {
          const a = geom.startAngle + (geom.sweepAngle * i) / steps;
          arcScenePts.push(
            toScenePoint([
              geom.center[0] + Math.cos(a) * r,
              geom.center[1] + Math.sin(a) * r,
            ]),
          );
        }
        const [arcOriginX, arcOriginY] = arcScenePts[0];
        const arcLocalPts: LocalPoint[] = arcScenePts.map(([ax, ay]) =>
          pointFrom<LocalPoint>(ax - arcOriginX, ay - arcOriginY),
        );
        baked.push(
          newLinearElement({
            type: "line",
            x: arcOriginX,
            y: arcOriginY,
            points: arcLocalPts,
            ...getSizeFromPoints(arcLocalPts),
            strokeColor: base.strokeColor,
            backgroundColor: "transparent",
            fillStyle: element.fillStyle,
            strokeWidth: base.strokeWidth,
            strokeStyle: base.strokeStyle,
            roughness: base.roughness,
            opacity: base.opacity,
            roundness: null,
            groupIds,
            frameId: base.frameId,
            locked: base.locked,
          }),
        );

        if (dimLabel) {
          baked.push(
            ...createDimensionLabelPrimitives(
              toScenePoint([dimLabel.x, dimLabel.y]),
              dimLabel.angleRad + element.angle,
              dimLabel.text,
              base,
              canvasBg,
            ),
          );
        }
        attachEngineeringSourceToFirst(
          baked,
          groupStartIndex,
          element,
          bakedGroupId,
        );
        continue;
      }

      if (eng.kind === "dimension_radial" && element.points.length >= 2) {
        const geom = computeRadialDimensionGeometry(
          element.points[0],
          element.points[element.points.length - 1],
          eng.mode,
        );
        baked.push(
          createBakedLine(
            toScenePoint(geom.crossH[0]),
            toScenePoint(geom.crossH[1]),
            base,
            { strokeStyle: "solid", roughness: 0 },
          ),
          createBakedLine(
            toScenePoint(geom.crossV[0]),
            toScenePoint(geom.crossV[1]),
            base,
            { strokeStyle: "solid", roughness: 0 },
          ),
        );

        const lineStartScene = toScenePoint(geom.lineStart);
        const lineEndScene = toScenePoint(geom.lineEnd);
        const radialPoints: LocalPoint[] = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(
            lineEndScene[0] - lineStartScene[0],
            lineEndScene[1] - lineStartScene[1],
          ),
        ];
        const arrowEl = element as ExcalidrawArrowElement;
        baked.push(
          newArrowElement({
            type: "arrow",
            x: lineStartScene[0],
            y: lineStartScene[1],
            points: radialPoints,
            ...getSizeFromPoints(radialPoints),
            strokeColor: base.strokeColor,
            backgroundColor: "transparent",
            fillStyle: element.fillStyle,
            strokeWidth: base.strokeWidth,
            strokeStyle: base.strokeStyle,
            roughness: base.roughness,
            opacity: base.opacity,
            roundness: null,
            elbowed: false,
            startArrowhead: normalizeArrowheadForStandardExcalidraw(
              arrowEl.startArrowhead,
            ),
            endArrowhead: normalizeArrowheadForStandardExcalidraw(
              arrowEl.endArrowhead,
            ),
            groupIds,
            frameId: base.frameId,
            locked: base.locked,
          }),
        );

        if (arrowEl.startArrowhead === "arch_tick") {
          const tick = createArchTickLine(
            geom.lineStart,
            geom.lineEnd,
            toScenePoint,
            base,
          );
          if (tick) {
            baked.push(tick);
          }
        }
        if (arrowEl.endArrowhead === "arch_tick") {
          const tick = createArchTickLine(
            geom.lineEnd,
            geom.lineStart,
            toScenePoint,
            base,
          );
          if (tick) {
            baked.push(tick);
          }
        }

        if (dimLabel) {
          baked.push(
            ...createDimensionLabelPrimitives(
              toScenePoint([dimLabel.x, dimLabel.y]),
              dimLabel.angleRad + element.angle,
              dimLabel.text,
              base,
              canvasBg,
            ),
          );
        }
        attachEngineeringSourceToFirst(
          baked,
          groupStartIndex,
          element,
          bakedGroupId,
        );
        continue;
      }
    }

    if (
      !element.isDeleted &&
      element.type === "arrow" &&
      element.points.length >= 2 &&
      (element.startArrowhead === "arch_tick" ||
        element.endArrowhead === "arch_tick")
    ) {
      const toScenePoint = makeToScenePoint(element);
      const bakedGroupId = randomId();
      const groupIds = [...element.groupIds, bakedGroupId];
      const groupStartIndex = baked.length;
      const base: BakedStyleBase = {
        strokeColor: element.strokeColor,
        strokeWidth: element.strokeWidth,
        strokeStyle: normalizedStroke,
        roughness: element.roughness,
        opacity: element.opacity,
        groupIds,
        frameId: element.frameId,
        locked: element.locked,
      };
      baked.push(cloneNormalizedElement(element, { groupIds }));
      if (element.startArrowhead === "arch_tick") {
        const tick = createArchTickLine(
          element.points[0],
          element.points[1],
          toScenePoint,
          base,
        );
        if (tick) {
          baked.push(tick);
        }
      }
      if (element.endArrowhead === "arch_tick") {
        const tick = createArchTickLine(
          element.points[element.points.length - 1],
          element.points[element.points.length - 2],
          toScenePoint,
          base,
        );
        if (tick) {
          baked.push(tick);
        }
      }
      attachEngineeringSourceToFirst(
        baked,
        groupStartIndex,
        element,
        bakedGroupId,
      );
      continue;
    }

    const normalized = cloneNormalizedElement(element);
    baked.push(
      element.isDeleted
        ? normalized
        : withEngineeringSource(normalized, {
            element: stripEngineeringSourceFromElement(element),
          }),
    );
  }

  for (const dot of wireJunctions) {
    baked.push(
      newElement({
        type: "ellipse",
        x: dot.x - dot.radius,
        y: dot.y - dot.radius,
        width: dot.radius * 2,
        height: dot.radius * 2,
        strokeColor: dot.strokeColor,
        backgroundColor: dot.strokeColor,
        fillStyle: "solid",
        strokeWidth: 1,
        strokeStyle: "solid",
        roughness: 0,
        opacity: dot.opacity,
        roundness: null,
        customData: {
          engineeringBakedOnly: true,
        },
      }),
    );
  }

  const synced = syncInvalidIndicesImmutable(baked);
  return synced ? Array.from(synced.values()) : baked;
};

const isValidEngineeringBakedSource = (
  raw: unknown,
): raw is EngineeringBakedSource => {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const candidate = raw as {
    bakedGroupId?: unknown;
    element?: unknown;
  };
  if (
    candidate.bakedGroupId !== undefined &&
    (typeof candidate.bakedGroupId !== "string" ||
      candidate.bakedGroupId.length === 0)
  ) {
    return false;
  }
  if (!candidate.element || typeof candidate.element !== "object") {
    return false;
  }
  const el = candidate.element as { id?: unknown; type?: unknown };
  return (
    typeof el.id === "string" &&
    el.id.length > 0 &&
    typeof el.type === "string" &&
    el.type.length > 0
  );
};

/**
 * Restores live `eng-excalidraw` elements from `customData.engineeringSource`
 * embedded during `.excalidraw` export baking, collapsing each baked group back
 * into its original single editable engineering element.
 */
export const unbakeEngineeringElementsForRestore = <
  T extends ExcalidrawElement,
>(
  elements: readonly T[] | undefined | null,
): readonly T[] | undefined | null => {
  if (
    !elements ||
    elements.length === 0 ||
    !elements.some(
      (el) =>
        el.customData &&
        typeof el.customData === "object" &&
        ("engineeringSource" in el.customData ||
          el.customData.engineeringBakedOnly === true),
    )
  ) {
    return elements;
  }

  const groupSources = new Map<
    string,
    { sourceElement: ExcalidrawElement; hasNonDeletedMember: boolean }
  >();

  for (const el of elements) {
    const rawSource = el.customData?.engineeringSource;
    if (!isValidEngineeringBakedSource(rawSource) || !rawSource.bakedGroupId) {
      continue;
    }
    if (
      !Array.isArray(el.groupIds) ||
      !el.groupIds.includes(rawSource.bakedGroupId)
    ) {
      continue;
    }
    if (!groupSources.has(rawSource.bakedGroupId)) {
      groupSources.set(rawSource.bakedGroupId, {
        sourceElement: stripEngineeringSourceFromElement(rawSource.element),
        hasNonDeletedMember: false,
      });
    }
  }

  if (groupSources.size > 0) {
    for (const el of elements) {
      if (el.isDeleted || !Array.isArray(el.groupIds)) {
        continue;
      }
      for (const gid of el.groupIds) {
        const entry = groupSources.get(gid);
        if (entry) {
          entry.hasNonDeletedMember = true;
        }
      }
    }
  }

  const emittedGroupIds = new Set<string>();
  const unbaked: T[] = [];

  for (const el of elements) {
    if (el.customData?.engineeringBakedOnly === true) {
      continue;
    }

    let matchedGid: string | null = null;
    if (groupSources.size > 0 && Array.isArray(el.groupIds)) {
      for (let i = el.groupIds.length - 1; i >= 0; i--) {
        if (groupSources.has(el.groupIds[i])) {
          matchedGid = el.groupIds[i];
          break;
        }
      }
    }

    if (matchedGid) {
      if (!emittedGroupIds.has(matchedGid)) {
        emittedGroupIds.add(matchedGid);
        const entry = groupSources.get(matchedGid)!;
        unbaked.push(
          (entry.hasNonDeletedMember
            ? entry.sourceElement
            : { ...entry.sourceElement, isDeleted: true }) as T,
        );
      }
      continue;
    }

    const rawSource = el.customData?.engineeringSource;
    if (isValidEngineeringBakedSource(rawSource) && !rawSource.bakedGroupId) {
      const restored = stripEngineeringSourceFromElement(rawSource.element);
      unbaked.push(
        (el.isDeleted ? { ...restored, isDeleted: true } : restored) as T,
      );
      continue;
    }

    unbaked.push(stripEngineeringSourceFromElement(el));
  }

  return unbaked;
};
