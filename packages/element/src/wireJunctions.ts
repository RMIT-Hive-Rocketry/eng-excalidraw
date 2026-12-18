import { GEOMETRY_EPSILON, getEngineeringData } from "@excalidraw/engineering";
import { pointFrom, pointRotateRads, type GlobalPoint } from "@excalidraw/math";

import { isLinearElement } from "./typeChecks";

import type { ExcalidrawElement, ExcalidrawLinearElement } from "./types";

export interface WireJunctionDot {
  x: number;
  y: number;
  radius: number;
  strokeColor: string;
  opacity: number;
}

const ENDPOINT_TOLERANCE_PX = 3;
const MERGE_TOLERANCE_PX = 4;
const MIN_JUNCTION_DOT_RADIUS_PX = 3.5;
const JUNCTION_DOT_STROKE_SCALE = 1.5;
const JUNCTION_DOT_STROKE_OFFSET_PX = 1.5;
const DUPLICATE_VERTEX_EPSILON_PX = 1e-3;
const MIN_JUNCTION_BRANCH_COUNT = 3;
const DEFAULT_SYMBOL_PORT_STROKE_COLOR = "#1e1e1e";
const DEFAULT_SYMBOL_PORT_STROKE_WIDTH = 2;

const closestPointOnSegment = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): [number, number] => {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= GEOMETRY_EPSILON) {
    return [ax, ay];
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return [ax + t * dx, ay + t * dy];
};

const getWireVerticesGlobal = (
  el: ExcalidrawLinearElement,
): readonly [number, number][] => {
  if (el.points.length === 0) {
    return [];
  }
  if (!el.angle) {
    return el.points.map(([px, py]) => [el.x + px, el.y + py]);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of el.points) {
    if (px < minX) {
      minX = px;
    }
    if (py < minY) {
      minY = py;
    }
    if (px > maxX) {
      maxX = px;
    }
    if (py > maxY) {
      maxY = py;
    }
  }
  const rotCenter = pointFrom<GlobalPoint>(
    el.x + (minX + maxX) / 2,
    el.y + (minY + maxY) / 2,
  );
  return el.points.map(([px, py]) => {
    const rotated = pointRotateRads(
      pointFrom<GlobalPoint>(el.x + px, el.y + py),
      rotCenter,
      el.angle,
    );
    return [rotated[0], rotated[1]];
  });
};

