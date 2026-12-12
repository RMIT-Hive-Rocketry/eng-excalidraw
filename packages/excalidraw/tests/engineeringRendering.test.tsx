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

  it("allows click-selecting linear/angular dimensions, omits bogus midpoint handle, preserves Shift straightening, and snaps angular dimensions to 10-degree increments", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Place linear dimension from (100, 200) to (260, 200) (offset 32 -> dim line at y=232)
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    mouse.downAt(100, 200);
    mouse.moveTo(260, 200);
    mouse.upAt(260, 200);

    const getDim = () => h.app.scene.getNonDeletedElements()[0] as any;
    expect(getDim().customData?.engineering?.kind).toBe("dimension_linear");
    expect(h.state.selectedLinearElement?.elementId).toBe(getDim().id);

    // 2. Deselect, then click directly on the visible dimension line (180, 232)
    mouse.clickAt(20, 20);
    expect(h.state.selectedElementIds[getDim().id]).toBeUndefined();

    mouse.clickAt(180, 232);
    expect(h.state.selectedElementIds[getDim().id]).toBe(true);

    // Also selectable via witness/extension line at (100, 220)
    mouse.clickAt(20, 20);
    expect(h.state.selectedElementIds[getDim().id]).toBeUndefined();
    mouse.clickAt(100, 220);
    expect(h.state.selectedElementIds[getDim().id]).toBe(true);

    // 3. No midpoint handle between the two top corners & no accidental 3rd point or bounding box
    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    expect(
      LinearElementEditor.getEditorMidPoints(getDim(), elementsMap, h.state),
    ).toEqual([]);
    expect(hasBoundingBox([getDim()], h.state, h.app.editorInterface)).toBe(
      false,
    );

    mouse.downAt(180, 200);
    mouse.moveTo(180, 150);
    mouse.upAt(180, 150);
    expect(getDim().points).toHaveLength(2);
    expect(hasBoundingBox([getDim()], h.state, h.app.editorInterface)).toBe(
      false,
    );

    // 4. Move placed linear dimension by dragging its visible dimension line
    mouse.clickAt(180, 232);
    mouse.downAt(180, 232);
    mouse.moveTo(230, 282);
    mouse.upAt(230, 282);
    expect(getDim().x).toBeCloseTo(150, 1);
    expect(getDim().y).toBeCloseTo(250, 1);

    // 5. Lengthen via endpoint handle with Shift held -> stays strictly straight horizontally
    const rightHandleX = getDim().x + getDim().points[1][0];
    const rightHandleY = getDim().y + getDim().points[1][1];
    mouse.downAt(rightHandleX, rightHandleY);
    Keyboard.withModifierKeys({ shift: true }, () => {
      mouse.moveTo(rightHandleX + 80, rightHandleY + 18);
      mouse.upAt(rightHandleX + 80, rightHandleY + 18);
    });
    expect(getDim().points).toHaveLength(2);
    expect(getDim().points[1][0]).toBeGreaterThan(220);
    expect(getDim().points[1][1]).toBeCloseTo(0, 5);

    // 6. Angular dimension 10-degree Shift snapping during placement
    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.clickAt(400, 300); // vertex
    mouse.clickAt(500, 300); // 1st ray along 0 deg
    Keyboard.withModifierKeys({ shift: true }, () => {
      // atan2(56, 83) ~ 34 deg -> snaps to 30 deg
      mouse.clickAt(483, 356);
    });

    const getAng = () => h.app.scene.getNonDeletedElements()[1] as any;
    expect(getAng().customData?.engineering?.kind).toBe("dimension_angular");
    const placedGeom = computeAngularDimensionGeometry(
      getAng().points[0],
      getAng().points[1],
      getAng().points[2],
      40,
    );
    expect((placedGeom.angleRad * 180) / Math.PI).toBeCloseTo(30, 2);

    // 7. Dragging existing angular dimension ray endpoint with Shift snaps to 10 deg increments
    const ray2GlobalX = getAng().x + getAng().points[2][0];
    const ray2GlobalY = getAng().y + getAng().points[2][1];
    mouse.downAt(ray2GlobalX, ray2GlobalY);
    Keyboard.withModifierKeys({ shift: true }, () => {
      // Relative to vertex (400, 300): (460, 380) has atan2(80, 60) ~ 53.13 deg -> 50 deg
      mouse.moveTo(460, 380);
      mouse.upAt(460, 380);
    });
    const editedGeom = computeAngularDimensionGeometry(
      getAng().points[0],
      getAng().points[1],
      getAng().points[2],
      40,
    );
    expect((editedGeom.angleRad * 180) / Math.PI).toBeCloseTo(50, 2);

    // 8. Click directly on angular arc selects it (50 deg span -> midpoint at 25 deg, r=40)
    mouse.clickAt(20, 20);
    expect(h.state.selectedElementIds[getAng().id]).toBeUndefined();
    const arcHitX = 400 + 40 * Math.cos((25 * Math.PI) / 180);
    const arcHitY = 300 + 40 * Math.sin((25 * Math.PI) / 180);
    mouse.clickAt(arcHitX, arcHitY);
    expect(h.state.selectedElementIds[getAng().id]).toBe(true);
  });
});
