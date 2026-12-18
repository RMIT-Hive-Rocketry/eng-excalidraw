import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { KEYS } from "@excalidraw/common";
import {
  dragSelectedElements,
  getCommonBounds,
  isArrowElement,
  isTextElement,
} from "@excalidraw/element";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { render } from "./test-utils";

import type { PointerDownState } from "../types";

const { h } = window;
const mouse = new Pointer("mouse");

type SceneElements = ReturnType<typeof h.app.scene.getNonDeletedElements>;

const getPortCenters = (elements: SceneElements, decimals = 1) => {
  const factor = 10 ** decimals;
  return elements
    .filter((el) => el.customData?.engineering?.kind === "symbol_port")
    .map((el) => [
      Math.round((el.x + el.width / 2) * factor) / factor,
      Math.round((el.y + el.height / 2) * factor) / factor,
    ]);
};

type ElectricalSymbolId = Parameters<
  typeof h.app.engineering.selectElectricalSymbol
>[0];
type PidSymbolId = Parameters<typeof h.app.engineering.selectPidSymbol>[0];

const dragElectricalSymbol = (
  id: ElectricalSymbolId,
  [startX, startY]: [number, number],
  [endX, endY]: [number, number],
) => {
  act(() => {
    h.app.engineering.selectElectricalSymbol(id);
  });
  mouse.downAt(startX, startY);
  mouse.moveTo(endX, endY);
  mouse.upAt(endX, endY);
};

const dragPidSymbol = (
  id: PidSymbolId,
  [startX, startY]: [number, number],
  [endX, endY]: [number, number],
) => {
  act(() => {
    h.app.engineering.selectPidSymbol(id);
  });
  mouse.downAt(startX, startY);
  mouse.moveTo(endX, endY);
  mouse.upAt(endX, endY);
};

