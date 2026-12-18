import React from "react";
import { act, fireEvent, queryByTestId, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { sceneCoordsToViewportCoords } from "@excalidraw/common";
import {
  getDimensionLabelInfo,
  LinearElementEditor,
  newElementWith,
} from "@excalidraw/element";
import { computeAngularDimensionGeometry } from "@excalidraw/engineering";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { renderEngineeringInteractiveOverlay } from "../renderer/engineeringInteractiveScene";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer, UI } from "./helpers/ui";
import { render, GlobalTestState } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const getAngular = () => h.app.scene.getNonDeletedElements()[0] as any;

const selectAngularTool = () => {
  act(() => {
    h.app.setActiveTool({ type: "dimension_angular" });
  });
};

const selectSelectionTool = () => {
  act(() => {
    h.app.setActiveTool({ type: "selection" });
  });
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

/** Double-clicks the dimension label and returns the focused inline editor input. */
const openLabelEditor = async (element: any) => {
  const labelInfo = getDimensionLabelInfo(element, h.state.engineeringScale)!;
  API.setSelectedElements([element]);
  mouse.doubleClickAt(element.x + labelInfo.x, element.y + labelInfo.y);
  return (await screen.findByTestId(
    "engineering-dim-label-input",
  )) as HTMLInputElement;
};

/**
 * Renders a px-scale scene (angle editing must not require linear calibration)
 * holding a 90° angular dimension stored as `[rayA, vertex, rayB]` ->
 * rayA=(480, 200), vertex=(400, 200), rayB=(400, 300), with an overrideText.
 */
const setupRightAngleDimension = async () => {
  await render(<Excalidraw />);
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

  return angularDim;
};

/**
 * Renders a px-scale scene holding an angular dimension whose sweep is
 * negative (ccwDelta > pi: rayA=[80, 0] from vertex, rayB=[0, -80] from vertex).
 */
const setupNegativeSweepDimension = async () => {
  await render(<Excalidraw />);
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

  return negSweepDim;
};

describe("Engineering angular dimension inline editing", () => {
  it("opens a focused inline editor showing the current angle in degrees", async () => {
    const angularDim = await setupRightAngleDimension();

    const input = await openLabelEditor(angularDim);

    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("90.0");
  });

  it("labels the inline angle editor input as an angular dimension editor", async () => {
    const angularDim = await setupRightAngleDimension();

    const input = await openLabelEditor(angularDim);

    expect(input.getAttribute("aria-label")).toBe(
      "Edit angular dimension angle",
    );
  });

  it("shows the degree unit next to the inline angle editor", async () => {
    const angularDim = await setupRightAngleDimension();

    await openLabelEditor(angularDim);

    expect(
      screen.getByTestId("engineering-dim-label-editor").textContent,
    ).toContain("°");
  });

  it.each([
    { name: "a plain number", value: "45", radians: Math.PI / 4 },
    { name: "a degree suffix", value: "60°", radians: Math.PI / 3 },
    {
      name: "a radian suffix",
      value: `${Math.PI / 2} rad`,
      radians: Math.PI / 2,
    },
  ])(
    "rotates rayB to the angle entered as $name",
    async ({ value, radians }) => {
      const angularDim = await setupRightAngleDimension();
      const input = await openLabelEditor(angularDim);

      fireEvent.change(input, { target: { value } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(getAngular().points[2][0]).toBeCloseTo(
        -80 + 100 * Math.cos(radians),
        3,
      );
      expect(getAngular().points[2][1]).toBeCloseTo(100 * Math.sin(radians), 3);
    },
  );

  it("preserves position, rayA and vertex when the angle is edited", async () => {
    const angularDim = await setupRightAngleDimension();
    const input = await openLabelEditor(angularDim);

    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getAngular().x).toBeCloseTo(480, 4);
    expect(getAngular().y).toBeCloseTo(200, 4);
    expect(getAngular().points[0]).toEqual([0, 0]);
    expect(getAngular().points[1]).toEqual([-80, 0]);
  });

  it("clears a text override when the angle is edited", async () => {
    const angularDim = await setupRightAngleDimension();
    const input = await openLabelEditor(angularDim);

    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(getAngular().customData.engineering.overrideText).toBeUndefined();
  });

  it("exports the edited angle as the SVG label", async () => {
    const angularDim = await setupRightAngleDimension();
    const input = await openLabelEditor(angularDim);

    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(await exportSceneToSvgText()).toContain("45.0°");
  });

  it("marks the inline angle editor invalid for an out-of-range angle", async () => {
    const angularDim = await setupRightAngleDimension();
    const input = await openLabelEditor(angularDim);

    fireEvent.change(input, { target: { value: "200" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      screen
        .getByTestId("engineering-dim-label-editor")
        .classList.contains("is-invalid"),
    ).toBe(true);
  });

  it("preserves a negative sweep side when the angle is edited", async () => {
    const negSweepDim = await setupNegativeSweepDimension();
    const input = await openLabelEditor(negSweepDim);

    fireEvent.change(input, { target: { value: "30" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(getAngular().points[2][0]).toBeCloseTo(
      -80 + 80 * Math.cos(-Math.PI / 6),
      3,
    );
    expect(getAngular().points[2][1]).toBeCloseTo(
      80 * Math.sin(-Math.PI / 6),
      3,
    );
    expect(getAngular().points[2][1]).toBeLessThan(0);
  });

  it("applies the angle change when clicking off the inline angle editor", async () => {
    const negSweepDim = await setupNegativeSweepDimension();
    const input = await openLabelEditor(negSweepDim);

    fireEvent.change(input, { target: { value: "45" } });
    mouse.clickAt(20, 20);

    expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    expect(getAngular().points[2][0]).toBeCloseTo(
      -80 + 80 * Math.cos(-Math.PI / 4),
      3,
    );
    expect(getAngular().points[2][1]).toBeCloseTo(
      80 * Math.sin(-Math.PI / 4),
      3,
    );
  });
});

const createMockCtx = () => {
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

  return { mockCtx, renderedTexts, fillStylesAtText, strokeStylesAtStroke };
};

const lightRenderConfig = () => ({
  theme: "light" as const,
  zoom: h.state.zoom,
  scrollX: h.state.scrollX,
  scrollY: h.state.scrollY,
});

const STEP_1_OVERLAY = {
  kind: "angular" as const,
  step: 1 as const,
  stepLabel: "1/3: Click vertex",
  cursor: [300, 200] as [number, number],
};

describe("Engineering angular dimension placement overlay", () => {
  it("reports step 1 of 3 while hovering before the first click", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();

    mouse.moveTo(300, 200);

    expect(h.app.engineering.getLiveOverlay()).toEqual(STEP_1_OVERLAY);
  });

  it("draws the step 1 of 3 label", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    mouse.moveTo(300, 200);
    const { mockCtx, renderedTexts } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      h.app.engineering.getLiveOverlay()!,
      lightRenderConfig(),
    );

    expect(renderedTexts).toContain("1/3: Click vertex");
  });

  it("reports step 2 of 3 after the vertex has been clicked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();

    mouse.clickAt(300, 200);
    mouse.moveTo(420, 200);

    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "angular",
      step: 2,
      stepLabel: "2/3: Click 1st ray",
      cursor: [420, 200],
      vertex: [300, 200],
      rayA: [420, 200],
    });
  });

  it("draws the step 2 of 3 label", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    mouse.clickAt(300, 200);
    mouse.moveTo(420, 200);
    const { mockCtx, renderedTexts } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      h.app.engineering.getLiveOverlay()!,
      lightRenderConfig(),
    );

    expect(renderedTexts).toContain("2/3: Click 1st ray");
  });

  it("reports step 3 of 3 with the Shift hint and live angle after the first ray", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();

    mouse.clickAt(300, 200);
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
  });

  it("draws the step 3 of 3 label together with the live angle", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    mouse.clickAt(300, 200);
    mouse.clickAt(420, 200);
    mouse.moveTo(300, 320);
    const step3Overlay = h.app.engineering.getLiveOverlay();
    const { mockCtx, renderedTexts } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      step3Overlay!,
      lightRenderConfig(),
    );

    expect(renderedTexts).toContain("3/3: Click 2nd ray (Shift: 10°)");
    expect(renderedTexts).toContain((step3Overlay as any).label);
  });

  it("creates the angular dimension element on the third click", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();

    mouse.clickAt(300, 200);
    mouse.clickAt(420, 200);
    mouse.clickAt(300, 320);

    expect(h.elements).toHaveLength(1);
    expect(h.elements[0].customData?.engineering?.kind).toBe(
      "dimension_angular",
    );
  });

  it("clears the live overlay once the third click completes the dimension", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();

    mouse.clickAt(300, 200);
    mouse.clickAt(420, 200);
    mouse.clickAt(300, 320);

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("restarts at step 1 of 3 when the angular tool is re-entered", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    mouse.clickAt(300, 200);
    mouse.clickAt(420, 200);
    mouse.clickAt(300, 320);

    selectAngularTool();
    mouse.moveTo(250, 150);

    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "angular",
      step: 1,
      stepLabel: "1/3: Click vertex",
      cursor: [250, 150],
    });
  });

  it("clears the live overlay when switching back to the selection tool", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    mouse.moveTo(250, 150);

    selectSelectionTool();

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });
});

