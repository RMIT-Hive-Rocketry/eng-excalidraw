import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KEYS } from "@excalidraw/common";
import {
  computeWireJunctionDots,
  getCommonBounds,
  getHoveredElementForBinding,
  getTransformHandlesFromCoords,
  isArrowElement,
} from "@excalidraw/element";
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
import { render } from "./test-utils";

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

  it("creates bindable transparent symbol_port ellipses at all Electrical and P&ID symbol ports and snap-connects arrows", async () => {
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
