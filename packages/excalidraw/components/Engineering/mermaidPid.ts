import {
  FONT_FAMILY,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  arrayToMap,
  cloneJSON,
  getSizeFromPoints,
  toBrandedType,
} from "@excalidraw/common";
import {
  LinearElementEditor,
  Scene,
  SYMBOL_PORT_CENTER_FIXED_POINT,
  bindBindingElementToFixedPoint,
  convertToExcalidrawElements,
  getBoundTextElement,
  isArrowElement,
  newTextElement,
  syncInvalidIndices,
  type ExcalidrawElementSkeleton,
  type RenderEnvironment,
} from "@excalidraw/element";
import {
  applyPidLabelToLayout,
  computeClickSchematicLayout,
  computeSchematicLayoutBounds,
  getMermaidFlowDirection,
  getPidSymbolById,
  getPidSymbolRotationForDirection,
  resolvePidMermaidNode,
  type PidSymbolDefinition,
} from "@excalidraw/engineering";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type {
  ExcalidrawArrowElement,
  ExcalidrawBindableElement,
  NonDeleted,
  NonDeletedExcalidrawElement,
  NonDeletedSceneElementsMap,
} from "@excalidraw/element/types";

import { buildSchematicElementsFromLayout } from "./schematicElements";

const EDGE_KEY_PROP = "__mermaidPidEdgeKey";
const DEFAULT_MERMAID_NODE_WIDTH_PX = 100;
const DEFAULT_MERMAID_NODE_HEIGHT_PX = 60;
const MERMAID_VERTICAL_PORT_MARGIN_PX = 10;
const MERMAID_DESC_LABEL_GAP_PX = 6;
const MERMAID_DESC_FONT_SIZE_PX = 12;

interface ReplacedPidNode {
  symbol: PidSymbolDefinition;
  center: [number, number];
  ports: NonDeleted<ExcalidrawBindableElement>[];
}

interface EdgeRebindMeta {
  startVertexId: string | null;
  endVertexId: string | null;
  origStartWorld: [number, number];
  origEndWorld: [number, number];
}

const getRawSkeletonLabelText = (skeleton: Record<string, any>): string => {
  const raw = skeleton?.label?.text;
  return typeof raw === "string" ? raw : "";
};

const getSkeletonWorldPoints = (
  skeleton: Record<string, any>,
): [number, number][] => {
  const baseX = typeof skeleton.x === "number" ? skeleton.x : 0;
  const baseY = typeof skeleton.y === "number" ? skeleton.y : 0;
  if (Array.isArray(skeleton.points) && skeleton.points.length >= 2) {
    return skeleton.points.map(([lx, ly]: [number, number]) => [
      baseX + lx,
      baseY + ly,
    ]);
  }
  const w =
    typeof skeleton.width === "number"
      ? skeleton.width
      : DEFAULT_MERMAID_NODE_WIDTH_PX;
  const h = typeof skeleton.height === "number" ? skeleton.height : 0;
  return [
    [baseX, baseY],
    [baseX + w, baseY + h],
  ];
};

const pickBestPort = (
  node: ReplacedPidNode,
  role: "start" | "end",
  edgeEndpoint: readonly [number, number],
  oppositePoint: readonly [number, number],
): NonDeleted<ExcalidrawBindableElement> | null => {
  const { ports, symbol, center } = node;
  if (ports.length === 0) {
    return null;
  }

  // Vertical tanks have top (0) and bottom (1) ports. Prefer top for incoming
  // flows and bottom for outgoing flows unless the neighbor sits on the reverse side.
  if (symbol.id === "tank" && ports.length >= 2) {
    if (
      role === "end" &&
      oppositePoint[1] <= center[1] + MERMAID_VERTICAL_PORT_MARGIN_PX
    ) {
      return ports[0];
    }
    if (
      role === "start" &&
      oppositePoint[1] >= center[1] - MERMAID_VERTICAL_PORT_MARGIN_PX
    ) {
      return ports[1];
    }
  }

  let bestIdx = 0;
  let bestDist = Infinity;
  let bestOppDist = Infinity;
  const preferredIdx = role === "start" && ports.length > 1 ? 1 : 0;

  ports.forEach((port, idx) => {
    const px = port.x + port.width / 2;
    const py = port.y + port.height / 2;
    const dist = Math.hypot(px - edgeEndpoint[0], py - edgeEndpoint[1]);
    const oppDist = Math.hypot(px - oppositePoint[0], py - oppositePoint[1]);

    if (dist + 1 < bestDist) {
      bestIdx = idx;
      bestDist = dist;
      bestOppDist = oppDist;
    } else if (Math.abs(dist - bestDist) <= 1) {
      if (oppDist + 1 < bestOppDist) {
        bestIdx = idx;
        bestDist = dist;
        bestOppDist = oppDist;
      } else if (Math.abs(oppDist - bestOppDist) <= 1 && idx === preferredIdx) {
        bestIdx = idx;
        bestDist = dist;
        bestOppDist = oppDist;
      }
    }
  });

  return ports[bestIdx];
};

