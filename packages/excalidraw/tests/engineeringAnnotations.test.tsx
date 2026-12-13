import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ARROW_TYPE,
  DEFAULT_SIDEBAR,
  ENGINEERING_SIDEBAR_TAB,
  KEYS,
} from "@excalidraw/common";
import {
  getBoundTextElement,
  isFrameLikeElement,
  updateBoundElements,
} from "@excalidraw/element";
import {
  fromAlphaSequence,
  getNextBalloonNumber,
  parseBalloonLabel,
} from "@excalidraw/engineering";

import { actionWrapSelectionInFrame } from "../actions/actionFrame";
import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { getShapeActionPredicates } from "../components/shapeActionPredicates";
import { exportScene } from "../scene/export";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { GlobalTestState, render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering balloons, leaders, and wire/pipe annotations", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  it("keeps unlocked numbered balloon tool active across consecutive placements until Escape", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const balloonItem = await screen.findByTestId("toolbar-balloon");
    fireEvent.click(balloonItem);
    expect(h.state.activeTool.type).toBe("balloon");
    expect(h.state.activeTool.locked).toBe(false);

    // Must remain on balloon across multiple placements without locking tool
    mouse.clickAt(100, 100);
    expect(h.state.activeTool.type).toBe("balloon");
    mouse.clickAt(180, 100);
    expect(h.state.activeTool.type).toBe("balloon");
    mouse.clickAt(260, 100);
    expect(h.state.activeTool.type).toBe("balloon");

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

    // Escape exits balloon tool back to selection
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
  });

  it("places 2-click leader callout and opens grouped text box on flat shelf with prompt", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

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
    // Landing extends right by 72px
    expect(leader.points[2][0]).toBeCloseTo(80 + 72, 4);

    const textarea = document.querySelector(
      ".excalidraw-wysiwyg",
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    expect(textarea.placeholder).toBe("Enter callout text...");

    fireEvent.input(textarea, { target: { value: "M6 TAP" } });
    Keyboard.keyPress(KEYS.ESCAPE, textarea);

    const textEl = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "text") as any;
    expect(textEl).toBeTruthy();
    expect(textEl.text).toBe("M6 TAP");
    expect(textEl.groupIds).toEqual(leader.groupIds);
    expect(textEl.x).toBeGreaterThanOrEqual(180);
    expect(textEl.y).toBeLessThan(70);
  });

  it("parses balloon labels cleanly and tracks highest balloon across deletions, renames, manual overrides, and prefix switches", async () => {
    // Unit checks for parsing helpers & getNextBalloonNumber
    expect(fromAlphaSequence("A")).toBe(1);
    expect(fromAlphaSequence("Z")).toBe(26);
    expect(fromAlphaSequence("AA")).toBe(27);
    expect(fromAlphaSequence("B-1")).toBeNull();

    expect(parseBalloonLabel("12", "", "numeric")).toBe(12);
    expect(parseBalloonLabel("B-04", "B-", "numeric")).toBe(4);
    expect(parseBalloonLabel("D-AB", "D-", "alpha")).toBe(28);
    expect(parseBalloonLabel("4", "B-", "numeric")).toBeNull();

    expect(
      getNextBalloonNumber(
        [
          {
            id: "b1",
            type: "ellipse",
            customData: {
              engineering: {
                kind: "balloon",
                number: 1,
                prefix: "",
                style: "numeric",
              },
            },
            boundElements: [{ type: "text", id: "t1" }],
          },
          {
            id: "t1",
            type: "text",
            containerId: "b1",
            originalText: "9",
            text: "9",
          },
          {
            id: "b2",
            type: "ellipse",
            isDeleted: true,
            customData: {
              engineering: {
                kind: "balloon",
                number: 42,
                prefix: "",
                style: "numeric",
              },
            },
          },
        ],
        "",
        "numeric",
      ),
    ).toBe(10);

    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const getBalloons = () =>
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "balloon");

    // 1. Place balloons 1, 2, 3 -> counter becomes 4
    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(100, 120);
    mouse.clickAt(180, 120);
    mouse.clickAt(260, 120);
    expect(getBalloons()).toHaveLength(3);
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 2. Delete balloon 3 -> counter drops to 3, placing next creates "3"
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    const balloon3 = getBalloons()[2];
    API.setSelectedElements([balloon3]);
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(2);
    expect(h.state.engineeringBalloonCounter).toBe(3);

    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(260, 120);
    expect(getBalloons()).toHaveLength(3);
    expect(
      getBoundTextElement(
        getBalloons()[2],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("3");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 3. Delete middle balloon 2 -> highest is still 3, so counter remains 4
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setSelectedElements([getBalloons()[1]]);
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(2);
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 4. Double-click balloon 3 and rename to "10" -> counter updates to 11 + metadata syncs
    mouse.doubleClickAt(260, 120);
    const renameUpEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.input(renameUpEditor, { target: { value: "10" } });
    fireEvent.keyDown(renameUpEditor, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    expect(h.state.engineeringBalloonCounter).toBe(11);
    expect(getBalloons()[1].customData?.engineering?.number).toBe(10);

    // 5. Rename "10" down to "2" -> counter drops to 3, next placement creates "3"
    mouse.doubleClickAt(260, 120);
    const renameDownEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.input(renameDownEditor, { target: { value: "2" } });
    fireEvent.keyDown(renameDownEditor, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    expect(h.state.engineeringBalloonCounter).toBe(3);

    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(340, 120);
    expect(
      getBoundTextElement(
        getBalloons()[2],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("3");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 6. Prefix switch in sidebar updates counter per prefix and restores on return
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setAppState({
      openSidebar: {
        name: DEFAULT_SIDEBAR.name,
        tab: ENGINEERING_SIDEBAR_TAB,
      },
    });
    const prefixInput = await screen.findByPlaceholderText("B-");
    fireEvent.change(prefixInput, { target: { value: "B-" } });
    expect(h.state.engineeringBalloonPrefix).toBe("B-");
    expect(h.state.engineeringBalloonCounter).toBe(1);

    fireEvent.change(prefixInput, { target: { value: "" } });
    expect(h.state.engineeringBalloonPrefix).toBe("");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 7. Manual number override is preserved across unrelated scene additions
    API.setAppState({ engineeringBalloonCounter: 8 });
    act(() => {
      h.app.insertNewElement(
        API.createElement({
          type: "rectangle",
          x: 500,
          y: 300,
          width: 40,
          height: 40,
        }),
      );
    });
    expect(h.state.engineeringBalloonCounter).toBe(8);
    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(420, 120);
    expect(
      getBoundTextElement(
        getBalloons()[3],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("8");
    expect(h.state.engineeringBalloonCounter).toBe(9);

    // 8. Deleting all balloons resets counter to 1
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setSelectedElements(getBalloons());
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(0);
    expect(h.state.engineeringBalloonCounter).toBe(1);
  });

  it("skips balloon counter scene scans on in-place drag mutations while still syncing structural or balloon text edits", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(100, 120);
    expect(h.state.engineeringBalloonCounter).toBe(2);

    const rect = API.createElement({
      type: "rectangle",
      x: 300,
      y: 200,
      width: 60,
      height: 40,
    });
    act(() => {
      h.app.insertNewElement(rect);
    });

    const fingerprintSpy = vi.spyOn(
      h.app.engineering as unknown as {
        computeBalloonFingerprint: (els: readonly unknown[]) => string;
      },
      "computeBalloonFingerprint",
    );
    try {
      // Simulate rapid drag/resize frames via Scene.mutateElement -> O(1) ref hit, 0 scene scans
      act(() => {
        for (let i = 1; i <= 10; i++) {
          h.app.scene.mutateElement(
            rect,
            { x: 300 + i * 5 },
            { informMutation: true, isDragging: true },
          );
        }
      });
      expect(fingerprintSpy).not.toHaveBeenCalled();

      // In-place balloon metadata update via syncBalloonMetadataFromText still invalidates and syncs
      const balloon = h.app.scene
        .getNonDeletedElements()
        .find((el) => el.customData?.engineering?.kind === "balloon")!;
      const boundText = getBoundTextElement(
        balloon,
        h.app.scene.getNonDeletedElementsMap(),
      )!;
      act(() => {
        h.app.scene.mutateElement(boundText, {
          text: "5",
          originalText: "5",
        });
        h.app.engineering.syncBalloonMetadataFromText(boundText, "5");
      });
      expect(fingerprintSpy).toHaveBeenCalledTimes(1);
      expect(h.state.engineeringBalloonCounter).toBe(6);

      // Deleting the balloon replaces the elements array and resets counter to 1
      Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
      API.setSelectedElements([balloon]);
      Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
      expect(h.state.engineeringBalloonCounter).toBe(1);
    } finally {
      fingerprintSpy.mockRestore();
    }
  });

  it("provides a Wire / Pipe tool with identical left-panel options to arrow, isolated defaults, proximity snapping, associative binding, and T-junctions", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Compare left-panel shapeActionPredicates for arrow vs wire
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    const arrowPredicates = getShapeActionPredicates(
      h.state,
      [],
      h.app.scene.getNonDeletedElementsMap(),
      h.app,
    );
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    const wireItem = await screen.findByTestId("toolbar-wire");
    fireEvent.click(wireItem);

    expect(h.state.activeTool.type).toBe("wire");
    // Wire defaults to orthogonal elbow routing with no arrowheads
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.elbow);
    expect(h.state.currentItemStartArrowhead).toBeNull();
    expect(h.state.currentItemEndArrowhead).toBeNull();

    const wirePredicates = getShapeActionPredicates(
      h.state,
      [],
      h.app.scene.getNonDeletedElementsMap(),
      h.app,
    );
    expect(wirePredicates).toEqual(arrowPredicates);

    // Customize wire left-panel preference -> switching back to arrow preserves standard arrow prefs
    API.setAppState({
      currentItemArrowType: ARROW_TYPE.sharp,
      currentItemEndArrowhead: "circle",
    });
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    // Re-activating wire restores user's customized wire preference; reset back to elbow/none for routing tests
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.sharp);
    expect(h.state.currentItemEndArrowhead).toBe("circle");

    API.setAppState({
      currentItemArrowType: ARROW_TYPE.elbow,
      currentItemStartArrowhead: null,
      currentItemEndArrowhead: null,
    });

    // 2. Place two resistors via insertElectricalSymbol and verify hover snap + drag snap + move follow
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [160, 200]);
      h.app.engineering.insertElectricalSymbol("resistor", [420, 320]);
    });
    const ports = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(ports).toHaveLength(4);
    const startPort = ports[1]; // right port of resistor 1
    const endPort = ports[2]; // left port of resistor 2
    const pStartCenter: [number, number] = [
      startPort.x + startPort.width / 2,
      startPort.y + startPort.height / 2,
    ];
    const pEndCenter: [number, number] = [
      endPort.x + endPort.width / 2,
      endPort.y + endPort.height / 2,
    ];

    // Hover near startPort -> snap_point indicator centers on startPort
    mouse.moveTo(pStartCenter[0] + 5, pStartCenter[1] - 4);
    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "snap_point",
      point: pStartCenter,
      snapKind: "center",
    });

    // Drag wire from slightly off startPort to slightly off endPort
    mouse.downAt(pStartCenter[0] + 5, pStartCenter[1] - 4);
    mouse.moveTo(pEndCenter[0] - 4, pEndCenter[1] + 5);
    mouse.upAt(pEndCenter[0] - 4, pEndCenter[1] + 5);

    // Finalizing unlocked wire restores arrow prefs & creates wire element
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    const wires = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wires).toHaveLength(1);
    const wire1 = wires[0];
    expect(wire1.elbowed).toBe(true);
    expect(wire1.startArrowhead).toBeNull();
    expect(wire1.endArrowhead).toBeNull();
    expect(wire1.startBinding).toEqual({
      elementId: startPort.id,
      fixedPoint: [0.5001, 0.5001],
      mode: "inside",
    });
    expect(wire1.endBinding).toEqual({
      elementId: endPort.id,
      fixedPoint: [0.5001, 0.5001],
      mode: "inside",
    });
    expect(wire1.x).toBeCloseTo(pStartCenter[0], 0);
    expect(wire1.y).toBeCloseTo(pStartCenter[1], 0);
    expect(wire1.x + wire1.points[wire1.points.length - 1][0]).toBeCloseTo(
      pEndCenter[0],
      0,
    );
    expect(wire1.y + wire1.points[wire1.points.length - 1][1]).toBeCloseTo(
      pEndCenter[1],
      0,
    );

    // Move endPort by (+60, +40) -> connected wire updates end endpoint
    h.app.scene.mutateElement(endPort, {
      x: endPort.x + 60,
      y: endPort.y + 40,
    });
    updateBoundElements(endPort, h.app.scene);
    const updatedWire1 = h.app.scene
      .getNonDeletedElementsMap()
      .get(wire1.id) as any;
    expect(
      updatedWire1.x + updatedWire1.points[updatedWire1.points.length - 1][0],
    ).toBeCloseTo(pEndCenter[0] + 60, 0);
    expect(
      updatedWire1.y + updatedWire1.points[updatedWire1.points.length - 1][1],
    ).toBeCloseTo(pEndCenter[1] + 40, 0);

    // 3. T-junction snap: start a 2nd wire near the first segment of wire1 and end on resistor 2's right port
    const endPortRight = ports[3];
    const seg0Start: [number, number] = [
      updatedWire1.x + updatedWire1.points[0][0],
      updatedWire1.y + updatedWire1.points[0][1],
    ];
    const seg0End: [number, number] = [
      updatedWire1.x + updatedWire1.points[1][0],
      updatedWire1.y + updatedWire1.points[1][1],
    ];
    const segMidX = (seg0Start[0] + seg0End[0]) / 2;
    const segMidY = (seg0Start[1] + seg0End[1]) / 2;
    const isHorizontalSeg = Math.abs(seg0Start[1] - seg0End[1]) < 1;
    const clickJunctionX = segMidX + (isHorizontalSeg ? 0 : 4);
    const clickJunctionY = segMidY + (isHorizontalSeg ? 4 : 0);

    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    mouse.downAt(clickJunctionX, clickJunctionY);
    mouse.moveTo(
      endPortRight.x + endPortRight.width / 2,
      endPortRight.y + endPortRight.height / 2,
    );
    mouse.upAt(
      endPortRight.x + endPortRight.width / 2,
      endPortRight.y + endPortRight.height / 2,
    );

    const wiresAfterT = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterT).toHaveLength(2);
    const wire2 = wiresAfterT[1];
    expect(wire2.x).toBeCloseTo(segMidX, 0);
    expect(wire2.y).toBeCloseTo(segMidY, 0);
    expect(wire2.endBinding?.elementId).toBe(endPortRight.id);

    // 4. Holding Ctrl disables proximity snap and binding
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(pStartCenter[0] + 5, pStartCenter[1] - 4);
      mouse.moveTo(pStartCenter[0] + 120, pStartCenter[1] - 4);
      mouse.upAt(pStartCenter[0] + 120, pStartCenter[1] - 4);
    });
    const wiresAfterCtrl = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterCtrl).toHaveLength(3);
    const wire3 = wiresAfterCtrl[2];
    expect(wire3.startBinding).toBeNull();
    expect(wire3.endBinding).toBeNull();
    expect(wire3.x).toBe(pStartCenter[0] + 5);
  });

  it("activates Wire / Pipe via W (unselected) and Shift+W (anytime) while preserving W wrap toggle on selection", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Plain W with no selection activates Wire / Pipe and swaps in wire arrow prefs
    Keyboard.keyPress(KEYS.W);
    expect(h.state.activeTool.type).toBe("wire");
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.elbow);
    expect(h.state.currentItemEndArrowhead).toBeNull();

    // Re-pressing W keeps Wire / Pipe active; Escape returns to selection tool
    Keyboard.keyPress(KEYS.W);
    expect(h.state.activeTool.type).toBe("wire");
    Keyboard.keyPress(KEYS.ESCAPE);
    expect(h.state.activeTool.type).toBe("selection");

    // 2. With text selected, plain W runs actionToggleWrap and does NOT switch to wire
    const rect = API.createElement({
      type: "rectangle",
      id: "wrap-rect",
      x: 100,
      y: 100,
      width: 120,
      height: 80,
    });
    const text = API.createElement({
      type: "text",
      id: "wrap-text",
      x: 260,
      y: 110,
      text: "label",
    });
    API.setElements([rect, text]);
    API.setSelectedElements([rect, text]);

    Keyboard.keyPress(KEYS.W);
    expect(h.state.activeTool.type).toBe("selection");
    expect((text as any).containerId).toBe(rect.id);

    // 3. Shift+W activates Wire / Pipe even while elements are selected
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.W);
    });
    expect(h.state.activeTool.type).toBe("wire");

    // 4. Disabled in viewModeEnabled
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    API.setAppState({ viewModeEnabled: true });
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.W);
    });
    expect(h.state.activeTool.type).toBe("selection");

    // 5. Engineering Tools dropdown displays the shortcut hint
    API.setAppState({ viewModeEnabled: false });
    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    const wireMenuItem = await screen.findByTestId("toolbar-wire");
    expect(wireMenuItem.textContent).toContain("W / Shift+W");
  });

  it("shows a Shift+W toast popup when pressing W wraps selected items in a frame, without firing on unwrap, text wrap, or UI frame action", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Selecting a rectangle and pressing W wraps it in a frame and shows the Shift+W toast
    const rect1 = API.createElement({
      type: "rectangle",
      id: "frame-wrap-rect-1",
      x: 100,
      y: 100,
      width: 120,
      height: 80,
    });
    API.setElements([rect1]);
    API.setSelectedElements([rect1]);

    Keyboard.keyPress(KEYS.W);
    expect(
      h.elements.some((el) => isFrameLikeElement(el) && !el.isDeleted),
    ).toBe(true);
    expect(h.state.toast?.message).toContain("Shift+W");
    expect(await screen.findByText(/Use Shift\+W/i)).toBeTruthy();

    // 2. Pressing W again to unwrap the frame does not show the toast
    API.setAppState({ toast: null });
    Keyboard.keyPress(KEYS.W);
    expect(
      h.elements.some((el) => isFrameLikeElement(el) && !el.isDeleted),
    ).toBe(false);
    expect(h.state.toast).toBeNull();

    // 3. Pressing W on rectangle + standalone text binds text instead of creating a frame -> no toast
    const rect2 = API.createElement({
      type: "rectangle",
      id: "frame-wrap-rect-2",
      x: 300,
      y: 100,
      width: 120,
      height: 80,
    });
    const labelText = API.createElement({
      type: "text",
      id: "frame-wrap-text-2",
      x: 460,
      y: 120,
      text: "label",
    });
    API.setElements([rect2, labelText]);
    API.setSelectedElements([rect2, labelText]);

    Keyboard.keyPress(KEYS.W);
    expect((labelText as any).containerId).toBe(rect2.id);
    expect(h.state.toast).toBeNull();

    // 4. Executing actionWrapSelectionInFrame via UI does not trigger the keyboard W hint toast
    const rect3 = API.createElement({
      type: "rectangle",
      id: "frame-wrap-rect-3",
      x: 500,
      y: 100,
      width: 120,
      height: 80,
    });
    API.setElements([rect3]);
    API.setSelectedElements([rect3]);
    act(() => {
      h.app.actionManager.executeAction(actionWrapSelectionInFrame, "ui");
    });
    expect(
      h.elements.some((el) => isFrameLikeElement(el) && !el.isDeleted),
    ).toBe(true);
    expect(h.state.toast).toBeNull();
  });

  it("defaults Wire / Pipe to sharp 90° elbow corners, toggles Rounded/Sharp in SVG export, and supports Undo/Redo", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800, currentItemRoughness: 0 });

    // 1. Wire tool defaults to Sharp elbow corners
    Keyboard.keyPress(KEYS.W);
    expect(h.state.activeTool.type).toBe("wire");
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.elbow);
    const wireSharpBtn = await screen.findByTestId("elbow-corners-sharp-btn");
    const wireRoundedBtn = screen.getByTestId("elbow-corners-rounded-btn");
    expect(wireSharpBtn.getAttribute("aria-checked")).toBe("true");
    expect(wireRoundedBtn.getAttribute("aria-checked")).toBe("false");

    // Regular Elbow arrow defaults to Rounded
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
      API.setAppState({ currentItemArrowType: ARROW_TYPE.elbow });
    });
    expect(
      screen
        .getByTestId("elbow-corners-rounded-btn")
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen
        .getByTestId("elbow-corners-sharp-btn")
        .getAttribute("aria-checked"),
    ).toBe("false");

    // Switching back to wire preserves its Sharp default and draws a sharp 90° elbow wire
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.W);
    });
    expect(
      screen
        .getByTestId("elbow-corners-sharp-btn")
        .getAttribute("aria-checked"),
    ).toBe("true");

    mouse.downAt(100, 100);
    mouse.moveTo(240, 220);
    mouse.upAt(240, 220);

    const drawnWires = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(drawnWires).toHaveLength(1);
    const wire = drawnWires[0];
    expect(wire.elbowed).toBe(true);
    expect(wire.roundness).toBeNull();
    expect(wire.customData?.engineering?.sharpElbow).toBe(true);

    // Ensure known orthogonal corners at (70, 0) and (70, 60) for SVG check and select wire
    act(() => {
      API.updateElement(wire, {
        roughness: 0,
        points: [
          [0, 0],
          [70, 0],
          [70, 60],
          [140, 60],
        ] as any,
      });
      h.app.setActiveTool({ type: "selection" });
      API.setSelectedElements([wire]);
    });

    const getExportedPathD = async () => {
      const els = h.app.scene.getNonDeletedElements();
      const svg = await exportScene({
        type: "svg",
        data: {
          elements: els,
          appState: {
            viewBackgroundColor: "#ffffff",
          },
          files: {},
        },
        config: { canvasBackgroundColor: false },
      });
      const paths = Array.from(svg.querySelectorAll("path"))
        .map((p) => p.getAttribute("d") ?? "")
        .filter(Boolean);
      return paths.join(" ");
    };

    // Sharp SVG path turns cleanly at exact 90° vertices (70 0 and 70 60)
    const sharpSvgD = await getExportedPathD();
    expect(sharpSvgD.length).toBeGreaterThan(0);
    expect(sharpSvgD).toContain("70 0");
    expect(sharpSvgD).toContain("70 60");

    // 2. Toggle to Rounded -> immediately updates aria-checked and rounds off corners away from 70 0 / 70 60
    fireEvent.click(screen.getByTestId("elbow-corners-rounded-btn"));
    expect(
      screen
        .getByTestId("elbow-corners-rounded-btn")
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen
        .getByTestId("elbow-corners-sharp-btn")
        .getAttribute("aria-checked"),
    ).toBe("false");
    expect(
      h.app.scene.getNonDeletedElements()[0].customData?.engineering
        ?.sharpElbow,
    ).toBeUndefined();

    const roundedSvgD = await getExportedPathD();
    expect(roundedSvgD).not.toContain("M70 0");

    // 3. Undo & Redo preserve sharpElbow state cleanly
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      Keyboard.keyPress(KEYS.Z);
    });
    expect(
      h.app.scene.getNonDeletedElements()[0].customData?.engineering
        ?.sharpElbow,
    ).toBe(true);
    expect(
      screen
        .getByTestId("elbow-corners-sharp-btn")
        .getAttribute("aria-checked"),
    ).toBe("true");

    Keyboard.withModifierKeys({ ctrl: true, shift: true }, () => {
      Keyboard.keyPress(KEYS.Z);
    });
    expect(
      h.app.scene.getNonDeletedElements()[0].customData?.engineering
        ?.sharpElbow,
    ).toBeUndefined();
    expect(
      screen
        .getByTestId("elbow-corners-rounded-btn")
        .getAttribute("aria-checked"),
    ).toBe("true");
  });
});
