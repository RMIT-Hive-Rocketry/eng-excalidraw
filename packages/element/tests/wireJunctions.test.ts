import { describe, expect, it } from "vitest";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import {
  newArrowElement,
  newElement,
  newLinearElement,
} from "../src/newElement";
import { computeWireJunctionDots } from "../src/wireJunctions";

const makeWire = (
  x: number,
  y: number,
  pts: readonly [number, number][],
  opts?: {
    strokeColor?: string;
    strokeWidth?: number;
    angle?: number;
    isDeleted?: boolean;
    asLine?: boolean;
  },
) => {
  const localPts = pts.map(([px, py]) => pointFrom<LocalPoint>(px, py));
  const common = {
    x,
    y,
    points: localPts,
    strokeColor: opts?.strokeColor ?? "#1e1e1e",
    strokeWidth: opts?.strokeWidth ?? 2,
    angle: (opts?.angle ?? 0) as Radians,
    customData: { engineering: { kind: "wire" as const } },
  };
  const wire = opts?.asLine
    ? newLinearElement({ ...common, type: "line" })
    : newArrowElement({
        ...common,
        type: "arrow",
        elbowed: true,
        startArrowhead: null,
        endArrowhead: null,
      });
  return opts?.isDeleted ? { ...wire, isDeleted: true as const } : wire;
};

const makeSymbolPort = (
  x: number,
  y: number,
  opts?: {
    groupId?: string;
    extraGroupIds?: readonly string[];
    strokeColor?: string;
    strokeWidth?: number;
    opacity?: number;
    isDeleted?: boolean;
    withSibling?: boolean;
  },
) => {
  const groupIds = opts?.groupId
    ? [opts.groupId, ...(opts.extraGroupIds ?? [])]
    : [...(opts?.extraGroupIds ?? [])];
  const port = newElement({
    type: "ellipse",
    x: x - 5,
    y: y - 5,
    width: 10,
    height: 10,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    opacity: opts?.opacity ?? 100,
    groupIds,
    customData: {
      engineering: { kind: "symbol_port" as const },
    },
  });
  const finalPort = opts?.isDeleted
    ? { ...port, isDeleted: true as const }
    : port;
  const sibling =
    opts?.withSibling !== false && opts?.groupId
      ? newLinearElement({
          type: "line",
          x: x - 20,
          y,
          points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(20, 0)],
          strokeColor: opts?.strokeColor ?? "#0b57d0",
          strokeWidth: opts?.strokeWidth ?? 3,
          opacity: opts?.opacity ?? 100,
          groupIds,
        })
      : null;
  return { port: finalPort, sibling };
};

const makeThreeCoincidentPorts = (
  x: number,
  y: number,
  opts?: Parameters<typeof makeSymbolPort>[2],
) =>
  (["1", "2", "3"] as const).map((suffix, index) =>
    makeSymbolPort(x, y, {
      ...opts,
      groupId: `${opts?.groupId ?? "sym"}-${suffix}-${index}`,
    }),
  );

const portElements = (ports: readonly ReturnType<typeof makeSymbolPort>[]) =>
  ports.flatMap(({ port, sibling }) => (sibling ? [sibling, port] : [port]));

