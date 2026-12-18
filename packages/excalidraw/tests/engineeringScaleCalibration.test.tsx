import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { newElementWith } from "@excalidraw/element";
import {
  isDrawingScaleCalibrated,
  parseDimensionLengthInput,
} from "@excalidraw/engineering";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const createLinearDimension = () =>
  newElementWith(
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

const createRadialDimension = () =>
  newElementWith(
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

const createAngularDimension = () =>
  newElementWith(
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

/** Renders a scene whose scale is uncalibrated (unit === "px"). */
const setupUncalibratedScene = async () => {
  await render(<Excalidraw />);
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
  const linearDim = createLinearDimension();
  const radialDim = createRadialDimension();
  API.setElements([linearDim, radialDim, createAngularDimension()]);
  return { linearDim, radialDim };
};

/** Renders a scene calibrated to 2 px/mm holding a 200px (100.0 mm) linear dimension. */
const setupCalibratedLinearDimension = async () => {
  await render(<Excalidraw />);
  API.setAppState({
    width: 1200,
    height: 800,
    openSidebar: null,
    engineeringScale: {
      pixelsPerUnit: 2,
      unit: "mm",
      precision: 1,
      showScaleBar: false,
    },
  });
  const linearDim = createLinearDimension();
  API.setElements([linearDim, createRadialDimension()]);
  API.setSelectedElements([linearDim]);
};

const getLinearDim = () => h.app.scene.getNonDeletedElements()[0] as any;

/** Double-clicks the dimension label and returns the focused inline editor input. */
const openLabelEditorAt = async (hitX: number, hitY: number) => {
  mouse.doubleClickAt(hitX, hitY);
  return (await screen.findByTestId(
    "engineering-dim-label-input",
  )) as HTMLInputElement;
};

describe("Engineering drawing scale calibration", () => {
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

  it("defaults the scale on boot to a clean 20px = 5mm screen grid", async () => {
    await render(<Excalidraw />);

    expect(h.state.engineeringScale).toEqual({
      pixelsPerUnit: 4,
      unit: "mm",
      precision: 1,
      showScaleBar: false,
    });
  });

  it("labels the status scale box with the default scale and no flash on boot", async () => {
    await render(<Excalidraw />);

    const scaleBtn = screen.getByTestId("engineering-status-scale-btn");
    expect(scaleBtn.textContent).toBe("Scale: 4.0px/mm");
    expect(scaleBtn.classList.contains("is-flashing")).toBe(false);
  });

  it("labels the status scale box as 1:1 px when the scale is uncalibrated", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      engineeringScale: {
        pixelsPerUnit: 1,
        unit: "px",
        precision: 2,
        showScaleBar: false,
      },
    });

    expect(screen.getByTestId("engineering-status-scale-btn").textContent).toBe(
      "Scale: 1:1 px",
    );
  });

  it("flashes the status scale box when the linear dimension tool is first selected", async () => {
    await render(<Excalidraw />);

    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });

    expect(h.app.engineering.isScaleBoxFlashing()).toBe(true);
    expect(
      screen
        .getByTestId("engineering-status-scale-btn")
        .classList.contains("is-flashing"),
    ).toBe(true);
  });

  it("shows no dialog or toast when the linear dimension tool is first selected", async () => {
    await render(<Excalidraw />);

    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });

    expect(h.state.toast).toBeNull();
    expect(h.state.openDialog).toBeNull();
  });

  it("clears the flash when the flashing status scale box is clicked", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });
    const scaleBtn = screen.getByTestId("engineering-status-scale-btn");

    fireEvent.click(scaleBtn);

    expect(h.app.engineering.isScaleBoxFlashing()).toBe(false);
    expect(scaleBtn.classList.contains("is-flashing")).toBe(false);
  });

  it("opens the Engineering sidebar when the flashing status scale box is clicked", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setActiveTool({ type: "dimension_linear" });
    });

    fireEvent.click(screen.getByTestId("engineering-status-scale-btn"));

    expect(h.state.openSidebar?.tab).toBe("engineering");
  });

  it.each([
    {
      kind: "linear",
      pick: (dims: Awaited<ReturnType<typeof setupUncalibratedScene>>) =>
        dims.linearDim,
      hitX: 200,
      hitY: 152,
    },
    {
      kind: "radial",
      pick: (dims: Awaited<ReturnType<typeof setupUncalibratedScene>>) =>
        dims.radialDim,
      hitX: 140,
      hitY: 260,
    },
  ])(
    "flashes the status scale box instead of editing when double-clicking an uncalibrated $kind dimension",
    async ({ pick, hitX, hitY }) => {
      const dims = await setupUncalibratedScene();
      API.setSelectedElements([pick(dims)]);
      act(() => {
        h.app.engineering.clearScaleBoxFlash();
      });
      API.setAppState({ toast: null });

      mouse.doubleClickAt(hitX, hitY);

      expect(h.state.toast).toBeNull();
      expect(h.app.engineering.isScaleBoxFlashing()).toBe(true);
      expect(
        screen
          .getByTestId("engineering-status-scale-btn")
          .classList.contains("is-flashing"),
      ).toBe(true);
      expect(h.state.editingTextElement).toBeNull();
      expect(h.state.selectedLinearElement?.isEditing).toBeFalsy();
      expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
    },
  );

  it("opens a focused inline editor holding the current length when double-clicking a calibrated linear dimension", async () => {
    await setupCalibratedLinearDimension();

    const input = await openLabelEditorAt(200, 152);

    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("100.0");
  });

  it.each([
    {
      name: "Enter on a plain number",
      value: "150",
      commit: (input: HTMLInputElement) =>
        fireEvent.keyDown(input, { key: "Enter" }),
      expectedWidth: 300,
    },
    {
      name: "Enter on a value with a cm unit",
      value: "10 cm",
      commit: (input: HTMLInputElement) =>
        fireEvent.keyDown(input, { key: "Enter" }),
      expectedWidth: 200,
    },
    {
      name: "clicking off onto the canvas",
      value: "125",
      commit: () => mouse.clickAt(20, 20),
      expectedWidth: 250,
    },
    {
      name: "blurring the input",
      value: "12 cm",
      commit: (input: HTMLInputElement) => fireEvent.blur(input),
      expectedWidth: 240,
    },
  ])(
    "commits the inline length edit on $name",
    async ({ value, commit, expectedWidth }) => {
      await setupCalibratedLinearDimension();
      const input = await openLabelEditorAt(200, 152);

      fireEvent.change(input, { target: { value } });
      commit(input);

      expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
      expect(getLinearDim().points[1][0]).toBeCloseTo(expectedWidth, 5);
    },
  );

  it("shows the updated length when the inline editor is reopened after a commit", async () => {
    await setupCalibratedLinearDimension();
    const input = await openLabelEditorAt(200, 152);
    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.keyDown(input, { key: "Enter" });

    API.setSelectedElements([getLinearDim()]);
    const reopened = await openLabelEditorAt(250, 152);

    expect(reopened.value).toBe("150.0");
  });

  it("keeps the first point and axis of a linear dimension when committing an inline length edit", async () => {
    await setupCalibratedLinearDimension();
    const input = await openLabelEditorAt(200, 152);

    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(getLinearDim().x).toBeCloseTo(100, 5);
    expect(getLinearDim().y).toBeCloseTo(120, 5);
    expect(getLinearDim().points[1][1]).toBeCloseTo(0, 5);
  });

  it("exports the committed inline length as the SVG dimension label", async () => {
    await setupCalibratedLinearDimension();
    const input = await openLabelEditorAt(200, 152);
    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const svg = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });

    expect(new XMLSerializer().serializeToString(svg)).toContain("150.0 mm");
  });

  it("marks the inline editor invalid and keeps it open when committing an unparsable length", async () => {
    await setupCalibratedLinearDimension();
    const input = await openLabelEditorAt(200, 152);

    fireEvent.change(input, { target: { value: "not-a-length" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      screen
        .getByTestId("engineering-dim-label-editor")
        .classList.contains("is-invalid"),
    ).toBe(true);
    expect(getLinearDim().points[1][0]).toBeCloseTo(200, 5);
  });

  it.each([
    {
      name: "pressing Escape on a changed value",
      value: "500",
      dismiss: (input: HTMLInputElement) =>
        fireEvent.keyDown(input, { key: "Escape" }),
    },
    {
      name: "clicking off with an invalid value",
      value: "bad",
      dismiss: () => mouse.clickAt(20, 20),
    },
    {
      name: "clicking off with the value unchanged",
      value: "100.0",
      dismiss: () => mouse.clickAt(20, 20),
    },
  ])(
    "dismisses the inline editor without mutating the dimension when $name",
    async ({ value, dismiss }) => {
      await setupCalibratedLinearDimension();
      const input = await openLabelEditorAt(200, 152);

      fireEvent.change(input, { target: { value } });
      dismiss(input);

      expect(screen.queryByTestId("engineering-dim-label-editor")).toBeNull();
      expect(getLinearDim().points[1][0]).toBeCloseTo(200, 5);
    },
  );
});
