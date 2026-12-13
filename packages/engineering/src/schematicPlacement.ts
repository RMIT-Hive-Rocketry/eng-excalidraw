import { GEOMETRY_EPSILON } from "./geometry";
import { formatPidBubbleTag } from "./pidSymbols";

import type {
  ResolvedSchematicLayout,
  ResolvedSchematicPrimitive,
  SchematicDragPlacement,
  SchematicLabelPlacement,
  SchematicSymbolDefinition,
} from "./types";

export const SCHEMATIC_DRAG_THRESHOLD = 12;
export const DEFAULT_ORTHOGONAL_SNAP_TOLERANCE_DEG = 4;

const POINT_MATCH_EPSILON = 0.5;
const DIRECTION_ALIGNMENT_COS_THRESHOLD = 0.99;
const TEXT_APPROX_CHAR_WIDTH_RATIO = 0.3;
const TEXT_APPROX_BASELINE_RATIO = 0.625;
const DEFAULT_ROTATABLE_BODY_RADIUS_PX = 28;
const PID_LABEL_BOX_GAP_PX = 8;
const PID_LABEL_BOX_HEIGHT_PX = 24;
const PID_LABEL_BOX_MIN_WIDTH_PX = 56;
const PID_LABEL_BOX_CHAR_WIDTH_PX = 11;
const PID_LABEL_BOX_PAD_X_PX = 22;
const PID_LABEL_FONT_SIZE_PX = 13;
const PID_BUBBLE_COMPACT_FONT_SIZE_PX = 12;
const PID_BUBBLE_COMPACT_TEXT_THRESHOLD = 3;
const PID_BUBBLE_TEXT_OFFSET_Y_PX = 12;
const PID_ANCHOR_LABEL_MIN_WIDTH_PX = 24;
const PID_ANCHOR_LABEL_CHAR_WIDTH_PX = 8.2;
const PID_ANCHOR_LABEL_HEIGHT_PX = 16;
const PID_ANCHOR_LABEL_GAP_PX = 6;
const PID_FALLBACK_LABEL_OFFSET_Y_PX = 14;

const distance = (a: readonly [number, number], b: readonly [number, number]) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]);

const isPointNear = (
  a: readonly [number, number],
  b: readonly [number, number],
  eps = POINT_MATCH_EPSILON,
): boolean => distance(a, b) <= eps;

const isDirectionAligned = (
  from: readonly [number, number],
  to: readonly [number, number],
  dir: readonly [number, number],
): boolean => {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  if (len <= GEOMETRY_EPSILON) {
    return false;
  }
  return (dx * dir[0] + dy * dir[1]) / len > DIRECTION_ALIGNMENT_COS_THRESHOLD;
};

const transformPoint = (
  lx: number,
  ly: number,
  originLocal: readonly [number, number],
  targetWorld: readonly [number, number],
  theta: number,
): [number, number] => {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const rx = lx - originLocal[0];
  const ry = ly - originLocal[1];
  return [
    targetWorld[0] + rx * cos - ry * sin,
    targetWorld[1] + rx * sin + ry * cos,
  ];
};

const estimateTextVisualCenter = (prim: {
  x: number;
  y: number;
  text: string;
  fontSize: number;
  textAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
}): [number, number] => {
  if (prim.textAlign === "center" && prim.verticalAlign === "middle") {
    return [prim.x, prim.y];
  }
  return [
    prim.x + prim.text.length * prim.fontSize * TEXT_APPROX_CHAR_WIDTH_RATIO,
    prim.y + prim.fontSize * TEXT_APPROX_BASELINE_RATIO,
  ];
};

/**
 * Snaps a dragged end point to exact horizontal or vertical alignment when
 * within `toleranceDeg` of a cardinal axis and longer than the drag threshold.
 */
export const snapDragEndToOrthogonal = (
  start: readonly [number, number],
  current: readonly [number, number],
  toleranceDeg = DEFAULT_ORTHOGONAL_SNAP_TOLERANCE_DEG,
): [number, number] => {
  const dx = current[0] - start[0];
  const dy = current[1] - start[1];
  if (Math.hypot(dx, dy) < SCHEMATIC_DRAG_THRESHOLD) {
    return [current[0], current[1]];
  }
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const tolRad = (toleranceDeg * Math.PI) / 180;
  if (Math.atan2(absDy, absDx) <= tolRad) {
    return [current[0], start[1]];
  }
  if (Math.atan2(absDx, absDy) <= tolRad) {
    return [start[0], current[1]];
  }
  return [current[0], current[1]];
};

