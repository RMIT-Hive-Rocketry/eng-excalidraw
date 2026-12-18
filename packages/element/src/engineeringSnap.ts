import { type NullableGridSize } from "@excalidraw/common";
import {
  DEFAULT_LINEAR_DIMENSION_OFFSET_PX,
  GEOMETRY_EPSILON,
  getEngineeringData,
} from "@excalidraw/engineering";
import {
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type Radians,
} from "@excalidraw/math";

import { getBoundsFromPoints, getElementAbsoluteCoords } from "./bounds";
import { isBindableElement, isLinearElement } from "./typeChecks";

import type {
  ElementsMap,
  ExcalidrawBindableElement,
  ExcalidrawElement,
  ExcalidrawLinearElement,
  FixedPoint,
  NonDeleted,
  NonDeletedExcalidrawElement,
} from "./types";

export const SNAP_ANCHOR_THRESHOLD_PX = 14;
export const SNAP_EDGE_THRESHOLD_PX = 10;
export const SNAP_MIN_ZOOM = 0.05;
// Matches Excalidraw's normalizeFixedPoint convention, which offsets exact 0.5 to 0.5001 so center bindings stay distinguishable.
export const SYMBOL_PORT_CENTER_FIXED_POINT: FixedPoint = [0.5001, 0.5001];

const SEGMENT_LENGTH_SQ_EPSILON = 1e-9;
const SNAP_PRIORITY_PENALTY_PX = 2;
const VERTEX_SNAP_PRIORITY = 2;
const OUTWARD_NORMAL_DOT_EPSILON = 1e-3;
const GRID_ALIGNMENT_EPSILON_PX = 0.01;

export type DimensionSnapKind =
  | "corner"
  | "midpoint"
  | "center"
  | "edge"
  | "vertex";

export interface DimensionSnapTarget {
  point: [number, number];
  element: NonDeleted<ExcalidrawBindableElement> | null;
  fixedPoint: FixedPoint | null;
  kind: DimensionSnapKind;
  distance: number;
}

const isEngineeringDimensionElement = (el: ExcalidrawElement): boolean => {
  const kind = getEngineeringData(el)?.kind;
  return (
    kind === "dimension_linear" ||
    kind === "dimension_angular" ||
    kind === "dimension_radial"
  );
};

const closestPointOnSegment = (
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): [number, number] => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < SEGMENT_LENGTH_SQ_EPSILON) {
    return [x1, y1];
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return [x1 + t * dx, y1 + t * dy];
};

const getBindableAnchors = (
  el: NonDeleted<ExcalidrawBindableElement>,
): readonly {
  ratio: readonly [number, number];
  kind: DimensionSnapKind;
  priority: number;
}[] => {
  if (getEngineeringData(el)?.kind === "symbol_port") {
    return [{ ratio: [0.5, 0.5], kind: "center", priority: -1 }];
  }
  if (el.type === "diamond") {
    return [
      { ratio: [0.5, 0], kind: "corner", priority: 0 },
      { ratio: [1, 0.5], kind: "corner", priority: 0 },
      { ratio: [0.5, 1], kind: "corner", priority: 0 },
      { ratio: [0, 0.5], kind: "corner", priority: 0 },
      { ratio: [0.75, 0.25], kind: "midpoint", priority: 1 },
      { ratio: [0.75, 0.75], kind: "midpoint", priority: 1 },
      { ratio: [0.25, 0.75], kind: "midpoint", priority: 1 },
      { ratio: [0.25, 0.25], kind: "midpoint", priority: 1 },
      { ratio: [0.5, 0.5], kind: "center", priority: 2 },
    ];
  }
  if (el.type === "ellipse") {
    return [
      { ratio: [0.5, 0], kind: "corner", priority: 0 },
      { ratio: [1, 0.5], kind: "corner", priority: 0 },
      { ratio: [0.5, 1], kind: "corner", priority: 0 },
      { ratio: [0, 0.5], kind: "corner", priority: 0 },
      { ratio: [0.5, 0.5], kind: "center", priority: 1 },
    ];
  }
  return [
    { ratio: [0, 0], kind: "corner", priority: 0 },
    { ratio: [1, 0], kind: "corner", priority: 0 },
    { ratio: [1, 1], kind: "corner", priority: 0 },
    { ratio: [0, 1], kind: "corner", priority: 0 },
    { ratio: [0.5, 0], kind: "midpoint", priority: 1 },
    { ratio: [1, 0.5], kind: "midpoint", priority: 1 },
    { ratio: [0.5, 1], kind: "midpoint", priority: 1 },
    { ratio: [0, 0.5], kind: "midpoint", priority: 1 },
    { ratio: [0.5, 0.5], kind: "center", priority: 2 },
  ];
};

