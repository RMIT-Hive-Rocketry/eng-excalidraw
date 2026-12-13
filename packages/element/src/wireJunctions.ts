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
  segments: readonly (readonly [[number, number], [number, number]])[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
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

interface CachedWireEntry {
  element: ExcalidrawLinearElement;
  version: number;
  versionNonce: number;
}

const EMPTY_WIRE_JUNCTION_DOTS: readonly WireJunctionDot[] = [];

let lastWireJunctionCache: {
  wires: readonly CachedWireEntry[];
  dots: readonly WireJunctionDot[];
} | null = null;

/**
 * Computes rendered-only junction dot positions where wire/pipe objects form
 * electrical/P&ID connections (T-junctions or 3+ branch nodes).
 * Mid-segment crossings (`+`) and 2-wire elbows/splices are intentionally omitted.
 */
export const computeWireJunctionDots = (
  elements: Iterable<ExcalidrawElement>,
): readonly WireJunctionDot[] => {
  const prev = lastWireJunctionCache;
  const prevWires = prev?.wires;
  let matchesPrev = prevWires !== undefined;
  let wireCount = 0;
  let wireElements: ExcalidrawLinearElement[] | null = prevWires ? null : [];

  for (const el of elements) {
    if (
      el.isDeleted ||
      !isLinearElement(el) ||
      el.points.length < 2 ||
      getEngineeringData(el)?.kind !== "wire"
    ) {
      continue;
    }

    if (matchesPrev) {
      const cached = prevWires![wireCount];
      if (
        !cached ||
        cached.element !== el ||
        cached.version !== el.version ||
        cached.versionNonce !== el.versionNonce
      ) {
        matchesPrev = false;
        wireElements = prevWires!
          .slice(0, wireCount)
          .map((entry) => entry.element);
        wireElements.push(el);
      }
    } else {
      wireElements!.push(el);
    }

    wireCount += 1;
  }

  if (wireCount < 2) {
    lastWireJunctionCache = null;
    return EMPTY_WIRE_JUNCTION_DOTS;
  }

  if (matchesPrev && prev && wireCount === prevWires!.length) {
    return prev.dots;
  }

  const activeWires =
    wireElements ??
    prevWires!.slice(0, wireCount).map((entry) => entry.element);

  const wires: ExtractedWire[] = [];

  for (const el of activeWires) {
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

  const cacheAndReturn = (
    dots: readonly WireJunctionDot[],
  ): readonly WireJunctionDot[] => {
    lastWireJunctionCache = {
      wires: activeWires.map((element) => ({
        element,
        version: element.version,
        versionNonce: element.versionNonce,
      })),
      dots,
    };
    return dots;
  };

  if (wires.length < 2) {
    return cacheAndReturn(EMPTY_WIRE_JUNCTION_DOTS);
  }

  const candidates: JunctionCandidate[] = [];

  // Rule A: T-junctions where a wire endpoint terminates on the interior of another wire
  for (const wireA of wires) {
    for (const pt of [wireA.start, wireA.end]) {
      for (const wireB of wires) {
        if (wireB.id === wireA.id) {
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
          strokeColor: wireA.strokeColor,
          strokeWidth: Math.max(wireA.strokeWidth, wireB.strokeWidth),
          opacity: Math.min(wireA.opacity, wireB.opacity),
        });
      }
    }
  }

  // Rule B: 3+ wire endpoints meeting at the same node
  interface EndpointCluster {
    cx: number;
    cy: number;
    entries: { wire: ExtractedWire; point: [number, number] }[];
  }
  const clusters: EndpointCluster[] = [];
  for (const wire of wires) {
    for (const point of [wire.start, wire.end]) {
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
        matched.entries.push({ wire, point });
        const count = matched.entries.length;
        matched.cx =
          matched.entries.reduce((sum, e) => sum + e.point[0], 0) / count;
        matched.cy =
          matched.entries.reduce((sum, e) => sum + e.point[1], 0) / count;
      } else {
        clusters.push({
          cx: point[0],
          cy: point[1],
          entries: [{ wire, point }],
        });
      }
    }
  }

  for (const cluster of clusters) {
    if (cluster.entries.length < MIN_JUNCTION_BRANCH_COUNT) {
      continue;
    }
    const distinctWireIds = new Set(cluster.entries.map((e) => e.wire.id));
    if (distinctWireIds.size < 2) {
      continue;
    }
    let maxStrokeWidth = 0;
    let minOpacity = 100;
    for (const entry of cluster.entries) {
      if (entry.wire.strokeWidth > maxStrokeWidth) {
        maxStrokeWidth = entry.wire.strokeWidth;
      }
      if (entry.wire.opacity < minOpacity) {
        minOpacity = entry.wire.opacity;
      }
    }
    candidates.push({
      x: cluster.cx,
      y: cluster.cy,
      strokeColor: cluster.entries[0].wire.strokeColor,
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