/**
 * Produces the unmodified click-to-place layout anchored at `(originX, originY)`.
 */
export const computeClickSchematicLayout = (
  symbol: SchematicSymbolDefinition,
  originX: number,
  originY: number,
  rotationRad = 0,
): ResolvedSchematicLayout => {
  if (Math.abs(rotationRad) >= GEOMETRY_EPSILON) {
    return transformLayoutRigidly(
      symbol,
      [symbol.width / 2, symbol.height / 2],
      [originX + symbol.width / 2, originY + symbol.height / 2],
      rotationRad,
    );
  }
  const primitives: ResolvedSchematicPrimitive[] = symbol.primitives.map(
    (prim) => {
      if (prim.kind === "line") {
        return {
          kind: "line",
          points: prim.points.map(([px, py]) => [originX + px, originY + py]),
          polygon: prim.polygon,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
        };
      }
      if (prim.kind === "rectangle") {
        return {
          kind: "rectangle",
          cx: originX + prim.x + prim.width / 2,
          cy: originY + prim.y + prim.height / 2,
          width: prim.width,
          height: prim.height,
          angle: 0,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
          boundTextDefaults: prim.boundTextDefaults,
        };
      }
      if (prim.kind === "ellipse") {
        return {
          kind: "ellipse",
          cx: originX + prim.x + prim.width / 2,
          cy: originY + prim.y + prim.height / 2,
          width: prim.width,
          height: prim.height,
          angle: 0,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
          boundTextDefaults: prim.boundTextDefaults,
        };
      }
      if (prim.kind === "arrow") {
        return {
          kind: "arrow",
          points: prim.points.map(([px, py]) => [originX + px, originY + py]),
        };
      }
      return {
        kind: "text",
        cx: originX + prim.x,
        cy: originY + prim.y,
        text: prim.text,
        fontSize: prim.fontSize,
        textAlign: prim.textAlign,
        verticalAlign: prim.verticalAlign,
        centeredAtPoint: false,
      };
    },
  );

  const ports: [number, number][] = symbol.ports.map(([px, py]) => [
    originX + px,
    originY + py,
  ]);

  let labelPlacement: SchematicLabelPlacement | undefined;
  if (symbol.labelPlacement?.mode === "bubble_split") {
    labelPlacement = {
      ...symbol.labelPlacement,
      bubbleCenter: [
        originX + symbol.labelPlacement.bubbleCenter[0],
        originY + symbol.labelPlacement.bubbleCenter[1],
      ],
    };
  } else if (symbol.labelPlacement?.mode === "anchor") {
    labelPlacement = {
      mode: "anchor",
      point: [
        originX + symbol.labelPlacement.point[0],
        originY + symbol.labelPlacement.point[1],
      ],
      normal: symbol.labelPlacement.normal,
    };
  }

  return { primitives, ports, labelPlacement };
};

/**
 * Returns the EasyEDA-style placement focus anchor in symbol-local coordinates:
 * `ports[0]` (pin 1 / inlet nozzle / stem terminal / crosshair) or the symbol center.
 */
export const getSchematicPlacementAnchor = (
  symbol: SchematicSymbolDefinition,
): readonly [number, number] =>
  symbol.ports.length > 0
    ? symbol.ports[0]
    : [symbol.width / 2, symbol.height / 2];

/**
 * Produces a layout positioned so its placement anchor sits at `anchorWorld`,
 * rotating rigidly around that anchor point when `rotationRad` is non-zero.
 */
export const computeAnchoredSchematicLayout = (
  symbol: SchematicSymbolDefinition,
  anchorWorld: readonly [number, number],
  rotationRad = 0,
): ResolvedSchematicLayout => {
  const localAnchor = getSchematicPlacementAnchor(symbol);
  if (Math.abs(rotationRad) >= GEOMETRY_EPSILON) {
    return transformLayoutRigidly(
      symbol,
      localAnchor,
      anchorWorld,
      rotationRad,
    );
  }
  return computeClickSchematicLayout(
    symbol,
    anchorWorld[0] - localAnchor[0],
    anchorWorld[1] - localAnchor[1],
    0,
  );
};

const getDefaultDragPlacement = (
  symbol: SchematicSymbolDefinition,
): SchematicDragPlacement => {
  if (symbol.dragPlacement) {
    return symbol.dragPlacement;
  }
  if (symbol.ports.length >= 2) {
    return {
      mode: "inline",
      startAnchor: symbol.ports[0],
      endAnchor: symbol.ports[1],
    };
  }
  return { mode: "rotate" };
};