const closestPointOnBindableOutlineLocal = (
  lx: number,
  ly: number,
  el: NonDeleted<ExcalidrawBindableElement>,
): [number, number] | null => {
  if (el.width <= 0 || el.height <= 0) {
    return null;
  }

  if (el.type === "ellipse") {
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const rx = el.width / 2;
    const ry = el.height / 2;
    if (rx < GEOMETRY_EPSILON || ry < GEOMETRY_EPSILON) {
      return null;
    }
    const theta = Math.atan2((ly - cy) / ry, (lx - cx) / rx);
    return [cx + rx * Math.cos(theta), cy + ry * Math.sin(theta)];
  }

  const segments: readonly [number, number, number, number][] =
    el.type === "diamond"
      ? [
          [el.x + el.width / 2, el.y, el.x + el.width, el.y + el.height / 2],
          [
            el.x + el.width,
            el.y + el.height / 2,
            el.x + el.width / 2,
            el.y + el.height,
          ],
          [el.x + el.width / 2, el.y + el.height, el.x, el.y + el.height / 2],
          [el.x, el.y + el.height / 2, el.x + el.width / 2, el.y],
        ]
      : [
          [el.x, el.y, el.x + el.width, el.y],
          [el.x + el.width, el.y, el.x + el.width, el.y + el.height],
          [el.x + el.width, el.y + el.height, el.x, el.y + el.height],
          [el.x, el.y + el.height, el.x, el.y],
        ];

  let bestPt: [number, number] | null = null;
  let bestDistSq = Infinity;
  for (const [x1, y1, x2, y2] of segments) {
    const pt = closestPointOnSegment(lx, ly, x1, y1, x2, y2);
    const dx = pt[0] - lx;
    const dy = pt[1] - ly;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestPt = pt;
    }
  }
  return bestPt;
};

const getLinearPointsGlobal = (
  el: ExcalidrawLinearElement,
  allVertices: boolean,
  elementsMap: ElementsMap,
): readonly [number, number][] => {
  if (el.points.length === 0) {
    return [];
  }
  const indices = allVertices
    ? el.points.map((_, idx) => idx)
    : el.points.length === 1
    ? [0]
    : [0, el.points.length - 1];
  if (!el.angle) {
    return indices.map((idx) => [
      el.x + el.points[idx][0],
      el.y + el.points[idx][1],
    ]);
  }
  let cx: number;
  let cy: number;
  if (el.points.length >= 2) {
    const [, , , , absCx, absCy] = getElementAbsoluteCoords(el, elementsMap);
    cx = absCx;
    cy = absCy;
  } else {
    cx = NaN;
    cy = NaN;
  }
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
    const [minX, minY, maxX, maxY] = getBoundsFromPoints(el.points);
    cx = el.x + (minX + maxX) / 2;
    cy = el.y + (minY + maxY) / 2;
  }
  const rotCenter = pointFrom<GlobalPoint>(cx, cy);
  return indices.map((idx) => {
    const rotated = pointRotateRads(
      pointFrom<GlobalPoint>(
        el.x + el.points[idx][0],
        el.y + el.points[idx][1],
      ),
      rotCenter,
      el.angle,
    );
    return [rotated[0], rotated[1]];
  });
};