const getPortCenter = (port: ExcalidrawBindableElement): [number, number] => [
  port.x + port.width / 2,
  port.y + port.height / 2,
];

const updateArrowWorldEndpoints = (
  worldPts: [number, number][],
  newStart: readonly [number, number] | null,
  newEnd: readonly [number, number] | null,
): [number, number][] => {
  const pts: [number, number][] = worldPts.map(([x, y]) => [x, y]);
  const ORTHO_EPS = 1;

  if (newStart) {
    const oldStart = pts[0];
    if (pts.length >= 3) {
      const p1 = pts[1];
      const p2 = pts[2];
      const firstHoriz = Math.abs(oldStart[1] - p1[1]) <= ORTHO_EPS;
      const firstVert = Math.abs(oldStart[0] - p1[0]) <= ORTHO_EPS;
      const secondVert = Math.abs(p1[0] - p2[0]) <= ORTHO_EPS;
      const secondHoriz = Math.abs(p1[1] - p2[1]) <= ORTHO_EPS;
      if (firstHoriz && secondVert) {
        pts[1] = [p1[0], newStart[1]];
      } else if (firstVert && secondHoriz) {
        pts[1] = [newStart[0], p1[1]];
      }
    }
    pts[0] = [newStart[0], newStart[1]];
  }

  if (newEnd) {
    const lastIdx = pts.length - 1;
    const oldEnd = pts[lastIdx];
    if (pts.length >= 3) {
      const prev = pts[lastIdx - 1];
      const prev2 = pts[lastIdx - 2];
      const lastHoriz = Math.abs(prev[1] - oldEnd[1]) <= ORTHO_EPS;
      const lastVert = Math.abs(prev[0] - oldEnd[0]) <= ORTHO_EPS;
      const prevVert = Math.abs(prev2[0] - prev[0]) <= ORTHO_EPS;
      const prevHoriz = Math.abs(prev2[1] - prev[1]) <= ORTHO_EPS;
      if (lastHoriz && prevVert) {
        pts[lastIdx - 1] = [prev[0], newEnd[1]];
      } else if (lastVert && prevHoriz) {
        pts[lastIdx - 1] = [newEnd[0], prev[1]];
      }
    }
    pts[lastIdx] = [newEnd[0], newEnd[1]];
  }

  // Deduplicate adjacent coincident interior points while keeping >= 2 endpoints
  const deduped: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = deduped[deduped.length - 1];
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= 0.5) {
      deduped.push(pts[i]);
    }
  }
  const lastPt = pts[pts.length - 1];
  if (
    deduped.length < 2 ||
    Math.hypot(
      lastPt[0] - deduped[deduped.length - 1][0],
      lastPt[1] - deduped[deduped.length - 1][1],
    ) >= 0.5
  ) {
    deduped.push(lastPt);
  } else if (deduped.length >= 2) {
    deduped[deduped.length - 1] = lastPt;
  }

  return deduped;
};

/**
 * Post-processes Mermaid flowchart element skeletons for `%% pid` diagrams,
 * replacing matched vertices with grouped `eng-excalidraw` P&ID symbols,
 * snap ports, ISO 10628 tags/subtitles, and `wire` pipe bindings.
 */
