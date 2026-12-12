import React from "react";
import { act, fireEvent, queryByTestId } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getElementBounds, newElementWith } from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer, UI } from "./helpers/ui";
import { render, GlobalTestState } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering strokes, dimensions & calibrated Stats rendering", () => {
  it("exports center/phantom strokes, arch_tick, and calibrated dimension labels to SVG", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 10,
        unit: "mm",
        precision: 2,
        showScaleBar: false,
      },
    });

    const centerLine = API.createElement({
      type: "line",
      x: 20,
      y: 20,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
      strokeStyle: "center",
    });
    const phantomLine = API.createElement({
      type: "line",
      x: 20,
      y: 50,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
      strokeStyle: "phantom",
    });
    const linearDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 100,
        y: 120,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 40,
            extGap: 6,
            extOvershoot: 6,
            tolerance: "±0.05",
          },
        },
      },
    );
    const angularDim = newElementWith(
      API.createElement({
        type: "line",
        x: 400,
        y: 120,
        points: [
          pointFrom<LocalPoint>(80, 0),
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, 80),
        ],
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_angular",
            arcRadius: 40,
          },
        },
      },
    );
    const radialDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 560,
        y: 120,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(50, 0)],
        startArrowhead: null,
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: "diameter",
          },
        },
      },
    );

    API.setElements([
      centerLine,
      phantomLine,
      linearDim,
      angularDim,
      radialDim,
    ]);

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    const [lx1, ly1, lx2, ly2] = getElementBounds(linearDim, elementsMap);
    expect(lx2 - lx1).toBeGreaterThanOrEqual(200);
    expect(ly2 - ly1).toBeGreaterThanOrEqual(46);

    const svg = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });

    const serializer = new XMLSerializer();
    const svgText = serializer.serializeToString(svg);
    expect(svgText).toContain("20.00 ±0.05 mm");
    expect(svgText).toContain("90.00°");
    expect(svgText).toContain("Ø 10.00 mm");
  });

  it("supports interactive dimension_linear and dimension_angular tools and calibrated Stats editing", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 10,
        unit: "mm",
        precision: 2,
        showScaleBar: true,
      },
    });

    // Draw linear dimension interactively
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    mouse.downAt(100, 200);
    mouse.moveTo(250, 200);
    mouse.upAt(250, 200);

    expect(h.elements).toHaveLength(1);
    const dim = h.app.scene.getNonDeletedElements()[0];
    expect(dim.customData?.engineering?.kind).toBe("dimension_linear");

    // 3-click angular dimension tool
    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 200); // vertex
    mouse.clickAt(480, 200); // ray A
    mouse.clickAt(400, 280); // ray B
    expect(h.elements).toHaveLength(2);
    expect(h.elements[1].customData?.engineering?.kind).toBe(
      "dimension_angular",
    );

    // Open Stats for the linear dimension
    API.setSelectedElements([dim]);
    fireEvent.contextMenu(GlobalTestState.interactiveCanvas, {
      button: 2,
      clientX: 1,
      clientY: 1,
    });
    const contextMenu = UI.queryContextMenu();
    fireEvent.click(queryByTestId(contextMenu!, "stats")!);
    const stats = UI.queryStats();
    expect(stats).toBeTruthy();

    // W should display 15 (150px / 10 px/mm) with unit mm
    const widthProp = UI.queryStatsProperty("W");
    const widthInput = widthProp?.querySelector(
      ".drag-input",
    ) as HTMLInputElement;
    expect(widthInput.value).toBe("15");
    expect(widthProp?.querySelector(".drag-input-unit")?.textContent).toContain(
      "mm",
    );

    // Editing calibrated Length to 20 mm updates points to 200 px
    const lenInput = stats!.querySelector(
      'input[aria-label="Length"]',
    ) as HTMLInputElement;
    expect(lenInput.value).toBe("15");
    UI.updateInput(lenInput, "20");
    expect(
      Math.hypot((dim as any).points[1][0], (dim as any).points[1][1]),
    ).toBeCloseTo(200, 3);
  });
});
