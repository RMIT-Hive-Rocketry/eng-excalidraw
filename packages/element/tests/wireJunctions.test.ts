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

describe("wire/pipe junction dots", () => {
  it("emits a dot at T-junctions on straight segments and interior elbow corners", () => {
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

    // Endpoint terminating on an interior vertex of a multi-segment elbow wire also forms a T-junction
    const elbowBus = makeWire(100, 100, [
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
    const elbowBranch = makeWire(200, 100, [
      [0, 0],
      [80, 0],
    ]);
    const elbowDots = computeWireJunctionDots([elbowBus, elbowBranch]);
    expect(elbowDots).toHaveLength(1);
    expect(elbowDots[0].x).toBeCloseTo(200, 4);
    expect(elbowDots[0].y).toBeCloseTo(100, 4);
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

  it("omits dots on 2-wire L-bends and mid-segment 4-way crossings", () => {
    // 2-wire L-bend (endpoint-to-endpoint)
    const legA = makeWire(100, 200, [
      [0, 0],
      [100, 0],
    ]);
    const legB = makeWire(200, 200, [
      [0, 0],
      [0, 100],
    ]);
    expect(computeWireJunctionDots([legA, legB])).toHaveLength(0);

    // 4-way mid-segment crossing (+)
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

  it("ignores non-wire arrows/lines and deleted wires", () => {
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

  it("deduplicates opposing branches on the same tee point and handles rotated wires", () => {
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

    // Rotated 90deg horizontal wire centered at (200, 200) runs vertically from (200, 100) to (200, 300)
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
    const rotatedDots = computeWireJunctionDots([rotatedBus, sideBranch]);
    expect(rotatedDots).toHaveLength(1);
    expect(rotatedDots[0].x).toBeCloseTo(200, 4);
    expect(rotatedDots[0].y).toBeCloseTo(200, 4);
  });

  it("caches junction dots across equivalent wire signatures and invalidates on wire edits", () => {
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
    expect(first).toHaveLength(1);

    // Same wire references inside a new array, Iterable (Map.values()), or with non-wire elements added/removed
    expect(computeWireJunctionDots([bus, nonWire, branch])).toBe(first);
    expect(
      computeWireJunctionDots(
        new Map([
          [bus.id, bus],
          [branch.id, branch],
        ]).values(),
      ),
    ).toBe(first);

    // In-place mutation with bumped version/versionNonce invalidates the cache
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

    // Replacing a wire with a shallow clone without bumping version invalidates the cache
    const clonedBranch = { ...branch, x: 260 };
    const afterClone = computeWireJunctionDots([bus, clonedBranch]);
    expect(afterClone).not.toBe(afterMutate);
    expect(afterClone).toHaveLength(1);
    expect(afterClone[0].x).toBeCloseTo(260, 4);

    // Removing a trailing wire from a 3-wire list (prefix match with shorter length) invalidates the cache
    const thirdBranch = makeWire(150, 200, [
      [0, 0],
      [0, 60],
    ]);
    const withThree = computeWireJunctionDots([bus, clonedBranch, thirdBranch]);
    expect(withThree).toHaveLength(2);
    expect(computeWireJunctionDots([bus, clonedBranch, thirdBranch])).toBe(
      withThree,
    );

    const afterTrailingRemoved = computeWireJunctionDots([bus, clonedBranch]);
    expect(afterTrailingRemoved).not.toBe(withThree);
    expect(afterTrailingRemoved).toHaveLength(1);
    expect(afterTrailingRemoved[0].x).toBeCloseTo(260, 4);
  });

  it("emits a visible dot when 3 symbol ports meet (with or without zero-length port-join wires)", () => {
    const s1 = makeSymbolPort(200, 200, {
      groupId: "sym-1",
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });
    const s2 = makeSymbolPort(200, 200, {
      groupId: "sym-2",
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });
    const s3 = makeSymbolPort(200, 200, {
      groupId: "sym-3",
      strokeColor: "#0b57d0",
      strokeWidth: 3,
    });

    const dotsNoWires = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      s3.port,
    ]);
    expect(dotsNoWires).toHaveLength(1);
    expect(dotsNoWires[0].x).toBeCloseTo(200, 4);
    expect(dotsNoWires[0].y).toBeCloseTo(200, 4);
    expect(dotsNoWires[0].strokeColor).toBe("#0b57d0");
    expect(dotsNoWires[0].strokeColor).not.toBe("transparent");
    expect(dotsNoWires[0].radius).toBeCloseTo(6, 4);

    // With zero-length port-join wires and even an outer group wrapper (Cmd+G)
    const join12 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const join13 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const grouped1 = { ...s1.port, groupIds: ["sym-1", "outer-group"] };
    const grouped2 = { ...s2.port, groupIds: ["sym-2", "outer-group"] };
    const grouped3 = { ...s3.port, groupIds: ["sym-3", "outer-group"] };
    const dotsWithJoinWires = computeWireJunctionDots([
      s1.sibling!,
      grouped1,
      s2.sibling!,
      grouped2,
      s3.sibling!,
      grouped3,
      join12,
      join13,
    ]);
    expect(dotsWithJoinWires).toHaveLength(1);
    expect(dotsWithJoinWires[0].x).toBeCloseTo(200, 4);
    expect(dotsWithJoinWires[0].y).toBeCloseTo(200, 4);
    expect(dotsWithJoinWires[0].strokeColor).toBe("#0b57d0");
  });

  it("omits dots when only 2 symbol ports meet (with no wires, zero-length, or short 2px port-join wires)", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-a" });
    const s2 = makeSymbolPort(200, 200, { groupId: "sym-b" });

    expect(
      computeWireJunctionDots([s1.sibling!, s1.port, s2.sibling!, s2.port]),
    ).toHaveLength(0);

    const zeroJoin = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    expect(
      computeWireJunctionDots([
        s1.sibling!,
        s1.port,
        s2.sibling!,
        s2.port,
        zeroJoin,
      ]),
    ).toHaveLength(0);

    const shortJoin = makeWire(200, 200, [
      [0, 0],
      [2, 0],
    ]);
    const s2Offset = makeSymbolPort(202, 200, { groupId: "sym-b2" });
    expect(
      computeWireJunctionDots([
        s1.sibling!,
        s1.port,
        s2Offset.sibling!,
        s2Offset.port,
        shortJoin,
      ]),
    ).toHaveLength(0);
  });

  it("emits a dot for mixed symbol port and wire 3+ branch junctions while omitting 2-branch connections", () => {
    const s1 = makeSymbolPort(200, 200, { groupId: "sym-1" });
    const s2 = makeSymbolPort(200, 200, { groupId: "sym-2" });
    const s3 = makeSymbolPort(200, 200, { groupId: "sym-3" });
    const join12 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const join13 = makeWire(200, 200, [
      [0, 0],
      [0, 0],
    ]);
    const realWire1 = makeWire(
      200,
      200,
      [
        [0, 0],
        [0, 90],
      ],
      { strokeColor: "#c92a2a", strokeWidth: 2 },
    );

    // 3 symbol ports + zero-length port-join wires + 1 real wire -> 1 dot
    const threePlusWire = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      s3.port,
      join12,
      join13,
      realWire1,
    ]);
    expect(threePlusWire).toHaveLength(1);
    expect(threePlusWire[0].x).toBeCloseTo(200, 4);
    expect(threePlusWire[0].y).toBeCloseTo(200, 4);

    // 2 symbol ports + 1 real wire -> 1 dot
    const twoPlusWire = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      join12,
      realWire1,
    ]);
    expect(twoPlusWire).toHaveLength(1);
    expect(twoPlusWire[0].x).toBeCloseTo(200, 4);
    expect(twoPlusWire[0].y).toBeCloseTo(200, 4);

    // 1 symbol port + 2 real wires -> 1 dot
    const realWire2 = makeWire(200, 200, [
      [0, 0],
      [90, 0],
    ]);
    const onePlusTwoWires = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      realWire1,
      realWire2,
    ]);
    expect(onePlusTwoWires).toHaveLength(1);

    // 1 symbol port + 1 real wire -> 0 dots
    expect(
      computeWireJunctionDots([s1.sibling!, s1.port, realWire1]),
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

    const dots = computeWireJunctionDots([bus, sym.sibling!, sym.port]);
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
      computeWireJunctionDots([portA.sibling!, portA.port, portB.port, wire]),
    ).toHaveLength(0);
  });

  it("invalidates cache on symbol port or sibling style changes while preserving hits on unrelated edits", () => {
    const s1 = makeSymbolPort(200, 200, {
      groupId: "cache-sym-1",
      strokeColor: "#111111",
      strokeWidth: 2,
    });
    const s2 = makeSymbolPort(200, 200, {
      groupId: "cache-sym-2",
      strokeColor: "#111111",
      strokeWidth: 2,
    });
    const s3 = makeSymbolPort(200, 200, {
      groupId: "cache-sym-3",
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

    const first = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      s3.port,
    ]);
    expect(first).toHaveLength(1);
    expect(first[0].strokeColor).toBe("#111111");

    // Adding an unrelated element still hits the cache
    expect(
      computeWireJunctionDots([
        unrelated,
        s1.sibling!,
        s1.port,
        s2.sibling!,
        s2.port,
        s3.sibling!,
        s3.port,
      ]),
    ).toBe(first);

    // Changing a symbol sibling's stroke style invalidates the cache
    const mutableSibling = s1.sibling! as typeof s1.sibling & {
      strokeColor: string;
      strokeWidth: number;
      version: number;
      versionNonce: number;
    };
    mutableSibling.strokeColor = "#d9480f";
    mutableSibling.strokeWidth = 4;
    mutableSibling.version += 1;
    mutableSibling.versionNonce += 1;

    const afterStyleChange = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      s3.port,
    ]);
    expect(afterStyleChange).not.toBe(first);
    expect(afterStyleChange[0].strokeColor).toBe("#d9480f");
    expect(afterStyleChange[0].radius).toBeCloseTo(7.5, 4);

    // Moving a symbol port away breaks the junction and invalidates the cache
    const movedPort3 = {
      ...s3.port,
      x: 320,
      version: s3.port.version + 1,
      versionNonce: s3.port.versionNonce + 1,
    };
    const afterMove = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      movedPort3,
    ]);
    expect(afterMove).toHaveLength(0);

    // Deleting a symbol port breaks the junction
    const deletedPort3 = {
      ...s3.port,
      isDeleted: true as const,
      version: s3.port.version + 2,
      versionNonce: s3.port.versionNonce + 2,
    };
    const afterDelete = computeWireJunctionDots([
      s1.sibling!,
      s1.port,
      s2.sibling!,
      s2.port,
      s3.sibling!,
      deletedPort3,
    ]);
    expect(afterDelete).toHaveLength(0);
  });
});