describe("Engineering live overlay colours", () => {
  it("draws the angular overlay in the light-theme default accent", async () => {
    await render(<Excalidraw />);
    const { mockCtx, fillStylesAtText, strokeStylesAtStroke } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      STEP_1_OVERLAY,
      lightRenderConfig(),
    );

    expect(fillStylesAtText).toEqual(["#6965db"]);
    expect(strokeStylesAtStroke).toEqual(["#6965db"]);
  });

  it("draws the angular overlay in the dark-theme Excalidraw purple", async () => {
    await render(<Excalidraw />);
    const { mockCtx, fillStylesAtText, strokeStylesAtStroke } = createMockCtx();

    renderEngineeringInteractiveOverlay(mockCtx, STEP_1_OVERLAY, {
      ...lightRenderConfig(),
      theme: "dark",
    });

    expect(fillStylesAtText).toEqual(["#b4b0ff"]);
    expect(strokeStylesAtStroke).toEqual(["#b4b0ff"]);
  });

  it("inherits an explicit selection colour for the line overlay", async () => {
    await render(<Excalidraw />);
    const { mockCtx, fillStylesAtText, strokeStylesAtStroke } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      {
        kind: "line",
        start: [100, 100],
        end: [220, 100],
        label: "120 px",
      },
      lightRenderConfig(),
      "#7c3aed",
    );

    expect(fillStylesAtText).toEqual(["#7c3aed"]);
    expect(strokeStylesAtStroke).toEqual(["#7c3aed", "#7c3aed"]);
  });

  it("falls back to the default accent for the line overlay", async () => {
    await render(<Excalidraw />);
    const { mockCtx, fillStylesAtText, strokeStylesAtStroke } = createMockCtx();

    renderEngineeringInteractiveOverlay(
      mockCtx,
      {
        kind: "line",
        start: [100, 100],
        end: [220, 100],
        label: "120 px",
      },
      lightRenderConfig(),
    );

    expect(fillStylesAtText).toEqual(["#6965db"]);
    expect(strokeStylesAtStroke).toEqual(["#6965db", "#6965db"]);
  });
});