/**
 * Finds the closest proximity snap target (shape corner, midpoint, center,
 * outline edge, symbol port, or line/wire vertex & segment) near `(sceneX, sceneY)`.
 */
export const findDimensionSnapTarget = (
  sceneX: number,
  sceneY: number,
  elements: readonly NonDeletedExcalidrawElement[],
  elementsMap: ElementsMap,
  zoom: number,
  excludeElementId?: string,
  opts?: {
    includeWireSegments?: boolean;
  },
): DimensionSnapTarget | null => {
  const safeZoom = Math.max(zoom, SNAP_MIN_ZOOM);
  const anchorThreshold = SNAP_ANCHOR_THRESHOLD_PX / safeZoom;
  const edgeThreshold = SNAP_EDGE_THRESHOLD_PX / safeZoom;

  let bestAnchor: { target: DimensionSnapTarget; score: number } | null = null;
  let bestEdge: DimensionSnapTarget | null = null;

  for (const el of elements) {
    if (
      el.isDeleted ||
      el.type === "selection" ||
      el.id === excludeElementId ||
      isEngineeringDimensionElement(el)
    ) {
      continue;
    }

    if (isBindableElement(el)) {
      const center = pointFrom<GlobalPoint>(
        el.x + el.width / 2,
        el.y + el.height / 2,
      );
      const halfSpan = el.angle
        ? Math.hypot(el.width, el.height) / 2
        : Math.max(el.width, el.height) / 2;
      if (
        sceneX < center[0] - halfSpan - anchorThreshold ||
        sceneX > center[0] + halfSpan + anchorThreshold ||
        sceneY < center[1] - halfSpan - anchorThreshold ||
        sceneY > center[1] + halfSpan + anchorThreshold
      ) {
        continue;
      }

      for (const candidate of getBindableAnchors(el)) {
        const localPt = pointFrom<GlobalPoint>(
          el.x + el.width * candidate.ratio[0],
          el.y + el.height * candidate.ratio[1],
        );
        const globalPt = el.angle
          ? pointRotateRads(localPt, center, el.angle)
          : localPt;
        const dist = Math.hypot(globalPt[0] - sceneX, globalPt[1] - sceneY);
        if (dist <= anchorThreshold) {
          const score =
            dist + candidate.priority * (SNAP_PRIORITY_PENALTY_PX / safeZoom);
          if (!bestAnchor || score < bestAnchor.score) {
            bestAnchor = {
              score,
              target: {
                point: [globalPt[0], globalPt[1]],
                element: el,
                fixedPoint: [candidate.ratio[0], candidate.ratio[1]],
                kind: candidate.kind,
                distance: dist,
              },
            };
          }
        }
      }

      if (getEngineeringData(el)?.kind !== "symbol_port") {
        const localPointer = el.angle
          ? pointRotateRads(
              pointFrom<GlobalPoint>(sceneX, sceneY),
              center,
              -el.angle as Radians,
            )
          : pointFrom<GlobalPoint>(sceneX, sceneY);
        const localOutline = closestPointOnBindableOutlineLocal(
          localPointer[0],
          localPointer[1],
          el,
        );
        if (localOutline) {
          const globalOutline = el.angle
            ? pointRotateRads(
                pointFrom<GlobalPoint>(localOutline[0], localOutline[1]),
                center,
                el.angle,
              )
            : pointFrom<GlobalPoint>(localOutline[0], localOutline[1]);
          const dist = Math.hypot(
            globalOutline[0] - sceneX,
            globalOutline[1] - sceneY,
          );
          if (
            dist <= edgeThreshold &&
            (!bestEdge || dist < bestEdge.distance)
          ) {
            bestEdge = {
              point: [globalOutline[0], globalOutline[1]],
              element: el,
              fixedPoint: [
                el.width > GEOMETRY_EPSILON
                  ? (localOutline[0] - el.x) / el.width
                  : 0.5,
                el.height > GEOMETRY_EPSILON
                  ? (localOutline[1] - el.y) / el.height
                  : 0.5,
              ],
              kind: "edge",
              distance: dist,
            };
          }
        }
      }
      continue;
    }

    if (isLinearElement(el)) {
      const includeSegments = Boolean(opts?.includeWireSegments);
      const pts = getLinearPointsGlobal(el, includeSegments, elementsMap);
      for (const pt of pts) {
        const dist = Math.hypot(pt[0] - sceneX, pt[1] - sceneY);
        if (dist <= anchorThreshold) {
          const score =
            dist + VERTEX_SNAP_PRIORITY * (SNAP_PRIORITY_PENALTY_PX / safeZoom);
          if (!bestAnchor || score < bestAnchor.score) {
            bestAnchor = {
              score,
              target: {
                point: [pt[0], pt[1]],
                element: null,
                fixedPoint: null,
                kind: "vertex",
                distance: dist,
              },
            };
          }
        }
      }

      if (includeSegments && pts.length >= 2) {
        for (let i = 0; i < pts.length - 1; i++) {
          const segPt = closestPointOnSegment(
            sceneX,
            sceneY,
            pts[i][0],
            pts[i][1],
            pts[i + 1][0],
            pts[i + 1][1],
          );
          const dist = Math.hypot(segPt[0] - sceneX, segPt[1] - sceneY);
          if (
            dist <= edgeThreshold &&
            (!bestEdge || dist < bestEdge.distance)
          ) {
            bestEdge = {
              point: segPt,
              element: null,
              fixedPoint: null,
              kind: "edge",
              distance: dist,
            };
          }
        }
      }
    }
  }

  return bestAnchor?.target ?? bestEdge ?? null;
};

