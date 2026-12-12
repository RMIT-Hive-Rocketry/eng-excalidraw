import React from "react";
import { describe, it, expect } from "vitest";

import { newElementWith, resolveElementRenderState } from "@excalidraw/element";
import { DEFAULT_ENGINEERING_LAYERS } from "@excalidraw/engineering";

import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer, UI } from "./helpers/ui";
import { render, GlobalTestState } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering discipline layers integration", () => {
  it("auto-tags newly drawn elements with active layer and hides hidden layers from render & SVG export", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1000, height: 800 });

    API.setAppState({ activeEngineeringLayerId: "redline" });
    UI.clickTool("rectangle");
    mouse.down(100, 100);
    mouse.moveTo(200, 180);
    mouse.up(200, 180);

    const redlineRect = h.elements[0];
    expect(redlineRect.customData?.engineeringLayerId).toBe("redline");

    API.setAppState({ activeEngineeringLayerId: "default" });
    UI.clickTool("rectangle");
    mouse.down(250, 100);
    mouse.moveTo(320, 180);
    mouse.up(320, 180);

    expect(h.elements).toHaveLength(2);
    expect(h.app.visibleElements).toHaveLength(2);

    // Hide redline layer
    API.setAppState({
      engineeringLayers: h.state.engineeringLayers.map((l) =>
        l.id === "redline" ? { ...l, visible: false } : l,
      ),
    });

    expect(h.app.visibleElements.map((el) => el.id)).toEqual([
      h.elements[1].id,
    ]);

    // Hidden layer must not be hit-tested
    expect(h.app.getElementAtPosition(150, 140)).toBeNull();

    // SVG export excludes hidden layer element
    const svg = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    expect(svg.querySelectorAll(`[data-id="${redlineRect.id}"]`)).toHaveLength(
      0,
    );
    expect(
      svg.querySelectorAll(`[data-id="${h.elements[1].id}"]`).length,
    ).toBeGreaterThan(0);
  });

  it("blocks selection for elements on locked layers and applies dimmed opacity", async () => {
    await render(<Excalidraw />);

    const baseRect = newElementWith(
      API.createElement({
        type: "rectangle",
        x: 50,
        y: 50,
        width: 100,
        height: 80,
      }),
      {
        customData: { engineeringLayerId: "base" },
      },
    );
    API.setElements([baseRect]);
    API.setAppState({
      engineeringLayers: DEFAULT_ENGINEERING_LAYERS.map((l) =>
        l.id === "base"
          ? { ...l, locked: true, dimmed: true, opacity: 0.8 }
          : l,
      ),
    });

    // Click on locked base layer element should not select it
    mouse.click(100, 90);
    expect(GlobalTestState.canvas).toBeDefined();
    expect(h.state.selectedElementIds[baseRect.id]).toBeUndefined();

    // Render state applies dimming opacity multiplier
    const renderState = resolveElementRenderState(
      baseRect,
      h.app.scene.getNonDeletedElementsMap(),
      {
        elementRenderOverrides: undefined,
        elementsPendingErasure: new Set(),
        pendingFlowchartNodes: null,
        engineeringLayers: h.state.engineeringLayers,
      },
    );
    expect(renderState.dimmed).toBe(true);
    expect(renderState.opacity).toBeCloseTo(0.8 * 0.45, 5);
  });
});