const transformLayoutRigidly = (
  symbol: SchematicSymbolDefinition,
  localOrigin: readonly [number, number],
  worldTarget: readonly [number, number],
  theta: number,
  localPointsOverride?: Map<number, [number, number][]>,
  extraLocalLines: readonly {
    points: readonly [number, number][];
    strokeStyle?: "solid" | "dashed" | "dotted";
  }[] = [],
  localPorts: readonly [number, number][] = symbol.ports.map(([px, py]) => [
    px,
    py,
  ]),
): ResolvedSchematicLayout => {
  const primitives: ResolvedSchematicPrimitive[] = symbol.primitives.map(
    (prim, index) => {
      if (prim.kind === "line") {
        const sourcePoints = localPointsOverride?.get(index) ?? prim.points;
        return {
          kind: "line",
          points: sourcePoints.map(([px, py]) =>
            transformPoint(px, py, localOrigin, worldTarget, theta),
          ),
          polygon: prim.polygon,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
        };
      }
      if (prim.kind === "rectangle") {
        const [cx, cy] = transformPoint(
          prim.x + prim.width / 2,
          prim.y + prim.height / 2,
          localOrigin,
          worldTarget,
          theta,
        );
        return {
          kind: "rectangle",
          cx,
          cy,
          width: prim.width,
          height: prim.height,
          angle: theta,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
          boundTextDefaults: prim.boundTextDefaults,
        };
      }
      if (prim.kind === "ellipse") {
        const [cx, cy] = transformPoint(
          prim.x + prim.width / 2,
          prim.y + prim.height / 2,
          localOrigin,
          worldTarget,
          theta,
        );
        return {
          kind: "ellipse",
          cx,
          cy,
          width: prim.width,
          height: prim.height,
          angle:
            Math.abs(prim.width - prim.height) < GEOMETRY_EPSILON ? 0 : theta,
          filled: prim.filled,
          strokeStyle: prim.strokeStyle,
          boundTextDefaults: prim.boundTextDefaults,
        };
      }
      if (prim.kind === "arrow") {
        return {
          kind: "arrow",
          points: prim.points.map(([px, py]) =>
            transformPoint(px, py, localOrigin, worldTarget, theta),
          ),
        };
      }
      const [lcx, lcy] = estimateTextVisualCenter(prim);
      const [cx, cy] = transformPoint(
        lcx,
        lcy,
        localOrigin,
        worldTarget,
        theta,
      );
      return {
        kind: "text",
        cx,
        cy,
        text: prim.text,
        fontSize: prim.fontSize,
        textAlign: prim.textAlign,
        verticalAlign: prim.verticalAlign,
        centeredAtPoint: true,
      };
    },
  );

  for (const extra of extraLocalLines) {
    primitives.push({
      kind: "line",
      points: extra.points.map(([px, py]) =>
        transformPoint(px, py, localOrigin, worldTarget, theta),
      ),
      strokeStyle: extra.strokeStyle,
    });
  }

  const ports: [number, number][] = localPorts.map(([px, py]) =>
    transformPoint(px, py, localOrigin, worldTarget, theta),
  );

  let labelPlacement: SchematicLabelPlacement | undefined;
  if (symbol.labelPlacement?.mode === "bubble_split") {
    labelPlacement = {
      ...symbol.labelPlacement,
      bubbleCenter: transformPoint(
        symbol.labelPlacement.bubbleCenter[0],
        symbol.labelPlacement.bubbleCenter[1],
        localOrigin,
        worldTarget,
        theta,
      ),
    };
  } else if (symbol.labelPlacement?.mode === "anchor") {
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const rawNormal = symbol.labelPlacement.normal;
    labelPlacement = {
      mode: "anchor",
      point: transformPoint(
        symbol.labelPlacement.point[0],
        symbol.labelPlacement.point[1],
        localOrigin,
        worldTarget,
        theta,
      ),
      normal: rawNormal
        ? [
            rawNormal[0] * cos - rawNormal[1] * sin,
            rawNormal[0] * sin + rawNormal[1] * cos,
          ]
        : undefined,
    };
  }

  return { primitives, ports, labelPlacement };
};

/**
 * Computes world-space geometry and port positions for a Falstad-style
 * click-and-drag symbol placement from `start` to `end`.
 */
