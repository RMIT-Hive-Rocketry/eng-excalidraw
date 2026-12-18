import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import {
  getHoveredElementForBinding,
  isArrowElement,
} from "@excalidraw/element";
import { pointFrom, type GlobalPoint } from "@excalidraw/math";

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
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

type ElectricalSymbolId = Parameters<
  typeof h.app.engineering.selectElectricalSymbol
>[0];

const getPorts = () =>
  h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "symbol_port");

const getWires = () =>
  h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "wire") as any[];

const getCenter = (id: string): [number, number] => {
  const el = h.app.scene.getNonDeletedElementsMap().get(id)!;
  return [el.x + el.width / 2, el.y + el.height / 2];
};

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

const dragSelectionBy = (
  [startX, startY]: [number, number],
  [dx, dy]: [number, number],
) => {
  act(() => {
    h.app.setActiveTool({ type: "selection" });
  });
  mouse.downAt(startX, startY);
  mouse.moveTo(startX + dx, startY + dy);
  mouse.upAt(startX + dx, startY + dy);
};

/** Resistor (100,200)->(300,200), then a capacitor dragged from its right port. */
const placeJoinedResistorAndCapacitor = () => {
  dragElectricalSymbol("resistor", [100, 200], [300, 200]);
  const [, resistorRight] = getPorts();
  dragElectricalSymbol("capacitor", [302, 198], [480, 200]);
  const [capacitorLeft, capacitorRight] = getPorts().slice(2);
  return { resistorRight, capacitorLeft, capacitorRight };
};

/** Inserts an inductor and drags it so its left port lands on `target`. */
const dropInductorOnto = ([targetX, targetY]: [number, number]) => {
  act(() => {
    h.app.engineering.insertDraggedElectricalSymbol(
      "inductor",
      [680, 420],
      [820, 420],
    );
  });
  const ports = getPorts();
  const inductorLeft = ports[ports.length - 2];
  const [leftX, leftY] = getCenter(inductorLeft.id);
  dragSelectionBy([750, 420], [targetX - leftX, targetY - leftY]);
  return { inductorLeft };
};

