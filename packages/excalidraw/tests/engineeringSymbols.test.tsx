import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KEYS } from "@excalidraw/common";
import {
  computeWireJunctionDots,
  dragSelectedElements,
  getBoundTextElement,
  getCommonBounds,
  getHoveredElementForBinding,
  getTransformHandlesFromCoords,
  isArrowElement,
  isTextElement,
} from "@excalidraw/element";
import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
  PID_SYMBOLS,
  computeDraggedSchematicLayout,
} from "@excalidraw/engineering";
import { pointFrom, type GlobalPoint, type Radians } from "@excalidraw/math";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { renderEngineeringInteractiveOverlay } from "../renderer/engineeringInteractiveScene";
import { getShortcutKey } from "../shortcut";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { GlobalTestState, render } from "./test-utils";

import type { PointerDownState } from "../types";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Electrical, P&ID, and aerospace engineering symbols", () => {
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

  it("activates electrical_symbol tool on selection, places grouped symbol at clicked canvas point, cancels on Escape, and repeats when locked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Open Engineering tools -> Electrical symbols submenu and pick Resistor
    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const subTrigger = await screen.findByTestId(
      "toolbar-electrical-symbols-trigger",
    );
    fireEvent.click(subTrigger);
    const resistorItem = await screen.findByTestId(
      "toolbar-electrical-resistor",
    );
    fireEvent.click(resistorItem);

    // Tool is armed, nothing placed on canvas until user clicks
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.engineering.getSelectedElectricalSymbol()).toBe("resistor");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (320, 240) -> resistor placed with EasyEDA focus anchor (ports[0]) at (320, 240) & tool reverts to selection
    mouse.clickAt(320, 240);
    const elementsAfterResistor = h.app.scene.getNonDeletedElements();
    expect(elementsAfterResistor).toHaveLength(3);
    expect(elementsAfterResistor[0].type).toBe("line");
    const resistorPortsAfterClick = elementsAfterResistor.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPortsAfterClick).toHaveLength(2);
    expect(
      resistorPortsAfterClick[0].x + resistorPortsAfterClick[0].width / 2,
    ).toBeCloseTo(320, 1);
    expect(
      resistorPortsAfterClick[0].y + resistorPortsAfterClick[0].height / 2,
    ).toBeCloseTo(240, 1);
    expect(
      resistorPortsAfterClick[1].x + resistorPortsAfterClick[1].width / 2,
    ).toBeCloseTo(440, 1);
    expect(
      resistorPortsAfterClick[1].y + resistorPortsAfterClick[1].height / 2,
    ).toBeCloseTo(240, 1);
    expect(elementsAfterResistor[0].groupIds).toHaveLength(1);
    expect(h.state.activeTool.type).toBe("selection");

    // Selecting Battery then pressing Escape cancels without adding anything
    act(() => {
      h.app.engineering.selectElectricalSymbol("battery");
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterResistor.length,
    );
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterResistor.length,
    );

    // With tool lock enabled, Capacitor stays active for consecutive placements
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    expect(h.state.activeTool.locked).toBe(true);
    expect(h.state.activeTool.type).toBe("electrical_symbol");

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    const afterCap1 = h.app.scene.getNonDeletedElements();
    expect(afterCap1.length).toBeGreaterThan(2);
    const cap1Elements = afterCap1.slice(elementsAfterResistor.length);
    const cap1GroupId = cap1Elements[0].groupIds[0];
    expect(cap1GroupId).toBeTruthy();
    expect(cap1Elements.every((el) => el.groupIds.includes(cap1GroupId))).toBe(
      true,
    );
    const cap1Ports = cap1Elements.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cap1Ports[0].x + cap1Ports[0].width / 2).toBeCloseTo(200, 1);
    expect(cap1Ports[0].y + cap1Ports[0].height / 2).toBeCloseTo(300, 1);
    expect(cap1Ports[1].x + cap1Ports[1].width / 2).toBeCloseTo(300, 1);
    expect(cap1Ports[1].y + cap1Ports[1].height / 2).toBeCloseTo(300, 1);

    mouse.clickAt(450, 300);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    const afterCap2 = h.app.scene.getNonDeletedElements();
    const cap2Elements = afterCap2.slice(afterCap1.length);
    const cap2GroupId = cap2Elements[0].groupIds[0];
    expect(cap2GroupId).toBeTruthy();
    expect(cap2GroupId).not.toBe(cap1GroupId);
    const cap2Ports = cap2Elements.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cap2Ports[0].x + cap2Ports[0].width / 2).toBeCloseTo(450, 1);
    expect(cap2Ports[0].y + cap2Ports[0].height / 2).toBeCloseTo(300, 1);
    expect(cap2Ports[1].x + cap2Ports[1].width / 2).toBeCloseTo(550, 1);
    expect(cap2Ports[1].y + cap2Ports[1].height / 2).toBeCloseTo(300, 1);
  });

  it("activates pid_symbol tool on selection, places grouped symbol at clicked canvas point, cancels on Escape, and repeats when locked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Open Engineering tools -> P&ID symbols submenu and pick Solenoid Valve
    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const subTrigger = await screen.findByTestId("toolbar-pid-symbols-trigger");
    fireEvent.click(subTrigger);
    const solenoidItem = await screen.findByTestId(
      "toolbar-pid-solenoid_valve",
    );
    fireEvent.click(solenoidItem);

    // Tool is armed, nothing placed on canvas until user clicks
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.engineering.getSelectedPidSymbol()).toBe("solenoid_valve");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (320, 240) -> solenoid valve placed with EasyEDA focus anchor (ports[0]) at (320, 240) & tool reverts to selection
    mouse.clickAt(320, 240);
    const elementsAfterSolenoid = h.app.scene.getNonDeletedElements();
    expect(elementsAfterSolenoid.length).toBeGreaterThanOrEqual(6);
    const solenoidGroupId = elementsAfterSolenoid[0].groupIds[0];
    expect(solenoidGroupId).toBeTruthy();
    expect(
      elementsAfterSolenoid.every((el) =>
        el.groupIds.includes(solenoidGroupId),
      ),
    ).toBe(true);
    expect(elementsAfterSolenoid.some((el) => el.type === "rectangle")).toBe(
      true,
    );
    expect(
      elementsAfterSolenoid.some((el) => el.type === "text" && el.text === "S"),
    ).toBe(true);
    expect(elementsAfterSolenoid.some((el) => el.type === "line")).toBe(true);
    const solenoidPortsAfterClick = elementsAfterSolenoid.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(
      solenoidPortsAfterClick[0].x + solenoidPortsAfterClick[0].width / 2,
    ).toBeCloseTo(320, 1);
    expect(
      solenoidPortsAfterClick[0].y + solenoidPortsAfterClick[0].height / 2,
    ).toBeCloseTo(240, 1);
    expect(
      solenoidPortsAfterClick[1].x + solenoidPortsAfterClick[1].width / 2,
    ).toBeCloseTo(440, 1);
    expect(
      solenoidPortsAfterClick[1].y + solenoidPortsAfterClick[1].height / 2,
    ).toBeCloseTo(240, 1);
    expect(h.state.activeTool.type).toBe("selection");

    // Selecting Relief Valve then pressing Escape cancels without adding anything
    act(() => {
      h.app.engineering.selectPidSymbol("relief_valve");
    });
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterSolenoid.length,
    );
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterSolenoid.length,
    );

    // With tool lock enabled, Ball Valve stays active for consecutive placements
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectPidSymbol("ball_valve");
    });
    expect(h.state.activeTool.locked).toBe(true);
    expect(h.state.activeTool.type).toBe("pid_symbol");

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("pid_symbol");
    const afterBall1 = h.app.scene.getNonDeletedElements();
    const ball1Elements = afterBall1.slice(elementsAfterSolenoid.length);
    expect(ball1Elements.length).toBeGreaterThanOrEqual(4);
    const ball1GroupId = ball1Elements[0].groupIds[0];
    expect(ball1GroupId).toBeTruthy();
    expect(
      ball1Elements.every((el) => el.groupIds.includes(ball1GroupId)),
    ).toBe(true);
    const ball1Ports = ball1Elements.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ball1Ports[0].x + ball1Ports[0].width / 2).toBeCloseTo(200, 1);
    expect(ball1Ports[0].y + ball1Ports[0].height / 2).toBeCloseTo(300, 1);
    expect(ball1Ports[1].x + ball1Ports[1].width / 2).toBeCloseTo(300, 1);
    expect(ball1Ports[1].y + ball1Ports[1].height / 2).toBeCloseTo(300, 1);

    mouse.clickAt(450, 300);
    expect(h.state.activeTool.type).toBe("pid_symbol");
    const afterBall2 = h.app.scene.getNonDeletedElements();
    const ball2Elements = afterBall2.slice(afterBall1.length);
    const ball2GroupId = ball2Elements[0].groupIds[0];
    expect(ball2GroupId).toBeTruthy();
    expect(ball2GroupId).not.toBe(ball1GroupId);
    const ball2Ports = ball2Elements.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ball2Ports[0].x + ball2Ports[0].width / 2).toBeCloseTo(450, 1);
    expect(ball2Ports[0].y + ball2Ports[0].height / 2).toBeCloseTo(300, 1);
    expect(ball2Ports[1].x + ball2Ports[1].width / 2).toBeCloseTo(550, 1);
    expect(ball2Ports[1].y + ball2Ports[1].height / 2).toBeCloseTo(300, 1);
  });

  it("creates bindable transparent symbol_port ellipses at all Electrical and P&ID symbol ports and snap-connects arrows", async () => {
    for (const def of [
      ...ELECTRICAL_SYMBOLS,
      ...ELECTRICAL_SYMBOLS_IEC,
      ...PID_SYMBOLS,
    ]) {
      expect(def.ports.length).toBeGreaterThanOrEqual(1);
      for (const [px, py] of def.ports) {
        expect(px).toBeGreaterThanOrEqual(0);
        expect(px).toBeLessThanOrEqual(def.width);
        expect(py).toBeGreaterThanOrEqual(0);
        expect(py).toBeLessThanOrEqual(def.height);
      }
    }

    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Place Resistor centered at (200, 300) -> 120x36 => ports at (140, 300) and (260, 300)
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
    });
    const resistorEls = h.app.scene.getNonDeletedElements();
    const resistorGroupId = resistorEls[0].groupIds[0];
    const resistorPorts = resistorEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPorts).toHaveLength(2);
    resistorPorts.forEach((port) => {
      expect(port.type).toBe("ellipse");
      expect(port.width).toBe(10);
      expect(port.height).toBe(10);
      expect(port.strokeColor).toBe("transparent");
      expect(port.backgroundColor).toBe("transparent");
      expect(port.groupIds).toContain(resistorGroupId);
    });
    expect(
      resistorPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2]),
    ).toEqual([
      [140, 300],
      [260, 300],
    ]);

    // Place Heat Exchanger centered at (500, 300) -> 120x80 => 4 ports
    act(() => {
      h.app.engineering.insertPidSymbol("heat_exchanger", [500, 300]);
    });
    const afterHx = h.app.scene.getNonDeletedElements();
    const hxEls = afterHx.slice(resistorEls.length);
    const hxGroupId = hxEls[0].groupIds[0];
    const hxPorts = hxEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(hxPorts).toHaveLength(4);
    expect(hxPorts.every((port) => port.groupIds.includes(hxGroupId))).toBe(
      true,
    );
    expect(hxPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2])).toEqual(
      [
        [440, 300],
        [560, 300],
        [500, 260],
        [500, 340],
      ],
    );

    // Hit-testing binding targets at every port resolves to its symbol_port ellipse (not body shell)
    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    for (const port of [...resistorPorts, ...hxPorts]) {
      const hovered = getHoveredElementForBinding(
        pointFrom<GlobalPoint>(
          port.x + port.width / 2,
          port.y + port.height / 2,
        ),
        afterHx,
        elementsMap,
        h.state.zoom,
      );
      expect(hovered?.id).toBe(port.id);
    }

    // Draw an arrow from resistor right port (260, 300) to heat exchanger left port (448, 300)
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(260, 300);
    mouse.moveTo(448, 300);
    mouse.upAt(448, 300);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow).toBeTruthy();
    expect(arrow?.startBinding?.elementId).toBe(resistorPorts[1].id);
    expect(arrow?.endBinding?.elementId).toBe(hxPorts[0].id);
  });

  it("centers PT, TT, FT, TC, and LC P&ID instrument text primitives inside their circles and shows menu items", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    expect(await screen.findByTestId("toolbar-pid-thermocouple")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-load_cell")).toBeTruthy();

    const cases: Array<{
      id:
        | "pressure_sensor"
        | "temp_sensor"
        | "flow_meter"
        | "thermocouple"
        | "load_cell";
      label: string;
      center: [number, number];
    }> = [
      { id: "pressure_sensor", label: "PT", center: [200, 200] },
      { id: "temp_sensor", label: "TT", center: [350, 200] },
      { id: "flow_meter", label: "FT", center: [500, 200] },
      { id: "thermocouple", label: "TC", center: [650, 200] },
      { id: "load_cell", label: "LC", center: [800, 200] },
    ];

    let prevCount = 0;
    for (const testCase of cases) {
      act(() => {
        h.app.engineering.insertPidSymbol(testCase.id, testCase.center);
      });
      const allEls = h.app.scene.getNonDeletedElements();
      const symbolEls = allEls.slice(prevCount);
      prevCount = allEls.length;

      const circle = symbolEls.find(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port",
      );
      const labelEl = symbolEls.find(
        (el) => isTextElement(el) && el.text === testCase.label,
      );
      expect(circle).toBeTruthy();
      expect(labelEl && isTextElement(labelEl)).toBe(true);
      if (!circle || !labelEl || !isTextElement(labelEl)) {
        continue;
      }

      expect(labelEl.textAlign).toBe("center");
      expect(labelEl.verticalAlign).toBe("middle");
      expect(labelEl.x + labelEl.width / 2).toBeCloseTo(
        circle.x + circle.width / 2,
        1,
      );
      expect(labelEl.y + labelEl.height / 2).toBeCloseTo(
        circle.y + circle.height / 2,
        1,
      );
    }
  });

  it("computes finite dragged layouts and preserves ports across all Electrical (ANSI/IEC) and P&ID symbols", () => {
    const drags: Array<[[number, number], [number, number]]> = [
      [
        [100, 100],
        [340, 100],
      ],
      [
        [100, 100],
        [100, 340],
      ],
      [
        [100, 100],
        [280, 220],
      ],
    ];

    for (const def of [
      ...ELECTRICAL_SYMBOLS,
      ...ELECTRICAL_SYMBOLS_IEC,
      ...PID_SYMBOLS,
    ]) {
      for (const [start, end] of drags) {
        const layout = computeDraggedSchematicLayout(def, start, end);
        expect(layout.ports).toHaveLength(def.ports.length);
        expect(layout.primitives.length).toBeGreaterThanOrEqual(
          def.primitives.length,
        );
        for (const [px, py] of layout.ports) {
          expect(Number.isFinite(px)).toBe(true);
          expect(Number.isFinite(py)).toBe(true);
        }
        for (const prim of layout.primitives) {
          if (prim.kind === "line" || prim.kind === "arrow") {
            expect(prim.points.length).toBeGreaterThanOrEqual(2);
            for (const [x, y] of prim.points) {
              expect(Number.isFinite(x)).toBe(true);
              expect(Number.isFinite(y)).toBe(true);
            }
          } else if (prim.kind === "rectangle" || prim.kind === "ellipse") {
            expect(Number.isFinite(prim.cx)).toBe(true);
            expect(Number.isFinite(prim.cy)).toBe(true);
            expect(Number.isFinite(prim.angle)).toBe(true);
          } else {
            expect(Number.isFinite(prim.cx)).toBe(true);
            expect(Number.isFinite(prim.cy)).toBe(true);
          }
        }
      }
    }
  });

  it("places Falstad-style dragged Electrical symbols with extendable leads, live preview, rotation, and port snapping", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. ANSI Resistor horizontal drag 240px: single continuous polyline + ports at start/end + live preview
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(340, 200);

    const previewOverlay = h.app.engineering.getLiveOverlay();
    expect(previewOverlay?.kind).toBe("schematic_preview");
    if (previewOverlay?.kind === "schematic_preview") {
      expect(previewOverlay.ports).toHaveLength(2);
      expect(previewOverlay.ports[0][0]).toBeCloseTo(100, 1);
      expect(previewOverlay.ports[0][1]).toBeCloseTo(200, 1);
      expect(previewOverlay.ports[1][0]).toBeCloseTo(340, 1);
      expect(previewOverlay.ports[1][1]).toBeCloseTo(200, 1);
    }

    mouse.upAt(340, 200);
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    const resistorEls = h.app.scene.getNonDeletedElements();
    const resistorLines = resistorEls.filter((el) => el.type === "line");
    expect(resistorLines).toHaveLength(1);
    expect(resistorLines[0].x).toBeCloseTo(100, 1);
    expect(resistorLines[0].width).toBeCloseTo(240, 1);
    const resistorPorts = resistorEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPorts).toHaveLength(2);
    expect(resistorPorts[0].x + resistorPorts[0].width / 2).toBeCloseTo(100, 1);
    expect(resistorPorts[0].y + resistorPorts[0].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(resistorPorts[1].x + resistorPorts[1].width / 2).toBeCloseTo(340, 1);
    expect(resistorPorts[1].y + resistorPorts[1].height / 2).toBeCloseTo(
      200,
      1,
    );

    // 2. Port-to-port snap: start Capacitor 5px away from Resistor's right port (340, 200) -> snaps to (340, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.downAt(340, 205);
    mouse.moveTo(540, 200);
    const capPreview = h.app.engineering.getLiveOverlay();
    expect(capPreview?.kind).toBe("schematic_preview");
    if (capPreview?.kind === "schematic_preview") {
      expect(capPreview.snappedStart).toEqual([340, 200]);
    }
    mouse.upAt(540, 200);

    const afterCap = h.app.scene.getNonDeletedElements();
    const capPorts = afterCap
      .slice(resistorEls.length)
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(capPorts).toHaveLength(2);
    expect(capPorts[0].x + capPorts[0].width / 2).toBeCloseTo(340, 1);
    expect(capPorts[0].y + capPorts[0].height / 2).toBeCloseTo(200, 1);
    expect(capPorts[1].x + capPorts[1].width / 2).toBeCloseTo(540, 1);
    expect(capPorts[1].y + capPorts[1].height / 2).toBeCloseTo(200, 1);

    // 3. IEC Resistor vertical drag 220px downward -> rotated rectangle body + vertical leads
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(420, 140);
    mouse.moveTo(420, 360);
    mouse.upAt(420, 360);

    const afterIec = h.app.scene.getNonDeletedElements();
    const iecEls = afterIec.slice(afterCap.length);
    const iecRect = iecEls.find((el) => el.type === "rectangle");
    expect(iecRect).toBeTruthy();
    expect(iecRect?.angle).toBeCloseTo(Math.PI / 2, 2);
    const iecPorts = iecEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(
      iecPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2]),
    ).toEqual([
      [420, 140],
      [420, 360],
    ]);

    // 4. Ground horizontal drag rightward -> port 0 at start, ground bars rotated vertically at end
    act(() => {
      h.app.engineering.selectElectricalSymbol("ground");
    });
    mouse.downAt(540, 360);
    mouse.moveTo(640, 360);
    mouse.upAt(640, 360);

    const afterGnd = h.app.scene.getNonDeletedElements();
    const gndEls = afterGnd.slice(afterIec.length);
    const gndPort = gndEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(gndPort && gndPort.x + gndPort.width / 2).toBeCloseTo(540, 1);
    expect(gndPort && gndPort.y + gndPort.height / 2).toBeCloseTo(360, 1);
    const [, , gMaxX] = getCommonBounds(gndEls);
    expect(gMaxX).toBeGreaterThanOrEqual(660);

    // 5. Small click/jitter (< 12px) places with EasyEDA focus anchor (ports[0]) at click point
    act(() => {
      h.app.engineering.setElectricalStandard("ansi");
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(160, 440);
    mouse.moveTo(164, 442);
    mouse.upAt(164, 442);

    const afterClick = h.app.scene.getNonDeletedElements();
    const clickEls = afterClick.slice(afterGnd.length);
    const clickPorts = clickEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(clickPorts).toHaveLength(2);
    expect(clickPorts[0].x + clickPorts[0].width / 2).toBeCloseTo(160, 1);
    expect(clickPorts[0].y + clickPorts[0].height / 2).toBeCloseTo(440, 1);
    expect(clickPorts[1].x + clickPorts[1].width / 2).toBeCloseTo(280, 1);
    expect(clickPorts[1].y + clickPorts[1].height / 2).toBeCloseTo(440, 1);
  });

  it("places Falstad-style dragged P&ID symbols (solenoid_valve, tank, pressure_sensor) with upright sensors and extended stems", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Solenoid Valve horizontal drag 220px -> pipe ports at ends, solenoid coil port 2 stays at midpoint
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(320, 200);
    mouse.upAt(320, 200);

    const solenoidEls = h.app.scene.getNonDeletedElements();
    const solenoidPorts = solenoidEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(solenoidPorts).toHaveLength(3);
    expect(solenoidPorts[0].x + solenoidPorts[0].width / 2).toBeCloseTo(100, 1);
    expect(solenoidPorts[0].y + solenoidPorts[0].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(solenoidPorts[1].x + solenoidPorts[1].width / 2).toBeCloseTo(320, 1);
    expect(solenoidPorts[1].y + solenoidPorts[1].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(solenoidPorts[2].x + solenoidPorts[2].width / 2).toBeCloseTo(210, 1);
    expect(solenoidPorts[2].y + solenoidPorts[2].height / 2).toBeCloseTo(
      140,
      1,
    );

    // 2. Pressure Vessel / Tank vertical drag 220px downward -> extends top/bottom ports while staying upright
    act(() => {
      h.app.engineering.selectPidSymbol("tank");
    });
    mouse.downAt(460, 100);
    mouse.moveTo(460, 320);
    mouse.upAt(460, 320);

    const afterTank = h.app.scene.getNonDeletedElements();
    const tankPorts = afterTank
      .slice(solenoidEls.length)
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(tankPorts).toHaveLength(2);
    expect(tankPorts[0].x + tankPorts[0].width / 2).toBeCloseTo(460, 1);
    expect(tankPorts[0].y + tankPorts[0].height / 2).toBeCloseTo(100, 1);
    expect(tankPorts[1].x + tankPorts[1].width / 2).toBeCloseTo(460, 1);
    expect(tankPorts[1].y + tankPorts[1].height / 2).toBeCloseTo(320, 1);

    // 3. PT sensor diagonal drag from pipe tap -> upright circle + centered text at end, port 0 at start
    act(() => {
      h.app.engineering.selectPidSymbol("pressure_sensor");
    });
    mouse.downAt(210, 360);
    mouse.moveTo(270, 300);
    mouse.upAt(270, 300);

    const afterPt = h.app.scene.getNonDeletedElements();
    const ptEls = afterPt.slice(afterTank.length);
    const ptCircle = ptEls.find(
      (el) =>
        el.type === "ellipse" &&
        el.customData?.engineering?.kind !== "symbol_port",
    );
    const ptLabel = ptEls.find((el) => isTextElement(el) && el.text === "PT");
    const ptPort = ptEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ptCircle).toBeTruthy();
    expect(ptLabel).toBeTruthy();
    expect(ptPort).toBeTruthy();
    if (ptCircle && ptLabel && isTextElement(ptLabel) && ptPort) {
      expect(ptCircle.angle).toBe(0);
      expect(ptCircle.x + ptCircle.width / 2).toBeCloseTo(270, 1);
      expect(ptCircle.y + ptCircle.height / 2).toBeCloseTo(300, 1);
      expect(ptLabel.angle).toBe(0);
      expect(ptLabel.textAlign).toBe("center");
      expect(ptLabel.x + ptLabel.width / 2).toBeCloseTo(270, 1);
      expect(ptLabel.y + ptLabel.height / 2).toBeCloseTo(300, 1);
      expect(ptPort.x + ptPort.width / 2).toBeCloseTo(210, 1);
      expect(ptPort.y + ptPort.height / 2).toBeCloseTo(360, 1);
    }
  });

  it("populates default Ω/H suffix and white inductor text when double-clicking IEC resistor or inductor body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    const resistorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(resistorRect).toBeTruthy();
    expect(resistorRect?.height).toBe(24);

    // Double-click center of IEC Resistor body -> pre-populated with "Ω" and caret at start
    mouse.doubleClickAt(200, 200);
    const resistorEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(resistorEditor.value).toBe("Ω");
    await waitFor(() => {
      expect(resistorEditor.selectionStart).toBe(0);
      expect(resistorEditor.selectionEnd).toBe(0);
    });

    fireEvent.input(resistorEditor, { target: { value: "10kΩ" } });
    fireEvent.keyDown(resistorEditor, { key: KEYS.ESCAPE });

    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    const boundResistorText = getBoundTextElement(
      resistorRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(boundResistorText?.originalText).toBe("10kΩ");
    expect(resistorRect?.height).toBe(24);

    // Re-double-click edits existing "10kΩ" without duplicating "Ω"
    mouse.doubleClickAt(200, 200);
    const resistorReEdit = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(resistorReEdit.value).toBe("10kΩ");
    fireEvent.keyDown(resistorReEdit, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });

    // Place IEC Inductor centered at (440, 200) -> pre-populated with "H" and white strokeColor
    const beforeInductorCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });
    const inductorRect = h.app.scene
      .getNonDeletedElements()
      .slice(beforeInductorCount)
      .find((el) => el.type === "rectangle");
    expect(inductorRect).toBeTruthy();
    expect(inductorRect?.height).toBe(20);

    mouse.doubleClickAt(440, 200);
    const inductorEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(inductorEditor.value).toBe("H");
    await waitFor(() => {
      expect(inductorEditor.selectionStart).toBe(0);
      expect(inductorEditor.selectionEnd).toBe(0);
    });

    const editingInductorText = h.app.state.editingTextElement;
    expect(editingInductorText?.strokeColor).toBe("#ffffff");
    expect(editingInductorText?.fontSize).toBeLessThanOrEqual(12);

    fireEvent.input(inductorEditor, { target: { value: "10mH" } });
    fireEvent.keyDown(inductorEditor, { key: KEYS.ESCAPE });

    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    const boundInductorText = getBoundTextElement(
      inductorRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(boundInductorText?.originalText).toBe("10mH");
    expect(boundInductorText?.strokeColor).toBe("#ffffff");
    expect(inductorRect?.height).toBe(20);
  });

  it("places CG and CP markers under Electrical and P&ID symbols, cancels on Escape, and snap-connects arrows to their datum ports", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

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

    // Selecting CG arms cg_marker without placing elements until click
    fireEvent.click(cgItem);
    expect(h.state.activeTool.type).toBe("cg_marker");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (220, 260) -> places grouped CG marker with port at exact (220, 260) & reverts to selection
    mouse.clickAt(220, 260);
    expect(h.state.activeTool.type).toBe("selection");

    const cgEls = h.app.scene.getNonDeletedElements();
    const cgGroupId = cgEls[0].groupIds[0];
    expect(cgGroupId).toBeTruthy();
    expect(cgEls.every((el) => el.groupIds.includes(cgGroupId))).toBe(true);

    const cgFilledWedges = cgEls.filter(
      (el) =>
        el.type === "line" &&
        "polygon" in el &&
        el.polygon &&
        el.backgroundColor === el.strokeColor,
    );
    expect(cgFilledWedges).toHaveLength(2);
    expect(
      cgEls.some(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port" &&
          el.width === 32 &&
          el.height === 32,
      ),
    ).toBe(true);
    expect(
      cgEls.some(
        (el) =>
          isTextElement(el) && el.text === "CG" && el.textAlign === "center",
      ),
    ).toBe(true);

    const cgPort = cgEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cgPort).toBeTruthy();
    expect(cgPort && cgPort.x + cgPort.width / 2).toBeCloseTo(220, 1);
    expect(cgPort && cgPort.y + cgPort.height / 2).toBeCloseTo(260, 1);

    // Selecting CP then pressing Escape cancels cleanly without adding elements
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    expect(h.state.activeTool.type).toBe("cp_marker");
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(cgEls.length);

    // Select CP again and click (360, 260) -> places grouped CP marker with bullseye dot & port
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    mouse.clickAt(360, 260);
    expect(h.state.activeTool.type).toBe("selection");

    const afterCp = h.app.scene.getNonDeletedElements();
    const cpEls = afterCp.slice(cgEls.length);
    const cpGroupId = cpEls[0].groupIds[0];
    expect(cpEls.every((el) => el.groupIds.includes(cpGroupId))).toBe(true);
    expect(
      cpEls.some(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port" &&
          el.width === 10 &&
          el.height === 10 &&
          el.backgroundColor === el.strokeColor,
      ),
    ).toBe(true);
    expect(
      cpEls.some(
        (el) =>
          isTextElement(el) && el.text === "CP" && el.textAlign === "center",
      ),
    ).toBe(true);

    const cpPort = cpEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cpPort).toBeTruthy();
    expect(cpPort && cpPort.x + cpPort.width / 2).toBeCloseTo(360, 1);
    expect(cpPort && cpPort.y + cpPort.height / 2).toBeCloseTo(260, 1);

    // Draw an arrow between CG port (220, 260) and CP port (360, 260) -> snap-binds both ends
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(220, 260);
    mouse.moveTo(360, 260);
    mouse.upAt(360, 260);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow).toBeTruthy();
    expect(arrow?.startBinding?.elementId).toBe(cgPort?.id);
    expect(arrow?.endBinding?.elementId).toBe(cpPort?.id);
  });

  it("includes Needle Valve, Capacitive Fill Sensor, IMU, and Load Cell in P&ID symbols with placement and labels", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));

    expect(await screen.findByTestId("toolbar-pid-needle_valve")).toBeTruthy();
    expect(
      await screen.findByTestId("toolbar-pid-capacitive_fill_sensor"),
    ).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-imu")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-load_cell")).toBeTruthy();

    // Place Needle Valve cleanly -> 2 ports + needle arrow
    fireEvent.click(await screen.findByTestId("toolbar-pid-needle_valve"));
    mouse.clickAt(240, 220);

    const needleValveEls = h.app.scene.getNonDeletedElements();
    expect(
      needleValveEls.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);
    expect(needleValveEls.some((el) => isArrowElement(el))).toBe(true);

    // Enable ISO 10628 P&ID labels and verify NV-1 plus split-bubble 01 tags for LT, IMU, LC
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
    });

    const placements: Array<{
      id: "needle_valve" | "capacitive_fill_sensor" | "imu" | "load_cell";
      expectedDesignator: string;
      center: [number, number];
    }> = [
      { id: "needle_valve", expectedDesignator: "NV-1", center: [400, 220] },
      {
        id: "capacitive_fill_sensor",
        expectedDesignator: "01",
        center: [560, 220],
      },
      { id: "imu", expectedDesignator: "01", center: [720, 220] },
      { id: "load_cell", expectedDesignator: "01", center: [880, 220] },
    ];

    let prevCount = needleValveEls.length;
    for (const item of placements) {
      act(() => {
        h.app.engineering.insertPidSymbol(item.id, item.center);
      });
      const allEls = h.app.scene.getNonDeletedElements();
      const addedEls = allEls.slice(prevCount);
      prevCount = allEls.length;

      const labelEl = addedEls.find(
        (el) => el.customData?.engineering?.kind === "pid_label",
      );
      expect(labelEl).toBeTruthy();
      expect(
        isTextElement(labelEl ?? null) ? (labelEl as any).text : null,
      ).toBe(item.expectedDesignator);
    }
  });

  it("automatically links port-joined symbols with a wire so moving one keeps them connected", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Place Resistor 1 horizontally from (100, 200) to (300, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(300, 200);
    mouse.upAt(300, 200);

    const resEls = h.app.scene.getNonDeletedElements();
    const resPorts = resEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resPorts).toHaveLength(2);
    const resRightPort = resPorts[1];
    expect(resRightPort.x + resRightPort.width / 2).toBeCloseTo(300, 1);

    // 2. Place Capacitor 2 joined to Resistor 1's right port (300, 200) -> (480, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.downAt(302, 198);
    mouse.moveTo(480, 200);
    mouse.upAt(480, 200);

    const wiresAfterJoin = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterJoin).toHaveLength(1);
    const joinWire = wiresAfterJoin[0];
    expect(joinWire.groupIds).toEqual([]);

    const capEls = h.app.scene
      .getNonDeletedElements()
      .slice(resEls.length)
      .filter((el) => el.customData?.engineering?.kind !== "wire");
    const capPorts = capEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(capPorts).toHaveLength(2);
    const capLeftPort = capPorts[0];
    const capRightPort = capPorts[1];

    expect(joinWire.startBinding?.elementId).toBe(resRightPort.id);
    expect(joinWire.endBinding?.elementId).toBe(capLeftPort.id);

    // 3. Switch to selection tool and move Capacitor 2 by (+80, +60) -> wire stretches & stays linked
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.downAt(390, 200);
    mouse.moveTo(470, 260);
    mouse.upAt(470, 260);

    const latestMap = h.app.scene.getNonDeletedElementsMap();
    const movedWire = latestMap.get(joinWire.id) as any;
    const movedCapLeft = latestMap.get(capLeftPort.id)!;
    const movedCapRight = latestMap.get(capRightPort.id)!;
    expect(movedWire.startBinding?.elementId).toBe(resRightPort.id);
    expect(movedWire.endBinding?.elementId).toBe(capLeftPort.id);
    expect(movedWire.x).toBeCloseTo(300, 0);
    expect(movedWire.y).toBeCloseTo(200, 0);
    const wireEnd = movedWire.points[movedWire.points.length - 1];
    expect(movedWire.x + wireEnd[0]).toBeCloseTo(
      movedCapLeft.x + movedCapLeft.width / 2,
      0,
    );
    expect(movedWire.y + wireEnd[1]).toBeCloseTo(
      movedCapLeft.y + movedCapLeft.height / 2,
      0,
    );

    // 4. Drag an existing unjoined symbol (Inductor 3) onto Capacitor 2's right port -> auto-creates wire on drop
    const capRightCenter: [number, number] = [
      movedCapRight.x + movedCapRight.width / 2,
      movedCapRight.y + movedCapRight.height / 2,
    ];
    act(() => {
      h.app.engineering.insertDraggedElectricalSymbol(
        "inductor",
        [680, 420],
        [820, 420],
      );
    });
    const indEls = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    const indLeftPort = indEls[indEls.length - 2];
    const indLeftCenter: [number, number] = [
      indLeftPort.x + indLeftPort.width / 2,
      indLeftPort.y + indLeftPort.height / 2,
    ];

    // Drag Inductor 3 so its left port lands on Capacitor 2's right port
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.downAt(750, 420);
    mouse.moveTo(
      750 + (capRightCenter[0] - indLeftCenter[0]),
      420 + (capRightCenter[1] - indLeftCenter[1]),
    );
    mouse.upAt(
      750 + (capRightCenter[0] - indLeftCenter[0]),
      420 + (capRightCenter[1] - indLeftCenter[1]),
    );

    const wiresAfterMoveJoin = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterMoveJoin).toHaveLength(2);
    const joinWire2 = wiresAfterMoveJoin[1];
    expect(joinWire2.startBinding?.elementId).toBe(movedCapRight.id);
    expect(joinWire2.endBinding?.elementId).toBe(indLeftPort.id);

    // Moving Inductor 3 away stretches wire 2 cleanly without disconnecting
    const indPosX =
      h.app.scene.getNonDeletedElementsMap().get(indLeftPort.id)!.x +
      indLeftPort.width / 2 +
      70;
    const indPosY =
      h.app.scene.getNonDeletedElementsMap().get(indLeftPort.id)!.y +
      indLeftPort.height / 2;
    mouse.downAt(indPosX, indPosY);
    mouse.moveTo(indPosX + 40, indPosY - 50);
    mouse.upAt(indPosX + 40, indPosY - 50);

    const latestMapAfterDrag = h.app.scene.getNonDeletedElementsMap();
    const movedIndLeft = latestMapAfterDrag.get(indLeftPort.id)!;
    const stretchedWire2 = latestMapAfterDrag.get(joinWire2.id) as any;
    const wire2End = stretchedWire2.points[stretchedWire2.points.length - 1];
    expect(stretchedWire2.x + wire2End[0]).toBeCloseTo(
      movedIndLeft.x + movedIndLeft.width / 2,
      0,
    );
    expect(stretchedWire2.y + wire2End[1]).toBeCloseTo(
      movedIndLeft.y + movedIndLeft.height / 2,
      0,
    );

    // 5. Moving Capacitor 2 right back onto Resistor 1's right port (coincident zero-length) does not crash or duplicate wires
    const backCapLeft = latestMapAfterDrag.get(capLeftPort.id)!;
    const backCapX = backCapLeft.x + backCapLeft.width / 2 + 80;
    const backCapY = backCapLeft.y + backCapLeft.height / 2;
    const capGroupId = backCapLeft.groupIds[0];
    act(() => {
      const capGroupEls = h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.groupIds.includes(capGroupId));
      API.setSelectedElements(capGroupEls);
    });
    mouse.downAt(backCapX, backCapY);
    mouse.moveTo(backCapX - 80, backCapY - 60);
    mouse.upAt(backCapX - 80, backCapY - 60);

    expect(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "wire"),
    ).toHaveLength(2);

    // 6. Selecting both joined symbols (Resistor 1 & Capacitor 2) and dragging them together works cleanly
    act(() => {
      const bothGroupIds = new Set([
        resRightPort.groupIds[0],
        capLeftPort.groupIds[0],
      ]);
      API.setSelectedElements(
        h.app.scene
          .getNonDeletedElements()
          .filter((el) => el.groupIds.some((gid) => bothGroupIds.has(gid))),
      );
    });
    mouse.downAt(200, 200);
    mouse.moveTo(220, 230);
    mouse.upAt(220, 230);

    const finalResRight = h.app.scene
      .getNonDeletedElementsMap()
      .get(resRightPort.id)!;
    expect(finalResRight.x + finalResRight.width / 2).toBeCloseTo(320, 0);
    expect(finalResRight.y + finalResRight.height / 2).toBeCloseTo(230, 0);
  });

  it("keeps non-polarised symbols upright when dragged in reverse while reversing polarised symbols", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Solenoid valve dragged right-to-left [320, 200] -> [100, 200] stays upright above the pipe
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    mouse.downAt(320, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);

    const solRevEls = h.app.scene.getNonDeletedElements();
    const solRect = solRevEls.find((el) => el.type === "rectangle");
    expect(solRect).toBeTruthy();
    expect(solRect!.angle).toBeCloseTo(0, 3);
    expect(solRect!.y).toBeLessThan(200);
    const solPorts = solRevEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(solPorts).toHaveLength(3);
    const pipePortXs = solPorts
      .slice(0, 2)
      .map((p) => Math.round(p.x + p.width / 2))
      .sort((a, b) => a - b);
    expect(pipePortXs).toEqual([100, 320]);
    expect(solPorts[2].y + solPorts[2].height / 2).toBeCloseTo(140, 1);

    // 2. Vertical drag down vs up still selects right vs left actuator side
    API.setElements([]);
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    mouse.downAt(200, 100);
    mouse.moveTo(200, 320);
    mouse.upAt(200, 320);
    const solDownPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(solDownPorts[2].x + solDownPorts[2].width / 2).toBeGreaterThan(240);

    API.setElements([]);
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    mouse.downAt(200, 320);
    mouse.moveTo(200, 100);
    mouse.upAt(200, 100);
    const solUpPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(solUpPorts[2].x + solUpPorts[2].width / 2).toBeLessThan(160);

    // 3. Non-polarised electrical symbols dragged right-to-left stay right-side-up
    // 3a. ANSI Inductor humps stay above lead (y < 200)
    API.setElements([]);
    act(() => {
      h.app.engineering.setElectricalStandard("ansi");
      h.app.engineering.selectElectricalSymbol("inductor");
    });
    mouse.downAt(340, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);
    const [, indMinY, , indMaxY] = getCommonBounds(
      h.app.scene.getNonDeletedElements(),
    );
    expect(indMinY).toBeLessThan(190);
    expect(indMaxY).toBeCloseTo(205, 1); // only port ellipse bottom extends slightly past y=200

    // 3b. IEC Resistor stays unflipped (angle ~ 0)
    API.setElements([]);
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(340, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);
    const iecRevRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(iecRevRect).toBeTruthy();
    expect(iecRevRect!.angle).toBeCloseTo(0, 3);

    // 3c. Switch lever stays above the lead line (y < 200)
    API.setElements([]);
    act(() => {
      h.app.engineering.selectElectricalSymbol("switch");
    });
    mouse.downAt(340, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);
    const [, swMinY] = getCommonBounds(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind !== "symbol_port"),
    );
    expect(swMinY).toBeLessThan(190);

    // 4. Polarised symbols dragged right-to-left STILL reverse direction
    // 4a. Diode points left -> cathode vertical bar sits at x < 200 (184 vs center 200)
    API.setElements([]);
    act(() => {
      h.app.engineering.selectElectricalSymbol("diode");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);
    const diodeBar = h.app.scene
      .getNonDeletedElements()
      .find(
        (el) =>
          el.type === "line" &&
          el.points.length === 2 &&
          Math.abs(el.points[1][0]) < 1,
      );
    expect(diodeBar).toBeTruthy();
    expect(diodeBar!.x).toBeLessThan(200);

    // 4b. Check valve points left -> arrow points leftward (points[1][0] < 0)
    API.setElements([]);
    act(() => {
      h.app.engineering.selectPidSymbol("check_valve");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(100, 200);
    mouse.upAt(100, 200);
    const checkArrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(checkArrow).toBeTruthy();
    expect(checkArrow!.points[1][0]).toBeLessThan(0);
  });

  it("allows rotating a horizontal LED back to horizontal both freely with Cartesian grid enabled and with Shift snap", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      engineeringGridMode: "cartesian",
      gridSize: 20,
    });

    // Place horizontal LED off-grid at [213, 187] -> initially horizontal (angle === 0)
    act(() => {
      h.app.engineering.insertElectricalSymbol("led", [213, 187]);
    });
    const getLedEls = () => h.app.scene.getNonDeletedElements();
    expect(getLedEls().every((el) => el.angle === 0)).toBe(true);

    const getGroupRotationTarget = (deltaAngleRad: number) => {
      const els = getLedEls();
      const [x1, y1, x2, y2] = getCommonBounds(els);
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rot = getTransformHandlesFromCoords(
        [x1, y1, x2, y2, cx, cy],
        0 as Radians,
        h.state.zoom,
        "mouse",
      ).rotation!;
      const hx = rot[0] + rot[2] / 2;
      const hy = rot[1] + rot[3] / 2;
      const radius = Math.hypot(hx - cx, hy - cy);
      return {
        hx,
        hy,
        tx: cx + radius * Math.sin(deltaAngleRad),
        ty: cy - radius * Math.cos(deltaAngleRad),
        cx,
        cy,
      };
    };

    // 1. Rotate LED freely to ~25° (non-15° angle) while grid is active
    const delta25 = (25 * Math.PI) / 180;
    const drag1 = getGroupRotationTarget(delta25);
    mouse.downAt(drag1.hx, drag1.hy);
    mouse.moveTo(drag1.tx, drag1.ty);
    mouse.upAt(drag1.tx, drag1.ty);

    const rotatedAngles = getLedEls().map((el) => el.angle);
    expect(rotatedAngles[0]).toBeCloseTo(delta25, 2);
    expect(
      rotatedAngles.every((a) => Math.abs(a - rotatedAngles[0]) < 1e-4),
    ).toBe(true);

    // 2. Rotate back counter-clockwise by -25° WITHOUT Shift while 20px Cartesian grid is enabled
    //    Before fix: getGridPoint quantized the rotation pointer so 0° was unreachable off-grid
    const drag2 = getGroupRotationTarget(-delta25);
    mouse.downAt(drag2.hx, drag2.hy);
    mouse.moveTo(drag2.tx, drag2.ty);
    mouse.upAt(drag2.tx, drag2.ty);

    for (const el of getLedEls()) {
      expect(el.angle).toBe(0);
    }

    // 3. Rotate LED freely to an awkward off-step angle (~23.7°), then rotate back with Shift near -25° -> snaps to exact 0°
    const delta237 = (23.7 * Math.PI) / 180;
    const drag3 = getGroupRotationTarget(delta237);
    mouse.downAt(drag3.hx, drag3.hy);
    mouse.moveTo(drag3.tx, drag3.ty);
    mouse.upAt(drag3.tx, drag3.ty);
    expect(getLedEls()[0].angle).toBeCloseTo(delta237, 2);

    const drag4 = getGroupRotationTarget((-25 * Math.PI) / 180);
    mouse.downAt(drag4.hx, drag4.hy);
    Keyboard.withModifierKeys({ shift: true }, () => {
      mouse.moveTo(drag4.tx, drag4.ty);
      mouse.upAt(drag4.tx, drag4.ty);
    });

    for (const el of getLedEls()) {
      expect(el.angle).toBe(0);
    }
  });

  it("renders a translucent hover ghost under the cursor before placing electrical, P&ID, and aerospace symbols", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const observedAlphas: number[] = [];
    const mockCtx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      arc: () => {},
      ellipse: () => {},
      rect: () => {},
      strokeRect: () => {},
      fillRect: () => {},
      fillText: () => {},
      stroke: () => {},
      fill: () => {},
      translate: () => {},
      rotate: () => {},
      setLineDash: () => {},
      measureText: () => ({ width: 20 }),
      set globalAlpha(val: number) {
        observedAlphas.push(val);
      },
      set fillStyle(_v: string) {},
      set strokeStyle(_v: string) {},
      set lineWidth(_v: number) {},
      set font(_v: string) {},
      set textAlign(_v: CanvasTextAlign) {},
      set textBaseline(_v: CanvasTextBaseline) {},
    } as unknown as CanvasRenderingContext2D;

    // 1. Arm resistor -> moving mouse over canvas creates EasyEDA-style translucent ghost anchored at ports[0], 0 scene elements placed
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    mouse.moveTo(240, 180);
    const elecGhost = h.app.engineering.getLiveOverlay();
    expect(elecGhost?.kind).toBe("schematic_preview");
    if (elecGhost?.kind === "schematic_preview") {
      expect(elecGhost.isGhost).toBe(true);
      expect(elecGhost.snappedStart).toBeNull();
      expect(elecGhost.ports).toHaveLength(2);
      expect(elecGhost.ports[0][0]).toBeCloseTo(240, 1);
      expect(elecGhost.ports[0][1]).toBeCloseTo(180, 1);
      expect(elecGhost.ports[1][0]).toBeCloseTo(360, 1);
      expect(elecGhost.ports[1][1]).toBeCloseTo(180, 1);
    }
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    observedAlphas.length = 0;
    renderEngineeringInteractiveOverlay(mockCtx, elecGhost!, {
      theme: h.state.theme,
      zoom: h.state.zoom,
      scrollX: h.state.scrollX,
      scrollY: h.state.scrollY,
    });
    expect(observedAlphas).toContain(0.45);

    // 2. Arm P&ID pressure sensor with ISO labels enabled -> ghost anchored at stem terminal + split bubble with "01"
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
      h.app.engineering.selectPidSymbol("pressure_sensor");
    });
    mouse.moveTo(400, 260);
    const pidGhost = h.app.engineering.getLiveOverlay();
    expect(pidGhost?.kind).toBe("schematic_preview");
    if (pidGhost?.kind === "schematic_preview") {
      expect(pidGhost.isGhost).toBe(true);
      expect(pidGhost.ports[0][0]).toBeCloseTo(400, 1);
      expect(pidGhost.ports[0][1]).toBeCloseTo(260, 1);
      expect(
        pidGhost.primitives.some(
          (prim) => prim.kind === "text" && prim.text === "01",
        ),
      ).toBe(true);
    }

    // 3. Arm CG marker -> moving cursor shows marker ghost anchored at crosshair [24, 24], clearing hides it
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });
    mouse.moveTo(520, 300);
    const cgGhost = h.app.engineering.getLiveOverlay();
    expect(cgGhost?.kind).toBe("schematic_preview");
    if (cgGhost?.kind === "schematic_preview") {
      expect(cgGhost.isGhost).toBe(true);
      expect(cgGhost.ports[0][0]).toBeCloseTo(520, 1);
      expect(cgGhost.ports[0][1]).toBeCloseTo(300, 1);
      expect(cgGhost.primitives.length).toBeGreaterThan(0);
    }

    act(() => {
      h.app.engineering.clearHoverPreview();
    });
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    // 4. Hovering again and switching to selection tool clears the ghost
    mouse.moveTo(540, 320);
    expect(h.app.engineering.getLiveOverlay()?.kind).toBe("schematic_preview");
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.moveTo(560, 340);
    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("rotates ghosted symbols in 90-degree increments with Shift+R and shows the shortcut hint only on first symbol arm", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. First time arming a symbol placement tool shows a closable Shift+R hint toast once
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBeNull();
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    expect(h.state.toast?.message).toContain("Shift+R");
    expect(h.state.toast?.closable).toBe(true);
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBe("1");

    // Switching away and arming another symbol does NOT show the hint again
    API.setAppState({ toast: null });
    act(() => {
      h.app.setActiveTool({ type: "selection" });
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    expect(h.state.toast).toBeNull();

    // 2. Ghost resistor starts horizontal (0 deg) anchored at ports[0] and rotates 90 deg around ports[0] on each Shift+R
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);
    const ghost0 = h.app.engineering.getLiveOverlay();
    expect(ghost0?.kind).toBe("schematic_preview");
    if (ghost0?.kind === "schematic_preview") {
      expect(ghost0.ports[0][0]).toBeCloseTo(240, 1);
      expect(ghost0.ports[0][1]).toBeCloseTo(200, 1);
      expect(ghost0.ports[1][0]).toBeCloseTo(360, 1);
      expect(ghost0.ports[1][1]).toBeCloseTo(200, 1);
    }

    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.R);
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.engineering.getSymbolPlacementRotation()).toBeCloseTo(
      Math.PI / 2,
      5,
    );

    const ghost90 = h.app.engineering.getLiveOverlay();
    expect(ghost90?.kind).toBe("schematic_preview");
    if (ghost90?.kind === "schematic_preview") {
      // 90 deg rotated resistor keeps ports[0] pinned at (240, 200) and swings ports[1] down to (240, 320)
      expect(ghost90.ports[0][0]).toBeCloseTo(240, 1);
      expect(ghost90.ports[0][1]).toBeCloseTo(200, 1);
      expect(ghost90.ports[1][0]).toBeCloseTo(240, 1);
      expect(ghost90.ports[1][1]).toBeCloseTo(320, 1);
    }

    // With tool lock active, clicking places the rotated symbol at the exact ghost location
    act(() => {
      h.app.toggleLock();
    });
    mouse.clickAt(240, 200);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    const placedPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(placedPorts).toHaveLength(2);
    expect(placedPorts[0].x + placedPorts[0].width / 2).toBeCloseTo(240, 1);
    expect(placedPorts[0].y + placedPorts[0].height / 2).toBeCloseTo(200, 1);
    expect(placedPorts[1].x + placedPorts[1].width / 2).toBeCloseTo(240, 1);
    expect(placedPorts[1].y + placedPorts[1].height / 2).toBeCloseTo(320, 1);

    // Cycle remaining 3 steps: 180 -> 270 -> 0
    for (const expectedStep of [Math.PI, (3 * Math.PI) / 2, 0]) {
      Keyboard.withModifierKeys({ shift: true }, () => {
        Keyboard.keyPress(KEYS.R);
      });
      expect(h.app.engineering.getSymbolPlacementRotation()).toBeCloseTo(
        expectedStep,
        5,
      );
    }

    // Selecting P&ID symbol with labels ON also rotates ghost + label around anchor cleanly
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.R);
    });
    mouse.moveTo(420, 260);
    const pidGhost90 = h.app.engineering.getLiveOverlay();
    expect(pidGhost90?.kind).toBe("schematic_preview");
    if (pidGhost90?.kind === "schematic_preview") {
      expect(pidGhost90.ports[0][0]).toBeCloseTo(420, 1);
      expect(pidGhost90.ports[0][1]).toBeCloseTo(260, 1);
      expect(pidGhost90.ports[1][0]).toBeCloseTo(420, 1);
      expect(pidGhost90.ports[1][1]).toBeCloseTo(380, 1);
      expect(
        pidGhost90.primitives.some(
          (prim) => prim.kind === "text" && prim.text === "SV-1",
        ),
      ).toBe(true);
    }

    // Leaving symbol tool resets rotation; plain R still selects rectangle
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    expect(h.app.engineering.getSymbolPlacementRotation()).toBe(0);
    Keyboard.keyPress(KEYS.R);
    expect(h.state.activeTool.type).toBe("rectangle");
  });

  it("snaps the EasyEDA hover ghost onto an existing port and connects with a wire on click", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Place Resistor centered at (200, 200) -> right port at (260, 200)
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });

    // Arm Capacitor and hover near Resistor's right port (260, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.moveTo(263, 198);
    const snappedGhost = h.app.engineering.getLiveOverlay();
    expect(snappedGhost?.kind).toBe("schematic_preview");
    if (snappedGhost?.kind === "schematic_preview") {
      expect(snappedGhost.isGhost).toBe(true);
      expect(snappedGhost.snappedStart).toEqual([260, 200]);
      expect(snappedGhost.ports[0][0]).toBeCloseTo(260, 1);
      expect(snappedGhost.ports[0][1]).toBeCloseTo(200, 1);
      expect(snappedGhost.ports[1][0]).toBeCloseTo(360, 1);
      expect(snappedGhost.ports[1][1]).toBeCloseTo(200, 1);
    }

    // Moving away clears snappedStart
    mouse.moveTo(420, 260);
    const unsnappedGhost = h.app.engineering.getLiveOverlay();
    expect(unsnappedGhost?.kind).toBe("schematic_preview");
    if (unsnappedGhost?.kind === "schematic_preview") {
      expect(unsnappedGhost.snappedStart).toBeNull();
      expect(unsnappedGhost.ports[0][0]).toBeCloseTo(420, 1);
      expect(unsnappedGhost.ports[0][1]).toBeCloseTo(260, 1);
    }

    // Move back near (260, 200) and click once -> lands at (260, 200) and auto-connects wire
    mouse.moveTo(263, 198);
    mouse.clickAt(263, 198);
    const els = h.app.scene.getNonDeletedElements();
    const wires = els.filter(
      (el) => el.customData?.engineering?.kind === "wire",
    );
    expect(wires).toHaveLength(1);
    const ports = els.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ports).toHaveLength(4);
    expect(ports[2].x + ports[2].width / 2).toBeCloseTo(260, 1);
    expect(ports[2].y + ports[2].height / 2).toBeCloseTo(200, 1);
  });

  it("keeps symbol_port centers aligned to grid lines when moving temperature sensors and valves with grid snapping on", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
      objectsSnapModeEnabled: false,
    });

    const dragWithGrid = (
      elements: ReturnType<typeof h.app.scene.getNonDeletedElements>,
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

    const getPortCenters = (groupId: string) =>
      h.app.scene
        .getNonDeletedElements()
        .filter(
          (el) =>
            el.groupIds.includes(groupId) &&
            el.customData?.engineering?.kind === "symbol_port",
        )
        .map((el) => [el.x + el.width / 2, el.y + el.height / 2] as const);

    // 1. Place upright temperature sensor (TT) on pipe along y = 200 at (200, 200) via pointer click
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    mouse.clickAt(200, 200);

    const uprightGroupId = h.app.scene.getNonDeletedElements()[0].groupIds[0];
    expect(getPortCenters(uprightGroupId)[0][0]).toBeCloseTo(200, 5);
    expect(getPortCenters(uprightGroupId)[0][1]).toBeCloseTo(200, 5);

    // Move one grid cell right via real pointer drag (bubble center is around (200, 148))
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.downAt(200, 148);
    mouse.moveTo(220, 148);
    mouse.up();
    expect(getPortCenters(uprightGroupId)[0][0]).toBeCloseTo(220, 5);
    expect(getPortCenters(uprightGroupId)[0][1]).toBeCloseTo(200, 5);

    // 2. Rotated 180° temperature sensor placed at (200, 400), moved one grid cell along y = 400
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    Keyboard.withModifierKeys({ shift: true }, () => {
      Keyboard.keyPress(KEYS.R);
      Keyboard.keyPress(KEYS.R);
    });
    mouse.clickAt(200, 400);
    const rotatedEls = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.groupIds[0] !== uprightGroupId);
    const rotatedGroupId = rotatedEls[0].groupIds[0];
    expect(getPortCenters(rotatedGroupId)[0][0]).toBeCloseTo(200, 5);
    expect(getPortCenters(rotatedGroupId)[0][1]).toBeCloseTo(400, 5);

    dragWithGrid(rotatedEls, { x: 20, y: 0 });
    expect(getPortCenters(rotatedGroupId)[0][0]).toBeCloseTo(220, 5);
    expect(getPortCenters(rotatedGroupId)[0][1]).toBeCloseTo(400, 5);

    // 3. Stem-dragged temperature sensor on vertical pipe at x = 600, moved one grid cell vertically
    act(() => {
      h.app.engineering.selectPidSymbol("temp_sensor");
    });
    mouse.downAt(600, 200);
    mouse.moveTo(665, 200);
    mouse.up();
    const stemEls = h.app.scene
      .getNonDeletedElements()
      .filter(
        (el) =>
          el.groupIds[0] !== uprightGroupId &&
          el.groupIds[0] !== rotatedGroupId,
      );
    const stemGroupId = stemEls[0].groupIds[0];
    expect(getPortCenters(stemGroupId)[0][0]).toBeCloseTo(600, 5);
    expect(getPortCenters(stemGroupId)[0][1]).toBeCloseTo(200, 5);

    dragWithGrid(stemEls, { x: 0, y: 20 });
    expect(getPortCenters(stemGroupId)[0][0]).toBeCloseTo(600, 5);
    expect(getPortCenters(stemGroupId)[0][1]).toBeCloseTo(220, 5);

    // 4. 2-port inline ball valve placed at (400, 600), moved one grid cell along y = 600
    act(() => {
      h.app.engineering.insertPidSymbol(
        "ball_valve",
        [400, 600],
        false,
        "anchor",
      );
    });
    const valveGroupId = h.app.scene.getNonDeletedElements().slice(-1)[0]
      .groupIds[0];
    const valveEls = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.groupIds.includes(valveGroupId));
    const initialValvePorts = getPortCenters(valveGroupId);
    expect(initialValvePorts[0][0]).toBeCloseTo(400, 5);
    expect(initialValvePorts[0][1]).toBeCloseTo(600, 5);

    dragWithGrid(valveEls, { x: 20, y: 0 });
    const movedValvePorts = getPortCenters(valveGroupId);
    expect(movedValvePorts[0][0]).toBeCloseTo(420, 5);
    expect(movedValvePorts[0][1]).toBeCloseTo(600, 5);
    expect(movedValvePorts[1][0]).toBeCloseTo(initialValvePorts[1][0] + 20, 5);
    expect(movedValvePorts[1][1]).toBeCloseTo(600, 5);

    // 5. Regular non-symbol rectangle still snaps its top-left [x, y] to gridSize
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
    const latestRect = h.app.scene.getNonDeletedElementsMap().get(rect.id)!;
    dragWithGrid([latestRect], { x: 20, y: 0 });
    const movedRect = h.app.scene.getNonDeletedElementsMap().get(rect.id)!;
    expect(movedRect.x).toBe(120);
    expect(movedRect.y).toBe(100);
  });

  it("renders N-MOSFET and P-MOSFET in electrical symbols dropdown and places 3 grid-aligned ports cleanly", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
    });

    fireEvent.click(screen.getByTestId("toolbar-engineering-trigger"));
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );

    const nMosBtn = await screen.findByTestId("toolbar-electrical-mosfet_n");
    const pMosBtn = await screen.findByTestId("toolbar-electrical-mosfet_p");
    expect(nMosBtn.textContent).toContain("N-MOSFET");
    expect(pMosBtn.textContent).toContain("P-MOSFET");

    // Click N-MOSFET and place Gate at (200, 200) -> Drain at (260, 160), Source at (260, 240)
    fireEvent.click(nMosBtn);
    mouse.clickAt(200, 200);

    const nPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(nPorts).toEqual([
      [200, 200],
      [260, 160],
      [260, 240],
    ]);

    // Select P-MOSFET and drag vertically from (400, 160) to (400, 320) -> extended Source/Drain leads
    act(() => {
      h.app.engineering.selectElectricalSymbol("mosfet_p");
    });
    mouse.downAt(400, 160);
    mouse.moveTo(400, 320);
    mouse.up();

    const pPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-3)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(pPorts[0][0]).toBeCloseTo(340, 1);
    expect(pPorts[0][1]).toBeCloseTo(240, 1);
    expect(pPorts[1][0]).toBeCloseTo(400, 1);
    expect(pPorts[1][1]).toBeCloseTo(160, 1);
    expect(pPorts[2][0]).toBeCloseTo(400, 1);
    expect(pPorts[2][1]).toBeCloseTo(320, 1);

    // Odd-grid-cell drag (100px) on N-MOSFET keeps Gate, Drain, and Source on 20px grid in preview & scene
    act(() => {
      h.app.engineering.selectElectricalSymbol("mosfet_n");
    });
    mouse.downAt(560, 160);
    mouse.moveTo(560, 260);
    const oddPreview = h.app.engineering.getLiveOverlay();
    expect(oddPreview?.kind).toBe("schematic_preview");
    if (oddPreview?.kind === "schematic_preview") {
      for (const [px, py] of oddPreview.ports) {
        expect(px % 20).toBeCloseTo(0, 4);
        expect(py % 20).toBeCloseTo(0, 4);
      }
    }
    mouse.up();
    const oddPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-3)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(oddPorts).toEqual([
      [500, 200],
      [560, 160],
      [560, 260],
    ]);

    // Short drag (20px < minSpan 80px) anchors Drain at start (700, 160) so all 3 ports stay on 20px grid
    act(() => {
      h.app.engineering.selectElectricalSymbol("mosfet_n");
    });
    mouse.downAt(700, 160);
    mouse.moveTo(700, 180);
    const shortPreview = h.app.engineering.getLiveOverlay();
    expect(shortPreview?.kind).toBe("schematic_preview");
    if (shortPreview?.kind === "schematic_preview") {
      expect(shortPreview.ports).toEqual([
        [640, 200],
        [700, 160],
        [700, 240],
      ]);
    }
    mouse.up();
    const shortPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-3)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(shortPorts).toEqual([
      [640, 200],
      [700, 160],
      [700, 240],
    ]);
  });

  it("renders Momentary button (NO) and (NC) in electrical symbols dropdown and places 2 grid-aligned ports cleanly", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      gridModeEnabled: true,
      gridSize: 20,
    });

    fireEvent.click(screen.getByTestId("toolbar-engineering-trigger"));
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );

    const noBtn = await screen.findByTestId("toolbar-electrical-pushbutton_no");
    const ncBtn = await screen.findByTestId("toolbar-electrical-pushbutton_nc");
    expect(noBtn.textContent).toContain("Momentary button (NO)");
    expect(ncBtn.textContent).toContain("Momentary button (NC)");

    // Click NO button and place left port at (200, 200) -> right port at (300, 200)
    fireEvent.click(noBtn);
    mouse.clickAt(200, 200);

    const noPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(noPorts).toEqual([
      [200, 200],
      [300, 200],
    ]);

    // Select NC button and drag horizontally from (200, 300) to (360, 300) -> extended leads
    act(() => {
      h.app.engineering.selectElectricalSymbol("pushbutton_nc");
    });
    mouse.downAt(200, 300);
    mouse.moveTo(360, 300);
    mouse.up();

    const ncPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-2)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(ncPorts[0][0]).toBeCloseTo(200, 1);
    expect(ncPorts[0][1]).toBeCloseTo(300, 1);
    expect(ncPorts[1][0]).toBeCloseTo(360, 1);
    expect(ncPorts[1][1]).toBeCloseTo(300, 1);

    // Short drag (40px < minSpan 60px) on NO button snaps to 60px grid span in preview & scene
    act(() => {
      h.app.engineering.selectElectricalSymbol("pushbutton_no");
    });
    mouse.downAt(200, 400);
    mouse.moveTo(240, 400);
    const shortNoPreview = h.app.engineering.getLiveOverlay();
    expect(shortNoPreview?.kind).toBe("schematic_preview");
    if (shortNoPreview?.kind === "schematic_preview") {
      expect(shortNoPreview.ports).toEqual([
        [200, 400],
        [260, 400],
      ]);
    }
    mouse.up();
    const shortNoPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-2)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(shortNoPorts).toEqual([
      [200, 400],
      [260, 400],
    ]);

    // 60px drag on NC button places ports on exact 20px grid intersections
    act(() => {
      h.app.engineering.selectElectricalSymbol("pushbutton_nc");
    });
    mouse.downAt(200, 500);
    mouse.moveTo(260, 500);
    const shortNcPreview = h.app.engineering.getLiveOverlay();
    expect(shortNcPreview?.kind).toBe("schematic_preview");
    if (shortNcPreview?.kind === "schematic_preview") {
      expect(shortNcPreview.ports).toEqual([
        [200, 500],
        [260, 500],
      ]);
    }
    mouse.up();
    const shortNcPorts = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port")
      .slice(-2)
      .map((el) => [el.x + el.width / 2, el.y + el.height / 2]);
    expect(shortNcPorts).toEqual([
      [200, 500],
      [260, 500],
    ]);
  });

  it("keeps electrical, P&ID, and aerospace symbol tools armed while holding Alt and reverts to selection on a non-Alt placement", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Electrical symbol: Alt+click places without selecting and keeps ghost active
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);

    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(160, 200);
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.selectedGroupIds).toEqual({});
    const countAfterFirst = h.app.scene.getNonDeletedElements().length;
    expect(countAfterFirst).toBe(3);

    const ghostAfterAltClick = h.app.engineering.getLiveOverlay();
    expect(ghostAfterAltClick?.kind).toBe("schematic_preview");

    // Alt+drag also keeps the tool active and unselected
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.downAt(340, 200);
      mouse.moveTo(500, 200);
      mouse.up();
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.selectedGroupIds).toEqual({});
    const countAfterDrag = h.app.scene.getNonDeletedElements().length;
    expect(countAfterDrag).toBeGreaterThan(countAfterFirst);

    // Final click without Alt places, selects the new symbol, and reverts to selection
    mouse.clickAt(160, 360);
    expect(h.state.activeTool.type).toBe("selection");
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);
    expect(Object.keys(h.state.selectedGroupIds).length).toBe(1);
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    // 2. P&ID symbol: Alt+click repeats cleanly, non-Alt click reverts
    const beforePidCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.selectPidSymbol("manual_valve");
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(260, 440);
    });
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      beforePidCount,
    );

    const afterFirstPidCount = h.app.scene.getNonDeletedElements().length;
    mouse.clickAt(440, 440);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      afterFirstPidCount,
    );
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);

    // 3. Aerospace marker (cg_marker): Alt+click repeats cleanly, non-Alt click reverts
    const beforeCgCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(620, 260);
    });
    expect(h.state.activeTool.type).toBe("cg_marker");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      beforeCgCount,
    );

    const afterFirstCgCount = h.app.scene.getNonDeletedElements().length;
    mouse.clickAt(720, 260);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      afterFirstCgCount,
    );
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);
  });

  it("shows a one-time Alt-hold repeat hint toast when placing the same symbol consecutively in quick succession", async () => {
    window.localStorage.setItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      "1",
    );
    let now = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });

      const altLabel = getShortcutKey("Alt");

      // 1. Placing two DIFFERENT symbols in quick succession -> no repeat hint
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });
      mouse.clickAt(160, 200);
      expect(h.state.toast).toBeNull();

      now += 1_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(320, 200);
      expect(h.state.toast).toBeNull();

      // 2. Switching to a non-symbol tool (wire) breaks the quick-succession streak
      now += 1_000;
      act(() => {
        h.app.setActiveTool({ type: "wire" });
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(480, 200);
      expect(h.state.toast).toBeNull();

      // 3. Placing the same symbol outside the quick-succession window -> no repeat hint
      now += ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS + 1;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(160, 340);
      expect(h.state.toast).toBeNull();

      // 4. Placing the same symbol again within the window -> shows closable hint toast once
      now += 2_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(320, 340);
      expect(h.state.toast?.message).toContain(altLabel);
      expect(h.state.toast?.closable).toBe(true);
      expect(
        window.localStorage.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ),
      ).toBe("1");

      // 5. Subsequent quick-succession placements do NOT show the hint again
      API.setAppState({ toast: null });
      now += 1_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(480, 340);
      expect(h.state.toast).toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("suppresses the repeat hint toast when already using Alt or tool lock and marks the hint seen when Alt is used", async () => {
    window.localStorage.setItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      "1",
    );
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Using tool lock to place the same symbol repeatedly does not trigger the Alt toast
    act(() => {
      h.app.toggleLock();
      h.app.engineering.selectPidSymbol("manual_valve");
    });
    mouse.clickAt(200, 220);
    mouse.clickAt(380, 220);
    expect(h.state.toast).toBeNull();
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBeNull();

    // 2. Using Alt to multi-place suppresses the toast AND marks it seen for future sessions
    act(() => {
      h.app.toggleLock();
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(200, 360);
    });
    mouse.clickAt(380, 360);
    expect(h.state.toast).toBeNull();
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBe("1");

    // 3. Re-arming and placing the same symbol twice normally afterwards stays silent
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.clickAt(560, 360);
    expect(h.state.toast).toBeNull();
  });

  it("renders a junction dot when 3 symbols meet at a port and preserves it when adding a wire", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Place Resistor 1 horizontally from (100, 200) to (300, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(300, 200);
    mouse.upAt(300, 200);

    // 2. Place Resistor 2 from (300, 200) to (480, 200) -> 2 symbols at (300, 200): no junction dot
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(480, 200);
    mouse.upAt(480, 200);

    expect(
      computeWireJunctionDots(h.app.scene.getNonDeletedElements()),
    ).toHaveLength(0);

    // 3. Place Capacitor 3 downwards from (300, 200) to (300, 340) -> 3 symbols at (300, 200): 1 junction dot
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(300, 340);
    mouse.upAt(300, 340);

    const dotsThreeSymbols = computeWireJunctionDots(
      h.app.scene.getNonDeletedElements(),
    );
    expect(dotsThreeSymbols).toHaveLength(1);
    expect(dotsThreeSymbols[0].x).toBeCloseTo(300, 1);
    expect(dotsThreeSymbols[0].y).toBeCloseTo(200, 1);
    expect(dotsThreeSymbols[0].strokeColor).not.toBe("transparent");

    // 4. Add a wire starting at (300, 200) and routing to (300, 100) -> junction dot remains
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    mouse.downAt(300, 200);
    mouse.moveTo(300, 100);
    mouse.upAt(300, 100);

    const dotsWithWire = computeWireJunctionDots(
      h.app.scene.getNonDeletedElements(),
    );
    expect(dotsWithWire).toHaveLength(1);
    expect(dotsWithWire[0].x).toBeCloseTo(300, 1);
    expect(dotsWithWire[0].y).toBeCloseTo(200, 1);
    expect(dotsWithWire[0].strokeColor).not.toBe("transparent");
  });
});