export const computeDraggedSchematicLayout = (
  symbol: SchematicSymbolDefinition,
  start: readonly [number, number],
  end: readonly [number, number],
  gridSize?: number | null,
): ResolvedSchematicLayout => {
  const dragDx = end[0] - start[0];
  const dragDy = end[1] - start[1];
  const dragLen = Math.hypot(dragDx, dragDy);

  if (dragLen < GEOMETRY_EPSILON) {
    return computeClickSchematicLayout(
      symbol,
      start[0] - symbol.width / 2,
      start[1] - symbol.height / 2,
    );
  }

  const dragAngle = Math.atan2(dragDy, dragDx);
  const dragMid: [number, number] = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
  ];
  const placement = getDefaultDragPlacement(symbol);

  if (placement.mode === "rotate") {
    const theta = dragAngle - (placement.referenceAngle ?? 0);
    return transformLayoutRigidly(
      symbol,
      [symbol.width / 2, symbol.height / 2],
      dragMid,
      theta,
    );
  }

  if (placement.mode === "inline") {
    const { startAnchor, endAnchor } = placement;
    const nativeDx = endAnchor[0] - startAnchor[0];
    const nativeDy = endAnchor[1] - startAnchor[1];
    const L0 = Math.hypot(nativeDx, nativeDy);
    if (L0 < GEOMETRY_EPSILON) {
      return computeClickSchematicLayout(
        symbol,
        dragMid[0] - symbol.width / 2,
        dragMid[1] - symbol.height / 2,
      );
    }

    const uLocal: [number, number] = [nativeDx / L0, nativeDy / L0];
    const negULocal: [number, number] = [-uLocal[0], -uLocal[1]];
    const uWorld: [number, number] = [dragDx / dragLen, dragDy / dragLen];
    const nativeAngle = Math.atan2(nativeDy, nativeDx);
    let theta = dragAngle - nativeAngle;
    let flipped = false;
    if (placement.nonPolarized && Math.cos(theta) < -GEOMETRY_EPSILON) {
      theta = Math.atan2(Math.sin(theta + Math.PI), Math.cos(theta + Math.PI));
      flipped = true;
    }
    if (Math.abs(theta) < GEOMETRY_EPSILON) {
      theta = 0;
    }

    const activeGrid =
      typeof gridSize === "number" && Number.isFinite(gridSize) && gridSize > 0
        ? gridSize
        : null;
    const isCardinalDrag =
      Math.abs(dragDx) < GEOMETRY_EPSILON ||
      Math.abs(dragDy) < GEOMETRY_EPSILON;
    const rawMinSpan = placement.minSpan ?? L0;
    const effectiveMinSpan =
      activeGrid && isCardinalDrag
        ? Math.ceil((rawMinSpan - GEOMETRY_EPSILON) / activeGrid) * activeGrid
        : rawMinSpan;
    const effectiveLen = Math.max(dragLen, effectiveMinSpan);

    // When a cardinal grid drag is shorter than the symbol's minimum span,
    // anchor the start port at `start` rather than centering on `dragMid` so
    // ports stay on exact grid intersections instead of shifting by half a cell.
    const worldStart: [number, number] =
      activeGrid && isCardinalDrag && dragLen < effectiveLen
        ? [start[0], start[1]]
        : [
            dragMid[0] - (uWorld[0] * effectiveLen) / 2,
            dragMid[1] - (uWorld[1] * effectiveLen) / 2,
          ];

    const startPortIndices = placement.startPortIndices ?? [0];
    const endPortIndices = placement.endPortIndices ?? [1];
    const startPortSet = new Set(startPortIndices);
    const endPortSet = new Set(endPortIndices);
    const hasUnextendedPort = symbol.ports.some(
      (_, idx) => !startPortSet.has(idx) && !endPortSet.has(idx),
    );
    const totalExt = effectiveLen - L0;
    let extStart = totalExt / 2;
    let extEnd = totalExt / 2;
    if (activeGrid && isCardinalDrag && hasUnextendedPort) {
      // Keep unextended perpendicular ports (e.g. MOSFET Gate, solenoid coil)
      // on grid intersections when totalExt / 2 would land on a half-grid offset.
      const snappedHalf =
        Math.floor(totalExt / 2 / activeGrid + GEOMETRY_EPSILON) * activeGrid;
      if (flipped) {
        extEnd = snappedHalf;
        extStart = totalExt - extEnd;
      } else {
        extStart = snappedHalf;
        extEnd = totalExt - extStart;
      }
    }
    const handledPortIndices = new Set<number>();

    const localPointsOverride = new Map<number, [number, number][]>();

    symbol.primitives.forEach((prim, primIdx) => {
      if (prim.kind !== "line" || prim.polygon || prim.points.length < 2) {
        return;
      }

      const origFirst = prim.points[0];
      const origSecond = prim.points[1];
      const origLast = prim.points[prim.points.length - 1];
      const origPrev = prim.points[prim.points.length - 2];

      let nextPoints: [number, number][] | null = null;
      const ensureMutable = () => {
        if (!nextPoints) {
          nextPoints = prim.points.map(([px, py]) => [px, py]);
        }
        return nextPoints;
      };

      // Check start vertex against original points before mutating
      for (const pIdx of startPortIndices) {
        const port = symbol.ports[pIdx];
        if (
          port &&
          isPointNear(origFirst, port) &&
          isDirectionAligned(origFirst, origSecond, uLocal)
        ) {
          ensureMutable()[0] = [
            origFirst[0] - uLocal[0] * extStart,
            origFirst[1] - uLocal[1] * extStart,
          ];
          handledPortIndices.add(pIdx);
        }
      }
      for (const pIdx of endPortIndices) {
        const port = symbol.ports[pIdx];
        if (
          port &&
          isPointNear(origFirst, port) &&
          isDirectionAligned(origFirst, origSecond, negULocal)
        ) {
          ensureMutable()[0] = [
            origFirst[0] + uLocal[0] * extEnd,
            origFirst[1] + uLocal[1] * extEnd,
          ];
          handledPortIndices.add(pIdx);
        }
      }

      // Check end vertex against original points before mutating
      const lastIdx = prim.points.length - 1;
      for (const pIdx of endPortIndices) {
        const port = symbol.ports[pIdx];
        if (
          port &&
          isPointNear(origLast, port) &&
          isDirectionAligned(origPrev, origLast, uLocal)
        ) {
          ensureMutable()[lastIdx] = [
            origLast[0] + uLocal[0] * extEnd,
            origLast[1] + uLocal[1] * extEnd,
          ];
          handledPortIndices.add(pIdx);
        }
      }
      for (const pIdx of startPortIndices) {
        const port = symbol.ports[pIdx];
        if (
          port &&
          isPointNear(origLast, port) &&
          isDirectionAligned(origPrev, origLast, negULocal)
        ) {
          ensureMutable()[lastIdx] = [
            origLast[0] - uLocal[0] * extStart,
            origLast[1] - uLocal[1] * extStart,
          ];
          handledPortIndices.add(pIdx);
        }
      }

      if (nextPoints) {
        localPointsOverride.set(primIdx, nextPoints);
      }
    });

    const localPorts: [number, number][] = symbol.ports.map(([px, py], idx) => {
      if (startPortSet.has(idx)) {
        return [px - uLocal[0] * extStart, py - uLocal[1] * extStart];
      }
      if (endPortSet.has(idx)) {
        return [px + uLocal[0] * extEnd, py + uLocal[1] * extEnd];
      }
      return [px, py];
    });

    const extraLocalLines: { points: readonly [number, number][] }[] = [];
    symbol.ports.forEach((origPort, idx) => {
      const needsStub =
        (startPortSet.has(idx) && extStart > 0.5) ||
        (endPortSet.has(idx) && extEnd > 0.5);
      if (needsStub && !handledPortIndices.has(idx)) {
        extraLocalLines.push({
          points: [localPorts[idx], origPort],
        });
      }
    });

    const localExtStart: [number, number] = [
      startAnchor[0] - uLocal[0] * extStart,
      startAnchor[1] - uLocal[1] * extStart,
    ];
    const localExtEnd: [number, number] = [
      endAnchor[0] + uLocal[0] * extEnd,
      endAnchor[1] + uLocal[1] * extEnd,
    ];

    return transformLayoutRigidly(
      symbol,
      flipped ? localExtEnd : localExtStart,
      worldStart,
      theta,
      localPointsOverride,
      extraLocalLines,
      localPorts,
    );
  }

  // Stem mode (e.g. Ground, PT, TT, FT)
  const { terminalAnchor, bodyAnchor, keepBodyUpright, bodyRadius } = placement;
  const stemDx = bodyAnchor[0] - terminalAnchor[0];
  const stemDy = bodyAnchor[1] - terminalAnchor[1];
  const L0 = Math.hypot(stemDx, stemDy);
  if (L0 < GEOMETRY_EPSILON) {
    return computeClickSchematicLayout(
      symbol,
      start[0] - symbol.width / 2,
      start[1] - symbol.height / 2,
    );
  }

  if (keepBodyUpright) {
    const radius = bodyRadius ?? DEFAULT_ROTATABLE_BODY_RADIUS_PX;
    const uWorld: [number, number] = [dragDx / dragLen, dragDy / dragLen];
    const effectiveLen =
      dragLen >= radius + SCHEMATIC_DRAG_THRESHOLD ? dragLen : L0;
    const bodyWorld: [number, number] = [
      start[0] + uWorld[0] * effectiveLen,
      start[1] + uWorld[1] * effectiveLen,
    ];
    const deltaX = bodyWorld[0] - bodyAnchor[0];
    const deltaY = bodyWorld[1] - bodyAnchor[1];

    const primitives: ResolvedSchematicPrimitive[] = symbol.primitives.map(
      (prim) => {
        if (
          prim.kind === "line" &&
          !prim.polygon &&
          prim.points.length >= 2 &&
          (isPointNear(prim.points[0], terminalAnchor) ||
            isPointNear(prim.points[prim.points.length - 1], terminalAnchor))
        ) {
          return {
            kind: "line",
            points: [
              [start[0], start[1]],
              [
                bodyWorld[0] - uWorld[0] * radius,
                bodyWorld[1] - uWorld[1] * radius,
              ],
            ],
            strokeStyle: prim.strokeStyle,
          };
        }
        if (prim.kind === "line") {
          return {
            kind: "line",
            points: prim.points.map(([px, py]) => [px + deltaX, py + deltaY]),
            polygon: prim.polygon,
            filled: prim.filled,
            strokeStyle: prim.strokeStyle,
          };
        }
        if (prim.kind === "rectangle") {
          return {
            kind: "rectangle",
            cx: deltaX + prim.x + prim.width / 2,
            cy: deltaY + prim.y + prim.height / 2,
            width: prim.width,
            height: prim.height,
            angle: 0,
            filled: prim.filled,
            strokeStyle: prim.strokeStyle,
            boundTextDefaults: prim.boundTextDefaults,
          };
        }
        if (prim.kind === "ellipse") {
          return {
            kind: "ellipse",
            cx: deltaX + prim.x + prim.width / 2,
            cy: deltaY + prim.y + prim.height / 2,
            width: prim.width,
            height: prim.height,
            angle: 0,
            filled: prim.filled,
            strokeStyle: prim.strokeStyle,
            boundTextDefaults: prim.boundTextDefaults,
          };
        }
        if (prim.kind === "arrow") {
          return {
            kind: "arrow",
            points: prim.points.map(([px, py]) => [px + deltaX, py + deltaY]),
          };
        }
        return {
          kind: "text",
          cx: deltaX + prim.x,
          cy: deltaY + prim.y,
          text: prim.text,
          fontSize: prim.fontSize,
          textAlign: prim.textAlign,
          verticalAlign: prim.verticalAlign,
          centeredAtPoint: false,
        };
      },
    );

    const ports: [number, number][] = symbol.ports.map(([px, py], idx) =>
      idx === 0 || isPointNear([px, py], terminalAnchor)
        ? [start[0], start[1]]
        : [px + deltaX, py + deltaY],
    );

    let labelPlacement: SchematicLabelPlacement | undefined;
    if (symbol.labelPlacement?.mode === "bubble_split") {
      labelPlacement = {
        ...symbol.labelPlacement,
        bubbleCenter: [
          symbol.labelPlacement.bubbleCenter[0] + deltaX,
          symbol.labelPlacement.bubbleCenter[1] + deltaY,
        ],
      };
    } else if (symbol.labelPlacement?.mode === "anchor") {
      labelPlacement = {
        mode: "anchor",
        point: [
          symbol.labelPlacement.point[0] + deltaX,
          symbol.labelPlacement.point[1] + deltaY,
        ],
        normal: symbol.labelPlacement.normal,
      };
    }

    return { primitives, ports, labelPlacement };
  }

  // Rotating stem mode (e.g. Ground)
  const uLocal: [number, number] = [stemDx / L0, stemDy / L0];
  const nativeAngle = Math.atan2(stemDy, stemDx);
  const theta = dragAngle - nativeAngle;
  const effectiveLen = Math.max(dragLen, SCHEMATIC_DRAG_THRESHOLD);
  const extStart = effectiveLen - L0;
  const bodyWorld: [number, number] = [
    start[0] + Math.cos(dragAngle) * effectiveLen,
    start[1] + Math.sin(dragAngle) * effectiveLen,
  ];

  const localPointsOverride = new Map<number, [number, number][]>();
  symbol.primitives.forEach((prim, primIdx) => {
    if (prim.kind !== "line" || prim.polygon || prim.points.length < 2) {
      return;
    }
    const origFirst = prim.points[0];
    const origLast = prim.points[prim.points.length - 1];
    if (isPointNear(origFirst, terminalAnchor)) {
      const next = prim.points.map(([px, py]) => [px, py] as [number, number]);
      next[0] = [
        origFirst[0] - uLocal[0] * extStart,
        origFirst[1] - uLocal[1] * extStart,
      ];
      localPointsOverride.set(primIdx, next);
    } else if (isPointNear(origLast, terminalAnchor)) {
      const next = prim.points.map(([px, py]) => [px, py] as [number, number]);
      next[next.length - 1] = [
        origLast[0] - uLocal[0] * extStart,
        origLast[1] - uLocal[1] * extStart,
      ];
      localPointsOverride.set(primIdx, next);
    }
  });

  const localPorts: [number, number][] = symbol.ports.map(([px, py]) =>
    isPointNear([px, py], terminalAnchor)
      ? [px - uLocal[0] * extStart, py - uLocal[1] * extStart]
      : [px, py],
  );

  return transformLayoutRigidly(
    symbol,
    bodyAnchor,
    bodyWorld,
    theta,
    localPointsOverride,
    [],
    localPorts,
  );
};

