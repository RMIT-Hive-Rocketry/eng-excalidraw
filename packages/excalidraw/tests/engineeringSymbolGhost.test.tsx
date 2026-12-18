import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { KEYS } from "@excalidraw/common";
import {
  getCommonBounds,
  getTransformHandlesFromCoords,
} from "@excalidraw/element";
import { type Radians } from "@excalidraw/math";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { renderEngineeringInteractiveOverlay } from "../renderer/engineeringInteractiveScene";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const pressShiftR = () => {
  Keyboard.withModifierKeys({ shift: true }, () => {
    Keyboard.keyPress(KEYS.R);
  });
};

const createAlphaRecordingContext = (observedAlphas: number[]) =>
  ({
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
  } as unknown as CanvasRenderingContext2D);

/** Rotation-handle drag that turns the whole scene's selection by `deltaAngleRad`. */
const getGroupRotationDrag = (deltaAngleRad: number) => {
  const [x1, y1, x2, y2] = getCommonBounds(h.app.scene.getNonDeletedElements());
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotationHandle = getTransformHandlesFromCoords(
    [x1, y1, x2, y2, cx, cy],
    0 as Radians,
    h.state.zoom,
    "mouse",
  ).rotation!;
  const hx = rotationHandle[0] + rotationHandle[2] / 2;
  const hy = rotationHandle[1] + rotationHandle[3] / 2;
  const radius = Math.hypot(hx - cx, hy - cy);
  return {
    hx,
    hy,
    tx: cx + radius * Math.sin(deltaAngleRad),
    ty: cy - radius * Math.cos(deltaAngleRad),
  };
};

const rotateGroupBy = (deltaAngleRad: number) => {
  const drag = getGroupRotationDrag(deltaAngleRad);
  mouse.downAt(drag.hx, drag.hy);
  mouse.moveTo(drag.tx, drag.ty);
  mouse.upAt(drag.tx, drag.ty);
};

const renderWithCartesianGridAndLed = async () => {
  await render(<Excalidraw />);
  API.setAppState({
    width: 1200,
    height: 800,
    gridModeEnabled: true,
    engineeringGridMode: "cartesian",
    gridSize: 20,
  });
  act(() => {
    h.app.engineering.insertElectricalSymbol("led", [213, 187]);
  });
};