describe("engineering symbol ports and wiring", () => {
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

  it("renders each symbol port as an invisible 10px ellipse", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
    });

    expect(
      getPorts().map((port) => ({
        type: port.type,
        width: port.width,
        height: port.height,
        strokeColor: port.strokeColor,
        backgroundColor: port.backgroundColor,
      })),
    ).toEqual([
      {
        type: "ellipse",
        width: 10,
        height: 10,
        strokeColor: "transparent",
        backgroundColor: "transparent",
      },
      {
        type: "ellipse",
        width: 10,
        height: 10,
        strokeColor: "transparent",
        backgroundColor: "transparent",
      },
    ]);
  });

  it("groups resistor ports with the resistor body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
    });

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(
      getPorts().filter((port) => !port.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("centers resistor ports on the resistor terminals", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
    });

    expect(getPorts().map((port) => getCenter(port.id))).toEqual([
      [140, 300],
      [260, 300],
    ]);
  });

  it("creates grouped ports at all four heat exchanger nozzles", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.insertPidSymbol("heat_exchanger", [500, 300]);
    });

    const groupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    const ports = getPorts();
    expect(ports.map((port) => getCenter(port.id))).toEqual([
      [440, 300],
      [560, 300],
      [500, 260],
      [500, 340],
    ]);
    expect(
      ports.filter((port) => !port.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("resolves the binding target at every port center to that port rather than the symbol body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
      h.app.engineering.insertPidSymbol("heat_exchanger", [500, 300]);
    });
    const elements = h.app.scene.getNonDeletedElements();
    const elementsMap = h.app.scene.getNonDeletedElementsMap();

    const misresolved = getPorts()
      .map((port) => {
        const [x, y] = getCenter(port.id);
        const hovered = getHoveredElementForBinding(
          pointFrom<GlobalPoint>(x, y),
          elements,
          elementsMap,
          h.state.zoom,
        );
        return { port: port.id, hovered: hovered?.id };
      })
      .filter(({ port, hovered }) => port !== hovered);

    expect(misresolved).toEqual([]);
  });

  it("binds an arrow drawn between two symbol ports to both ports", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
      h.app.engineering.insertPidSymbol("heat_exchanger", [500, 300]);
    });
    const [, resistorRight, exchangerLeft] = getPorts();

    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(260, 300);
    mouse.moveTo(448, 300);
    mouse.upAt(448, 300);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow?.startBinding?.elementId).toBe(resistorRight.id);
    expect(arrow?.endBinding?.elementId).toBe(exchangerLeft.id);
  });

  it("creates a single wire when a symbol is dragged out of an existing port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    placeJoinedResistorAndCapacitor();

    expect(getWires()).toHaveLength(1);
  });

  it("leaves the auto-created join wire outside both symbol groups", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    placeJoinedResistorAndCapacitor();

    expect(getWires()[0].groupIds).toEqual([]);
  });

  it("binds the auto-created join wire to both joined ports", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const { resistorRight, capacitorLeft } = placeJoinedResistorAndCapacitor();

    const [wire] = getWires();
    expect(wire.startBinding?.elementId).toBe(resistorRight.id);
    expect(wire.endBinding?.elementId).toBe(capacitorLeft.id);
  });

  it("keeps the join wire bound to both ports when a joined symbol is moved", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { resistorRight, capacitorLeft } = placeJoinedResistorAndCapacitor();

    dragSelectionBy([390, 200], [80, 60]);

    const [wire] = getWires();
    expect(wire.startBinding?.elementId).toBe(resistorRight.id);
    expect(wire.endBinding?.elementId).toBe(capacitorLeft.id);
  });

  it("stretches the join wire from the fixed port to the moved port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { capacitorLeft } = placeJoinedResistorAndCapacitor();

    dragSelectionBy([390, 200], [80, 60]);

    const [wire] = getWires();
    const wireEnd = wire.points[wire.points.length - 1];
    const [capacitorLeftX, capacitorLeftY] = getCenter(capacitorLeft.id);
    expect(wire.x).toBeCloseTo(300, 0);
    expect(wire.y).toBeCloseTo(200, 0);
    expect(wire.x + wireEnd[0]).toBeCloseTo(capacitorLeftX, 0);
    expect(wire.y + wireEnd[1]).toBeCloseTo(capacitorLeftY, 0);
  });

  it("creates a wire when an existing symbol is dropped onto a free port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { capacitorRight } = placeJoinedResistorAndCapacitor();

    dropInductorOnto(getCenter(capacitorRight.id));

    expect(getWires()).toHaveLength(2);
  });

  it("binds the drop-created wire from the free port to the dropped symbol's port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { capacitorRight } = placeJoinedResistorAndCapacitor();

    const { inductorLeft } = dropInductorOnto(getCenter(capacitorRight.id));

    const dropWire = getWires()[1];
    expect(dropWire.startBinding?.elementId).toBe(capacitorRight.id);
    expect(dropWire.endBinding?.elementId).toBe(inductorLeft.id);
  });

  it("keeps the drop-created wire attached when the dropped symbol is moved away", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { capacitorRight } = placeJoinedResistorAndCapacitor();
    const { inductorLeft } = dropInductorOnto(getCenter(capacitorRight.id));
    const [leftX, leftY] = getCenter(inductorLeft.id);

    dragSelectionBy([leftX + 70, leftY], [40, -50]);

    const dropWire = getWires()[1];
    const wireEnd = dropWire.points[dropWire.points.length - 1];
    const [movedLeftX, movedLeftY] = getCenter(inductorLeft.id);
    expect(movedLeftX).toBeCloseTo(leftX + 40, 0);
    expect(dropWire.x + wireEnd[0]).toBeCloseTo(movedLeftX, 0);
    expect(dropWire.y + wireEnd[1]).toBeCloseTo(movedLeftY, 0);
  });

  it("does not duplicate the join wire when a symbol is moved back onto its partner port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { capacitorLeft } = placeJoinedResistorAndCapacitor();
    dragSelectionBy([390, 200], [80, 60]);
    const capacitorGroupId = capacitorLeft.groupIds[0];
    act(() => {
      API.setSelectedElements(
        h.app.scene
          .getNonDeletedElements()
          .filter((el) => el.groupIds.includes(capacitorGroupId)),
      );
    });
    const [leftX, leftY] = getCenter(capacitorLeft.id);

    mouse.downAt(leftX + 80, leftY);
    mouse.moveTo(leftX, leftY - 60);
    mouse.upAt(leftX, leftY - 60);

    expect(getCenter(capacitorLeft.id)[0]).toBeCloseTo(300, 0);
    expect(getCenter(capacitorLeft.id)[1]).toBeCloseTo(200, 0);
    expect(getWires()).toHaveLength(1);
  });

  it("moves both joined symbols together when both are selected and dragged", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    const { resistorRight, capacitorLeft } = placeJoinedResistorAndCapacitor();
    const joinedGroupIds = new Set([
      resistorRight.groupIds[0],
      capacitorLeft.groupIds[0],
    ]);
    act(() => {
      API.setSelectedElements(
        h.app.scene
          .getNonDeletedElements()
          .filter((el) => el.groupIds.some((gid) => joinedGroupIds.has(gid))),
      );
    });

    mouse.downAt(200, 200);
    mouse.moveTo(220, 230);
    mouse.upAt(220, 230);

    const [resistorRightX, resistorRightY] = getCenter(resistorRight.id);
    expect(resistorRightX).toBeCloseTo(320, 0);
    expect(resistorRightY).toBeCloseTo(230, 0);
  });

  it("snaps the hover ghost onto a nearby existing port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.moveTo(263, 198);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.isGhost).toBe(true);
      expect(ghost.snappedStart).toEqual([260, 200]);
      expect(ghost.ports[0][0]).toBeCloseTo(260, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(200, 1);
      expect(ghost.ports[1][0]).toBeCloseTo(360, 1);
      expect(ghost.ports[1][1]).toBeCloseTo(200, 1);
    }
  });

  it("releases the ghost port snap once the cursor moves away", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.moveTo(263, 198);

    mouse.moveTo(420, 260);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.snappedStart).toBeNull();
      expect(ghost.ports[0][0]).toBeCloseTo(420, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(260, 1);
    }
  });

  it("places a symbol clicked near an existing port exactly on that port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.moveTo(263, 198);
    mouse.clickAt(263, 198);

    const ports = getPorts();
    expect(ports).toHaveLength(4);
    expect(getCenter(ports[2].id)[0]).toBeCloseTo(260, 1);
    expect(getCenter(ports[2].id)[1]).toBeCloseTo(200, 1);
  });

  it("wires a symbol clicked near an existing port to that port", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.moveTo(263, 198);
    mouse.clickAt(263, 198);

    expect(getWires()).toHaveLength(1);
  });
});