describe("engineering symbol dragged placement", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
    );
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
    );
  });

  it("previews the dragged ANSI resistor with its ports at the drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.downAt(100, 200);
    mouse.moveTo(340, 200);

    const preview = h.app.engineering.getLiveOverlay();
    expect(preview?.kind).toBe("schematic_preview");
    if (preview?.kind === "schematic_preview") {
      expect(preview.ports).toHaveLength(2);
      expect(preview.ports[0][0]).toBeCloseTo(100, 1);
      expect(preview.ports[0][1]).toBeCloseTo(200, 1);
      expect(preview.ports[1][0]).toBeCloseTo(340, 1);
      expect(preview.ports[1][1]).toBeCloseTo(200, 1);
    }
  });

  it("clears the live preview once the drag is released", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("resistor", [100, 200], [340, 200]);

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("draws the dragged ANSI resistor as a single polyline spanning the drag", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("resistor", [100, 200], [340, 200]);

    const lines = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.type === "line");
    expect(lines).toHaveLength(1);
    expect(lines[0].x).toBeCloseTo(100, 1);
    expect(lines[0].width).toBeCloseTo(240, 1);
  });

  it("places the dragged ANSI resistor ports at the drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("resistor", [100, 200], [340, 200]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [100, 200],
      [340, 200],
    ]);
  });

  it("snaps a drag started near an existing port onto that port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    dragElectricalSymbol("resistor", [100, 200], [340, 200]);
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.downAt(340, 205);
    mouse.moveTo(540, 200);

    const preview = h.app.engineering.getLiveOverlay();
    expect(preview?.kind).toBe("schematic_preview");
    if (preview?.kind === "schematic_preview") {
      expect(preview.snappedStart).toEqual([340, 200]);
    }
  });

  it("places the snapped symbol's first port exactly on the existing port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    dragElectricalSymbol("resistor", [100, 200], [340, 200]);
    const resistorCount = h.app.scene.getNonDeletedElements().length;

    dragElectricalSymbol("capacitor", [340, 205], [540, 200]);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements().slice(resistorCount)),
    ).toEqual([
      [340, 200],
      [540, 200],
    ]);
  });

  it("rotates the IEC resistor body upright for a vertical drag", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
    });

    dragElectricalSymbol("resistor", [420, 140], [420, 360]);

    const body = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(body).toBeTruthy();
    expect(body?.angle).toBeCloseTo(Math.PI / 2, 2);
  });

  it("places the vertically dragged IEC resistor ports at the drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
    });

    dragElectricalSymbol("resistor", [420, 140], [420, 360]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [420, 140],
      [420, 360],
    ]);
  });

  it("anchors the dragged ground symbol port at the drag start", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("ground", [540, 360], [640, 360]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [540, 360],
    ]);
  });

  it("extends the dragged ground bars past the drag end", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("ground", [540, 360], [640, 360]);

    const [, , maxX] = getCommonBounds(h.app.scene.getNonDeletedElements());
    expect(maxX).toBeGreaterThanOrEqual(660);
  });

  it("places a symbol at its focus anchor when the drag stays under the 12px threshold", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("resistor", [160, 440], [164, 442]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [160, 440],
      [280, 440],
    ]);
  });

  it("places the dragged solenoid valve pipe ports at the drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [100, 200], [320, 200]);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements()).slice(0, 2),
    ).toEqual([
      [100, 200],
      [320, 200],
    ]);
  });

  it("keeps the dragged solenoid valve coil port above the span midpoint", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [100, 200], [320, 200]);

    const ports = getPortCenters(h.app.scene.getNonDeletedElements());
    expect(ports).toHaveLength(3);
    expect(ports[2]).toEqual([210, 140]);
  });

  it("extends the dragged tank ports to the vertical drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("tank", [460, 100], [460, 320]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [460, 100],
      [460, 320],
    ]);
  });

  it("keeps the dragged PT sensor circle upright at the drag end", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("pressure_sensor", [210, 360], [270, 300]);

    const circle = h.app.scene
      .getNonDeletedElements()
      .find(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port",
      );
    expect(circle).toBeTruthy();
    expect(circle?.angle).toBe(0);
    expect(circle && circle.x + circle.width / 2).toBeCloseTo(270, 1);
    expect(circle && circle.y + circle.height / 2).toBeCloseTo(300, 1);
  });

  it("keeps the dragged PT sensor label upright and centered in its circle", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("pressure_sensor", [210, 360], [270, 300]);

    const label = h.app.scene
      .getNonDeletedElements()
      .find((el) => isTextElement(el) && el.text === "PT");
    expect(label && isTextElement(label)).toBe(true);
    if (label && isTextElement(label)) {
      expect(label.angle).toBe(0);
      expect(label.textAlign).toBe("center");
      expect(label.x + label.width / 2).toBeCloseTo(270, 1);
      expect(label.y + label.height / 2).toBeCloseTo(300, 1);
    }
  });

  it("anchors the dragged PT sensor port at the pipe tap it was dragged from", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("pressure_sensor", [210, 360], [270, 300]);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [210, 360],
    ]);
  });

  it("keeps a reverse-dragged solenoid valve body upright above the pipe", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [320, 200], [100, 200]);

    const body = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(body).toBeTruthy();
    expect(body?.angle).toBeCloseTo(0, 3);
    expect(body!.y).toBeLessThan(200);
  });

  it("keeps the reverse-dragged solenoid valve pipe ports at both drag ends", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [320, 200], [100, 200]);

    const ports = getPortCenters(h.app.scene.getNonDeletedElements());
    expect(ports).toHaveLength(3);
    expect(
      ports
        .slice(0, 2)
        .map(([x]) => x)
        .sort((a, b) => a - b),
    ).toEqual([100, 320]);
  });

  it("keeps the reverse-dragged solenoid valve coil port above the pipe", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [320, 200], [100, 200]);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements())[2][1],
    ).toBeCloseTo(140, 1);
  });

  it("puts the solenoid valve actuator on the right for a downward drag", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [200, 100], [200, 320]);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements())[2][0],
    ).toBeGreaterThan(240);
  });

  it("puts the solenoid valve actuator on the left for an upward drag", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("solenoid_valve", [200, 320], [200, 100]);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements())[2][0],
    ).toBeLessThan(160);
  });

  it.each(["inductor", "switch"] as const)(
    "keeps a reverse-dragged ANSI %s body above the lead line",
    async (id) => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.setElectricalStandard("ansi");
      });

      dragElectricalSymbol(id, [340, 200], [100, 200]);

      const [, minY] = getCommonBounds(
        h.app.scene
          .getNonDeletedElements()
          .filter((el) => el.customData?.engineering?.kind !== "symbol_port"),
      );
      expect(minY).toBeLessThan(190);
    },
  );

  it("keeps a reverse-dragged ANSI inductor from dipping below its lead line", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("ansi");
    });

    dragElectricalSymbol("inductor", [340, 200], [100, 200]);

    // only the port ellipse bottom extends slightly past y = 200
    const [, , , maxY] = getCommonBounds(h.app.scene.getNonDeletedElements());
    expect(maxY).toBeCloseTo(205, 1);
  });

  it("keeps a reverse-dragged IEC resistor body unflipped", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
    });

    dragElectricalSymbol("resistor", [340, 200], [100, 200]);

    const body = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(body).toBeTruthy();
    expect(body?.angle).toBeCloseTo(0, 3);
  });

  it("points a reverse-dragged diode cathode bar leftwards", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragElectricalSymbol("diode", [300, 200], [100, 200]);

    const cathodeBar = h.app.scene
      .getNonDeletedElements()
      .find(
        (el) =>
          el.type === "line" &&
          el.points.length === 2 &&
          Math.abs(el.points[1][0]) < 1,
      );
    expect(cathodeBar).toBeTruthy();
    expect(cathodeBar!.x).toBeLessThan(200);
  });

  it("points a reverse-dragged check valve arrow leftwards", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    dragPidSymbol("check_valve", [300, 200], [100, 200]);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow).toBeTruthy();
    expect(arrow!.points[1][0]).toBeLessThan(0);
  });
});