describe("engineering symbol hover ghost and rotation", () => {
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

  it("shows no ghost after arming a symbol until the cursor moves", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("shows an unsnapped ghost anchored at the cursor while hovering with an electrical symbol armed", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.moveTo(240, 180);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.isGhost).toBe(true);
      expect(ghost.snappedStart).toBeNull();
      expect(ghost.ports).toHaveLength(2);
      expect(ghost.ports[0][0]).toBeCloseTo(240, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(180, 1);
      expect(ghost.ports[1][0]).toBeCloseTo(360, 1);
      expect(ghost.ports[1][1]).toBeCloseTo(180, 1);
    }
  });

  it("places no elements while the hover ghost is shown", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    mouse.moveTo(240, 180);

    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);
  });

  it("renders the hover ghost translucently at 0.45 alpha", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 180);
    const observedAlphas: number[] = [];

    renderEngineeringInteractiveOverlay(
      createAlphaRecordingContext(observedAlphas),
      h.app.engineering.getLiveOverlay()!,
      {
        theme: h.state.theme,
        zoom: h.state.zoom,
        scrollX: h.state.scrollX,
        scrollY: h.state.scrollY,
      },
    );

    expect(observedAlphas).toContain(0.45);
  });

  it("anchors a P&ID sensor ghost at its stem terminal", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectPidSymbol("pressure_sensor");
    });

    mouse.moveTo(400, 260);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.isGhost).toBe(true);
      expect(ghost.ports[0][0]).toBeCloseTo(400, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(260, 1);
    }
  });

  it("shows the ISO split-bubble tag in a P&ID sensor ghost when labels are enabled", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
      h.app.engineering.selectPidSymbol("pressure_sensor");
    });

    mouse.moveTo(400, 260);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(
        ghost.primitives.some(
          (prim) => prim.kind === "text" && prim.text === "01",
        ),
      ).toBe(true);
    }
  });

  it("anchors a CG marker ghost at its crosshair", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });

    mouse.moveTo(520, 300);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.isGhost).toBe(true);
      expect(ghost.ports[0][0]).toBeCloseTo(520, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(300, 1);
      expect(ghost.primitives.length).toBeGreaterThan(0);
    }
  });

  it("hides the ghost when the hover preview is cleared", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });
    mouse.moveTo(520, 300);

    act(() => {
      h.app.engineering.clearHoverPreview();
    });

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("hides the ghost after switching to the selection tool", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });
    mouse.moveTo(540, 320);
    expect(h.app.engineering.getLiveOverlay()?.kind).toBe("schematic_preview");

    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });
    mouse.moveTo(560, 340);

    expect(h.app.engineering.getLiveOverlay()).toBeNull();
  });

  it("shows a closable Shift+R hint toast the first time a symbol tool is armed", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    expect(h.state.toast?.message).toContain("Shift+R");
    expect(h.state.toast?.closable).toBe(true);
  });

  it("records the Shift+R hint as seen once it has been shown", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBeNull();

    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });

    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBe("1");
  });

  it("does not show the Shift+R hint again when another symbol is armed", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    API.setAppState({ toast: null });

    act(() => {
      h.app.setActiveTool({ type: "selection" });
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    expect(h.state.toast).toBeNull();
  });

  it("keeps the symbol tool armed when Shift+R is pressed", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);

    pressShiftR();

    expect(h.state.activeTool.type).toBe("electrical_symbol");
  });

  it("advances the symbol placement rotation by 90 degrees on Shift+R", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);

    pressShiftR();

    expect(h.app.engineering.getSymbolPlacementRotation()).toBeCloseTo(
      Math.PI / 2,
      5,
    );
  });

  it("swings the ghost around its pinned anchor port on Shift+R", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);

    pressShiftR();

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.ports[0][0]).toBeCloseTo(240, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(200, 1);
      expect(ghost.ports[1][0]).toBeCloseTo(240, 1);
      expect(ghost.ports[1][1]).toBeCloseTo(320, 1);
    }
  });

  it("places a rotated symbol exactly where its ghost was shown", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);
    pressShiftR();
    act(() => {
      h.app.toggleLock();
    });

    mouse.clickAt(240, 200);

    const ports = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(ports).toHaveLength(2);
    expect(ports[0].x + ports[0].width / 2).toBeCloseTo(240, 1);
    expect(ports[0].y + ports[0].height / 2).toBeCloseTo(200, 1);
    expect(ports[1].x + ports[1].width / 2).toBeCloseTo(240, 1);
    expect(ports[1].y + ports[1].height / 2).toBeCloseTo(320, 1);
  });

  it("cycles the placement rotation through 180, 270 and back to 0 degrees", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.moveTo(240, 200);
    pressShiftR();

    pressShiftR();
    const second = h.app.engineering.getSymbolPlacementRotation();
    pressShiftR();
    const third = h.app.engineering.getSymbolPlacementRotation();
    pressShiftR();
    const fourth = h.app.engineering.getSymbolPlacementRotation();

    expect([second, third, fourth].map((r) => r.toFixed(5))).toEqual(
      [Math.PI, (3 * Math.PI) / 2, 0].map((r) => r.toFixed(5)),
    );
  });

  it("rotates a labelled P&ID ghost around its anchor port on Shift+R", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    pressShiftR();
    mouse.moveTo(420, 260);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(ghost.ports[0][0]).toBeCloseTo(420, 1);
      expect(ghost.ports[0][1]).toBeCloseTo(260, 1);
      expect(ghost.ports[1][0]).toBeCloseTo(420, 1);
      expect(ghost.ports[1][1]).toBeCloseTo(380, 1);
    }
  });

  it("keeps the designator label in a rotated P&ID ghost", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });

    pressShiftR();
    mouse.moveTo(420, 260);

    const ghost = h.app.engineering.getLiveOverlay();
    expect(ghost?.kind).toBe("schematic_preview");
    if (ghost?.kind === "schematic_preview") {
      expect(
        ghost.primitives.some(
          (prim) => prim.kind === "text" && prim.text === "SV-1",
        ),
      ).toBe(true);
    }
  });

  it("resets the placement rotation when leaving the symbol tool", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    pressShiftR();
    expect(h.app.engineering.getSymbolPlacementRotation()).not.toBe(0);

    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });

    expect(h.app.engineering.getSymbolPlacementRotation()).toBe(0);
  });

  it("still selects the rectangle tool on a plain R press after leaving the symbol tool", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    pressShiftR();
    act(() => {
      h.app.setActiveTool({ type: "selection" });
    });

    Keyboard.keyPress(KEYS.R);

    expect(h.state.activeTool.type).toBe("rectangle");
  });

  it("places an LED with every element unrotated", async () => {
    await renderWithCartesianGridAndLed();

    expect(
      h.app.scene.getNonDeletedElements().filter((el) => el.angle !== 0),
    ).toHaveLength(0);
  });

  it("rotates an LED group freely to 25 degrees while the Cartesian grid is enabled", async () => {
    await renderWithCartesianGridAndLed();
    const delta25 = (25 * Math.PI) / 180;

    rotateGroupBy(delta25);

    const angles = h.app.scene.getNonDeletedElements().map((el) => el.angle);
    expect(angles[0]).toBeCloseTo(delta25, 2);
    expect(angles.filter((a) => Math.abs(a - angles[0]) >= 1e-4)).toHaveLength(
      0,
    );
  });

  it("rotates an LED group back to exactly 0 degrees without Shift while the grid is enabled", async () => {
    await renderWithCartesianGridAndLed();
    const delta25 = (25 * Math.PI) / 180;
    rotateGroupBy(delta25);

    // getGridPoint used to quantize the rotation pointer, making 0° unreachable off-grid
    rotateGroupBy(-delta25);

    expect(
      h.app.scene.getNonDeletedElements().filter((el) => el.angle !== 0),
    ).toHaveLength(0);
  });

  it("snaps an LED group from an off-step angle back to exactly 0 degrees with Shift", async () => {
    await renderWithCartesianGridAndLed();
    const delta237 = (23.7 * Math.PI) / 180;
    rotateGroupBy(delta237);
    expect(h.app.scene.getNonDeletedElements()[0].angle).toBeCloseTo(
      delta237,
      2,
    );

    const drag = getGroupRotationDrag((-25 * Math.PI) / 180);
    mouse.downAt(drag.hx, drag.hy);
    Keyboard.withModifierKeys({ shift: true }, () => {
      mouse.moveTo(drag.tx, drag.ty);
      mouse.upAt(drag.tx, drag.ty);
    });

    expect(
      h.app.scene.getNonDeletedElements().filter((el) => el.angle !== 0),
    ).toHaveLength(0);
  });
});
