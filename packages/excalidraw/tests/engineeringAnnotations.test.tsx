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

import type { ExcalidrawElement } from "@excalidraw/element/types";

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

type Point = [number, number];

const renderEditor = async (props?: { handleKeyboardGlobally?: boolean }) => {
  await render(<Excalidraw {...props} />);
  API.setAppState({ width: 1200, height: 800 });
};

const getBalloons = () =>
  h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "balloon");

const getBalloonLabel = (balloon: ExcalidrawElement) =>
  getBoundTextElement(balloon, h.app.scene.getNonDeletedElementsMap())?.text;

/** Places balloons on the y = 120 row with the balloon tool. */
const placeBalloonsAt = (...xs: number[]) => {
  act(() => {
    h.app.setActiveTool({ type: "balloon" });
  });
  for (const x of xs) {
    mouse.clickAt(x, 120);
  }
};

const exitToSelection = () =>
  Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);

const deleteElements = (
  elements: Parameters<typeof API.setSelectedElements>[0],
) => {
  API.setSelectedElements(elements);
  Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
};

const renameBalloonAt = async (x: number, y: number, label: string) => {
  mouse.doubleClickAt(x, y);
  const editor = await waitFor(() => {
    const el = document.querySelector(
      ".excalidraw-wysiwyg",
    ) as HTMLTextAreaElement | null;
    expect(el).toBeTruthy();
    return el!;
  });
  fireEvent.input(editor, { target: { value: label } });
  fireEvent.keyDown(editor, { key: KEYS.ESCAPE });
  await waitFor(() => {
    expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
  });
};

const activateWireFromToolbar = async () => {
  fireEvent.click(
    document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement,
  );
  fireEvent.click(await screen.findByTestId("toolbar-wire"));
};

const getWires = () =>
  h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "wire") as any[];

const getCenter = (el: ExcalidrawElement): Point => [
  el.x + el.width / 2,
  el.y + el.height / 2,
];

const getWireEnd = (wire: any): Point => [
  wire.x + wire.points[wire.points.length - 1][0],
  wire.y + wire.points[wire.points.length - 1][1],
];

const dragWire = (from: Point, to: Point) => {
  mouse.downAt(from[0], from[1]);
  mouse.moveTo(to[0], to[1]);
  mouse.upAt(to[0], to[1]);
};

/**
 * Inserts two resistors and returns the right port of the first one (`startPort`)
 * and both ports of the second one (`endPort` on the left, `endPortRight`).
 */
const insertTwoResistors = () => {
  act(() => {
    h.app.engineering.insertElectricalSymbol("resistor", [160, 200]);
    h.app.engineering.insertElectricalSymbol("resistor", [420, 320]);
  });
  const ports = h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "symbol_port");
  expect(ports).toHaveLength(4);

  const [, startPort, endPort, endPortRight] = ports;
  return {
    startPort,
    endPort,
    endPortRight,
    pStartCenter: getCenter(startPort),
    pEndCenter: getCenter(endPort),
  };
};

/** Off-center points that are still within the port proximity snap radius. */
const nearStart = ([x, y]: Point): Point => [x + 5, y - 4];
const nearEnd = ([x, y]: Point): Point => [x - 4, y + 5];

const drawWireBetweenResistors = () => {
  const resistors = insertTwoResistors();
  act(() => {
    h.app.setActiveTool({ type: "wire" });
  });
  dragWire(nearStart(resistors.pStartCenter), nearEnd(resistors.pEndCenter));
  const wires = getWires();
  expect(wires).toHaveLength(1);
  return { ...resistors, wire: wires[0] };
};

const getElbowCornersButton = (corners: "sharp" | "rounded") =>
  screen.getByTestId(`elbow-corners-${corners}-btn`);

const getExportedPathD = async () => {
  const svg = await exportScene({
    type: "svg",
    data: {
      elements: h.app.scene.getNonDeletedElements(),
      appState: {
        viewBackgroundColor: "#ffffff",
      },
      files: {},
    },
    config: { canvasBackgroundColor: false },
  });
  return Array.from(svg.querySelectorAll("path"))
    .map((p) => p.getAttribute("d") ?? "")
    .filter(Boolean)
    .join(" ");
};

