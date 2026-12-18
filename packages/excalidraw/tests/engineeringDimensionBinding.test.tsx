import React from "react";
import { act, fireEvent, queryByTestId, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  getDimensionLabelInfo,
  newElementWith,
  updateBoundElements,
} from "@excalidraw/element";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer, UI } from "./helpers/ui";
import { render, GlobalTestState } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const BOUND_LENGTH_WARNING =
  "Adjusting the length of a dimension connected to an object is not supported. Resize the object or detach the dimension first.";

const getDim = () =>
  h.app.scene
    .getNonDeletedElements()
    .find(
      (el) => el.customData?.engineering?.kind === "dimension_linear",
    ) as any;

const selectLinearDimensionTool = () => {
  act(() => {
    h.app.setActiveTool({ type: "dimension_linear" });
  });
};

const selectSelectionTool = () => {
  act(() => {
    h.app.setActiveTool({ type: "selection" });
  });
};

/** Renders a 1 px/mm scene holding a single 200x120 rectangle at (100, 100). */
const setupSceneWithRect = async () => {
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

  const getRect = () =>
    h.app.scene.getNonDeletedElements().find((el) => el.id === rect.id)!;

  return { rect, getRect };
};

/** Drags a dimension between the rectangle's top corners so both ends bind to it. */
const placeDimensionOnRectTopEdge = () => {
  selectLinearDimensionTool();
  mouse.downAt(104, 103);
  mouse.moveTo(296, 104);
  mouse.upAt(296, 104);
};

/** Renders a 1 px/mm scene with two 100x80 rectangles 100px apart. */
const setupSceneWithTwoRects = async () => {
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

  return { rectA, rectB };
};

/** Snaps a gap dimension from rectA's right edge midpoint to rectB's left edge midpoint. */
const placeGapDimension = () => {
  selectLinearDimensionTool();
  mouse.downAt(149, 442);
  mouse.moveTo(251, 439);
  mouse.upAt(251, 439);
};

const dragDimensionEndHandleTo = (toX: number, toY: number) => {
  const endHandleX = getDim().x + getDim().points[1][0];
  const endHandleY = getDim().y + getDim().points[1][1];
  mouse.downAt(endHandleX, endHandleY);
  mouse.moveTo(toX, toY);
  mouse.upAt(toX, toY);
};

/** Renders a 2 px/mm scene with a dimension bound to both top corners of a rectangle. */
const setupBoundDimension = async () => {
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

  selectLinearDimensionTool();
  mouse.downAt(104, 123);
  mouse.moveTo(296, 124);
  mouse.upAt(296, 124);
  selectSelectionTool();

  // precondition: the placed dimension spans and is bound to the rectangle
  expect(getDim().startBinding?.elementId).toBe(rect.id);
  expect(getDim().endBinding?.elementId).toBe(rect.id);
  expect(getDim().points[1][0]).toBeCloseTo(200, 3);

  const labelInfo = getDimensionLabelInfo(getDim(), h.state.engineeringScale)!;
  const doubleClickLabel = () =>
    mouse.doubleClickAt(getDim().x + labelInfo.x, getDim().y + labelInfo.y);

  return { rect, doubleClickLabel };
};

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

