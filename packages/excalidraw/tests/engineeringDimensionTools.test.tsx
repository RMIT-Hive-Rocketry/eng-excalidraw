import React from "react";
import { act, fireEvent, queryByTestId } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  getElementBounds,
  hasBoundingBox,
  LinearElementEditor,
  newElementWith,
} from "@excalidraw/element";
import { computeAngularDimensionGeometry } from "@excalidraw/engineering";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Keyboard, Pointer, UI } from "./helpers/ui";
import { render, GlobalTestState } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const setupCalibratedCanvas = async (showScaleBar: boolean) => {
  await render(<Excalidraw />);
  API.setAppState({
    width: 1200,
    height: 800,
    engineeringScale: {
      pixelsPerUnit: 10,
      unit: "mm",
      precision: 2,
      showScaleBar,
    },
  });
};

const createDimensionShowcaseElements = () => {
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

  API.setElements([centerLine, phantomLine, linearDim, angularDim, radialDim]);

  return { centerLine, phantomLine, linearDim, angularDim, radialDim };
};

const exportSceneToSvgText = async () => {
  const svg = await exportScene({
    type: "svg",
    data: {
      elements: h.app.scene.getNonDeletedElements(),
      appState: h.state,
      files: {},
    },
  });
  return new XMLSerializer().serializeToString(svg);
};

const placeLinearDimension = (
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
) => {
  act(() => {
    h.app.setActiveTool({ type: "dimension_linear" });
  });
  mouse.downAt(fromX, fromY);
  mouse.moveTo(toX, toY);
  mouse.upAt(toX, toY);
};

const getLinearDim = () =>
  h.app.scene
    .getNonDeletedElements()
    .find(
      (el) => el.customData?.engineering?.kind === "dimension_linear",
    ) as any;

const getAngularDim = () =>
  h.app.scene
    .getNonDeletedElements()
    .find(
      (el) => el.customData?.engineering?.kind === "dimension_angular",
    ) as any;

const openStatsForSelection = () => {
  fireEvent.contextMenu(GlobalTestState.interactiveCanvas, {
    button: 2,
    clientX: 1,
    clientY: 1,
  });
  const contextMenu = UI.queryContextMenu();
  fireEvent.click(queryByTestId(contextMenu!, "stats")!);
  const stats = UI.queryStats();
  expect(stats).toBeTruthy();
  return stats!;
};