interface ExtractedWire {
  id: string;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  start: [number, number];
  end: [number, number];
  vertices: readonly [number, number][];
  segments: readonly (readonly [[number, number], [number, number]])[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface ExtractedSymbolPort {
  id: string;
  symbolKey: string;
  x: number;
  y: number;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
}

interface JunctionCandidate {
  x: number;
  y: number;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
}

const computeDotRadius = (strokeWidth: number): number =>
  Math.max(
    MIN_JUNCTION_DOT_RADIUS_PX,
    strokeWidth * JUNCTION_DOT_STROKE_SCALE + JUNCTION_DOT_STROKE_OFFSET_PX,
  );

interface CachedElementEntry {
  elementRef: WeakRef<ExcalidrawElement>;
  version: number;
  versionNonce: number;
}

interface CachedStyleEntry {
  groupId: string;
  elementRef: WeakRef<ExcalidrawElement> | null;
  version: number;
  versionNonce: number;
}

interface WireJunctionCacheEntry {
  tracked: readonly CachedElementEntry[];
  styleEntries: readonly CachedStyleEntry[];
  dots: readonly WireJunctionDot[];
}

const EMPTY_WIRE_JUNCTION_DOTS: readonly WireJunctionDot[] = [];

const wireJunctionCache = new WeakMap<
  ExcalidrawElement,
  WireJunctionCacheEntry
>();

/**
 * Computes rendered-only junction dot positions where wire/pipe objects and
 * schematic `symbol_port`s form electrical/P&ID connections (T-junctions or 3+
 * branch nodes). Mid-segment crossings (`+`) and 2-branch bends/splices are
 * intentionally omitted.
 */
export const computeWireJunctionDots = (
  elements: Iterable<ExcalidrawElement>,
): readonly WireJunctionDot[] => {
  let firstTracked: ExcalidrawElement | null = null;
  let prev: WireJunctionCacheEntry | undefined;
  let prevTracked: readonly CachedElementEntry[] | undefined;
  let matchesPrev = false;
  let trackedCount = 0;
  let wireCount = 0;
  let portCount = 0;
  let trackedElements: ExcalidrawElement[] | null = null;
  let groupStyleMap: Map<string, ExcalidrawElement> | null = null;

  for (const el of elements) {
    if (el.isDeleted) {
      continue;
    }

    const engKind = getEngineeringData(el)?.kind;
    const isWire =
      isLinearElement(el) && el.points.length >= 2 && engKind === "wire";
    const isSymbolPort = engKind === "symbol_port";

    if (
      el.groupIds.length > 0 &&
      el.strokeColor !== "transparent" &&
      !isSymbolPort &&
      engKind !== "pid_label"
    ) {
      const groupId = el.groupIds[0];
      if (!groupStyleMap) {
        groupStyleMap = new Map();
      }
      const existing = groupStyleMap.get(groupId);
      if (!existing || (existing.type === "text" && el.type !== "text")) {
        groupStyleMap.set(groupId, el);
      }
    }

    if (!isWire && !isSymbolPort) {
      continue;
    }

    if (isWire) {
      wireCount += 1;
    } else {
      portCount += 1;
    }

    if (trackedCount === 0) {
      firstTracked = el;
      prev = wireJunctionCache.get(el);
      prevTracked = prev?.tracked;
      const firstCached = prevTracked?.[0];
      if (
        firstCached &&
        firstCached.elementRef.deref() === el &&
        firstCached.version === el.version &&
        firstCached.versionNonce === el.versionNonce
      ) {
        matchesPrev = true;
      } else {
        trackedElements = [el];
      }
    } else if (matchesPrev) {
      const cached = prevTracked![trackedCount];
      if (
        !cached ||
        cached.elementRef.deref() !== el ||
        cached.version !== el.version ||
        cached.versionNonce !== el.versionNonce
      ) {
        matchesPrev = false;
        trackedElements = prevTracked!
          .slice(0, trackedCount)
          .map((entry) => entry.elementRef.deref()!);
        trackedElements.push(el);
      }
    } else {
      trackedElements!.push(el);
    }

    trackedCount += 1;
  }

  if (
    (wireCount === 0 && portCount < MIN_JUNCTION_BRANCH_COUNT) ||
    (wireCount === 1 && portCount === 0)
  ) {
    if (firstTracked) {
      wireJunctionCache.delete(firstTracked);
    }
    return EMPTY_WIRE_JUNCTION_DOTS;
  }

  if (matchesPrev && prev && trackedCount === prevTracked!.length) {
    let stylesMatch = true;
    for (const styleEntry of prev.styleEntries) {
      const cur = groupStyleMap?.get(styleEntry.groupId);
      if (styleEntry.elementRef === null) {
        if (cur !== undefined) {
          stylesMatch = false;
          break;
        }
      } else {
        const cachedStyleEl = styleEntry.elementRef.deref();
        if (
          !cur ||
          !cachedStyleEl ||
          cur !== cachedStyleEl ||
          cur.version !== styleEntry.version ||
          cur.versionNonce !== styleEntry.versionNonce
        ) {
          stylesMatch = false;
          break;
        }
      }
    }
    if (stylesMatch) {
      return prev.dots;
    }
  }

  const activeElements =
    trackedElements ??
    prevTracked!
      .slice(0, trackedCount)
      .map((entry) => entry.elementRef.deref()!);

  const wires: ExtractedWire[] = [];
  const symbolPorts: ExtractedSymbolPort[] = [];
  const styleEntriesMap = new Map<string, CachedStyleEntry>();

  for (const el of activeElements) {
    if (getEngineeringData(el)?.kind === "symbol_port") {
      const groupId = el.groupIds[0];
      const styleEl = groupId ? groupStyleMap?.get(groupId) : undefined;
      if (groupId && !styleEntriesMap.has(groupId)) {
        styleEntriesMap.set(groupId, {
          groupId,
          elementRef: styleEl ? new WeakRef(styleEl) : null,
          version: styleEl?.version ?? 0,
          versionNonce: styleEl?.versionNonce ?? 0,
        });
      }
      const strokeColor = styleEl
        ? styleEl.strokeColor
        : el.strokeColor !== "transparent"
        ? el.strokeColor
        : DEFAULT_SYMBOL_PORT_STROKE_COLOR;
      const strokeWidth = styleEl
        ? styleEl.strokeWidth
        : el.strokeColor !== "transparent"
        ? el.strokeWidth
        : DEFAULT_SYMBOL_PORT_STROKE_WIDTH;
      const opacity = styleEl ? styleEl.opacity : el.opacity;
      symbolPorts.push({
        id: el.id,
        symbolKey: groupId ?? el.id,
        x: el.x + el.width / 2,
        y: el.y + el.height / 2,
        strokeColor,
        strokeWidth,
        opacity,
      });
      continue;
    }

    if (!isLinearElement(el)) {
      continue;
    }
    const vertices = getWireVerticesGlobal(el);
    if (vertices.length < 2) {
      continue;
    }

    const segments: [readonly [number, number], readonly [number, number]][] =
      [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const [vx, vy] = vertices[i];
      if (vx < minX) {
        minX = vx;
      }
      if (vy < minY) {
        minY = vy;
      }
      if (vx > maxX) {
        maxX = vx;
      }
      if (vy > maxY) {
        maxY = vy;
      }
      if (i > 0) {
        const prevPt = vertices[i - 1];
        if (
          Math.hypot(vx - prevPt[0], vy - prevPt[1]) >
          DUPLICATE_VERTEX_EPSILON_PX
        ) {
          segments.push([prevPt, vertices[i]]);
        }
      }
    }

    if (segments.length === 0) {
      continue;
    }

    wires.push({
      id: el.id,
      strokeColor: el.strokeColor,
      strokeWidth: el.strokeWidth,
      opacity: el.opacity,
      start: [vertices[0][0], vertices[0][1]],
      end: [vertices[vertices.length - 1][0], vertices[vertices.length - 1][1]],
      vertices,
      segments: segments as unknown as readonly (readonly [
        [number, number],
        [number, number],
      ])[],
      minX,
      minY,
      maxX,
      maxY,
    });
  }

  const styleEntries = Array.from(styleEntriesMap.values());
  const cacheAndReturn = (
    dots: readonly WireJunctionDot[],
  ): readonly WireJunctionDot[] => {
    if (firstTracked) {
      wireJunctionCache.set(firstTracked, {
        tracked: activeElements.map((element) => ({
          elementRef: new WeakRef(element),
          version: element.version,
          versionNonce: element.versionNonce,
        })),
        styleEntries,
        dots,
      });
    }
    return dots;
  };

  if (
    (wires.length === 0 && symbolPorts.length < MIN_JUNCTION_BRANCH_COUNT) ||
    (wires.length === 1 && symbolPorts.length === 0)
  ) {
    return cacheAndReturn(EMPTY_WIRE_JUNCTION_DOTS);
  }

  const candidates: JunctionCandidate[] = [];

  const pushInteriorWireJunction = (
    pt: readonly [number, number],
    excludeWireId: string | null,
    strokeColor: string | null,
    strokeWidth: number,
    opacity: number,
  ) => {
    for (const wireB of wires) {
      if (wireB.id === excludeWireId) {
        continue;
      }
      if (
        pt[0] < wireB.minX - ENDPOINT_TOLERANCE_PX ||
        pt[0] > wireB.maxX + ENDPOINT_TOLERANCE_PX ||
        pt[1] < wireB.minY - ENDPOINT_TOLERANCE_PX ||
        pt[1] > wireB.maxY + ENDPOINT_TOLERANCE_PX
      ) {
        continue;
      }

      let bestPt: [number, number] | null = null;
      let bestDist = ENDPOINT_TOLERANCE_PX;
      for (const [s0, s1] of wireB.segments) {
        const proj = closestPointOnSegment(
          pt[0],
          pt[1],
          s0[0],
          s0[1],
          s1[0],
          s1[1],
        );
        const dist = Math.hypot(pt[0] - proj[0], pt[1] - proj[1]);
        if (dist <= bestDist) {
          bestDist = dist;
          bestPt = proj;
        }
      }

      if (!bestPt) {
        continue;
      }

      const nearBStart =
        Math.hypot(bestPt[0] - wireB.start[0], bestPt[1] - wireB.start[1]) <=
        ENDPOINT_TOLERANCE_PX;
      const nearBEnd =
        Math.hypot(bestPt[0] - wireB.end[0], bestPt[1] - wireB.end[1]) <=
        ENDPOINT_TOLERANCE_PX;
      if (nearBStart || nearBEnd) {
        continue;
      }

      candidates.push({
        x: bestPt[0],
        y: bestPt[1],
        strokeColor: strokeColor ?? wireB.strokeColor,
        strokeWidth: Math.max(strokeWidth, wireB.strokeWidth),
        opacity: Math.min(opacity, wireB.opacity),
      });
    }
  };

  // Rule A: T-junctions where a wire endpoint or symbol port terminates on the interior of another wire
  for (const wireA of wires) {
    for (const pt of [wireA.start, wireA.end]) {
      pushInteriorWireJunction(
        pt,
        wireA.id,
        wireA.strokeColor,
        wireA.strokeWidth,
        wireA.opacity,
      );
    }
  }
  for (const port of symbolPorts) {
    pushInteriorWireJunction(
      [port.x, port.y],
      null,
      null,
      port.strokeWidth,
      port.opacity,
    );
  }

  // Rule B: 3+ branches (wire endpoints and/or distinct symbol ports) meeting at the same node
  type ClusterEntry =
    | { kind: "wire"; wire: ExtractedWire; point: [number, number] }
    | { kind: "port"; port: ExtractedSymbolPort; point: [number, number] };
  interface EndpointCluster {
    cx: number;
    cy: number;
    entries: ClusterEntry[];
  }
  const clusters: EndpointCluster[] = [];
  const addClusterPoint = (entry: ClusterEntry) => {
    const { point } = entry;
    let matched: EndpointCluster | null = null;
    let bestDist = ENDPOINT_TOLERANCE_PX;
    for (const cluster of clusters) {
      const dist = Math.hypot(point[0] - cluster.cx, point[1] - cluster.cy);
      if (dist <= bestDist) {
        bestDist = dist;
        matched = cluster;
      }
    }
    if (matched) {
      matched.entries.push(entry);
      const count = matched.entries.length;
      matched.cx =
        matched.entries.reduce((sum, e) => sum + e.point[0], 0) / count;
      matched.cy =
        matched.entries.reduce((sum, e) => sum + e.point[1], 0) / count;
    } else {
      clusters.push({
        cx: point[0],
        cy: point[1],
        entries: [entry],
      });
    }
  };

  for (const wire of wires) {
    addClusterPoint({ kind: "wire", wire, point: wire.start });
    addClusterPoint({ kind: "wire", wire, point: wire.end });
  }
  for (const port of symbolPorts) {
    addClusterPoint({ kind: "port", port, point: [port.x, port.y] });
  }

  for (const cluster of clusters) {
    if (cluster.entries.length < MIN_JUNCTION_BRANCH_COUNT) {
      continue;
    }

    const distinctPortsMap = new Map<string, ExtractedSymbolPort>();
    const wireEntriesMap = new Map<
      string,
      { wire: ExtractedWire; count: number }
    >();

    for (const entry of cluster.entries) {
      if (entry.kind === "port") {
        if (!distinctPortsMap.has(entry.port.symbolKey)) {
          distinctPortsMap.set(entry.port.symbolKey, entry.port);
        }
      } else {
        const existing = wireEntriesMap.get(entry.wire.id);
        if (existing) {
          existing.count += 1;
        } else {
          wireEntriesMap.set(entry.wire.id, { wire: entry.wire, count: 1 });
        }
      }
    }

    const distinctPorts = Array.from(distinctPortsMap.values());
    const externalWires: { wire: ExtractedWire; count: number }[] = [];
    let externalWireBranches = 0;

    for (const wireEntry of wireEntriesMap.values()) {
      const { wire, count } = wireEntry;
      if (
        count === 2 &&
        wire.vertices.every(
          ([vx, vy]) =>
            Math.hypot(vx - cluster.cx, vy - cluster.cy) <= MERGE_TOLERANCE_PX,
        )
      ) {
        continue;
      }
      externalWires.push(wireEntry);
      externalWireBranches += count;
    }

    const totalBranches = distinctPorts.length + externalWireBranches;
    const distinctEntityCount = distinctPorts.length + externalWires.length;
    if (totalBranches < MIN_JUNCTION_BRANCH_COUNT || distinctEntityCount < 2) {
      continue;
    }

    let maxStrokeWidth = 0;
    let minOpacity = 100;
    for (const { wire } of externalWires) {
      if (wire.strokeWidth > maxStrokeWidth) {
        maxStrokeWidth = wire.strokeWidth;
      }
      if (wire.opacity < minOpacity) {
        minOpacity = wire.opacity;
      }
    }
    for (const port of distinctPorts) {
      if (port.strokeWidth > maxStrokeWidth) {
        maxStrokeWidth = port.strokeWidth;
      }
      if (port.opacity < minOpacity) {
        minOpacity = port.opacity;
      }
    }

    candidates.push({
      x: cluster.cx,
      y: cluster.cy,
      strokeColor:
        externalWires[0]?.wire.strokeColor ?? distinctPorts[0].strokeColor,
      strokeWidth: maxStrokeWidth,
      opacity: minOpacity,
    });
  }

  if (candidates.length === 0) {
    return cacheAndReturn(EMPTY_WIRE_JUNCTION_DOTS);
  }

  // Deduplicate candidates within MERGE_TOLERANCE_PX
  const merged: JunctionCandidate[] = [];
  for (const cand of candidates) {
    const existing = merged.find(
      (m) => Math.hypot(cand.x - m.x, cand.y - m.y) <= MERGE_TOLERANCE_PX,
    );
    if (!existing) {
      merged.push({ ...cand });
    } else if (cand.strokeWidth > existing.strokeWidth) {
      existing.strokeWidth = cand.strokeWidth;
      existing.strokeColor = cand.strokeColor;
      existing.opacity = Math.min(existing.opacity, cand.opacity);
    }
  }

  return cacheAndReturn(
    merged.map((item) => ({
      x: item.x,
      y: item.y,
      radius: computeDotRadius(item.strokeWidth),
      strokeColor: item.strokeColor,
      opacity: item.opacity,
    })),
  );
};