describe("Engineering dimension snapping & associative binding", () => {
  it("shows a corner snap indicator when hovering near a shape corner", async () => {
    await setupSceneWithRect();
    selectLinearDimensionTool();

    mouse.moveTo(104, 103);

    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "snap_point",
      point: [100, 100],
      snapKind: "corner",
    });
  });

  it("previews the offset dimension line snapped to both corners while dragging", async () => {
    await setupSceneWithRect();
    selectLinearDimensionTool();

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
  });

  it("places the dimension exactly on the snapped corners", async () => {
    await setupSceneWithRect();

    placeDimensionOnRectTopEdge();

    expect(getDim()).toBeTruthy();
    expect(getDim().x).toBeCloseTo(100, 3);
    expect(getDim().y).toBeCloseTo(100, 3);
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);
    expect(getDim().points[1][1]).toBeCloseTo(0, 3);
    expect(getDim().customData.engineering.offset).toBe(-32);
  });

  it("binds both dimension ends to the snapped shape", async () => {
    const { rect, getRect } = await setupSceneWithRect();

    placeDimensionOnRectTopEdge();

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
  });

  it("follows the bound shape when it is moved", async () => {
    const { getRect } = await setupSceneWithRect();
    placeDimensionOnRectTopEdge();

    selectSelectionTool();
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
  });

  it("stretches with the bound shape when it is resized", async () => {
    const { getRect } = await setupSceneWithRect();
    placeDimensionOnRectTopEdge();
    selectSelectionTool();

    UI.resize(getRect(), "e", [120, 0]);

    expect(getRect().width).toBeCloseTo(320, 1);
    expect(getDim().x).toBeCloseTo(100, 1);
    expect(getDim().y).toBeCloseTo(100, 1);
    expect(getDim().points[1][0]).toBeCloseTo(320, 1);
    expect(getDim().points[1][1]).toBeCloseTo(0, 1);
  });

  it("recomputes the dimension label when the bound shape is resized", async () => {
    const { getRect } = await setupSceneWithRect();
    placeDimensionOnRectTopEdge();
    selectSelectionTool();

    UI.resize(getRect(), "e", [120, 0]);

    expect(
      getDimensionLabelInfo(getDim(), h.state.engineeringScale)?.text,
    ).toBe("320.0 mm");
  });

  it("follows the rotated corners when the bound shape is rotated 90 degrees", async () => {
    const { getRect } = await setupSceneWithRect();
    placeDimensionOnRectTopEdge();
    selectSelectionTool();

    h.app.scene.mutateElement(getRect(), { angle: (Math.PI / 2) as any });
    updateBoundElements(getRect(), h.app.scene);

    const rotatedSpan = Math.hypot(
      getDim().points[1][0],
      getDim().points[1][1],
    );
    expect(rotatedSpan).toBeCloseTo(200, 1);
    expect(Math.abs(getDim().points[1][1])).toBeCloseTo(200, 1);
    expect(Math.abs(getDim().points[1][0])).toBeCloseTo(0, 1);
  });

  it("binds a gap dimension to the facing edge midpoints of two shapes", async () => {
    const { rectA, rectB } = await setupSceneWithTwoRects();

    placeGapDimension();

    expect(getDim().startBinding?.elementId).toBe(rectA.id);
    expect(getDim().endBinding?.elementId).toBe(rectB.id);
    expect(getDim().x).toBeCloseTo(150, 1);
    expect(getDim().y).toBeCloseTo(440, 1);
    expect(getDim().points[1][0]).toBeCloseTo(100, 1);
  });

  it("grows the gap dimension when one of the bound shapes moves away", async () => {
    const { rectB } = await setupSceneWithTwoRects();
    placeGapDimension();

    h.app.scene.mutateElement(rectB, { x: 310 });
    updateBoundElements(rectB, h.app.scene);

    expect(getDim().points[1][0]).toBeCloseTo(160, 1);
  });

  it("rebinds a gap dimension end dragged onto another shape's corner", async () => {
    const { rectA } = await setupSceneWithTwoRects();
    placeGapDimension();
    selectSelectionTool();
    mouse.clickAt(200, 472);

    // drag the end handle off rectB onto rectA's top-right corner (150, 400)
    dragDimensionEndHandleTo(151, 402);

    expect(getDim().endBinding).toEqual({
      elementId: rectA.id,
      fixedPoint: [1, 0],
      mode: "inside",
    });
    expect(getDim().points[1][1]).toBeCloseTo(-40, 1);
  });

  it("unbinds a gap dimension end dragged out into empty space", async () => {
    const { rectA } = await setupSceneWithTwoRects();
    placeGapDimension();
    selectSelectionTool();
    mouse.clickAt(200, 472);

    dragDimensionEndHandleTo(420, 320);

    expect(getDim().endBinding).toBeNull();
    expect(getDim().startBinding?.elementId).toBe(rectA.id);
  });

  it("skips proximity snapping and binding while Ctrl is held during placement", async () => {
    await setupSceneWithTwoRects();
    selectLinearDimensionTool();

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(53, 403);
      mouse.moveTo(147, 403);
      mouse.upAt(147, 403);
    });

    expect(getDim().startBinding).toBeNull();
    expect(getDim().endBinding).toBeNull();
    expect(getDim().x).toBe(53);
    expect(getDim().y).toBe(403);
  });
});

describe("Engineering bound dimension length warning", () => {
  it("shows a soft warning toast when double-clicking the label of a bound dimension", async () => {
    const { doubleClickLabel } = await setupBoundDimension();

    doubleClickLabel();

    expect(document.querySelector(".Toast__message")?.textContent).toBe(
      BOUND_LENGTH_WARNING,
    );
  });

  it("opens no inline editor when double-clicking the label of a bound dimension", async () => {
    const { doubleClickLabel } = await setupBoundDimension();

    doubleClickLabel();

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
  });

  it("leaves a bound dimension's length and bindings untouched when double-clicked", async () => {
    const { rect, doubleClickLabel } = await setupBoundDimension();

    doubleClickLabel();

    expect(getDim().points[1][0]).toBeCloseTo(200, 3);
    expect(getDim().startBinding?.elementId).toBe(rect.id);
    expect(getDim().endBinding?.elementId).toBe(rect.id);
  });

  it("renders the Stats Length input of a bound dimension as read-only", async () => {
    await setupBoundDimension();
    API.setSelectedElements([getDim()]);

    const stats = openStatsForSelection();

    const lengthInput = stats.querySelector(
      'input[aria-label="Length"]',
    ) as HTMLInputElement;
    expect(lengthInput.readOnly).toBe(true);
  });

  it("warns and keeps the length when clicking the Stats Length input of a bound dimension", async () => {
    await setupBoundDimension();
    act(() => {
      API.setSelectedElements([getDim()]);
    });
    const stats = openStatsForSelection();
    const lengthInput = stats.querySelector(
      'input[aria-label="Length"]',
    ) as HTMLInputElement;

    fireEvent.click(lengthInput);

    expect(document.querySelector(".Toast__message")?.textContent).toBe(
      BOUND_LENGTH_WARNING,
    );
    expect(getDim().points[1][0]).toBeCloseTo(200, 3);
  });

  it("allows inline length editing once the bound object is deleted", async () => {
    const { rect, doubleClickLabel } = await setupBoundDimension();

    act(() => {
      h.app.scene.mapElements((el) =>
        el.id === rect.id ? newElementWith(el, { isDeleted: true }) : el,
      );
    });
    API.setSelectedElements([getDim()]);
    doubleClickLabel();

    const editorInput = (await screen.findByTestId(
      "engineering-dim-label-input",
    )) as HTMLInputElement;
    fireEvent.change(editorInput, { target: { value: "150" } });
    fireEvent.keyDown(editorInput, { key: "Enter" });
    expect(getDim().points[1][0]).toBeCloseTo(300, 3);
  });
});