describe("Engineering dimension tools", () => {
  it("bounds a linear dimension element around its points and offset", async () => {
    await setupCalibratedCanvas(false);
    const { linearDim } = createDimensionShowcaseElements();

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    const [lx1, ly1, lx2, ly2] = getElementBounds(linearDim, elementsMap);
    expect(lx2 - lx1).toBeGreaterThanOrEqual(200);
    expect(ly2 - ly1).toBeGreaterThanOrEqual(46);
  });

  it.each([
    ["linear dimension label with tolerance", "20.00 ±0.05 mm"],
    ["angular dimension label", "90.00°"],
    ["diameter radial dimension label", "Ø 10.00 mm"],
  ])("exports the calibrated %s to SVG", async (_name, expectedText) => {
    await setupCalibratedCanvas(false);
    createDimensionShowcaseElements();

    expect(await exportSceneToSvgText()).toContain(expectedText);
  });

  it("creates a dimension_linear element when dragging with the linear dimension tool", async () => {
    await setupCalibratedCanvas(true);

    placeLinearDimension(100, 200, 250, 200);

    expect(h.elements).toHaveLength(1);
    expect(h.elements[0].customData?.engineering?.kind).toBe(
      "dimension_linear",
    );
  });

  it("creates a dimension_angular element from three clicks with the angular dimension tool", async () => {
    await setupCalibratedCanvas(true);

    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 200); // vertex
    mouse.clickAt(480, 200); // ray A
    mouse.clickAt(400, 280); // ray B

    expect(h.elements).toHaveLength(1);
    expect(h.elements[0].customData?.engineering?.kind).toBe(
      "dimension_angular",
    );
  });

  it("displays the calibrated width of a linear dimension in Stats", async () => {
    await setupCalibratedCanvas(true);
    placeLinearDimension(100, 200, 250, 200);
    API.setSelectedElements([getLinearDim()]);

    openStatsForSelection();

    // W shows 15 (150px / 10 px/mm) with unit mm
    const widthProp = UI.queryStatsProperty("W");
    const widthInput = widthProp?.querySelector(
      ".drag-input",
    ) as HTMLInputElement;
    expect(widthInput.value).toBe("15");
    expect(widthProp?.querySelector(".drag-input-unit")?.textContent).toContain(
      "mm",
    );
  });

  it("resizes a linear dimension to 200px when its calibrated Length is set to 20mm in Stats", async () => {
    await setupCalibratedCanvas(true);
    placeLinearDimension(100, 200, 250, 200);
    API.setSelectedElements([getLinearDim()]);
    const stats = openStatsForSelection();

    const lenInput = stats.querySelector(
      'input[aria-label="Length"]',
    ) as HTMLInputElement;
    expect(lenInput.value).toBe("15");
    UI.updateInput(lenInput, "20");

    const updatedDim = getLinearDim();
    expect(
      Math.hypot(updatedDim.points[1][0], updatedDim.points[1][1]),
    ).toBeCloseTo(200, 3);
  });

  it("puts a freshly placed linear dimension into the linear element editor", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    placeLinearDimension(100, 200, 260, 200);

    expect(getLinearDim().customData?.engineering?.kind).toBe(
      "dimension_linear",
    );
    expect(h.state.selectedLinearElement?.elementId).toBe(getLinearDim().id);
  });

  it.each([
    ["dimension line", 180, 232],
    ["witness/extension line", 100, 220],
  ])(
    "selects a placed linear dimension when clicking its %s",
    async (_name, hitX, hitY) => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      // offset 32 -> dimension line at y = 232
      placeLinearDimension(100, 200, 260, 200);

      mouse.clickAt(20, 20);
      expect(h.state.selectedElementIds[getLinearDim().id]).toBeUndefined();

      mouse.clickAt(hitX, hitY);

      expect(h.state.selectedElementIds[getLinearDim().id]).toBe(true);
    },
  );

  it("offers no midpoint handle between the two points of a linear dimension", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    placeLinearDimension(100, 200, 260, 200);

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    expect(
      LinearElementEditor.getEditorMidPoints(
        getLinearDim(),
        elementsMap,
        h.state,
      ),
    ).toEqual([]);
  });

  it("draws no bounding box around a linear dimension", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    placeLinearDimension(100, 200, 260, 200);

    expect(
      hasBoundingBox([getLinearDim()], h.state, h.app.editorInterface),
    ).toBe(false);
  });

  it("adds no third point when dragging the middle of a linear dimension", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    placeLinearDimension(100, 200, 260, 200);

    mouse.downAt(180, 200);
    mouse.moveTo(180, 150);
    mouse.upAt(180, 150);

    expect(getLinearDim().points).toHaveLength(2);
    expect(
      hasBoundingBox([getLinearDim()], h.state, h.app.editorInterface),
    ).toBe(false);
  });

  it("moves a placed linear dimension when dragging its visible dimension line", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    placeLinearDimension(100, 200, 260, 200);

    mouse.clickAt(180, 232);
    mouse.downAt(180, 232);
    mouse.moveTo(230, 282);
    mouse.upAt(230, 282);

    expect(getLinearDim().x).toBeCloseTo(150, 1);
    expect(getLinearDim().y).toBeCloseTo(250, 1);
  });

  it("keeps a linear dimension strictly horizontal when lengthening its endpoint with Shift", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    placeLinearDimension(100, 200, 260, 200);
    mouse.clickAt(180, 232);

    const rightHandleX = getLinearDim().x + getLinearDim().points[1][0];
    const rightHandleY = getLinearDim().y + getLinearDim().points[1][1];
    mouse.downAt(rightHandleX, rightHandleY);
    Keyboard.withModifierKeys({ shift: true }, () => {
      mouse.moveTo(rightHandleX + 80, rightHandleY + 18);
      mouse.upAt(rightHandleX + 80, rightHandleY + 18);
    });

    expect(getLinearDim().points).toHaveLength(2);
    expect(getLinearDim().points[1][0]).toBeGreaterThan(220);
    expect(getLinearDim().points[1][1]).toBeCloseTo(0, 5);
  });

  it("snaps an angular dimension to 10-degree increments while placing it with Shift", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 300); // vertex
    mouse.clickAt(500, 300); // 1st ray along 0 deg
    Keyboard.withModifierKeys({ shift: true }, () => {
      // atan2(56, 83) ~ 34 deg -> snaps to 30 deg
      mouse.clickAt(483, 356);
    });

    expect(getAngularDim().customData?.engineering?.kind).toBe(
      "dimension_angular",
    );
    const placedGeom = computeAngularDimensionGeometry(
      getAngularDim().points[0],
      getAngularDim().points[1],
      getAngularDim().points[2],
      40,
    );
    expect((placedGeom.angleRad * 180) / Math.PI).toBeCloseTo(30, 2);
  });

  it("snaps an angular dimension to 10-degree increments while dragging a ray endpoint with Shift", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 300); // vertex
    mouse.clickAt(500, 300); // 1st ray along 0 deg
    mouse.clickAt(483, 356);

    const ray2GlobalX = getAngularDim().x + getAngularDim().points[2][0];
    const ray2GlobalY = getAngularDim().y + getAngularDim().points[2][1];
    mouse.downAt(ray2GlobalX, ray2GlobalY);
    Keyboard.withModifierKeys({ shift: true }, () => {
      // Relative to vertex (400, 300): (460, 380) has atan2(80, 60) ~ 53.13 deg -> 50 deg
      mouse.moveTo(460, 380);
      mouse.upAt(460, 380);
    });

    const editedGeom = computeAngularDimensionGeometry(
      getAngularDim().points[0],
      getAngularDim().points[1],
      getAngularDim().points[2],
      40,
    );
    expect((editedGeom.angleRad * 180) / Math.PI).toBeCloseTo(50, 2);
  });

  it("selects an angular dimension when clicking directly on its arc", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 300); // vertex
    mouse.clickAt(500, 300); // 1st ray along 0 deg
    Keyboard.withModifierKeys({ shift: true }, () => {
      mouse.clickAt(483, 356); // snaps to 30 deg
    });

    mouse.clickAt(20, 20);
    expect(h.state.selectedElementIds[getAngularDim().id]).toBeUndefined();

    // 30 deg span -> arc midpoint at 15 deg, r = 40
    const arcHitX = 400 + 40 * Math.cos((15 * Math.PI) / 180);
    const arcHitY = 300 + 40 * Math.sin((15 * Math.PI) / 180);
    mouse.clickAt(arcHitX, arcHitY);

    expect(h.state.selectedElementIds[getAngularDim().id]).toBe(true);
  });
});
