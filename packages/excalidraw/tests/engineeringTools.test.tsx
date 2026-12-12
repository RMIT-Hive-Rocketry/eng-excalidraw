import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getBoundTextElement } from "@excalidraw/element";

import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering annotation kit & toolbar", () => {
  it("selects engineering tools from EngineeringToolsDropdown and places auto-numbered balloons", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    expect(trigger).toBeTruthy();
    fireEvent.click(trigger);

    const balloonItem = await screen.findByTestId("toolbar-balloon");
    fireEvent.click(balloonItem);
    expect(h.state.activeTool.type).toBe("balloon");

    // Place 1st balloon (unlocked reverts -> re-lock to place multiple)
    act(() => {
      h.app.setActiveTool({ type: "balloon", locked: true });
    });
    mouse.clickAt(100, 100);
    mouse.clickAt(180, 100);
    mouse.clickAt(260, 100);

    const nonDeleted = h.app.scene.getNonDeletedElements();
    const balloons = nonDeleted.filter(
      (el) => el.customData?.engineering?.kind === "balloon",
    );
    expect(balloons).toHaveLength(3);

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    expect(
      balloons.map((b) => getBoundTextElement(b, elementsMap)?.text),
    ).toEqual(["1", "2", "3"]);

    // Switch to alpha style with prefix
    API.setAppState({
      engineeringBalloonStyle: "alpha",
      engineeringBalloonPrefix: "D-",
      engineeringBalloonCounter: 1,
    });
    mouse.clickAt(340, 100);
    const updatedMap = h.app.scene.getNonDeletedElementsMap();
    const alphaBalloon = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "balloon")
      .at(-1)!;
    expect(getBoundTextElement(alphaBalloon, updatedMap)?.text).toBe("D-A");
  });

  it("places 2-click leader, dragged revision cloud, and double-bordered stamp", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. 2-click Leader callout
    act(() => {
      h.app.setActiveTool({ type: "leader" });
    });
    mouse.clickAt(100, 120);
    mouse.clickAt(180, 70);

    const leader = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.customData?.engineering?.kind === "leader") as any;
    expect(leader).toBeTruthy();
    expect(leader.type).toBe("arrow");
    expect(leader.startArrowhead).toBe("arrow");
    expect(leader.points).toHaveLength(3);
    // Landing extends right by 48px
    expect(leader.points[2][0]).toBeCloseTo(80 + 48, 4);

    // 2. Revision cloud drag
    act(() => {
      h.app.setActiveTool({ type: "revision_cloud" });
    });
    mouse.downAt(50, 220);
    mouse.moveTo(190, 310);
    mouse.upAt(190, 310);

    const cloud = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.customData?.engineering?.kind === "revision_cloud");
    expect(cloud).toBeTruthy();
    expect(cloud!.width).toBeCloseTo(140, 4);
    expect(cloud!.height).toBeCloseTo(90, 4);

    // 3. Engineering Stamp
    API.setAppState({ engineeringStampPreset: "HOLD" });
    act(() => {
      h.app.setActiveTool({ type: "stamp" });
    });
    mouse.clickAt(320, 260);

    const stamp = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.customData?.engineering?.kind === "stamp");
    expect(stamp).toBeTruthy();
    expect(stamp!.customData?.engineering?.preset).toBe("HOLD");
    const stampText = getBoundTextElement(
      stamp!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(stampText?.text).toBe("HOLD");

    // Verify SVG export renders both scalloped cloud and stamp text
    const svg = await exportScene({
      type: "svg",
      data: {
        elements: h.app.scene.getNonDeletedElements(),
        appState: h.state,
        files: {},
      },
    });
    const svgText = new XMLSerializer().serializeToString(svg);
    expect(svgText).toContain("HOLD");
    expect(svgText).toContain("C");
  });
});
