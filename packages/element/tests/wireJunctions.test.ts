import { describe, expect, it } from "vitest";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import { newArrowElement, newLinearElement } from "../src/newElement";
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
});