describe("engineering symbol grid snapping", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
    );
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
    );
  });

  const renderWithGrid = async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
      objectsSnapModeEnabled: false,
    });
  };

  const dragWithGrid = (
    elements: SceneElements,
    offset: { x: number; y: number },
  ) => {
    const pointerDownState = {
      originalElements: new Map(
        h.app.scene.getNonDeletedElements().map((el) => [el.id, { ...el }]),
      ),
    } as PointerDownState;
    dragSelectedElements(
      pointerDownState,
      [...elements],
      offset,
      h.app.scene,
      { x: 0, y: 0 },
      h.app.getEffectiveGridSize(),
    );
  };

  const getGroupPortCenters = (groupId: string) =>
    getPortCenters(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.groupIds.includes(groupId)),
      5,
    );

  it("places a clicked temperature sensor port exactly on the clicked grid point", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });

    mouse.clickAt(200, 200);

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(getGroupPortCenters(groupId)[0]).toEqual([200, 200]);
  });

  it("keeps an upright temperature sensor port on the grid after a one-cell pointer drag", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    mouse.clickAt(200, 200);
    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });

    // the bubble center sits around (200, 148)
    mouse.downAt(200, 148);
    mouse.moveTo(220, 148);
    mouse.up();

    expect(getGroupPortCenters(groupId)[0]).toEqual([220, 200]);
  });

  it("places a 180-degree rotated temperature sensor port on the clicked grid point", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.R);
      Keyboard.keyPress(KEYS.R);
    });

    mouse.clickAt(200, 400);

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(getGroupPortCenters(groupId)[0]).toEqual([200, 400]);
  });

  it("keeps a rotated temperature sensor port on the grid after a one-cell drag", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.R);
      Keyboard.keyPress(KEYS.R);
    });
    mouse.clickAt(200, 400);
    const elements = h.app.scene.getNonDeletedElements();
    const groupId = elements[0].groupIds[0];

    dragWithGrid(elements, { x: 20, y: 0 });

    expect(getGroupPortCenters(groupId)[0]).toEqual([220, 400]);
  });

  it("places a stem-dragged temperature sensor port on the grid point it was dragged from", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });

    mouse.downAt(600, 200);
    mouse.moveTo(665, 200);
    mouse.up();

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(getGroupPortCenters(groupId)[0]).toEqual([600, 200]);
  });

  it("keeps a stem-dragged temperature sensor port on the grid after a vertical one-cell drag", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    mouse.downAt(600, 200);
    mouse.moveTo(665, 200);
    mouse.up();
    const elements = h.app.scene.getNonDeletedElements();
    const groupId = elements[0].groupIds[0];

    dragWithGrid(elements, { x: 0, y: 20 });

    expect(getGroupPortCenters(groupId)[0]).toEqual([600, 220]);
  });

  it("places an anchored ball valve port exactly on its anchor grid point", async () => {
    await renderWithGrid();

    act(() => {
      h.app.engineering.insertPidSymbol(
        "ball_valve",
        [400, 600],
        false,
        "anchor",
      );
    });

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(getGroupPortCenters(groupId)[0]).toEqual([400, 600]);
  });

  it("keeps both ball valve ports on the grid after a one-cell drag", async () => {
    await renderWithGrid();
    act(() => {
      h.app.engineering.insertPidSymbol(
        "ball_valve",
        [400, 600],
        false,
        "anchor",
      );
    });
    const elements = h.app.scene.getNonDeletedElements();
    const groupId = elements[0].groupIds[0];
    const initialPorts = getGroupPortCenters(groupId);

    dragWithGrid(elements, { x: 20, y: 0 });

    expect(getGroupPortCenters(groupId)).toEqual([
      [400 + 20, 600],
      [initialPorts[1][0] + 20, 600],
    ]);
  });

  it("snaps a plain rectangle's top-left corner to the grid when dragged", async () => {
    await renderWithGrid();
    const rect = API.createElement({
      type: "rectangle",
      x: 103,
      y: 107,
      width: 40,
      height: 40,
    });
    h.app.scene.replaceAllElements([
      ...h.app.scene.getNonDeletedElements(),
      rect,
    ]);

    dragWithGrid([h.app.scene.getNonDeletedElementsMap().get(rect.id)!], {
      x: 20,
      y: 0,
    });

    const movedRect = h.app.scene.getNonDeletedElementsMap().get(rect.id)!;
    expect(movedRect.x).toBe(120);
    expect(movedRect.y).toBe(100);
  });
});