const getFirstElementSharpElbow = () =>
  h.app.scene.getNonDeletedElements()[0].customData?.engineering?.sharpElbow;

/**
 * Draws a wire with W and pins its corners to (70, 0) and (70, 60) so the SVG
 * output has known vertices, leaving the wire selected.
 */
const drawSelectedWireWithKnownCorners = async () => {
  await render(<Excalidraw handleKeyboardGlobally={true} />);
  API.setAppState({ width: 1200, height: 800, currentItemRoughness: 0 });

  Keyboard.keyPress(KEYS.W);
  dragWire([100, 100], [240, 220]);
  const wires = getWires();
  expect(wires).toHaveLength(1);
  const wire = wires[0];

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
  return wire;
};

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

  describe("balloon label parsing", () => {
    it.each<[string, number | null]>([
      ["A", 1],
      ["Z", 26],
      ["AA", 27],
      ["B-1", null],
    ])("fromAlphaSequence(%j) returns %j", (alpha, expected) => {
      expect(fromAlphaSequence(alpha)).toBe(expected);
    });

    it.each<[string, string, "numeric" | "alpha", number | null]>([
      ["12", "", "numeric", 12],
      ["B-04", "B-", "numeric", 4],
      ["D-AB", "D-", "alpha", 28],
      ["4", "B-", "numeric", null],
    ])(
      "parseBalloonLabel(%j, prefix %j, %s) returns %j",
      (label, prefix, style, expected) => {
        expect(parseBalloonLabel(label, prefix, style)).toBe(expected);
      },
    );

    it("getNextBalloonNumber follows the live bound-text label and ignores deleted balloons", () => {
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
    });
  });

  describe("balloon counter", () => {
    it("advances past each placed balloon", async () => {
      await renderEditor();

      placeBalloonsAt(100, 180, 260);

      expect(getBalloons()).toHaveLength(3);
      expect(h.state.engineeringBalloonCounter).toBe(4);
    });

    it("drops back when the highest balloon is deleted so its number is reused", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

      deleteElements([getBalloons()[2]]);
      expect(getBalloons()).toHaveLength(2);
      expect(h.state.engineeringBalloonCounter).toBe(3);

      placeBalloonsAt(260);
      expect(getBalloons()).toHaveLength(3);
      expect(getBalloonLabel(getBalloons()[2])).toBe("3");
      expect(h.state.engineeringBalloonCounter).toBe(4);
    });

    it("stays put when a balloon below the highest is deleted", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

      deleteElements([getBalloons()[1]]);

      expect(getBalloons()).toHaveLength(2);
      expect(h.state.engineeringBalloonCounter).toBe(4);
    });

    it("follows a balloon renamed above the highest and syncs its metadata", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

      await renameBalloonAt(260, 120, "10");

      expect(h.state.engineeringBalloonCounter).toBe(11);
      expect(getBalloons()[2].customData?.engineering?.number).toBe(10);
    });

    it("drops back when the highest balloon is renamed lower", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();
      deleteElements([getBalloons()[1]]);

      await renameBalloonAt(260, 120, "2");
      expect(h.state.engineeringBalloonCounter).toBe(3);

      placeBalloonsAt(340);
      expect(getBalloonLabel(getBalloons()[2])).toBe("3");
      expect(h.state.engineeringBalloonCounter).toBe(4);
    });

    it("tracks a separate counter per prefix and restores it when switching back", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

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
    });

    it("keeps a manual override across unrelated scene additions and numbers the next balloon from it", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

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

      placeBalloonsAt(420);
      expect(getBalloonLabel(getBalloons()[3])).toBe("8");
      expect(h.state.engineeringBalloonCounter).toBe(9);
    });

    it("resets to 1 when every balloon is deleted", async () => {
      await renderEditor();
      placeBalloonsAt(100, 180, 260);
      exitToSelection();

      deleteElements(getBalloons());

      expect(getBalloons()).toHaveLength(0);
      expect(h.state.engineeringBalloonCounter).toBe(1);
    });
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

  describe("Wire / Pipe tool", () => {
    it("defaults to elbow routing without arrowheads", async () => {
      await renderEditor();

      await activateWireFromToolbar();
      expect(h.state.activeTool.type).toBe("wire");
      expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.elbow);
      expect(h.state.currentItemStartArrowhead).toBeNull();
      expect(h.state.currentItemEndArrowhead).toBeNull();

      dragWire([600, 500], [760, 620]);
      const wires = getWires();
      expect(wires).toHaveLength(1);
      expect(wires[0].elbowed).toBe(true);
      expect(wires[0].startArrowhead).toBeNull();
      expect(wires[0].endArrowhead).toBeNull();
    });

    it("offers the same left-panel options as the arrow tool", async () => {
      await renderEditor();
      act(() => {
        h.app.setActiveTool({ type: "arrow" });
      });
      const arrowPredicates = getShapeActionPredicates(
        h.state,
        [],
        h.app.scene.getNonDeletedElementsMap(),
        h.app,
      );

      await activateWireFromToolbar();
      const wirePredicates = getShapeActionPredicates(
        h.state,
        [],
        h.app.scene.getNonDeletedElementsMap(),
        h.app,
      );

      expect(wirePredicates).toEqual(arrowPredicates);
    });

    it("keeps its customized style preferences isolated from the arrow tool", async () => {
      await renderEditor();
      act(() => {
        h.app.setActiveTool({ type: "arrow" });
      });
      expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
      expect(h.state.currentItemEndArrowhead).toBe("arrow");

      await activateWireFromToolbar();
      API.setAppState({
        currentItemArrowType: ARROW_TYPE.sharp,
        currentItemEndArrowhead: "circle",
      });

      act(() => {
        h.app.setActiveTool({ type: "arrow" });
      });
      expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
      expect(h.state.currentItemEndArrowhead).toBe("arrow");

      act(() => {
        h.app.setActiveTool({ type: "wire" });
      });
      expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.sharp);
      expect(h.state.currentItemEndArrowhead).toBe("circle");
    });

    it("restores the arrow preferences and selection tool after an unlocked wire is finalized", async () => {
      await renderEditor();

      drawWireBetweenResistors();

      expect(h.state.activeTool.type).toBe("selection");
      expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
      expect(h.state.currentItemEndArrowhead).toBe("arrow");
    });

    it("shows a snap indicator on a symbol port near the cursor", async () => {
      await renderEditor();
      const { pStartCenter } = insertTwoResistors();
      act(() => {
        h.app.setActiveTool({ type: "wire" });
      });

      const [hoverX, hoverY] = nearStart(pStartCenter);
      mouse.moveTo(hoverX, hoverY);

      expect(h.app.engineering.getLiveOverlay()).toEqual({
        kind: "snap_point",
        point: pStartCenter,
        snapKind: "center",
      });
    });

    it("snaps both wire endpoints to nearby symbol ports and binds them", async () => {
      await renderEditor();

      const { wire, startPort, endPort, pStartCenter, pEndCenter } =
        drawWireBetweenResistors();

      expect(wire.startBinding).toEqual({
        elementId: startPort.id,
        fixedPoint: [0.5001, 0.5001],
        mode: "inside",
      });
      expect(wire.endBinding).toEqual({
        elementId: endPort.id,
        fixedPoint: [0.5001, 0.5001],
        mode: "inside",
      });
      expect(wire.x).toBeCloseTo(pStartCenter[0], 0);
      expect(wire.y).toBeCloseTo(pStartCenter[1], 0);
      const [endX, endY] = getWireEnd(wire);
      expect(endX).toBeCloseTo(pEndCenter[0], 0);
      expect(endY).toBeCloseTo(pEndCenter[1], 0);
    });

    it("moves a bound wire endpoint along with its symbol port", async () => {
      await renderEditor();
      const { wire, endPort, pEndCenter } = drawWireBetweenResistors();

      h.app.scene.mutateElement(endPort, {
        x: endPort.x + 60,
        y: endPort.y + 40,
      });
      updateBoundElements(endPort, h.app.scene);

      const [endX, endY] = getWireEnd(
        h.app.scene.getNonDeletedElementsMap().get(wire.id),
      );
      expect(endX).toBeCloseTo(pEndCenter[0] + 60, 0);
      expect(endY).toBeCloseTo(pEndCenter[1] + 40, 0);
    });

    it("starts a T-junction wire on the segment of an existing wire", async () => {
      await renderEditor();
      const { wire, endPortRight } = drawWireBetweenResistors();

      const seg0Start: Point = [
        wire.x + wire.points[0][0],
        wire.y + wire.points[0][1],
      ];
      const seg0End: Point = [
        wire.x + wire.points[1][0],
        wire.y + wire.points[1][1],
      ];
      const segMidX = (seg0Start[0] + seg0End[0]) / 2;
      const segMidY = (seg0Start[1] + seg0End[1]) / 2;
      const isHorizontalSeg = Math.abs(seg0Start[1] - seg0End[1]) < 1;
      const nearSegMid: Point = [
        segMidX + (isHorizontalSeg ? 0 : 4),
        segMidY + (isHorizontalSeg ? 4 : 0),
      ];

      act(() => {
        h.app.setActiveTool({ type: "wire" });
      });
      dragWire(nearSegMid, getCenter(endPortRight));

      const wires = getWires();
      expect(wires).toHaveLength(2);
      const branch = wires[1];
      expect(branch.x).toBeCloseTo(segMidX, 0);
      expect(branch.y).toBeCloseTo(segMidY, 0);
      expect(branch.endBinding?.elementId).toBe(endPortRight.id);
    });

    it("disables proximity snapping and binding while Ctrl is held", async () => {
      await renderEditor();
      const { pStartCenter } = insertTwoResistors();
      act(() => {
        h.app.setActiveTool({ type: "wire" });
      });

      const start = nearStart(pStartCenter);
      Keyboard.withModifierKeys({ ctrl: true }, () => {
        dragWire(start, [pStartCenter[0] + 120, start[1]]);
      });

      const wires = getWires();
      expect(wires).toHaveLength(1);
      expect(wires[0].startBinding).toBeNull();
      expect(wires[0].endBinding).toBeNull();
      expect(wires[0].x).toBe(start[0]);
    });
  });

  describe("Wire / Pipe keyboard shortcuts", () => {
    it("activates Wire / Pipe with W when nothing is selected", async () => {
      await renderEditor({ handleKeyboardGlobally: true });

      Keyboard.keyPress(KEYS.W);

      expect(h.state.activeTool.type).toBe("wire");
    });

    it("keeps Wire / Pipe active when W is pressed again and leaves it on Escape", async () => {
      await renderEditor({ handleKeyboardGlobally: true });
      Keyboard.keyPress(KEYS.W);

      Keyboard.keyPress(KEYS.W);
      expect(h.state.activeTool.type).toBe("wire");

      Keyboard.keyPress(KEYS.ESCAPE);
      expect(h.state.activeTool.type).toBe("selection");
    });

    it("runs the wrap toggle instead of Wire / Pipe when W is pressed with a selection", async () => {
      await renderEditor({ handleKeyboardGlobally: true });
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
    });

    it("activates Wire / Pipe with Shift+W even while elements are selected", async () => {
      await renderEditor({ handleKeyboardGlobally: true });
      const rect = API.createElement({
        type: "rectangle",
        x: 100,
        y: 100,
        width: 120,
        height: 80,
      });
      API.setElements([rect]);
      API.setSelectedElements([rect]);

      Keyboard.withModifierKeys({ shift: true }, () => {
        Keyboard.keyPress(KEYS.W);
      });

      expect(h.state.activeTool.type).toBe("wire");
    });

    it("ignores Shift+W in view mode", async () => {
      await renderEditor({ handleKeyboardGlobally: true });
      API.setAppState({ viewModeEnabled: true });

      Keyboard.withModifierKeys({ shift: true }, () => {
        Keyboard.keyPress(KEYS.W);
      });

      expect(h.state.activeTool.type).toBe("selection");
    });

    it("shows the W / Shift+W hint in the Engineering Tools menu", async () => {
      await renderEditor({ handleKeyboardGlobally: true });

      fireEvent.click(
        document.querySelector(
          '[data-testid="toolbar-engineering-trigger"]',
        ) as HTMLElement,
      );
      const wireMenuItem = await screen.findByTestId("toolbar-wire");

      expect(wireMenuItem.textContent).toContain("W / Shift+W");
    });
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

  describe("Wire / Pipe elbow corners", () => {
    it("defaults Wire / Pipe to Sharp corners and elbow arrows to Rounded", async () => {
      await renderEditor({ handleKeyboardGlobally: true });

      Keyboard.keyPress(KEYS.W);
      expect(
        (await screen.findByTestId("elbow-corners-sharp-btn")).getAttribute(
          "aria-checked",
        ),
      ).toBe("true");
      expect(
        getElbowCornersButton("rounded").getAttribute("aria-checked"),
      ).toBe("false");

      act(() => {
        h.app.setActiveTool({ type: "arrow" });
        API.setAppState({ currentItemArrowType: ARROW_TYPE.elbow });
      });
      expect(
        getElbowCornersButton("rounded").getAttribute("aria-checked"),
      ).toBe("true");
      expect(getElbowCornersButton("sharp").getAttribute("aria-checked")).toBe(
        "false",
      );

      Keyboard.withModifierKeys({ shift: true }, () => {
        Keyboard.keyPress(KEYS.W);
      });
      expect(getElbowCornersButton("sharp").getAttribute("aria-checked")).toBe(
        "true",
      );
    });

    it("draws a sharp wire whose SVG export turns at exact 90° vertices", async () => {
      const wire = await drawSelectedWireWithKnownCorners();

      expect(wire.roundness).toBeNull();
      expect(wire.customData?.engineering?.sharpElbow).toBe(true);

      const sharpSvgD = await getExportedPathD();
      expect(sharpSvgD.length).toBeGreaterThan(0);
      expect(sharpSvgD).toContain("70 0");
      expect(sharpSvgD).toContain("70 60");
    });

    it("clears sharpElbow and rounds off the exported corners when toggled to Rounded", async () => {
      await drawSelectedWireWithKnownCorners();

      fireEvent.click(getElbowCornersButton("rounded"));

      expect(
        getElbowCornersButton("rounded").getAttribute("aria-checked"),
      ).toBe("true");
      expect(getElbowCornersButton("sharp").getAttribute("aria-checked")).toBe(
        "false",
      );
      expect(getFirstElementSharpElbow()).toBeUndefined();
      expect(await getExportedPathD()).not.toContain("M70 0");
    });

    it("restores sharpElbow on undo and clears it again on redo", async () => {
      await drawSelectedWireWithKnownCorners();
      fireEvent.click(getElbowCornersButton("rounded"));

      Keyboard.withModifierKeys({ ctrl: true }, () => {
        Keyboard.keyPress(KEYS.Z);
      });
      expect(getFirstElementSharpElbow()).toBe(true);
      expect(getElbowCornersButton("sharp").getAttribute("aria-checked")).toBe(
        "true",
      );

      Keyboard.withModifierKeys({ ctrl: true, shift: true }, () => {
        Keyboard.keyPress(KEYS.Z);
      });
      expect(getFirstElementSharpElbow()).toBeUndefined();
      expect(
        getElbowCornersButton("rounded").getAttribute("aria-checked"),
      ).toBe("true");
    });
  });
});