describe("wire/pipe junction dots", () => {
  it("emits a dot where a branch endpoint tees onto a straight wire segment", () => {
    const mainBus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const dots = computeWireJunctionDots([mainBus, branch]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
    expect(dots[0].radius).toBeCloseTo(4.5, 4);
  });

  it("emits a dot where a branch endpoint tees onto an interior elbow vertex", () => {
    const elbowBus = makeWire(100, 100, [
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
    const elbowBranch = makeWire(200, 100, [
      [0, 0],
      [80, 0],
    ]);

    const dots = computeWireJunctionDots([elbowBus, elbowBranch]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(100, 4);
  });

  it("emits one dot when 3+ wire endpoints meet at a node", () => {
    const w1 = makeWire(100, 200, [
      [0, 0],
      [100, 0],
    ]);
    const w2 = makeWire(200, 200, [
      [0, 0],
      [100, 0],
    ]);
    const w3 = makeWire(200, 200, [
      [0, 0],
      [0, 90],
    ]);

    const dots = computeWireJunctionDots([w1, w2, w3]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
  });

  it("omits a dot where two wire endpoints meet in an L-bend", () => {
    const legA = makeWire(100, 200, [
      [0, 0],
      [100, 0],
    ]);
    const legB = makeWire(200, 200, [
      [0, 0],
      [0, 100],
    ]);

    expect(computeWireJunctionDots([legA, legB])).toHaveLength(0);
  });

  it("omits a dot where two wires cross mid-segment", () => {
    const horiz = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const vert = makeWire(200, 100, [
      [0, 0],
      [0, 200],
    ]);

    expect(computeWireJunctionDots([horiz, vert])).toHaveLength(0);
  });

  it("ignores arrows that are not wires", () => {
    const regularArrow1 = newArrowElement({
      type: "arrow",
      x: 100,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
    });
    const regularArrow2 = newArrowElement({
      type: "arrow",
      x: 200,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, 80)],
    });

    expect(
      computeWireJunctionDots([regularArrow1, regularArrow2]),
    ).toHaveLength(0);
  });

  it("ignores deleted wires", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const deletedBranch = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 80],
      ],
      { isDeleted: true },
    );

    expect(computeWireJunctionDots([bus, deletedBranch])).toHaveLength(0);
  });

  it("deduplicates opposing branches teeing on the same point", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const topBranch = makeWire(200, 120, [
      [0, 0],
      [0, 80],
    ]);
    const bottomBranch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const dots = computeWireJunctionDots([bus, topBranch, bottomBranch]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
  });

  it("emits a dot where a branch tees onto a rotated wire", () => {
    // rotated 90deg, so the bus runs vertically from (200, 100) to (200, 300)
    const rotatedBus = makeWire(
      100,
      200,
      [
        [0, 0],
        [200, 0],
      ],
      { angle: Math.PI / 2 },
    );
    const sideBranch = makeWire(200, 200, [
      [0, 0],
      [80, 0],
    ]);

    const dots = computeWireJunctionDots([rotatedBus, sideBranch]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
  });

  it("reuses the cached dots for the same wires in a new array", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const first = computeWireJunctionDots([bus, branch]);
    expect(first).toHaveLength(1);
    expect(computeWireJunctionDots([bus, branch])).toBe(first);
  });

  it("reuses the cached dots when non-wire elements are added", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);
    const nonWire = newArrowElement({
      type: "arrow",
      x: 0,
      y: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(40, 0)],
    });

    const first = computeWireJunctionDots([bus, branch]);
    expect(computeWireJunctionDots([bus, nonWire, branch])).toBe(first);
  });

  it("reuses the cached dots when the wires arrive as an iterable", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const first = computeWireJunctionDots([bus, branch]);
    expect(
      computeWireJunctionDots(
        new Map([
          [bus.id, bus],
          [branch.id, branch],
        ]).values(),
      ),
    ).toBe(first);
  });

  it("invalidates the cache when a wire is mutated in place with a bumped version", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const first = computeWireJunctionDots([bus, branch]);

    const mutableBranch = branch as typeof branch & {
      x: number;
      version: number;
      versionNonce: number;
    };
    mutableBranch.x = 240;
    mutableBranch.version += 1;
    mutableBranch.versionNonce += 1;

    const afterMutate = computeWireJunctionDots([bus, branch]);
    expect(afterMutate).not.toBe(first);
    expect(afterMutate).toHaveLength(1);
    expect(afterMutate[0].x).toBeCloseTo(240, 4);
  });

  it("invalidates the cache when a wire is replaced by a clone without a version bump", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);

    const first = computeWireJunctionDots([bus, branch]);

    const clonedBranch = { ...branch, x: 260 };
    const afterClone = computeWireJunctionDots([bus, clonedBranch]);
    expect(afterClone).not.toBe(first);
    expect(afterClone).toHaveLength(1);
    expect(afterClone[0].x).toBeCloseTo(260, 4);
  });

  it("invalidates the cache when a trailing wire is removed", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branch = makeWire(260, 200, [
      [0, 0],
      [0, 80],
    ]);
    const thirdBranch = makeWire(150, 200, [
      [0, 0],
      [0, 60],
    ]);

    const withThree = computeWireJunctionDots([bus, branch, thirdBranch]);
    expect(withThree).toHaveLength(2);
    expect(computeWireJunctionDots([bus, branch, thirdBranch])).toBe(withThree);

    const afterTrailingRemoved = computeWireJunctionDots([bus, branch]);
    expect(afterTrailingRemoved).not.toBe(withThree);
    expect(afterTrailingRemoved).toHaveLength(1);
    expect(afterTrailingRemoved[0].x).toBeCloseTo(260, 4);
  });

  it("emits a visible dot where 3 symbol ports meet", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });

    const dots = computeWireJunctionDots(portElements(ports));
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
    expect(dots[0].strokeColor).toBe("#0b57d0");
    expect(dots[0].strokeColor).not.toBe("transparent");
    expect(dots[0].radius).toBeCloseTo(6, 4);
  });

  it("emits a dot where 3 symbol ports meet through zero-length port-join wires inside an outer group", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });
    const join12 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const join13 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    // Cmd+G wraps every symbol in one extra group
    const grouped = ports.map(({ port, sibling }) => ({
      port: { ...port, groupIds: [port.groupIds[0], "outer-group"] },
      sibling,
    }));

    const dots = computeWireJunctionDots([
      ...portElements(grouped),
      join12,
      join13,
    ]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
    expect(dots[0].strokeColor).toBe("#0b57d0");
  });

  it("omits a dot when only 2 symbol ports meet with no wires", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-a" });
    const s2 = makeSymbolPort(200, 200, { groupId: "sym-b" });

    expect(computeWireJunctionDots(portElements([s1, s2]))).toHaveLength(0);
  });

  it("omits a dot when only 2 symbol ports meet through a zero-length port-join wire", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-a" });
    const s2 = makeSymbolPort(200, 200, { groupId: "sym-b" });
    const zeroJoin = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);

    expect(
      computeWireJunctionDots([...portElements([s1, s2]), zeroJoin]),
    ).toHaveLength(0);
  });

  it("omits a dot when only 2 symbol ports meet through a short 2px port-join wire", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-a" });
    const s2Offset = makeSymbolPort(202, 200, { groupId: "sym-b2" });
    const shortJoin = makeWire(200, 200, [
      [0, 0],
      [2, 0],
    ]);

    expect(
      computeWireJunctionDots([...portElements([s1, s2Offset]), shortJoin]),
    ).toHaveLength(0);
  });

  it("emits a dot for 3 symbol ports joined by zero-length wires plus a real wire", () => {
    const ports = makeThreeCoincidentPorts(200, 200);
    const join12 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const join13 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const realWire = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 90],
      ],
      { strokeColor: "#c92a2a", strokeWidth: 2 },
    );

    const dots = computeWireJunctionDots([
      ...portElements(ports),
      join12,
      join13,
      realWire,
    ]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
  });

  it("emits a dot for 2 symbol ports plus a real wire", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-1" });
    const s2 = makeSymbolPort(200, 200, { groupId: "sym-2" });
    const join12 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const realWire = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 90],
      ],
      { strokeColor: "#c92a2a", strokeWidth: 2 },
    );

    const dots = computeWireJunctionDots([
      ...portElements([s1, s2]),
      join12,
      realWire,
    ]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
  });

  it("emits a dot for 1 symbol port plus 2 real wires", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-1" });
    const realWire1 = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 90],
      ],
      { strokeColor: "#c92a2a", strokeWidth: 2 },
    );
    const realWire2 = makeWire(200, 200, [
      [0, 0],
      [90, 0],
    ]);

    expect(
      computeWireJunctionDots([...portElements([s1]), realWire1, realWire2]),
    ).toHaveLength(1);
  });

  it("omits a dot for 1 symbol port plus 1 real wire", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-1" });
    const realWire = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 90],
      ],
      { strokeColor: "#c92a2a", strokeWidth: 2 },
    );

    expect(
      computeWireJunctionDots([...portElements([s1]), realWire]),
    ).toHaveLength(0);
  });

  it("emits a dot when a symbol port sits on the interior of a continuous wire", () => {
    const bus = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const sym = makeSymbolPort(200, 200, {
      groupId: "sym-tee",
      strokeWidth: 3,
    });

    const dots = computeWireJunctionDots([bus, ...portElements([sym])]);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(200, 4);
    expect(dots[0].y).toBeCloseTo(200, 4);
    expect(dots[0].radius).toBeCloseTo(6, 4);
  });

  it("ignores overlapping ports belonging to the same symbol (no self-junction)", () => {
    const portA = makeSymbolPort(200, 200, { groupId: "same-sym" });
    const portB = makeSymbolPort(200, 200, {
      groupId: "same-sym",
      withSibling: false,
    });
    const wire = makeWire(200, 200, [
      [0, 0],
      [80, 0],
    ]);

    expect(
      computeWireJunctionDots([...portElements([portA, portB]), wire]),
    ).toHaveLength(0);
  });

  it("reuses the cached symbol port dots when an unrelated element is added", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#111111",
      strokeWidth: 2,
    });
    const unrelated = newElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 40,
      height: 40,
    });

    const first = computeWireJunctionDots(portElements(ports));
    expect(first).toHaveLength(1);
    expect(first[0].strokeColor).toBe("#111111");

    expect(computeWireJunctionDots([unrelated, ...portElements(ports)])).toBe(
      first,
    );
  });

  it("invalidates the cache when a symbol sibling's stroke style changes", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#111111",
      strokeWidth: 2,
    });

    const first = computeWireJunctionDots(portElements(ports));
    expect(first[0].strokeColor).toBe("#111111");

    const mutableSibling = ports[0].sibling! as NonNullable<
      ReturnType<typeof makeSymbolPort>["sibling"]
    > & {
      strokeColor: string;
      strokeWidth: number;
      version: number;
      versionNonce: number;
    };
    mutableSibling.strokeColor = "#d9480f";
    mutableSibling.strokeWidth = 4;
    mutableSibling.version += 1;
    mutableSibling.versionNonce += 1;

    const afterStyleChange = computeWireJunctionDots(portElements(ports));
    expect(afterStyleChange).not.toBe(first);
    expect(afterStyleChange[0].strokeColor).toBe("#d9480f");
    expect(afterStyleChange[0].radius).toBeCloseTo(7.5, 4);
  });

  it("drops the dot when a symbol port moves away from the junction", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#111111",
      strokeWidth: 2,
    });
    expect(computeWireJunctionDots(portElements(ports))).toHaveLength(1);

    const movedPort3 = {
      ...ports[2].port,
      x: 320,
      version: ports[2].port.version + 1,
      versionNonce: ports[2].port.versionNonce + 1,
    };

    expect(
      computeWireJunctionDots([
        ...portElements(ports.slice(0, 2)),
        ports[2].sibling!,
        movedPort3,
      ]),
    ).toHaveLength(0);
  });

  it("drops the dot when a symbol port is deleted", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#111111",
      strokeWidth: 2,
    });
    expect(computeWireJunctionDots(portElements(ports))).toHaveLength(1);

    const deletedPort3 = {
      ...ports[2].port,
      isDeleted: true as const,
      version: ports[2].port.version + 1,
      versionNonce: ports[2].port.versionNonce + 1,
    };

    expect(
      computeWireJunctionDots([
        ...portElements(ports.slice(0, 2)),
        ports[2].sibling!,
        deletedPort3,
      ]),
    ).toHaveLength(0);
  });

  it("invalidates the cache when a visible style sibling is added to a previously unstyled symbol port group", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      withSibling: false,
    });

    const first = computeWireJunctionDots(portElements(ports));
    expect(first).toHaveLength(1);
    expect(first[0].strokeColor).toBe("#1e1e1e");
    expect(first[0].radius).toBeCloseTo(4.5, 4);
    expect(computeWireJunctionDots(portElements(ports))).toBe(first);

    const sibling = newLinearElement({
      type: "line",
      x: 180,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(20, 0)],
      strokeColor: "#d9480f",
      strokeWidth: 4,
      groupIds: [ports[0].port.groupIds[0]],
    });

    const afterSiblingAdded = computeWireJunctionDots([
      ...portElements(ports),
      sibling,
    ]);
    expect(afterSiblingAdded).not.toBe(first);
    expect(afterSiblingAdded[0].strokeColor).toBe("#d9480f");
    expect(afterSiblingAdded[0].radius).toBeCloseTo(7.5, 4);
  });

  it("invalidates the cache when a transparent symbol sibling becomes visible", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "transparent",
      strokeWidth: 2,
    });

    const first = computeWireJunctionDots(portElements(ports));
    expect(first[0].strokeColor).toBe("#1e1e1e");

    const mutableSibling = ports[0].sibling! as NonNullable<
      ReturnType<typeof makeSymbolPort>["sibling"]
    > & {
      strokeColor: string;
      strokeWidth: number;
      version: number;
      versionNonce: number;
    };
    mutableSibling.strokeColor = "#0b57d0";
    mutableSibling.strokeWidth = 3;
    mutableSibling.version += 1;
    mutableSibling.versionNonce += 1;

    const afterVisible = computeWireJunctionDots(portElements(ports));
    expect(afterVisible).not.toBe(first);
    expect(afterVisible[0].strokeColor).toBe("#0b57d0");
    expect(afterVisible[0].radius).toBeCloseTo(6, 4);
  });

  it("caches independent wire networks without thrashing each other", () => {
    const busA = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branchA = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);
    const busB = makeWire(500, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branchB = makeWire(600, 200, [
      [0, 0],
      [0, 80],
    ]);

    const dotsA = computeWireJunctionDots([busA, branchA]);
    const dotsB = computeWireJunctionDots([busB, branchB]);

    expect(dotsA).toHaveLength(1);
    expect(dotsB).toHaveLength(1);
    expect(computeWireJunctionDots([busA, branchA])).toBe(dotsA);
    expect(computeWireJunctionDots([busB, branchB])).toBe(dotsB);
  });

  it("does not evict cached junctions when unrelated empty or non-wire scenes are computed", () => {
    const busA = makeWire(100, 200, [
      [0, 0],
      [200, 0],
    ]);
    const branchA = makeWire(200, 200, [
      [0, 0],
      [0, 80],
    ]);
    const unrelatedRect = newElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 40,
      height: 40,
    });
    const singleUnrelatedWire = makeWire(0, 0, [
      [0, 0],
      [100, 0],
    ]);

    const dotsA = computeWireJunctionDots([busA, branchA]);
    expect(dotsA).toHaveLength(1);

    expect(computeWireJunctionDots([])).toHaveLength(0);
    expect(computeWireJunctionDots([unrelatedRect])).toHaveLength(0);
    expect(computeWireJunctionDots([singleUnrelatedWire])).toHaveLength(0);

    expect(computeWireJunctionDots([busA, branchA])).toBe(dotsA);
  });

  it("invalidates the cache when a symbol sibling is removed and falls back to default styling", () => {
    const ports = makeThreeCoincidentPorts(200, 200, {
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });

    const first = computeWireJunctionDots(portElements(ports));
    expect(first[0].strokeColor).toBe("#0b57d0");
    expect(first[0].radius).toBeCloseTo(6, 4);

    const afterRemoved = computeWireJunctionDots(ports.map((p) => p.port));
    expect(afterRemoved).not.toBe(first);
    expect(afterRemoved[0].strokeColor).toBe("#1e1e1e");
    expect(afterRemoved[0].radius).toBeCloseTo(4.5, 4);
  });
});