export const computeSchematicLayoutBounds = (
  layout: ResolvedSchematicLayout,
): { minX: number; minY: number; maxX: number; maxY: number } | null => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includePoint = (x: number, y: number) => {
    if (x < minX) {
      minX = x;
    }
    if (y < minY) {
      minY = y;
    }
    if (x > maxX) {
      maxX = x;
    }
    if (y > maxY) {
      maxY = y;
    }
  };

  for (const prim of layout.primitives) {
    if (prim.kind === "line" || prim.kind === "arrow") {
      for (const [px, py] of prim.points) {
        includePoint(px, py);
      }
    } else if (prim.kind === "rectangle" || prim.kind === "ellipse") {
      const cos = Math.abs(Math.cos(prim.angle));
      const sin = Math.abs(Math.sin(prim.angle));
      const hx = (prim.width / 2) * cos + (prim.height / 2) * sin;
      const hy = (prim.width / 2) * sin + (prim.height / 2) * cos;
      includePoint(prim.cx - hx, prim.cy - hy);
      includePoint(prim.cx + hx, prim.cy + hy);
    } else if (prim.kind === "text") {
      includePoint(prim.cx, prim.cy - prim.fontSize / 2);
      includePoint(prim.cx, prim.cy + prim.fontSize / 2);
    }
  }

  if (!Number.isFinite(minX)) {
    return null;
  }

  return { minX, minY, maxX, maxY };
};