export const convertPidMermaidElements = (
  skeletons: readonly ExcalidrawElementSkeleton[],
  mermaidDefinition: string,
  opts?: {
    renderEnvironment?: RenderEnvironment;
    roughness?: number;
  },
): readonly NonDeletedExcalidrawElement[] => {
  const direction = getMermaidFlowDirection(mermaidDefinition);
  const rawSkeletons = skeletons as readonly Record<string, any>[];

  // Identify titled subgraph containers & swimlanes so we never replace them.
  const subgraphIds = new Set<string>();
  const doubleCircleInnerByGroupId = new Map<string, Record<string, any>>();

  for (const sk of rawSkeletons) {
    if (typeof sk.id === "string" && sk.id.endsWith("__title")) {
      subgraphIds.add(sk.id.slice(0, -"__title".length));
    }
    if (
      !sk.id &&
      sk.type === "ellipse" &&
      Array.isArray(sk.groupIds) &&
      sk.groupIds.length > 0
    ) {
      for (const gid of sk.groupIds) {
        if (typeof gid === "string" && gid.startsWith("doublecircle_")) {
          doubleCircleInnerByGroupId.set(gid, sk);
        }
      }
    }
  }

  const replacedNodes = new Map<string, ReplacedPidNode>();
  const excludedSkeletons = new Set<Record<string, any>>();
  const allSymbolElements: NonDeletedExcalidrawElement[] = [];

  for (const sk of rawSkeletons) {
    if (
      sk.type !== "rectangle" &&
      sk.type !== "ellipse" &&
      sk.type !== "diamond"
    ) {
      continue;
    }
    if (typeof sk.id !== "string" || !sk.id) {
      continue;
    }
    if (sk.id.endsWith("__title") || subgraphIds.has(sk.id)) {
      continue;
    }

    let doubleCircleInner: Record<string, any> | undefined;
    if (sk.type === "ellipse" && Array.isArray(sk.groupIds)) {
      for (const gid of sk.groupIds) {
        const inner = doubleCircleInnerByGroupId.get(gid);
        if (inner) {
          doubleCircleInner = inner;
          break;
        }
      }
    }

    // Untitled subgraphs have no `label` property on their container skeleton.
    if (!("label" in sk) && !doubleCircleInner) {
      continue;
    }

    const rawLabel = doubleCircleInner
      ? getRawSkeletonLabelText(doubleCircleInner)
      : getRawSkeletonLabelText(sk);

    const resolved = resolvePidMermaidNode(sk.id, rawLabel);
    if (!resolved) {
      continue;
    }

    const symbol = getPidSymbolById(resolved.symbolId);
    if (!symbol) {
      continue;
    }

    excludedSkeletons.add(sk);
    if (doubleCircleInner) {
      excludedSkeletons.add(doubleCircleInner);
    }

    const boxX = typeof sk.x === "number" ? sk.x : 0;
    const boxY = typeof sk.y === "number" ? sk.y : 0;
    const boxW =
      typeof sk.width === "number" ? sk.width : DEFAULT_MERMAID_NODE_WIDTH_PX;
    const boxH =
      typeof sk.height === "number"
        ? sk.height
        : DEFAULT_MERMAID_NODE_HEIGHT_PX;
    const cx = boxX + boxW / 2;
    const cy = boxY + boxH / 2;

    const rotationRad = getPidSymbolRotationForDirection(symbol, direction);
    let layout = computeClickSchematicLayout(
      symbol,
      cx - symbol.width / 2,
      cy - symbol.height / 2,
      rotationRad,
    );
    if (resolved.designator) {
      layout = applyPidLabelToLayout(layout, resolved.designator);
    }

    const strokeColor =
      typeof sk.strokeColor === "string" && sk.strokeColor !== "transparent"
        ? sk.strokeColor
        : "#1e1e1e";

    const built = buildSchematicElementsFromLayout({
      layout,
      symbolId: symbol.id,
      strokeColor,
      strokeWidth: 2,
      roughness: opts?.roughness ?? 0,
      opacity: 100,
      fillStyle: "solid",
      renderEnvironment: opts?.renderEnvironment,
    });

    allSymbolElements.push(...built.elements);

    if (resolved.description) {
      const bounds = computeSchematicLayoutBounds(layout);
      const descCenterX = bounds ? (bounds.minX + bounds.maxX) / 2 : cx;
      const descTopY = bounds
        ? bounds.maxY + MERMAID_DESC_LABEL_GAP_PX
        : cy + symbol.height / 2 + MERMAID_DESC_LABEL_GAP_PX;
      const descEl = newTextElement({
        x: descCenterX,
        y: descTopY,
        text: resolved.description,
        fontSize: MERMAID_DESC_FONT_SIZE_PX,
        fontFamily: FONT_FAMILY.Cascadia,
        strokeColor,
        textAlign: TEXT_ALIGN.CENTER,
        verticalAlign: VERTICAL_ALIGN.TOP,
        groupIds: [built.groupId],
        locked: false,
        renderEnvironment: opts?.renderEnvironment,
      });
      allSymbolElements.push({
        ...descEl,
        x: descCenterX - descEl.width / 2,
      });
    }

    replacedNodes.set(sk.id, {
      symbol,
      center: [cx, cy],
      ports: built.ports,
    });
  }

  if (replacedNodes.size === 0) {
    return convertToExcalidrawElements(
      skeletons as ExcalidrawElementSkeleton[],
      {
        regenerateIds: true,
        renderEnvironment: opts?.renderEnvironment,
      },
    );
  }

  let nextEdgeKey = 1;
  const edgeRebindMap = new Map<number, EdgeRebindMeta>();
  const remainingSkeletons: ExcalidrawElementSkeleton[] = [];

  for (const sk of rawSkeletons) {
    if (excludedSkeletons.has(sk)) {
      continue;
    }

    if (sk.type === "arrow") {
      const startId =
        typeof sk.start?.id === "string" ? sk.start.id : undefined;
      const endId = typeof sk.end?.id === "string" ? sk.end.id : undefined;
      const startReplaced = Boolean(startId && replacedNodes.has(startId));
      const endReplaced = Boolean(endId && replacedNodes.has(endId));

      if (startReplaced || endReplaced) {
        const edgeKey = nextEdgeKey;
        nextEdgeKey += 1;
        const worldPts = getSkeletonWorldPoints(sk);
        edgeRebindMap.set(edgeKey, {
          startVertexId: startReplaced && startId ? startId : null,
          endVertexId: endReplaced && endId ? endId : null,
          origStartWorld: worldPts[0],
          origEndWorld: worldPts[worldPts.length - 1],
        });

        const clonedArrow = cloneJSON(sk);
        if (startReplaced) {
          delete clonedArrow.start;
        }
        if (endReplaced) {
          delete clonedArrow.end;
        }
        clonedArrow.elbowed = false;
        clonedArrow.fixedSegments = null;
        clonedArrow.roundness = null;
        clonedArrow.customData = {
          ...(clonedArrow.customData ?? {}),
          engineering: { kind: "wire" },
          [EDGE_KEY_PROP]: edgeKey,
        };
        remainingSkeletons.push(clonedArrow as ExcalidrawElementSkeleton);
        continue;
      }
    }

    remainingSkeletons.push(sk as ExcalidrawElementSkeleton);
  }

  const baseElements = convertToExcalidrawElements(remainingSkeletons, {
    regenerateIds: true,
    renderEnvironment: opts?.renderEnvironment,
  });

  const combined = syncInvalidIndices([...baseElements, ...allSymbolElements]);
  const elementsMap = toBrandedType<NonDeletedSceneElementsMap>(
    arrayToMap(combined),
  );
  const scene = new Scene(elementsMap);

  for (const el of scene.getNonDeletedElements()) {
    if (!isArrowElement(el)) {
      continue;
    }
    const edgeKey = el.customData?.[EDGE_KEY_PROP];
    if (typeof edgeKey !== "number") {
      continue;
    }
    const meta = edgeRebindMap.get(edgeKey);
    if (!meta) {
      continue;
    }

    const startNode = meta.startVertexId
      ? replacedNodes.get(meta.startVertexId)
      : undefined;
    const endNode = meta.endVertexId
      ? replacedNodes.get(meta.endVertexId)
      : undefined;

    const sceneMap = scene.getNonDeletedElementsMap();
    const unreplacedStartEl =
      !startNode && el.startBinding
        ? sceneMap.get(el.startBinding.elementId)
        : undefined;
    const unreplacedEndEl =
      !endNode && el.endBinding
        ? sceneMap.get(el.endBinding.elementId)
        : undefined;

    const startOpposite: [number, number] = endNode
      ? endNode.center
      : unreplacedEndEl
      ? [
          unreplacedEndEl.x + unreplacedEndEl.width / 2,
          unreplacedEndEl.y + unreplacedEndEl.height / 2,
        ]
      : meta.origEndWorld;
    const endOpposite: [number, number] = startNode
      ? startNode.center
      : unreplacedStartEl
      ? [
          unreplacedStartEl.x + unreplacedStartEl.width / 2,
          unreplacedStartEl.y + unreplacedStartEl.height / 2,
        ]
      : meta.origStartWorld;

    const startPort = startNode
      ? pickBestPort(startNode, "start", meta.origStartWorld, startOpposite)
      : null;
    const endPort = endNode
      ? pickBestPort(endNode, "end", meta.origEndWorld, endOpposite)
      : null;

    const currentWorldPts: [number, number][] = el.points.map(([lx, ly]) => [
      el.x + lx,
      el.y + ly,
    ]);
    const nextWorldPts = updateArrowWorldEndpoints(
      currentWorldPts,
      startPort ? getPortCenter(startPort) : null,
      endPort ? getPortCenter(endPort) : null,
    );
    const [baseX, baseY] = nextWorldPts[0];
    const localPts: LocalPoint[] = nextWorldPts.map(([wx, wy]) =>
      pointFrom<LocalPoint>(wx - baseX, wy - baseY),
    );
    const size = getSizeFromPoints(localPts);

    const restCustomData = { ...(el.customData ?? {}) };
    delete restCustomData[EDGE_KEY_PROP];

    scene.mutateElement(el, {
      x: baseX,
      y: baseY,
      points: localPts,
      ...size,
      customData: {
        ...restCustomData,
        engineering: {
          kind: "wire",
          ...(el.elbowed ? { sharpElbow: true } : {}),
        },
      },
    });

    const latestMap = scene.getNonDeletedElementsMap();
    const latestArrow = (latestMap.get(el.id) ??
      el) as NonDeleted<ExcalidrawArrowElement>;

    if (startPort) {
      const latestPort = (latestMap.get(startPort.id) ??
        startPort) as NonDeleted<ExcalidrawBindableElement>;
      bindBindingElementToFixedPoint(
        latestArrow,
        latestPort,
        "start",
        SYMBOL_PORT_CENTER_FIXED_POINT,
        scene,
        "inside",
      );
    }

    if (endPort) {
      const updatedMap = scene.getNonDeletedElementsMap();
      const currentArrow = (updatedMap.get(el.id) ??
        latestArrow) as NonDeleted<ExcalidrawArrowElement>;
      const latestPort = (updatedMap.get(endPort.id) ??
        endPort) as NonDeleted<ExcalidrawBindableElement>;
      bindBindingElementToFixedPoint(
        currentArrow,
        latestPort,
        "end",
        SYMBOL_PORT_CENTER_FIXED_POINT,
        scene,
        "inside",
      );
    }

    const finalMap = scene.getNonDeletedElementsMap();
    const boundArrow = (finalMap.get(el.id) ?? el) as ExcalidrawArrowElement;
    const label = getBoundTextElement(boundArrow, finalMap);
    if (label) {
      scene.mutateElement(
        label,
        LinearElementEditor.getBoundTextElementPosition(
          boundArrow,
          label,
          finalMap,
        ),
      );
    }
  }

  return scene.getNonDeletedElements();
};
