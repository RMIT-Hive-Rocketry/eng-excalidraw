import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { KEYS } from "@excalidraw/common";
import { isArrowElement, isTextElement } from "@excalidraw/element";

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
import { GlobalTestState, render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

type SceneElements = ReturnType<typeof h.app.scene.getNonDeletedElements>;

const getPortCenters = (elements: SceneElements) =>
  elements
    .filter((el) => el.customData?.engineering?.kind === "symbol_port")
    .map((el) => [
      Math.round((el.x + el.width / 2) * 10) / 10,
      Math.round((el.y + el.height / 2) * 10) / 10,
    ]);

const openEngineeringDropdown = () => {
  fireEvent.click(
    document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement,
  );
};

const openElectricalDropdown = async () => {
  openEngineeringDropdown();
  fireEvent.click(
    await screen.findByTestId("toolbar-electrical-symbols-trigger"),
  );
};

const openPidDropdown = async () => {
  openEngineeringDropdown();
  fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
};

describe("engineering symbol click placement", () => {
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

  it("arms the electrical_symbol tool when a resistor is picked from the dropdown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openElectricalDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-electrical-resistor"));

    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.engineering.getSelectedElectricalSymbol()).toBe("resistor");
  });

  it("places no elements until the canvas is clicked after arming an electrical symbol", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openElectricalDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-electrical-resistor"));

    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("places a resistor with its focus anchor port at the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.clickAt(320, 240);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [320, 240],
      [440, 240],
    ]);
  });

  it("groups every element of a clicked resistor into a single group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.clickAt(320, 240);

    const elements = h.app.scene.getNonDeletedElements();
    expect(elements).toHaveLength(3);
    expect(elements[0].type).toBe("line");
    expect(elements[0].groupIds).toHaveLength(1);
    const groupId = elements[0].groupIds[0];
    expect(
      elements.filter((el) => !el.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("reverts to the selection tool after placing an unlocked electrical symbol", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.clickAt(320, 240);

    expect(h.state.activeTool.type).toBe("selection");
  });

  it("cancels an armed electrical symbol on Escape without placing elements", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("battery");
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");

    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);

    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("keeps the electrical symbol tool armed after each placement while tool lock is on", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    expect(h.state.activeTool.locked).toBe(true);

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    mouse.clickAt(450, 300);

    expect(h.state.activeTool.type).toBe("electrical_symbol");
  });

  it("gives every locked electrical placement its own group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.clickAt(200, 300);
    const firstCapacitor = h.app.scene.getNonDeletedElements();
    mouse.clickAt(450, 300);
    const secondCapacitor = h.app.scene
      .getNonDeletedElements()
      .slice(firstCapacitor.length);

    const firstGroupId = firstCapacitor[0].groupIds[0];
    const secondGroupId = secondCapacitor[0].groupIds[0];
    expect(firstGroupId).toBeTruthy();
    expect(secondGroupId).toBeTruthy();
    expect(secondGroupId).not.toBe(firstGroupId);
    expect(
      firstCapacitor.filter((el) => !el.groupIds.includes(firstGroupId)),
    ).toHaveLength(0);
    expect(
      secondCapacitor.filter((el) => !el.groupIds.includes(secondGroupId)),
    ).toHaveLength(0);
  });

  it("places every locked electrical symbol at its own clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });

    mouse.clickAt(200, 300);
    mouse.clickAt(450, 300);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [200, 300],
      [300, 300],
      [450, 300],
      [550, 300],
    ]);
  });

  it("arms the pid_symbol tool when a solenoid valve is picked from the dropdown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openPidDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-pid-solenoid_valve"));

    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.engineering.getSelectedPidSymbol()).toBe("solenoid_valve");
  });

  it("places no elements until the canvas is clicked after arming a P&ID symbol", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openPidDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-pid-solenoid_valve"));

    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("places a solenoid valve with its pipe ports around the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    mouse.clickAt(320, 240);

    expect(
      getPortCenters(h.app.scene.getNonDeletedElements()).slice(0, 2),
    ).toEqual([
      [320, 240],
      [440, 240],
    ]);
  });

  it("groups every element of a clicked solenoid valve into a single group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    mouse.clickAt(320, 240);

    const elements = h.app.scene.getNonDeletedElements();
    expect(elements.length).toBeGreaterThanOrEqual(6);
    const groupId = elements[0].groupIds[0];
    expect(groupId).toBeTruthy();
    expect(
      elements.filter((el) => !el.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("draws the solenoid valve as a labelled body with pipe leads", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    mouse.clickAt(320, 240);

    const elements = h.app.scene.getNonDeletedElements();
    expect(elements.some((el) => el.type === "rectangle")).toBe(true);
    expect(elements.some((el) => isTextElement(el) && el.text === "S")).toBe(
      true,
    );
    expect(elements.some((el) => el.type === "line")).toBe(true);
  });

  it("reverts to the selection tool after placing an unlocked P&ID symbol", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    mouse.clickAt(320, 240);

    expect(h.state.activeTool.type).toBe("selection");
  });

  it("cancels an armed P&ID symbol on Escape without placing elements", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("relief_valve");
    });
    expect(h.state.activeTool.type).toBe("pid_symbol");

    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);

    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("keeps the pid_symbol tool armed after each placement while tool lock is on", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectPidSymbol("ball_valve");
    });
    expect(h.state.activeTool.locked).toBe(true);

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("pid_symbol");
    mouse.clickAt(450, 300);

    expect(h.state.activeTool.type).toBe("pid_symbol");
  });

  it("gives every locked P&ID placement its own group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectPidSymbol("ball_valve");
    });

    mouse.clickAt(200, 300);
    const firstValve = h.app.scene.getNonDeletedElements();
    mouse.clickAt(450, 300);
    const secondValve = h.app.scene
      .getNonDeletedElements()
      .slice(firstValve.length);

    expect(firstValve.length).toBeGreaterThanOrEqual(4);
    const firstGroupId = firstValve[0].groupIds[0];
    const secondGroupId = secondValve[0].groupIds[0];
    expect(firstGroupId).toBeTruthy();
    expect(secondGroupId).toBeTruthy();
    expect(secondGroupId).not.toBe(firstGroupId);
    expect(
      firstValve.filter((el) => !el.groupIds.includes(firstGroupId)),
    ).toHaveLength(0);
    expect(
      secondValve.filter((el) => !el.groupIds.includes(secondGroupId)),
    ).toHaveLength(0);
  });

  it("places every locked P&ID symbol at its own clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectPidSymbol("ball_valve");
    });

    mouse.clickAt(200, 300);
    mouse.clickAt(450, 300);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [200, 300],
      [300, 300],
      [450, 300],
      [550, 300],
    ]);
  });

  it("orders the engineering dropdown as electrical, P&ID, CG then CP", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    openEngineeringDropdown();

    const elecTrigger = await screen.findByTestId(
      "toolbar-electrical-symbols-trigger",
    );
    const pidTrigger = await screen.findByTestId("toolbar-pid-symbols-trigger");
    const cgItem = await screen.findByTestId("toolbar-cg_marker");
    const cpItem = await screen.findByTestId("toolbar-cp_marker");
    expect(
      elecTrigger.compareDocumentPosition(pidTrigger) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      pidTrigger.compareDocumentPosition(cgItem) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cgItem.compareDocumentPosition(cpItem) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("arms the cg_marker tool without placing elements until the canvas is clicked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    expect(h.state.activeTool.type).toBe("cg_marker");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("places a CG marker with its datum port at the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    mouse.clickAt(220, 260);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [220, 260],
    ]);
  });

  it("groups every element of a placed CG marker into a single group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    mouse.clickAt(220, 260);

    const elements = h.app.scene.getNonDeletedElements();
    const groupId = elements[0].groupIds[0];
    expect(groupId).toBeTruthy();
    expect(
      elements.filter((el) => !el.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("draws the CG marker with two filled quadrant wedges inside a 32px ring", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    mouse.clickAt(220, 260);

    const elements = h.app.scene.getNonDeletedElements();
    expect(
      elements.filter(
        (el) =>
          el.type === "line" &&
          "polygon" in el &&
          el.polygon &&
          el.backgroundColor === el.strokeColor,
      ),
    ).toHaveLength(2);
    expect(
      elements.some(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port" &&
          el.width === 32 &&
          el.height === 32,
      ),
    ).toBe(true);
  });

  it("labels the CG marker with centered CG text", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    mouse.clickAt(220, 260);

    expect(
      h.app.scene
        .getNonDeletedElements()
        .some(
          (el) =>
            isTextElement(el) && el.text === "CG" && el.textAlign === "center",
        ),
    ).toBe(true);
  });

  it("reverts to the selection tool after placing a CG marker", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));

    mouse.clickAt(220, 260);

    expect(h.state.activeTool.type).toBe("selection");
  });

  it("cancels an armed CP marker on Escape without placing elements", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    expect(h.state.activeTool.type).toBe("cp_marker");

    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);

    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("places a CP marker with its datum port at the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));

    mouse.clickAt(360, 260);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [360, 260],
    ]);
  });

  it("groups every element of a placed CP marker into a single group", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));

    mouse.clickAt(360, 260);

    const elements = h.app.scene.getNonDeletedElements();
    const groupId = elements[0].groupIds[0];
    expect(groupId).toBeTruthy();
    expect(
      elements.filter((el) => !el.groupIds.includes(groupId)),
    ).toHaveLength(0);
  });

  it("draws the CP marker with a filled bullseye dot", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));

    mouse.clickAt(360, 260);

    expect(
      h.app.scene
        .getNonDeletedElements()
        .some(
          (el) =>
            el.type === "ellipse" &&
            el.customData?.engineering?.kind !== "symbol_port" &&
            el.width === 10 &&
            el.height === 10 &&
            el.backgroundColor === el.strokeColor,
        ),
    ).toBe(true);
  });

  it("labels the CP marker with centered CP text", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));

    mouse.clickAt(360, 260);

    expect(
      h.app.scene
        .getNonDeletedElements()
        .some(
          (el) =>
            isTextElement(el) && el.text === "CP" && el.textAlign === "center",
        ),
    ).toBe(true);
  });

  it("binds an arrow drawn between the CG and CP datum ports", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cg_marker"));
    mouse.clickAt(220, 260);
    openEngineeringDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    mouse.clickAt(360, 260);
    const ports = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(ports).toHaveLength(2);

    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(220, 260);
    mouse.moveTo(360, 260);
    mouse.upAt(360, 260);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow?.startBinding?.elementId).toBe(ports[0].id);
    expect(arrow?.endBinding?.elementId).toBe(ports[1].id);
  });

  it("lists the instrument and aerospace P&ID symbols in the dropdown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openPidDropdown();

    expect(await screen.findByTestId("toolbar-pid-thermocouple")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-needle_valve")).toBeTruthy();
    expect(
      await screen.findByTestId("toolbar-pid-capacitive_fill_sensor"),
    ).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-imu")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-load_cell")).toBeTruthy();
  });

  it("places a needle valve with two ports at the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    await openPidDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-pid-needle_valve"));

    mouse.clickAt(240, 220);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toHaveLength(2);
  });

  it("draws the needle valve with a needle arrow", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    await openPidDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-pid-needle_valve"));

    mouse.clickAt(240, 220);

    expect(
      h.app.scene.getNonDeletedElements().some((el) => isArrowElement(el)),
    ).toBe(true);
  });

  it("lists N-MOSFET and P-MOSFET in the electrical symbols dropdown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openElectricalDropdown();

    expect(
      (await screen.findByTestId("toolbar-electrical-mosfet_n")).textContent,
    ).toContain("N-MOSFET");
    expect(
      (await screen.findByTestId("toolbar-electrical-mosfet_p")).textContent,
    ).toContain("P-MOSFET");
  });

  it("places an N-MOSFET with gate, drain and source ports around the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
    });
    await openElectricalDropdown();
    fireEvent.click(await screen.findByTestId("toolbar-electrical-mosfet_n"));

    mouse.clickAt(200, 200);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [200, 200],
      [260, 160],
      [260, 240],
    ]);
  });

  it("lists Momentary button (NO) and (NC) in the electrical symbols dropdown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openElectricalDropdown();

    expect(
      (await screen.findByTestId("toolbar-electrical-pushbutton_no"))
        .textContent,
    ).toContain("Momentary button (NO)");
    expect(
      (await screen.findByTestId("toolbar-electrical-pushbutton_nc"))
        .textContent,
    ).toContain("Momentary button (NC)");
  });

  it("places a Momentary button (NO) with two ports at the clicked point", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
    });
    await openElectricalDropdown();
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-pushbutton_no"),
    );

    mouse.clickAt(200, 200);

    expect(getPortCenters(h.app.scene.getNonDeletedElements())).toEqual([
      [200, 200],
      [300, 200],
    ]);
  });
});