export const computePidLabelBox = (
  layout: ResolvedSchematicLayout,
  designator: string,
): { x: number; y: number; width: number; height: number } | null => {
  const bounds = computeSchematicLayoutBounds(layout);
  if (!bounds) {
    return null;
  }

  const gap = PID_LABEL_BOX_GAP_PX;
  const height = PID_LABEL_BOX_HEIGHT_PX;
  const width = Math.max(
    PID_LABEL_BOX_MIN_WIDTH_PX,
    Math.ceil(
      designator.length * PID_LABEL_BOX_CHAR_WIDTH_PX + PID_LABEL_BOX_PAD_X_PX,
    ),
  );
  const centerX = (bounds.minX + bounds.maxX) / 2;

  return {
    x: centerX - width / 2,
    y: bounds.maxY + gap,
    width,
    height,
  };
};

/**
 * Applies ISO 10628 P&ID label placement to a resolved schematic layout.
 * - `bubble_split`: draws a horizontal diameter line across instrumentation bubbles,
 *   places the function code in the upper half, and places the numeric loop tag below it.
 * - `anchor`: places an unboxed label inside vessels (`normal` omitted) or offset along
 *   the clear outward normal on valves/equipment.
 */
export const applyPidLabelToLayout = (
  layout: ResolvedSchematicLayout,
  designator: string,
): ResolvedSchematicLayout => {
  const placement = layout.labelPlacement;

  if (placement?.mode === "bubble_split") {
    const [cx, cy] = placement.bubbleCenter;
    const r = placement.bubbleRadius;
    const tag = formatPidBubbleTag(designator);

    if (placement.variant === "capacitive") {
      const filteredPrimitives: ResolvedSchematicPrimitive[] = [];
      for (const prim of layout.primitives) {
        // Strip old lower-half interior capacitor lines while keeping outer circle and stem
        if (
          prim.kind === "line" &&
          prim.points.every(([px, py]) => Math.hypot(px - cx, py - cy) < r - 1)
        ) {
          continue;
        }
        if (prim.kind === "text") {
          filteredPrimitives.push({
            ...prim,
            cx: cx - 8,
            cy: cy - PID_BUBBLE_TEXT_OFFSET_Y_PX,
            fontSize: PID_BUBBLE_COMPACT_FONT_SIZE_PX,
            textAlign: "center",
            verticalAlign: "middle",
            centeredAtPoint: true,
          });
          continue;
        }
        filteredPrimitives.push(prim);
      }

      filteredPrimitives.push(
        {
          kind: "line",
          points: [
            [cx + 3, cy - 12],
            [cx + 8, cy - 12],
          ],
        },
        {
          kind: "line",
          points: [
            [cx + 8, cy - 17],
            [cx + 8, cy - 7],
          ],
        },
        {
          kind: "line",
          points: [
            [cx + 12, cy - 17],
            [cx + 12, cy - 7],
          ],
        },
        {
          kind: "line",
          points: [
            [cx + 12, cy - 12],
            [cx + 17, cy - 12],
          ],
        },
        {
          kind: "line",
          points: [
            [cx - r, cy],
            [cx + r, cy],
          ],
        },
        {
          kind: "text",
          cx,
          cy: cy + PID_BUBBLE_TEXT_OFFSET_Y_PX,
          text: tag,
          fontSize: PID_LABEL_FONT_SIZE_PX,
          textAlign: "center",
          verticalAlign: "middle",
          centeredAtPoint: true,
          isPidLabel: true,
        },
      );

      return {
        ...layout,
        primitives: filteredPrimitives,
      };
    }

    const updatedPrimitives: ResolvedSchematicPrimitive[] =
      layout.primitives.map((prim) => {
        if (prim.kind === "text") {
          return {
            ...prim,
            cx,
            cy: cy - PID_BUBBLE_TEXT_OFFSET_Y_PX,
            fontSize:
              prim.text.length >= PID_BUBBLE_COMPACT_TEXT_THRESHOLD
                ? PID_BUBBLE_COMPACT_FONT_SIZE_PX
                : PID_LABEL_FONT_SIZE_PX,
            textAlign: "center",
            verticalAlign: "middle",
            centeredAtPoint: true,
          };
        }
        return prim;
      });

    updatedPrimitives.push(
      {
        kind: "line",
        points: [
          [cx - r, cy],
          [cx + r, cy],
        ],
      },
      {
        kind: "text",
        cx,
        cy: cy + PID_BUBBLE_TEXT_OFFSET_Y_PX,
        text: tag,
        fontSize: PID_LABEL_FONT_SIZE_PX,
        textAlign: "center",
        verticalAlign: "middle",
        centeredAtPoint: true,
        isPidLabel: true,
      },
    );

    return {
      ...layout,
      primitives: updatedPrimitives,
    };
  }

  let lx: number;
  let ly: number;

  if (placement?.mode === "anchor") {
    const [ax, ay] = placement.point;
    if (placement.normal) {
      const nLen = Math.hypot(placement.normal[0], placement.normal[1]) || 1;
      const nx = placement.normal[0] / nLen;
      const ny = placement.normal[1] / nLen;
      const textW = Math.max(
        PID_ANCHOR_LABEL_MIN_WIDTH_PX,
        designator.length * PID_ANCHOR_LABEL_CHAR_WIDTH_PX,
      );
      const textH = PID_ANCHOR_LABEL_HEIGHT_PX;
      const gap = PID_ANCHOR_LABEL_GAP_PX;
      const clearance =
        (textW / 2) * Math.abs(nx) + (textH / 2) * Math.abs(ny) + gap;
      lx = ax + nx * clearance;
      ly = ay + ny * clearance;
    } else {
      lx = ax;
      ly = ay;
    }
  } else {
    const bounds = computeSchematicLayoutBounds(layout);
    if (!bounds) {
      return layout;
    }
    lx = (bounds.minX + bounds.maxX) / 2;
    ly = bounds.maxY + PID_FALLBACK_LABEL_OFFSET_Y_PX;
  }

  return {
    ...layout,
    primitives: [
      ...layout.primitives,
      {
        kind: "text",
        cx: lx,
        cy: ly,
        text: designator,
        fontSize: PID_LABEL_FONT_SIZE_PX,
        textAlign: "center",
        verticalAlign: "middle",
        centeredAtPoint: true,
        isPidLabel: true,
      },
    ],
  };
};
