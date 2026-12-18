import { describe, expect, it } from "vitest";

import { newArrowElement, newElementWith } from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { renderWireJunctionDots } from "../renderer/engineeringStaticScene";
import { exportScene } from "../scene/export";

/**
 * A horizontal bus with a branch leaving its middle (a T-junction at
 * (180, 200)) and a wire crossing it end-to-end (a 4-way crossing).
 */
const createWireNetwork = () => {
  const mainBus = newElementWith(
    newArrowElement({
      type: "arrow",
      x: 100,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(240, 0)],
      elbowed: true,
      startArrowhead: null,
      endArrowhead: null,
      strokeWidth: 2,
    }),
    { customData: { engineering: { kind: "wire" } } },
  );
  const teeBranch = newElementWith(
    newArrowElement({
      type: "arrow",
      x: 180,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, 80)],
      elbowed: true,
      startArrowhead: null,
      endArrowhead: null,
      strokeWidth: 2,
    }),
    { customData: { engineering: { kind: "wire" } } },
  );
  const crossingWire = newElementWith(
    newArrowElement({
      type: "arrow",
      x: 280,
      y: 120,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, 160)],
      elbowed: true,
      startArrowhead: null,
      endArrowhead: null,
      strokeWidth: 2,
    }),
    { customData: { engineering: { kind: "wire" } } },
  );

  return [mainBus, teeBranch, crossingWire];
};

const exportWireNetworkJunctionGroup = async () => {
  const svg = await exportScene({
    type: "svg",
    data: {
      elements: createWireNetwork(),
      appState: {
        viewBackgroundColor: "#ffffff",
      },
      files: {},
    },
  });
  return svg.querySelector('[data-engineering-wire-junctions="true"]');
};

describe("Engineering wire junction dots", () => {
  it("emits a wire junction group in the SVG export", async () => {
    expect(await exportWireNetworkJunctionGroup()).toBeTruthy();
  });

  it("exports one junction dot for the T-junction and none for the 4-way crossing", async () => {
    const junctionGroup = await exportWireNetworkJunctionGroup();

    expect(junctionGroup!.querySelectorAll("circle")).toHaveLength(1);
  });

  it("exports the junction dot scaled to the wire stroke width", async () => {
    const junctionGroup = await exportWireNetworkJunctionGroup();

    const circle = junctionGroup!.querySelectorAll("circle")[0];
    expect(Number(circle.getAttribute("r"))).toBeCloseTo(4.5, 4);
  });

  it("draws the same junction dot on canvas offset by the scroll position", () => {
    const drawnArcs: Array<[number, number, number]> = [];
    const mockCtx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      arc: (x: number, y: number, r: number) => {
        drawnArcs.push([x, y, r]);
      },
      fill: () => {},
      globalAlpha: 1,
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;

    renderWireJunctionDots(mockCtx, createWireNetwork(), 12, 8);

    expect(drawnArcs).toEqual([[192, 208, 4.5]]);
  });
});