const placeNinetyDegreeCorner = () => {
  mouse.clickAt(300, 200); // vertex
  mouse.clickAt(400, 200); // 1st ray (right)
  mouse.clickAt(300, 300); // 2nd ray (down)
};

const findAngleSideButtons = async () => ({
  smallerBtn: await screen.findByTestId("angular-angle-smaller-btn"),
  largerBtn: await screen.findByTestId("angular-angle-larger-btn"),
});

const findStatsAngleSideButtons = () => {
  fireEvent.contextMenu(GlobalTestState.interactiveCanvas, {
    button: 2,
    clientX: 1,
    clientY: 1,
  });
  const contextMenu = UI.queryContextMenu();
  fireEvent.click(queryByTestId(contextMenu!, "stats")!);
  const stats = UI.queryStats()!;
  return {
    statsSmallerBtn: stats.querySelector(
      '[data-testid="stats-angular-smaller-btn"]',
    ) as HTMLButtonElement,
    statsLargerBtn: stats.querySelector(
      '[data-testid="stats-angular-larger-btn"]',
    ) as HTMLButtonElement,
  };
};

const setupReflexCorner = async () => {
  await render(<Excalidraw />);
  API.setAppState({ width: 1200, height: 800 });
  selectAngularTool();
  const { smallerBtn, largerBtn } = await findAngleSideButtons();
  fireEvent.click(largerBtn);
  placeNinetyDegreeCorner();
  return { smallerBtn, largerBtn };
};