/**
 * Picks a signed perpendicular offset magnitude so a dimension attached along
 * a single shape's perimeter projects outward away from the shape's center.
 */
export const computeLinearDimensionOffsetForSnaps = (
  start: readonly [number, number],
  end: readonly [number, number],
  startElement: ExcalidrawBindableElement | null | undefined,
  endElement: ExcalidrawBindableElement | null | undefined,
  defaultMagnitude = DEFAULT_LINEAR_DIMENSION_OFFSET_PX,
): number => {
  if (!startElement || !endElement || startElement.id !== endElement.id) {
    return defaultMagnitude;
  }
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const len = Math.hypot(dx, dy);
  if (len < GEOMETRY_EPSILON) {
    return defaultMagnitude;
  }
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (start[0] + end[0]) / 2;
  const midY = (start[1] + end[1]) / 2;
  const cx = startElement.x + startElement.width / 2;
  const cy = startElement.y + startElement.height / 2;
  const dot = (midX - cx) * nx + (midY - cy) * ny;
  if (dot < -OUTWARD_NORMAL_DOT_EPSILON) {
    return -defaultMagnitude;
  }
  return defaultMagnitude;
};

const isAlignedToGrid = (value: number, gridSize: number): boolean =>
  Math.abs(value - Math.round(value / gridSize) * gridSize) <=
  GRID_ALIGNMENT_EPSILON_PX;

/**
 * Picks a grid-snap anchor for dragged engineering schematic symbols using their
 * `symbol_port` center instead of the group's bounding box top-left, preferring a
 * port already aligned to the grid so dragging keeps ports locked onto grid lines.
 */
export const getEngineeringDragGridAnchor = (
  elements: readonly ExcalidrawElement[],
  gridSize: NullableGridSize,
): [number, number] | null => {
  if (!gridSize) {
    return null;
  }

  let firstPortCenter: [number, number] | null = null;
  for (const el of elements) {
    if (el.isDeleted || getEngineeringData(el)?.kind !== "symbol_port") {
      continue;
    }
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    if (isAlignedToGrid(cx, gridSize) && isAlignedToGrid(cy, gridSize)) {
      return [cx, cy];
    }
    if (!firstPortCenter) {
      firstPortCenter = [cx, cy];
    }
  }

  return firstPortCenter;
};
