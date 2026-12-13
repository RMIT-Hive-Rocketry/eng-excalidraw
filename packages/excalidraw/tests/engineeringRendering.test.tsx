import React from "react";
import { act, fireEvent, queryByTestId, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  getDimensionLabelInfo,
  getElementBounds,
  hasBoundingBox,
  LinearElementEditor,
  newArrowElement,
  newElementWith,
  updateBoundElements,
} from "@excalidraw/element";
import {
  computeAngularDimensionGeometry,
  isDrawingScaleCalibrated,
  parseDimensionLengthInput,
} from "@excalidraw/engineering";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { renderEngineeringInteractiveOverlay } from "../renderer/engineeringInteractiveScene";
import { renderWireJunctionDots } from "../renderer/engineeringStaticScene";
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
    const updatedDim = h.app.scene.getNonDeletedElements()[0];
    expect(
      Math.hypot(
        (updatedDim as any).points[1][0],
        (updatedDim as any).points[1][1],
      ),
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

  it("validates scale calibration and parses dimension length inputs with unit conversion", () => {
    expect(isDrawingScaleCalibrated(undefined)).toBe(false);
    expect(
      isDrawingScaleCalibrated({
        pixelsPerUnit: 1,
        unit: "px",
        precision: 2,
        showScaleBar: false,
      }),
    ).toBe(false);
    expect(
      isDrawingScaleCalibrated({
        pixelsPerUnit: 2,
        unit: "mm",
        precision: 1,
        showScaleBar: true,
      }),
    ).toBe(true);

    expect(parseDimensionLengthInput("150", "mm")).toBe(150);
    expect(parseDimensionLengthInput(" 24.5 mm ", "mm")).toBe(24.5);
    expect(parseDimensionLengthInput("10 cm", "mm")).toBeCloseTo(100, 6);
    expect(parseDimensionLengthInput("1 in", "mm")).toBeCloseTo(25.4, 6);
    expect(parseDimensionLengthInput("0", "mm")).toBeNull();
    expect(parseDimensionLengthInput("-12", "mm")).toBeNull();
    expect(parseDimensionLengthInput("abc", "mm")).toBeNull();
    expect(parseDimensionLengthInput("10 px", "mm")).toBeNull();
  });

  it("defaults scale to estimated screen size with 'Scale:' prefix, flashes scale box without popup, and edits linear dimension length inline", async () => {
    await render(<Excalidraw />);

    // Default boot rounds screen mm scale to a clean 20px = 5mm grid (4 px/mm) and labels bottom scale box
    expect(h.state.engineeringScale).toEqual({
      pixelsPerUnit: 4,
      unit: "mm",
      precision: 1,
      showScaleBar: false,
    });
    const scaleBtn = screen.getByTestId("engineering-status-scale-btn");
    expect(scaleBtn.textContent).toBe("Scale: 4.0px/mm");
    expect(scaleBtn.classList.contains("is-flashing")).toBe(false);

    // Selecting linear dimension for the first time flashes bottom scale box with no dialog/toast popup
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    expect(h.state.toast).toBeNull();
    expect(h.state.openDialog).toBeNull();
    expect(h.app.engineering.isScaleBoxFlashing()).toBe(true);
    expect(scaleBtn.classList.contains("is-flashing")).toBe(true);

    // Clicking the flashing scale box clears the flash and opens the Engineering sidebar
    fireEvent.click(scaleBtn);
    expect(h.app.engineering.isScaleBoxFlashing()).toBe(false);
    expect(scaleBtn.classList.contains("is-flashing")).toBe(false);
    expect(h.state.openSidebar?.tab).toBe("engineering");

    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });

    API.setAppState({
      width: 1200,
      height: 800,
      openSidebar: null,
      engineeringScale: {
        pixelsPerUnit: 1,
        unit: "px",
        precision: 2,
        showScaleBar: false,
      },
    });
    expect(scaleBtn.textContent).toBe("Scale: 1:1 px");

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
            offset: 32,
            extGap: 6,
            extOvershoot: 6,
          },
        },
      },
    );
    const radialDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 100,
        y: 260,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(80, 0)],
        startArrowhead: null,
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: "radius",
          },
        },
      },
    );
    const angularDim = newElementWith(
      API.createElement({
        type: "line",
        x: 420,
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

    API.setElements([linearDim, radialDim, angularDim]);

    // 1. Uncalibrated (unit === "px") double-click on linear and radial dims
    //    flashes the bottom scale box instead of showing a toast popup
    for (const [el, hitX, hitY] of [
      [linearDim, 200, 152],
      [radialDim, 140, 260],
    ] as const) {
      act(() => {
        h.app.engineering.clearScaleBoxFlash();
      });
      API.setAppState({ toast: null });
      API.setSelectedElements([el]);
      mouse.doubleClickAt(hitX, hitY);
      expect(h.state.toast).toBeNull();
      expect(h.app.engineering.isScaleBoxFlashing()).toBe(true);
      expect(scaleBtn.classList.contains("is-flashing")).toBe(true);
      expect(h.state.editingTextElement).toBeNull();
      expect(h.state.selectedLinearElement?.isEditing).toBeFalsy();
      expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    }

    // 2. Calibrate drawing scale (2 px/mm) and double-click linear dimension
    API.setAppState({
      toast: null,
      engineeringScale: {
        pixelsPerUnit: 2,
        unit: "mm",
        precision: 1,
        showScaleBar: false,
      },
    });
    API.setSelectedElements([linearDim]);
    mouse.doubleClickAt(200, 152);

    const input = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("100.0");

    // 3. Enter "150" and press Enter -> resizes to 300 px (150.0 mm), preserving p0
    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    const getLinear = () => h.app.scene.getNonDeletedElements()[0] as any;
    expect(getLinear().x).toBeCloseTo(100, 5);
    expect(getLinear().y).toBeCloseTo(120, 5);
    expect(getLinear().points[1][0]).toBeCloseTo(300, 5);
    expect(getLinear().points[1][1]).toBeCloseTo(0, 5);

    const svgAfterResize = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    const svgText = new XMLSerializer().serializeToString(svgAfterResize);
    expect(svgText).toContain("150.0 mm");

    // 4. Double-click again, enter "10 cm" + Enter -> resizes to 200 px (100.0 mm)
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(250, 152);
    const input2 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    expect(input2.value).toBe("150.0");
    fireEvent.change(input2, { target: { value: "10 cm" } });
    fireEvent.keyDown(input2, { key: "Enter" });
    expect(getLinear().points[1][0]).toBeCloseTo(200, 5);

    // 5. Invalid input keeps editor open with invalid state; Escape cancels without mutating
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(200, 152);
    const input3 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input3, { target: { value: "not-a-length" } });
    fireEvent.keyDown(input3, { key: "Enter" });
    expect(
      screen
        .getByTestId("engineering-dim-label-editor")
        .classList.contains("is-invalid"),
    ).toBe(true);
    expect(getLinear().points[1][0]).toBeCloseTo(200, 5);

    fireEvent.change(input3, { target: { value: "500" } });
    fireEvent.keyDown(input3, { key: "Escape" });
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getLinear().points[1][0]).toBeCloseTo(200, 5);

    // 6. Entering a valid length ("125") and clicking off onto the canvas commits and closes
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(200, 152);
    const input4 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input4, { target: { value: "125" } });
    mouse.clickAt(20, 20);
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getLinear().points[1][0]).toBeCloseTo(250, 5);

    // 7. Entering a valid length ("12 cm") and blurring commits and closes
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(225, 152);
    const input5 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input5, { target: { value: "12 cm" } });
    fireEvent.blur(input5);
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getLinear().points[1][0]).toBeCloseTo(240, 5);

    // 8. Entering an invalid value ("bad") and clicking off dismisses without mutating
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(220, 152);
    const input6 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input6, { target: { value: "bad" } });
    mouse.clickAt(20, 20);
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getLinear().points[1][0]).toBeCloseTo(240, 5);

    // 9. Leaving the value unchanged and clicking off dismisses cleanly without mutating
    API.setSelectedElements([getLinear()]);
    mouse.doubleClickAt(220, 152);
    await screen.findByTestId("engineering-dim-label-input");
    mouse.clickAt(20, 20);
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getLinear().points[1][0]).toBeCloseTo(240, 5);
  });

  it("snaps linear dimensions to nearby object features and keeps them associatively bound on move, resize, and rotate", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 1,
        unit: "mm",
        precision: 1,
        showScaleBar: false,
      },
    });

    const rect = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 200,
      height: 120,
    });
    API.setElements([rect]);

    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });

    // 1. Hover near top-left corner -> shows corner snap indicator
    mouse.moveTo(104, 103);
    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "snap_point",
      point: [100, 100],
      snapKind: "corner",
    });

    // Drag near top-left corner (104, 103) to near top-right corner (296, 104)
    mouse.downAt(104, 103);
    mouse.moveTo(296, 104);
    const dragOverlay = h.app.engineering.getLiveOverlay();
    expect(dragOverlay?.kind).toBe("line");
    if (dragOverlay?.kind === "line") {
      expect(dragOverlay.offset).toBe(-32);
      expect(dragOverlay.snappedStart).toEqual([100, 100]);
      expect(dragOverlay.snappedEnd).toEqual([300, 100]);
    }
    mouse.upAt(296, 104);

    const getRect = () =>
      h.app.scene.getNonDeletedElements().find((el) => el.id === rect.id)!;
    const getDim = () =>
      h.app.scene
        .getNonDeletedElements()
        .find(
          (el) => el.customData?.engineering?.kind === "dimension_linear",
        ) as any;

    expect(getDim()).toBeTruthy();
    expect(getDim().x).toBeCloseTo(100, 3);
    expect(getDim().y).toBeCloseTo(100, 3);
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);
    expect(getDim().points[1][1]).toBeCloseTo(0, 3);
    expect(getDim().customData.engineering.offset).toBe(-32);
    expect(getDim().startBinding).toEqual({
      elementId: rect.id,
      fixedPoint: [0, 0],
      mode: "inside",
    });
    expect(getDim().endBinding).toEqual({
      elementId: rect.id,
      fixedPoint: [1, 0],
      mode: "inside",
    });
    expect(getRect().boundElements).toContainEqual({
      id: getDim().id,
      type: "arrow",
    });

    // 2. Move the rectangle by (+80, +50) -> linear dimension follows
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    API.setSelectedElements([getRect()]);
    mouse.downAt(200, 160);
    mouse.moveTo(280, 210);
    mouse.upAt(280, 210);

    expect(getRect().x).toBeCloseTo(180, 1);
    expect(getRect().y).toBeCloseTo(150, 1);
    expect(getDim().x).toBeCloseTo(180, 1);
    expect(getDim().y).toBeCloseTo(150, 1);
    expect(getDim().points[1][0]).toBeCloseTo(200, 1);
    expect(getDim().points[1][1]).toBeCloseTo(0, 1);

    // 3. Resize the rectangle width from 200 -> 320 using east handle -> dimension stretches to 320
    UI.resize(getRect(), "e", [120, 0]);
    expect(getRect().width).toBeCloseTo(320, 1);
    expect(getDim().x).toBeCloseTo(180, 1);
    expect(getDim().y).toBeCloseTo(150, 1);
    expect(getDim().points[1][0]).toBeCloseTo(320, 1);
    expect(getDim().points[1][1]).toBeCloseTo(0, 1);

    const updatedLabel = getDimensionLabelInfo(
      getDim(),
      h.state.engineeringScale,
    );
    expect(updatedLabel?.text).toBe("320.0 mm");

    // 4. Rotate the rectangle by 90 deg -> bound dimension follows rotated corners
    h.app.scene.mutateElement(getRect(), { angle: (Math.PI / 2) as any });
    updateBoundElements(getRect(), h.app.scene);
    const rotatedSpan = Math.hypot(
      getDim().points[1][0],
      getDim().points[1][1],
    );
    expect(rotatedSpan).toBeCloseTo(320, 1);
    expect(Math.abs(getDim().points[1][1])).toBeCloseTo(320, 1);
    expect(Math.abs(getDim().points[1][0])).toBeCloseTo(0, 1);

    // 5. Cross-object gap dimension + edge-midpoint snap + endpoint dragging
    const rectA = API.createElement({
      type: "rectangle",
      x: 50,
      y: 400,
      width: 100,
      height: 80,
    });
    const rectB = API.createElement({
      type: "rectangle",
      x: 250,
      y: 400,
      width: 100,
      height: 80,
    });
    API.setElements([rectA, rectB]);

    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    // Snap start to right midpoint of rectA (150, 440) and end to left midpoint of rectB (250, 440)
    mouse.downAt(149, 442);
    mouse.moveTo(251, 439);
    mouse.upAt(251, 439);

    const getGapDim = () =>
      h.app.scene
        .getNonDeletedElements()
        .find(
          (el) => el.customData?.engineering?.kind === "dimension_linear",
        ) as any;

    expect(getGapDim().startBinding?.elementId).toBe(rectA.id);
    expect(getGapDim().endBinding?.elementId).toBe(rectB.id);
    expect(getGapDim().x).toBeCloseTo(150, 1);
    expect(getGapDim().y).toBeCloseTo(440, 1);
    expect(getGapDim().points[1][0]).toBeCloseTo(100, 1);

    // Move rectB +60 right -> gap dimension increases to 160
    h.app.scene.mutateElement(rectB, { x: 310 });
    updateBoundElements(rectB, h.app.scene);
    expect(getGapDim().points[1][0]).toBeCloseTo(160, 1);

    // Drag gap dimension end handle off rectB onto rectA top-right corner (150, 400)
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.clickAt(200, 472);
    const endHandleX = getGapDim().x + getGapDim().points[1][0];
    const endHandleY = getGapDim().y + getGapDim().points[1][1];
    mouse.downAt(endHandleX, endHandleY);
    mouse.moveTo(151, 402);
    mouse.upAt(151, 402);

    expect(getGapDim().endBinding).toEqual({
      elementId: rectA.id,
      fixedPoint: [1, 0],
      mode: "inside",
    });
    expect(getGapDim().points[1][1]).toBeCloseTo(-40, 1);

    // Drag that same endpoint out into empty space -> unbinds endBinding
    const newEndX = getGapDim().x + getGapDim().points[1][0];
    const newEndY = getGapDim().y + getGapDim().points[1][1];
    mouse.downAt(newEndX, newEndY);
    mouse.moveTo(420, 320);
    mouse.upAt(420, 320);
    expect(getGapDim().endBinding).toBeNull();
    expect(getGapDim().startBinding?.elementId).toBe(rectA.id);

    // 6. Ctrl/Cmd bypass disables proximity snapping and binding
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(53, 403);
      mouse.moveTo(147, 403);
      mouse.upAt(147, 403);
    });
    const dims = h.app.scene
      .getNonDeletedElements()
      .filter(
        (el) => el.customData?.engineering?.kind === "dimension_linear",
      ) as any[];
    const unSnappedDim = dims[dims.length - 1];
    expect(unSnappedDim.startBinding).toBeNull();
    expect(unSnappedDim.endBinding).toBeNull();
    expect(unSnappedDim.x).toBe(53);
    expect(unSnappedDim.y).toBe(403);
  });

  it("shows a soft warning toast when trying to adjust the length of a bound linear dimension", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 2,
        unit: "mm",
        precision: 1,
        showScaleBar: false,
      },
    });

    const rect = API.createElement({
      type: "rectangle",
      x: 100,
      y: 120,
      width: 200,
      height: 120,
    });
    API.setElements([rect]);

    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });

    // Place a linear dimension snapped/bound to rect's top edge
    mouse.downAt(104, 123);
    mouse.moveTo(296, 124);
    mouse.upAt(296, 124);

    const getDim = () =>
      h.app.scene
        .getNonDeletedElements()
        .find(
          (el) => el.customData?.engineering?.kind === "dimension_linear",
        ) as any;

    expect(getDim().startBinding?.elementId).toBe(rect.id);
    expect(getDim().endBinding?.elementId).toBe(rect.id);
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);

    // 1. Double-click the bound dimension -> soft warning toast, no inline editor
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    const labelInfo = getDimensionLabelInfo(
      getDim(),
      h.state.engineeringScale,
    )!;
    expect(labelInfo).toBeTruthy();
    mouse.doubleClickAt(getDim().x + labelInfo.x, getDim().y + labelInfo.y);

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    const expectedMsg =
      "Adjusting the length of a dimension connected to an object is not supported. Resize the object or detach the dimension first.";
    const toastMessage = document.querySelector(".Toast__message");
    expect(toastMessage?.textContent).toBe(expectedMsg);
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);
    expect(getDim().startBinding?.elementId).toBe(rect.id);
    expect(getDim().endBinding?.elementId).toBe(rect.id);

    // 2. Stats panel Length input is readOnly and warns when clicked
    act(() => {
      h.app.setToast(null);
      API.setSelectedElements([getDim()]);
    });
    fireEvent.contextMenu(GlobalTestState.interactiveCanvas, {
      button: 2,
      clientX: 1,
      clientY: 1,
    });
    const contextMenu = UI.queryContextMenu();
    fireEvent.click(queryByTestId(contextMenu!, "stats")!);
    const stats = UI.queryStats();
    expect(stats).toBeTruthy();
    const lengthInput = stats!.querySelector(
      'input[aria-label="Length"]',
    ) as HTMLInputElement;
    expect(lengthInput.readOnly).toBe(true);
    fireEvent.click(lengthInput);
    expect(document.querySelector(".Toast__message")?.textContent).toBe(
      expectedMsg,
    );
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);

    // 3. Deleting the bound object allows editing the now-unbound linear dimension
    act(() => {
      h.app.setToast(null);
      h.app.scene.mapElements((el) =>
        el.id === rect.id ? newElementWith(el, { isDeleted: true }) : el,
      );
      API.setAppState({ stats: { ...h.state.stats, open: false } });
    });
    API.setSelectedElements([getDim()]);
    mouse.doubleClickAt(getDim().x + labelInfo.x, getDim().y + labelInfo.y);
    const editorInput = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(editorInput, { target: { value: "150" } });
    fireEvent.keyDown(editorInput, { key: "Enter" });
    expect(getDim().points[1][0]).toBeCloseTo(300, 3);
  });

  it("supports double-click editing of angular dimensions in degrees and radians while preserving sweep side", async () => {
    await render(<Excalidraw />);
    // Leave scale in px mode to verify angle editing does not require linear calibration
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 1,
        unit: "px",
        precision: 1,
        showScaleBar: false,
      },
    });

    // Stored as `[rayA, vertex, rayB]` -> rayA=(480, 200), vertex=(400, 200), rayB=(400, 300) (90°)
    const angularDim = newElementWith(
      API.createElement({
        type: "line",
        x: 480,
        y: 200,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(-80, 0),
          pointFrom<LocalPoint>(-80, 100),
        ],
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_angular",
            arcRadius: 40,
            overrideText: "CUSTOM",
          },
        },
      },
    );
    API.setElements([angularDim]);
    API.setSelectedElements([angularDim]);

    // 1. Double-clicking opens inline angle editor initialized with 90.0 and unit °
    const labelInfo = getDimensionLabelInfo(
      angularDim,
      h.state.engineeringScale,
    )!;
    mouse.doubleClickAt(angularDim.x + labelInfo.x, angularDim.y + labelInfo.y);

    const input = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("90.0");
    expect(input.getAttribute("aria-label")).toBe(
      "Edit angular dimension angle",
    );
    expect(
      screen.getByTestId("engineering-dim-label-editor").textContent,
    ).toContain("°");

    // 2. Enter "45" + Enter -> updates rayB (points[2]) to 45° while preserving rayA, vertex (-80, 0), and rayB length (100px), and clears overrideText
    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    const getAngular = () => h.app.scene.getNonDeletedElements()[0] as any;
    expect(getAngular().x).toBeCloseTo(480, 4);
    expect(getAngular().y).toBeCloseTo(200, 4);
    expect(getAngular().points[0]).toEqual([0, 0]);
    expect(getAngular().points[1]).toEqual([-80, 0]);
    expect(getAngular().points[2][0]).toBeCloseTo(
      -80 + 100 * Math.cos(Math.PI / 4),
      3,
    );
    expect(getAngular().points[2][1]).toBeCloseTo(
      100 * Math.sin(Math.PI / 4),
      3,
    );
    expect(getAngular().customData.engineering.overrideText).toBeUndefined();

    const svgAfterEdit = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    const svgText = new XMLSerializer().serializeToString(svgAfterEdit);
    expect(svgText).toContain("45.0°");

    // 3. Supports degree suffix ("60°") and radians ("1.5708 rad"), rejects invalid inputs
    const infoAfter = getDimensionLabelInfo(
      getAngular(),
      h.state.engineeringScale,
    )!;
    API.setSelectedElements([getAngular()]);
    mouse.doubleClickAt(
      getAngular().x + infoAfter.x,
      getAngular().y + infoAfter.y,
    );
    const input2 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input2, { target: { value: "200" } });
    fireEvent.keyDown(input2, { key: "Enter" });
    expect(
      screen
        .getByTestId("engineering-dim-label-editor")
        .classList.contains("is-invalid"),
    ).toBe(true);

    fireEvent.change(input2, { target: { value: "60°" } });
    fireEvent.keyDown(input2, { key: "Enter" });
    expect(getAngular().points[2][0]).toBeCloseTo(
      -80 + 100 * Math.cos(Math.PI / 3),
      3,
    );
    expect(getAngular().points[2][1]).toBeCloseTo(
      100 * Math.sin(Math.PI / 3),
      3,
    );

    const info60 = getDimensionLabelInfo(
      getAngular(),
      h.state.engineeringScale,
    )!;
    API.setSelectedElements([getAngular()]);
    mouse.doubleClickAt(getAngular().x + info60.x, getAngular().y + info60.y);
    const input3 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(input3, { target: { value: `${Math.PI / 2} rad` } });
    fireEvent.keyDown(input3, { key: "Enter" });
    expect(getAngular().points[2][0]).toBeCloseTo(-80, 3);
    expect(getAngular().points[2][1]).toBeCloseTo(100, 3);

    // 4. Preserves negative sweep side (ccwDelta > pi: rayA=[80, 0] from vertex, rayB=[0, -80] from vertex)
    const negSweepDim = newElementWith(
      API.createElement({
        type: "line",
        x: 580,
        y: 300,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(-80, 0),
          pointFrom<LocalPoint>(-80, -80),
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
    API.setElements([negSweepDim]);
    API.setSelectedElements([negSweepDim]);
    const negInfo = getDimensionLabelInfo(
      negSweepDim,
      h.state.engineeringScale,
    )!;
    mouse.doubleClickAt(negSweepDim.x + negInfo.x, negSweepDim.y + negInfo.y);
    const negInput = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(negInput, { target: { value: "30" } });
    fireEvent.keyDown(negInput, { key: "Enter" });
    const updatedNeg = h.app.scene.getNonDeletedElements()[0] as any;
    expect(updatedNeg.points[2][0]).toBeCloseTo(
      -80 + 80 * Math.cos(-Math.PI / 6),
      3,
    );
    expect(updatedNeg.points[2][1]).toBeCloseTo(80 * Math.sin(-Math.PI / 6), 3);
    expect(updatedNeg.points[2][1]).toBeLessThan(0);

    // 5. Clicking off after editing angular dimension applies the angle change
    API.setSelectedElements([updatedNeg]);
    const info30 = getDimensionLabelInfo(updatedNeg, h.state.engineeringScale)!;
    mouse.doubleClickAt(updatedNeg.x + info30.x, updatedNeg.y + info30.y);
    const negInput2 = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(negInput2, { target: { value: "45" } });
    mouse.clickAt(20, 20);
    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    const updated45 = h.app.scene.getNonDeletedElements()[0] as any;
    expect(updated45.points[2][0]).toBeCloseTo(
      -80 + 80 * Math.cos(-Math.PI / 4),
      3,
    );
    expect(updated45.points[2][1]).toBeCloseTo(80 * Math.sin(-Math.PI / 4), 3);
  });

  it("shows explicit 3-step progress in the angular dimension live overlay and cursor pill", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const renderedTexts: string[] = [];
    const fillStylesAtText: string[] = [];
    const strokeStylesAtStroke: string[] = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      setLineDash: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(() => {
        strokeStylesAtStroke.push(String(mockCtx.strokeStyle));
      }),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
      fillText: vi.fn((text: string) => {
        renderedTexts.push(text);
        fillStylesAtText.push(String(mockCtx.fillStyle));
      }),
      strokeStyle: "",
      fillStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
    } as unknown as CanvasRenderingContext2D;

    const renderConfig = {
      theme: "light" as const,
      zoom: h.state.zoom,
      scrollX: h.state.scrollX,
      scrollY: h.state.scrollY,
    };

    // Step 1/3: Hovering with angular tool before 1st click
    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.moveTo(300, 200);

    const step1Overlay = h.app.engineering.getLiveOverlay();
    expect(step1Overlay).toEqual({
      kind: "angular",
      step: 1,
      stepLabel: "1/3: Click vertex",
      cursor: [300, 200],
    });
    renderEngineeringInteractiveOverlay(mockCtx, step1Overlay!, renderConfig);
    expect(renderedTexts).toContain("1/3: Click vertex");
    expect(fillStylesAtText).toEqual(["#6965db"]);
    expect(strokeStylesAtStroke).toEqual(["#6965db"]);

    // Inherits explicit selectionColor and switches dark-mode default to Excalidraw purple
    fillStylesAtText.length = 0;
    strokeStylesAtStroke.length = 0;
    renderEngineeringInteractiveOverlay(mockCtx, step1Overlay!, {
      ...renderConfig,
      theme: "dark",
    });
    expect(fillStylesAtText).toEqual(["#b4b0ff"]);
    expect(strokeStylesAtStroke).toEqual(["#b4b0ff"]);

    fillStylesAtText.length = 0;
    strokeStylesAtStroke.length = 0;
    renderEngineeringInteractiveOverlay(
      mockCtx,
      {
        kind: "line",
        start: [100, 100],
        end: [220, 100],
        label: "120 px",
      },
      renderConfig,
      "#7c3aed",
    );
    expect(fillStylesAtText).toEqual(["#7c3aed"]);
    expect(strokeStylesAtStroke).toEqual(["#7c3aed", "#7c3aed"]);

    fillStylesAtText.length = 0;
    strokeStylesAtStroke.length = 0;
    renderEngineeringInteractiveOverlay(
      mockCtx,
      {
        kind: "line",
        start: [100, 100],
        end: [220, 100],
        label: "120 px",
      },
      renderConfig,
    );
    expect(fillStylesAtText).toEqual(["#6965db"]);
    expect(strokeStylesAtStroke).toEqual(["#6965db", "#6965db"]);

    // Step 2/3: After vertex click, moving to pick 1st ray
    mouse.clickAt(300, 200);
    mouse.moveTo(420, 200);

    const step2Overlay = h.app.engineering.getLiveOverlay();
    expect(step2Overlay).toEqual({
      kind: "angular",
      step: 2,
      stepLabel: "2/3: Click 1st ray",
      cursor: [420, 200],
      vertex: [300, 200],
      rayA: [420, 200],
    });
    renderEngineeringInteractiveOverlay(mockCtx, step2Overlay!, renderConfig);
    expect(renderedTexts).toContain("2/3: Click 1st ray");

    // Step 3/3: After 1st ray click, moving to pick 2nd ray with live angle & Shift hint
    mouse.clickAt(420, 200);
    mouse.moveTo(300, 320);

    const step3Overlay = h.app.engineering.getLiveOverlay();
    expect(step3Overlay).toMatchObject({
      kind: "angular",
      step: 3,
      stepLabel: "3/3: Click 2nd ray (Shift: 10°)",
      cursor: [300, 320],
      vertex: [300, 200],
      rayA: [420, 200],
      rayB: [300, 320],
    });
    expect((step3Overlay as any).label).toContain("90");
    renderEngineeringInteractiveOverlay(mockCtx, step3Overlay!, renderConfig);
    expect(renderedTexts).toContain("3/3: Click 2nd ray (Shift: 10°)");
    expect(renderedTexts).toContain((step3Overlay as any).label);

    // Completing 3rd click creates element and clears overlay
    mouse.clickAt(300, 320);
    expect(h.elements).toHaveLength(1);
    expect(h.elements[0].customData?.engineering?.kind).toBe(
      "dimension_angular",
    );
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    // Re-entering angular tool shows step 1 on hover; switching to selection clears it
    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    mouse.moveTo(250, 150);
    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "angular",
      step: 1,
      stepLabel: "1/3: Click vertex",
      cursor: [250, 150],
    });
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("supports Smaller/Larger angle segmented buttons in side dialog and Stats, defaulting to Smaller, plus reflex inline editing", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Selecting dimension_angular tool exposes Smaller/Larger button group in the left side dialog, defaulting to Smaller
    act(() => {
      h.app.setActiveTool({ type: "dimension_angular" });
    });
    const smallerBtn = await screen.findByTestId("angular-angle-smaller-btn");
    const largerBtn = await screen.findByTestId("angular-angle-larger-btn");
    expect(smallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(largerBtn.getAttribute("aria-checked")).toBe("false");

    // Select Larger before placing a 90° corner -> live overlay & created element measure 270.0°
    fireEvent.click(largerBtn);
    expect(smallerBtn.getAttribute("aria-checked")).toBe("false");
    expect(largerBtn.getAttribute("aria-checked")).toBe("true");

    mouse.clickAt(300, 200); // vertex
    mouse.clickAt(400, 200); // 1st ray (right)
    mouse.moveTo(300, 300); // 2nd ray (down)
    expect((h.app.engineering.getLiveOverlay() as any)?.label).toBe("270.0°");
    mouse.clickAt(300, 300);

    const getAng = () => h.app.scene.getNonDeletedElements()[0] as any;
    expect(getAng().customData?.engineering?.useLargerAngle).toBe(true);

    const svgReflex = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    expect(new XMLSerializer().serializeToString(svgReflex)).toContain(
      "270.0°",
    );

    // 2. Click Smaller from the side dialog -> immediately updates button state & element to 90.0°
    const selectionSmallerBtn = await screen.findByTestId(
      "angular-angle-smaller-btn",
    );
    const selectionLargerBtn = await screen.findByTestId(
      "angular-angle-larger-btn",
    );
    expect(selectionLargerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionSmallerBtn.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(selectionSmallerBtn);
    expect(getAng().customData?.engineering?.useLargerAngle).toBe(false);
    expect(selectionSmallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionLargerBtn.getAttribute("aria-checked")).toBe("false");

    // Clicking Larger from the side dialog immediately flips back without clicking off
    fireEvent.click(selectionLargerBtn);
    expect(getAng().customData?.engineering?.useLargerAngle).toBe(true);
    expect(selectionLargerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionSmallerBtn.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(selectionSmallerBtn);
    expect(getAng().customData?.engineering?.useLargerAngle).toBe(false);
    expect(selectionSmallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionLargerBtn.getAttribute("aria-checked")).toBe("false");

    const svgAcute = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    expect(new XMLSerializer().serializeToString(svgAcute)).toContain("90.0°");

    // 3. Open Stats dialog and switch back to Larger -> switches both panels & element to 270.0°
    fireEvent.contextMenu(GlobalTestState.interactiveCanvas, {
      button: 2,
      clientX: 1,
      clientY: 1,
    });
    const contextMenu = UI.queryContextMenu();
    fireEvent.click(queryByTestId(contextMenu!, "stats")!);
    const stats = UI.queryStats()!;
    const statsSmallerBtn = stats.querySelector(
      '[data-testid="stats-angular-smaller-btn"]',
    ) as HTMLButtonElement;
    const statsLargerBtn = stats.querySelector(
      '[data-testid="stats-angular-larger-btn"]',
    ) as HTMLButtonElement;
    expect(statsSmallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(statsLargerBtn.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(statsLargerBtn);
    expect(getAng().customData?.engineering?.useLargerAngle).toBe(true);
    expect(statsLargerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionLargerBtn.getAttribute("aria-checked")).toBe("true");
    expect(selectionSmallerBtn.getAttribute("aria-checked")).toBe("false");

    // 4. Double-click reflex label to edit to "240" -> preserves larger angle and updates geometry
    const reflexInfo = getDimensionLabelInfo(
      getAng(),
      h.state.engineeringScale,
    )!;
    mouse.doubleClickAt(getAng().x + reflexInfo.x, getAng().y + reflexInfo.y);
    const input = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    expect(input.value).toBe("270.0");
    fireEvent.change(input, { target: { value: "240" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const geomAfter = computeAngularDimensionGeometry(
      getAng().points[0],
      getAng().points[1],
      getAng().points[2],
      getAng().customData.engineering.arcRadius,
      getAng().customData.engineering.useLargerAngle,
    );
    expect((geomAfter.angleRad * 180) / Math.PI).toBeCloseTo(240, 2);
  });

  it("renders wire/pipe junction dots at T-junctions in SVG export and canvas static pass while skipping 4-way crossings", async () => {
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

    const svg = await exportScene({
      type: "svg",
      data: {
        elements: [mainBus, teeBranch, crossingWire],
        appState: {
          viewBackgroundColor: "#ffffff",
        },
        files: {},
      },
    });

    const junctionGroup = svg.querySelector(
      '[data-engineering-wire-junctions="true"]',
    );
    expect(junctionGroup).toBeTruthy();
    const circles = junctionGroup!.querySelectorAll("circle");
    expect(circles).toHaveLength(1);
    expect(Number(circles[0].getAttribute("r"))).toBeCloseTo(4.5, 4);

    // Canvas helper draws the same dot with scroll offset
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

    renderWireJunctionDots(mockCtx, [mainBus, teeBranch, crossingWire], 12, 8);
    expect(drawnArcs).toEqual([[192, 208, 4.5]]);
  });
});