describe("Engineering angular dimension smaller/larger angle side", () => {
  it("defaults the side dialog to the smaller angle when the angular tool is selected", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    selectAngularTool();

    const { smallerBtn, largerBtn } = await findAngleSideButtons();
    expect(smallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(largerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("checks the larger angle button once it is clicked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    const { smallerBtn, largerBtn } = await findAngleSideButtons();

    fireEvent.click(largerBtn);

    expect(smallerBtn.getAttribute("aria-checked")).toBe("false");
    expect(largerBtn.getAttribute("aria-checked")).toBe("true");
  });

  it("previews the reflex angle in the live overlay when the larger angle is selected", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    selectAngularTool();
    const { largerBtn } = await findAngleSideButtons();
    fireEvent.click(largerBtn);

    mouse.clickAt(300, 200); // vertex
    mouse.clickAt(400, 200); // 1st ray (right)
    mouse.moveTo(300, 300); // 2nd ray (down)

    expect((h.app.engineering.getLiveOverlay() as any)?.label).toBe("270.0°");
  });

  it("stores the larger angle choice on the placed element", async () => {
    await setupReflexCorner();

    expect(getAngular().customData?.engineering?.useLargerAngle).toBe(true);
  });

  it("keeps the larger angle checked in the side dialog after placing the dimension", async () => {
    const { smallerBtn, largerBtn } = await setupReflexCorner();

    expect(largerBtn.getAttribute("aria-checked")).toBe("true");
    expect(smallerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("exports the reflex angle of a larger-angle dimension to SVG", async () => {
    await setupReflexCorner();

    expect(await exportSceneToSvgText()).toContain("270.0°");
  });

  it("switches the placed element to the smaller angle from the side dialog", async () => {
    const { smallerBtn, largerBtn } = await setupReflexCorner();

    fireEvent.click(smallerBtn);

    expect(getAngular().customData?.engineering?.useLargerAngle).toBe(false);
    expect(smallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(largerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("flips the placed element back to the larger angle from the side dialog", async () => {
    const { smallerBtn, largerBtn } = await setupReflexCorner();
    fireEvent.click(smallerBtn);

    fireEvent.click(largerBtn);

    expect(getAngular().customData?.engineering?.useLargerAngle).toBe(true);
    expect(largerBtn.getAttribute("aria-checked")).toBe("true");
    expect(smallerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("exports the smaller angle after switching the placed element back", async () => {
    const { smallerBtn } = await setupReflexCorner();

    fireEvent.click(smallerBtn);

    expect(await exportSceneToSvgText()).toContain("90.0°");
  });

  it("defaults the Stats angle side buttons to the element's smaller angle", async () => {
    const { smallerBtn } = await setupReflexCorner();
    fireEvent.click(smallerBtn);

    const { statsSmallerBtn, statsLargerBtn } = findStatsAngleSideButtons();

    expect(statsSmallerBtn.getAttribute("aria-checked")).toBe("true");
    expect(statsLargerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("switches the element and both panels to the larger angle from Stats", async () => {
    const { smallerBtn, largerBtn } = await setupReflexCorner();
    fireEvent.click(smallerBtn);
    const { statsLargerBtn } = findStatsAngleSideButtons();

    fireEvent.click(statsLargerBtn);

    expect(getAngular().customData?.engineering?.useLargerAngle).toBe(true);
    expect(statsLargerBtn.getAttribute("aria-checked")).toBe("true");
    expect(largerBtn.getAttribute("aria-checked")).toBe("true");
    expect(smallerBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("shows the reflex angle in the inline editor of a larger-angle dimension", async () => {
    await setupReflexCorner();

    const input = await openLabelEditor(getAngular());

    expect(input.value).toBe("270.0");
  });

  it("keeps the larger angle when the reflex label is edited inline", async () => {
    await setupReflexCorner();
    const input = await openLabelEditor(getAngular());

    fireEvent.change(input, { target: { value: "240" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const geomAfter = computeAngularDimensionGeometry(
      getAngular().points[0],
      getAngular().points[1],
      getAngular().points[2],
      getAngular().customData.engineering.arcRadius,
      getAngular().customData.engineering.useLargerAngle,
    );
    expect((geomAfter.angleRad * 180) / Math.PI).toBeCloseTo(240, 2);
  });
});

describe("rotated dimension label editor positioning", () => {
  it("positions the inline editor using the element's true rotation center", async () => {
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

    const dim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 300,
        y: 300,
        angle: (Math.PI / 2) as Radians,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
        startArrowhead: "arrow",
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 40,
            extGap: 4,
            extOvershoot: 8,
          },
        },
      },
    );
    API.setElements([dim]);
    API.setSelectedElements([dim]);

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    const labelInfo = getDimensionLabelInfo(dim, h.state.engineeringScale)!;
    const [expectedSceneX, expectedSceneY] =
      LinearElementEditor.getPointGlobalCoordinates(
        dim,
        pointFrom<LocalPoint>(labelInfo.x, labelInfo.y),
        elementsMap,
      );
    const { x: expectedViewX, y: expectedViewY } = sceneCoordsToViewportCoords(
      { sceneX: expectedSceneX, sceneY: expectedSceneY },
      h.app.state,
    );

    act(() => {
      h.app.engineering.startEditingDimension(dim.id);
    });

    const editor = await screen.findByTestId("engineering-dim-label-editor");
    expect(parseFloat(editor.style.left)).toBeCloseTo(
      expectedViewX - h.app.state.offsetLeft,
      4,
    );
    expect(parseFloat(editor.style.top)).toBeCloseTo(
      expectedViewY - h.app.state.offsetTop,
      4,
    );
  });

  it("pins p0 in scene space when editing the length of a rotated linear dimension", async () => {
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

    const dim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 300,
        y: 300,
        angle: (Math.PI / 2) as Radians,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
        startArrowhead: "arrow",
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 40,
            extGap: 4,
            extOvershoot: 8,
          },
        },
      },
    );
    API.setElements([dim]);

    const beforeP0 = LinearElementEditor.getPointGlobalCoordinates(
      dim,
      dim.points[0],
      h.app.scene.getNonDeletedElementsMap(),
    );

    act(() => {
      expect(h.app.engineering.commitLinearDimensionLength(dim.id, "80")).toBe(
        true,
      );
    });

    const updated = h.app.scene.getElement(dim.id) as typeof dim;
    const afterP0 = LinearElementEditor.getPointGlobalCoordinates(
      updated,
      updated.points[0],
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(afterP0[0]).toBeCloseTo(beforeP0[0], 4);
    expect(afterP0[1]).toBeCloseTo(beforeP0[1], 4);
  });

  it("pins p0 in scene space when editing the angle of a rotated angular dimension", async () => {
    await render(<Excalidraw />);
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

    const dim = newElementWith(
      API.createElement({
        type: "line",
        x: 480,
        y: 200,
        angle: (Math.PI / 3) as Radians,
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
          },
        },
      },
    );
    API.setElements([dim]);

    const beforeP0 = LinearElementEditor.getPointGlobalCoordinates(
      dim,
      dim.points[0],
      h.app.scene.getNonDeletedElementsMap(),
    );

    act(() => {
      expect(h.app.engineering.commitAngularDimensionAngle(dim.id, "45")).toBe(
        true,
      );
    });

    const updated = h.app.scene.getElement(dim.id) as typeof dim;
    const afterP0 = LinearElementEditor.getPointGlobalCoordinates(
      updated,
      updated.points[0],
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(afterP0[0]).toBeCloseTo(beforeP0[0], 4);
    expect(afterP0[1]).toBeCloseTo(beforeP0[1], 4);
  });
});
